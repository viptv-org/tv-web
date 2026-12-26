import type { CaptionCue } from '../../../../vendor/video/src/captions';
import { SubtitleSyncView, type SubtitleSyncRecord, type SubtitleSyncTiming, type SubtitleWindow } from '../../../../vendor/video/src/subtitle-sync';

export const unsupportedSubtitleTiming = 'Auto-sync isn’t available for these subtitles.';
export const unsupportedAudioAnalysis = 'Can’t check timing with this audio. Adjust it manually.';
export const failedSubtitleAnalysis = 'Couldn’t check timing. Try again.';

export interface SubtitleSyncUiState {
  status: 'idle' | 'observing' | 'pending' | 'applied' | 'manual' | 'ambiguous' | 'unavailable' | 'failed';
  label: string;
  effectiveDelaySeconds: number | null;
  autoAvailable: boolean;
  experimental: boolean;
  automaticOptIn?: boolean;
  canUndo: boolean;
  reason?: string;
}

export type SubtitleTimingAction = 'begin' | 'end' | 'auto' | 'reset' | 'undo' | 'retry' | 'earlier' | 'later';

export function formatSubtitleOffset(seconds: number): string {
  const rounded = Math.round(seconds * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded).toFixed(1)} s`;
}

const localGeneration = 'local';
const localBinding = { media_identity: 'selected-media', audio_identity: 'selected-audio' };

export class SubtitleTiming {
  private readonly view: SubtitleSyncView;
  private readonly manualTimings = new WeakSet<SubtitleSyncTiming>();
  private autoRequested = false;
  private checking = false;
  private ambiguous = false;
  private failure?: string;
  private lastUi?: string;
  private title = Number.NaN;
  private allowUndo = false;
  private gesture?: { previousAuto: boolean };
  private previousAuto = false;

  constructor(
    cues: readonly CaptionCue[],
    hash: string,
    readonly autoAvailable: boolean,
    private readonly present: (window: SubtitleWindow) => boolean,
    private readonly changed?: (state: SubtitleSyncUiState) => void,
    private readonly unsupportedReason = unsupportedSubtitleTiming,
  ) {
    this.view = new SubtitleSyncView(cues, localGeneration, hash);
    // The gateway binding arrives after opt-in. Its real identities are checked before records enter this view.
    this.view.accept({ ...localBinding, version: 1, playback_generation: localGeneration, subtitle_hash: hash,
      algorithm_version: 'activity-offset-affine-v1', revision: 1, state: 'observing', manual: false, correction: null });
  }

  get snapshot() { return this.view.snapshot(); }
  get manualSeconds() { return this.snapshot.active.manualSeconds; }
  get manual() { return this.manualTimings.has(this.snapshot.active); }
  get observing() { return this.checking; }
  get wantsAuto() { return this.autoRequested && !this.snapshot.automaticPaused; }

  get uiState(): SubtitleSyncUiState {
    const snapshot = this.snapshot;
    const effectiveDelaySeconds = snapshot.rendererAcknowledged ? snapshot.effectiveDelaySeconds : null;
    const value = effectiveDelaySeconds === null ? '' : formatSubtitleOffset(effectiveDelaySeconds);
    const base = { effectiveDelaySeconds, autoAvailable: this.autoAvailable, experimental: this.autoAvailable,
      canUndo: this.allowUndo && snapshot.canUndo, automaticOptIn: this.autoRequested };
    if (snapshot.applicationFailed) return { ...base, status: 'failed', label: "Couldn't apply timing. Try again." };
    if (snapshot.pending || effectiveDelaySeconds === null) return { ...base, status: 'pending', label: 'Applying timing…' };
    if (this.manual) return { ...base, status: 'manual', label: `Manual ${value}`, reason: 'Auto paused' };
    if (this.checking) return { ...base, status: 'observing', label: 'Checking sync…' };
    if (this.failure || !this.autoAvailable || snapshot.observationState === 'unavailable') {
      return { ...base, status: 'unavailable', label: 'Automatic timing unavailable', reason: this.failure ?? this.unsupportedReason };
    }
    if (this.ambiguous || snapshot.observationState === 'ambiguous') return { ...base, status: 'ambiguous', label: 'Couldn’t find a reliable match' };
    if (snapshot.active.correction) {
      return { ...base, status: 'applied', label: effectiveDelaySeconds === 0 ? 'Already in sync' : `Synced ${value}` };
    }
    return { ...base, status: 'idle', label: 'Original timing' };
  }

  tick(titleSeconds: number): boolean {
    this.title = titleSeconds;
    let projected = false;
    this.view.at(titleSeconds, 0, window => {
      projected = this.present(window);
      return projected;
    });
    this.emit();
    return projected;
  }

  begin() {
    this.gesture ??= { previousAuto: this.wantsAuto };
    this.view.beginGesture();
  }
  end() {
    this.gesture = undefined;
    this.view.endGesture();
    this.emit();
  }
  nudge(delta: number) {
    const snapshot = this.snapshot;
    const requested = snapshot.pending && this.manualTimings.has(snapshot.pending) ? snapshot.pending : snapshot.active;
    this.setManual(Math.max(-120, Math.min(120, Math.round((requested.manualSeconds + delta) * 10) / 10)));
  }
  setManual(seconds: number, restore = false) {
    if (!Number.isFinite(seconds) || Math.abs(seconds) > 120) return;
    const previousAuto = this.gesture?.previousAuto ?? this.wantsAuto;
    this.view.manualDelay(seconds);
    const pending = this.snapshot.pending;
    if (pending) this.manualTimings.add(pending);
    this.checking = false;
    const projected = this.tick(this.title);
    if (projected && !restore) {
      this.allowUndo = true;
      this.previousAuto = previousAuto;
      this.emit();
    }
  }
  auto() {
    if (!this.autoAvailable) return;
    this.reset(true);
  }
  reset(observe = this.autoRequested) {
    this.end();
    const previousAuto = this.wantsAuto;
    this.view.reset(observe);
    this.autoRequested = observe;
    this.checking = observe;
    this.failure = undefined;
    this.ambiguous = false;
    if (this.tick(this.title)) {
      this.allowUndo = true;
      this.previousAuto = previousAuto;
      this.emit();
    }
  }
  disableAuto() {
    const seconds = this.manual ? this.manualSeconds : undefined;
    this.reset(false);
    if (seconds !== undefined) this.setManual(seconds, true);
    this.allowUndo = false;
    this.emit();
  }
  undo() {
    if (!this.allowUndo || !this.view.undo()) return;
    this.autoRequested = this.previousAuto;
    this.checking = this.wantsAuto;
    this.failure = undefined;
    this.ambiguous = false;
    this.tick(this.title);
  }
  retry() {
    if (!this.view.retry()) return false;
    this.checking = this.wantsAuto && !this.snapshot.pending?.correction;
    this.failure = undefined;
    this.ambiguous = false;
    this.tick(this.title);
    return true;
  }
  observe(record: SubtitleSyncRecord, generation: number, bind: boolean) {
    const snapshot = this.snapshot;
    if (generation !== snapshot.observationGeneration || snapshot.automaticPaused) return false;
    const localRecord = { ...record, ...localBinding };
    if (bind) {
      if (!this.view.bindObservation(localRecord, generation)) return false;
    } else {
      const accepted = this.view.accept(localRecord, generation);
      if (record.state === 'accepted' && !accepted) return false;
      if (record.state !== 'accepted' && this.snapshot.observationState !== record.state) return false;
    }
    this.checking = record.state === 'observing';
    this.failure = record.state === 'unavailable'
      ? record.reason === 'retained_audio_or_worker_unavailable' ? unsupportedAudioAnalysis : failedSubtitleAnalysis
      : undefined;
    this.tick(this.title);
    return true;
  }
  inconclusive() {
    this.ambiguous = true;
    this.checking = false;
    this.emit();
  }
  unavailable(reason = failedSubtitleAnalysis) {
    this.failure = reason;
    this.checking = false;
    this.emit();
  }
  discontinue() {
    const snapshot = this.snapshot;
    if (snapshot.pending && !snapshot.automaticPaused) {
      this.view.manualDelay(snapshot.active.manualSeconds);
      this.tick(this.title);
      this.view.resume();
      this.allowUndo = false;
    }
    this.checking = false;
    this.emit();
  }
  dispose() { this.view.dispose(); }

  private emit() {
    if (!this.changed) return;
    const state = this.uiState;
    const signature = JSON.stringify({ ...state,
      effectiveDelaySeconds: state.effectiveDelaySeconds === null ? null : formatSubtitleOffset(state.effectiveDelaySeconds) });
    if (this.lastUi === signature) return;
    this.lastUi = signature;
    this.changed(state);
  }
}
