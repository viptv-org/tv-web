import { parseWebVtt } from '../../../../vendor/video/src/captions';
import type { SubtitleSyncRecord } from '../../../../vendor/video/src/subtitle-sync';
import { SubtitleTiming, unsupportedAudioAnalysis, unsupportedSubtitleTiming, type SubtitleSyncUiState, type SubtitleTimingAction } from './subtitle-timing';

import type { Delivery } from "../types";
import { languageName } from "../track-label";

export { formatSubtitleOffset, type SubtitleSyncUiState } from './subtitle-timing';
export interface ProviderSubtitle {
  id: string;
  label: string;
  language: string;
  provider?: string;
  provider_id?: string;
  provider_label?: string;
  release_label?: string;
  release_identity?: string;
  dub_language?: string;
  sdh?: boolean;
  forced?: boolean;
}
export interface ProviderSubtitleIntent {
  selected: ProviderSubtitle;
  subtitleHash: string;
  manual: boolean;
  delaySeconds: number;
  /** Exact client-proven playback scope, when available. */
  scope?: string;
}

const nonDialogue = /^(?:[♪♫♬].*|\[[^\]]+]\s*|\([^)]*\)\s*|(?:opening|ending|theme) (?:song|music)\b.*)$/i;
const namedDub = /\b(?:dub(?:bed)?\s*[:=]\s*([a-z]+(?:-[a-z]{2,4})?)|([a-z]+)[ -]+dub(?:bed)?)\b/gi;

export function providerAutoUnavailable(candidate: ProviderSubtitle, delivery: Delivery | undefined) {
  if (candidate.forced || /\b(?:forced|signs\s*(?:and|&|\+)\s*songs|signs[- ]only)\b/i.test(candidate.release_label ?? candidate.label)) return unsupportedSubtitleTiming;
  const audio = delivery?.audio_tracks?.filter(track => track.selected) ?? [];
  const selected = delivery?.selected_audio ?? audio[0];
  if (delivery?.kind !== "gateway" || delivery.format?.toLowerCase() !== "hls" || delivery.live ||
      (delivery.mode !== "remux" && delivery.mode !== "transcode") || (delivery.timeline_offset_seconds ?? 0) !== 0 ||
      audio.length !== 1 || !selected || selected.input_index !== audio[0].input_index || selected.output_audio_ordinal !== 0 ||
      (delivery.audio_mode !== "copy" && delivery.audio_mode !== "encode") ||
      (typeof delivery.duration === "number" && delivery.duration > 0 && delivery.duration < 62) ||
      ["fmp4", "mp4", "cmaf"].includes(delivery.container?.toLowerCase() ?? "")) return unsupportedAudioAnalysis;
  const actual = languageName(selected.language ?? audio[0].language);
  const declared = [candidate.dub_language];
  (candidate.release_label ?? candidate.label).replace(namedDub, (match, after, before) => {
    declared.push(after ?? before);
    return match;
  });
  return declared.some(value => {
    const dub = languageName(value);
    return dub && dub !== actual;
  }) ? unsupportedAudioAnalysis : undefined;
}

type Request = <T>(path: string, method?: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
type ObservationQueue = { tail: Promise<unknown> };
interface ProviderOptions {
  autoAvailable?: boolean;
  autoReason?: string;
  overlay?: boolean;
  observationQueue?: ObservationQueue;
  memory?: {
    get(hash: string): Promise<number | undefined>;
    set(hash: string, delay: number | undefined): Promise<void>;
  };
}

const providerTracks = new WeakMap<HTMLVideoElement, TextTrack>();
const recordIdentity = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[\u0000-\u0020\u007f]/.test(value);

export class ProviderSubtitles {
  private readonly abort = new AbortController();
  private readonly queue: ObservationQueue;
  private readonly usingOverlay: boolean;
  private track?: TextTrack;
  private cue?: TextTrackCue;
  private timing?: SubtitleTiming;
  private record?: SubtitleSyncRecord;
  private lastServerGeneration?: string;
  private hash = '';
  private timer?: ReturnType<typeof setTimeout>;
  private text = '';
  private retired = false;
  private visible = false;
  private generation = 0;
  private observationDeadline = 0;
  private initialDelay?: number;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly request: Request,
    private readonly path: string,
    readonly selected: ProviderSubtitle,
    private readonly onChange?: (state: SubtitleSyncUiState) => void,
    private readonly onCue?: (text: string) => unknown,
    private readonly options: ProviderOptions = {},
  ) {
    this.queue = options.observationQueue ?? { tail: Promise.resolve() };
    this.usingOverlay = options.overlay ?? (typeof video.addTextTrack !== 'function' || typeof VTTCue !== 'function');
  }

  get uiState(): SubtitleSyncUiState | undefined { return this.timing?.uiState; }
  get state() { return this.uiState?.label; }
  get ready() { return this.visible && !this.retired; }
  get manualSeconds() { return this.timing?.manualSeconds ?? 0; }
  get autoOffsetSeconds() { return this.timing?.snapshot.active.correction ? this.uiState?.effectiveDelaySeconds ?? null : null; }
  get intent(): ProviderSubtitleIntent | undefined {
    return this.ready ? { selected: { ...this.selected }, subtitleHash: this.hash, manual: this.timing?.manual === true,
      delaySeconds: this.manualSeconds } : undefined;
  }

  rememberTiming(clear = false) {
    const intent = this.intent, timing = this.timing;
    if (!intent || !timing) return;
    const snapshot = timing.snapshot;
    if (intent.manual || (clear && snapshot.rendererAcknowledged && !snapshot.applicationFailed)) {
      void this.options.memory?.set(intent.subtitleHash, intent.manual ? intent.delaySeconds : undefined);
    }
  }

  async prepare(retained?: ProviderSubtitleIntent) {
    const asset = await this.request<{ canonical_vtt: string; subtitle_hash: string }>(`${this.path}/subtitles`, 'POST',
      { subtitle_id: this.selected.id }, this.abort.signal);
    if (this.retired) throw new DOMException('Subtitle selection cancelled', 'AbortError');
    if (typeof asset.canonical_vtt !== 'string' || asset.canonical_vtt.length > 2 * 1024 * 1024 ||
        (asset.canonical_vtt.match(/-->/g)?.length ?? 0) > 4096 || !/^[a-f0-9]{64}$/.test(asset.subtitle_hash)) {
      throw new Error('Subtitle file exceeds browser limits.');
    }
    if (retained && asset.subtitle_hash !== retained.subtitleHash) throw new Error('Subtitle selection changed.');
    const canonical = parseWebVtt(asset.canonical_vtt).sort((a, b) => a.start - b.start);
    if (!canonical.length) throw new Error('This subtitle file has no usable cues.');
    if (this.usingOverlay ? !this.onCue : typeof VTTCue !== 'function' || typeof this.video.addTextTrack !== 'function') {
      throw new Error('Subtitles are not supported on this device.');
    }
    this.hash = asset.subtitle_hash;
    this.initialDelay = retained?.manual ? retained.delaySeconds : await this.options.memory?.get(this.hash);
    if (this.retired) throw new DOMException('Subtitle selection cancelled', 'AbortError');
    const dialogue = canonical.some(cue => cue.text.split(/\r?\n/).some(line => {
      const text = line.trim();
      return Boolean(text && !nonDialogue.test(text) && /[^\s\d.,!?♪♫♬-]/.test(text));
    }));
    this.timing = new SubtitleTiming(canonical, this.hash, this.options.autoAvailable !== false && dialogue,
      window => this.project(window.texts.join('\n').slice(0, 8192), Boolean(this.timing?.snapshot.pending)),
      state => { if (this.ready) this.onChange?.(state); }, !dialogue ? unsupportedSubtitleTiming : this.options.autoReason ?? unsupportedAudioAnalysis);
  }

  activate(titleSeconds: number) {
    if (this.retired || !this.timing) throw new Error('Subtitles are not ready.');
    if (!this.usingOverlay) {
      this.track = providerTracks.get(this.video);
      if (!this.track) {
        this.track = this.video.addTextTrack('subtitles', 'Provider subtitles', '');
        providerTracks.set(this.video, this.track);
      }
    }
    if (!this.timing.tick(titleSeconds)) throw new Error("Couldn't display this subtitle track.");
    if (this.initialDelay !== undefined) this.timing.setManual(this.initialDelay, true);
    this.visible = true;
    this.onChange?.(this.timing.uiState);
  }

  async attach(retained?: ProviderSubtitleIntent) {
    await this.prepare(retained);
    this.activate(Number.isFinite(this.video.currentTime) ? this.video.currentTime : 0);
  }

  tick(titleSeconds: number) { if (this.ready) this.timing?.tick(titleSeconds); }

  async act(action: SubtitleTimingAction, step = 0.1) {
    const timing = this.timing;
    if (!timing || !this.ready) return;
    switch (action) {
      case 'begin': timing.begin(); return;
      case 'end': timing.end(); return;
      case 'earlier': case 'later':
        timing.nudge(action === 'earlier' ? -step : step);
        if (timing.snapshot.automaticPaused) await this.freeze();
        return;
      case 'auto': await this.auto(); return;
      case 'reset': await this.reset(); return;
      case 'undo':
        timing.undo();
        await this.refreshObservation();
        return;
      case 'retry':
        if (timing.retry()) {
          if (timing.observing) await this.refreshObservation();
        } else await this.auto();
    }
  }

  async manual(seconds: number) {
    this.timing?.setManual(seconds);
    if (this.timing?.snapshot.automaticPaused) await this.freeze();
  }
  async auto() {
    if (!this.ready || !this.timing?.autoAvailable) return;
    this.timing.auto();
    await this.refreshObservation();
  }
  async reset() {
    if (!this.ready || !this.timing) return;
    this.timing.reset();
    await this.refreshObservation();
  }
  disableAuto() {
    this.timing?.disableAuto();
    void this.stopObservation();
  }
  discontinuity() {
    this.timing?.discontinue();
    void this.stopObservation();
  }

  private refreshObservation() {
    return this.timing?.observing && !this.timing.snapshot.applicationFailed ? this.startObservation() : this.stopObservation();
  }

  private project(text: string, confirm: boolean): boolean {
    if (this.usingOverlay) {
      if ((confirm || !this.visible || text !== this.text) && this.onCue?.(text) === false) return false;
    } else {
      const track = this.track;
      const seconds = this.video.currentTime;
      if (!track || !Number.isFinite(seconds)) return false;
      const old = this.cue;
      if (old && text === this.text && seconds >= old.startTime && seconds < old.endTime) {
        old.endTime = seconds + 1;
      } else {
        const cue = text ? new VTTCue(Math.max(0, seconds), seconds + 1, text) : undefined;
        if (cue) track.addCue(cue);
        try {
          if (old) track.removeCue(old);
          track.mode = 'showing';
        } catch (error) {
          if (cue) try { track.removeCue(cue); } catch { /* best effort */ }
          throw error;
        }
        this.cue = cue;
      }
    }
    this.text = text;
    return true;
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const queued = this.queue.tail.then(work);
    this.queue.tail = queued.catch(() => {});
    return queued;
  }
  private current(generation: number) { return !this.retired && generation === this.generation; }
  private startObservation() {
    const generation = ++this.generation;
    const observation = this.timing!.snapshot.observationGeneration;
    this.observationDeadline = performance.now() + 60_000;
    clearTimeout(this.timer);
    return this.enqueue(async () => {
      if (!this.current(generation)) return;
      try {
        const record = await this.request<SubtitleSyncRecord>(`${this.path}/subtitle-sync`, 'POST', { subtitle_id: this.selected.id });
        const duplicate = Boolean(record?.playback_generation && record.playback_generation === this.lastServerGeneration);
        if (recordIdentity(record?.playback_generation)) this.lastServerGeneration = record.playback_generation;
        if (!this.current(generation)) {
          await this.stopRecord(record);
          return;
        }
        if (duplicate || !this.adopt(record, observation, true)) {
          await this.stopRecord(record);
          this.timing?.unavailable();
          return;
        }
        if (record.state === 'observing') this.schedule(generation, observation);
      } catch {
        if (this.current(generation)) this.timing?.unavailable();
      }
    });
  }
  private schedule(generation: number, observation: number) {
    this.timer = setTimeout(() => {
      void this.enqueue(async () => {
        if (!this.current(generation)) return;
        try {
          if (performance.now() >= this.observationDeadline) {
            this.timing?.inconclusive();
            void this.stopObservation();
            return;
          }
          const record = await this.request<SubtitleSyncRecord>(`${this.path}/subtitle-sync`, 'GET');
          if (!this.current(generation)) return;
          if (this.adopt(record, observation, false) && record.state === 'observing') this.schedule(generation, observation);
          else if (this.timing?.observing) this.timing.unavailable();
        } catch {
          if (this.current(generation)) this.timing?.unavailable();
        }
      });
    }, 2000);
  }
  private adopt(record: SubtitleSyncRecord, observation: number, bind: boolean) {
    if (!record || record.subtitle_hash !== this.hash || record.manual || !recordIdentity(record.playback_generation) ||
        !recordIdentity(record.media_identity) || !recordIdentity(record.audio_identity) || record.version !== 1 ||
        record.algorithm_version !== 'activity-offset-affine-v1' ||
        (record.correction !== null && record.correction?.scale !== 1) || !Number.isSafeInteger(record.revision) || record.revision < 1) return false;
    if (this.record && (record.media_identity !== this.record.media_identity || record.audio_identity !== this.record.audio_identity)) return false;
    if (!bind && !this.matches(record)) return false;
    if (!bind && this.record?.revision === record.revision) return record.state === this.record.state;
    if (!this.timing?.observe(record, observation, bind)) return false;
    this.record = record;
    return true;
  }
  private matches(record: SubtitleSyncRecord) {
    const expected = this.record;
    return Boolean(expected && record?.playback_generation === expected.playback_generation && record.subtitle_hash === this.hash &&
      record.audio_identity === expected.audio_identity && record.media_identity === expected.media_identity && record.revision >= expected.revision);
  }
  private freeze() {
    if (!this.timer && this.record?.manual) return Promise.resolve();
    clearTimeout(this.timer);
    this.timer = undefined;
    const generation = ++this.generation;
    return this.enqueue(async () => {
      if (!this.current(generation) || !this.record || this.record.manual) return;
      try {
        let record = this.record;
        for (let attempt = 0; attempt < 2 && this.current(generation); attempt++) {
          try {
            const response = await this.request<SubtitleSyncRecord>(`${this.path}/subtitle-sync`, 'PUT', { revision: record.revision, manual: true });
            if (this.current(generation) && this.matches(response) && response.manual) this.record = response;
            return;
          } catch {
            if (!this.current(generation) || attempt) return;
            record = await this.request<SubtitleSyncRecord>(`${this.path}/subtitle-sync`, 'GET');
            if (!this.matches(record)) return;
          }
        }
      } catch { /* local manual intent already fences observations */ }
    });
  }
  private stopRecord(record: SubtitleSyncRecord | undefined) {
    return recordIdentity(record?.playback_generation)
      ? this.request(`${this.path}/subtitle-sync`, 'DELETE', { playback_generation: record!.playback_generation }).catch(() => {})
      : Promise.resolve();
  }
  private stopObservation() {
    ++this.generation;
    clearTimeout(this.timer);
    const record = this.record;
    return this.enqueue(async () => { await this.stopRecord(record); });
  }

  dispose(replaced = false) {
    if (this.retired) return;
    this.retired = true;
    this.abort.abort();
    void this.stopObservation();
    this.timing?.dispose();
    if (this.cue && this.track) try { this.track.removeCue(this.cue); } catch { /* already detached */ }
    if (this.visible && !replaced) {
      if (this.track) this.track.mode = 'disabled';
      if (this.usingOverlay) this.onCue?.('');
    }
  }
}
