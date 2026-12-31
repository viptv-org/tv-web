import type { WithSessionAuthority } from "./feature-ports";
import { TizenAvplayAdapter } from "../../../vendor/video/src/tizen-avplay";
import { PlayerOperationError, type Player, type PlayerFailure, type PlayerSnapshot } from "../../../vendor/video/src/types";
import { RemoteTvApi, RemoteError, segment, query, originFields, type AdmitOptions } from "./api";
import { ProviderSubtitles, providerAutoUnavailable, type ProviderSubtitle, type ProviderSubtitleIntent, type SubtitleSyncUiState } from "./player/provider-subtitles";
import type { SubtitleTimingAction } from "./player/subtitle-timing";
import { EmbeddedSubtitleTiming, controllableEmbeddedTrack } from "./player/embedded-subtitle-timing";
import { SubtitleDelayMemory } from "./player/subtitle-delay-memory";
import { DeferredPlayer } from "./deferred-player";
import { checkPlaylistRefusal, hiddenPlaylistStatus, isPlaylistRefusal, mediaCancelled, VIDEO_PLAYBACK_FAILED } from "./hls-refusal";
import { playbackFailureMessage } from "./refusals";
import { inScope } from "./operation-scope";
import { renewWithinLease } from "./lease-renewal";
import { streamFingerprint } from "./source-health";
import { ensureTizenSurface } from "../platform/tizen-host";
import type { PlaybackClientCapabilities } from "../platform/playback-capabilities";
import { bindVideoAspect, type VideoAspectController, type VideoAspectMode } from "./player/video-aspect";
import { mediaLanguage } from "../../../vendor/video/src/primitives";
import { runtimeObserver } from "../platform/runtime-observation";
import type { RokuDecoderFacts, RokuOpenPlayerRequest } from "../platform/roku-open-request";
import { rememberedAudioTrackId } from "./player/remembered-audio";
import { pictureExpected, soundOnlyClockAdvanced, soundOnlyDelivery } from "./sound-only";
import {
  expectedTitleFor,
  growingDelivery,
  isHlsDelivery,
  isLiveDelivery,
  knownDeliveryDurationMilliseconds,
  possibleStandIn,
  standInClip,
  type ExpectedTitle,
  type StandInRefusal,
} from "./stand-in-clip";
import type {
  Card,
  Delivery,
  Lease,
  ServerTrack,
  Source,
  PlaybackActions,
  SourceReplacement,
} from "./types";

export class StandInClipError extends Error {
  constructor(readonly refusal: StandInRefusal) {
    super("This source isn't ready yet.");
    this.name = "StandInClipError";
  }
}

export function formatDeliveryBadge(delivery?: Delivery): string {
  if (!delivery) return "";
  if (delivery.kind === "direct") return "Direct Play";
  if (delivery.kind === "gateway") {
    if (delivery.mode === "direct") return "Proxying";
    if (soundOnlyDelivery(delivery)) {
      return delivery.audio_mode === "encode" ? "Transmuxing · Audio" : "Transmuxing";
    }
    if (delivery.video_mode === "copy" && delivery.audio_mode === "encode") return "Transmuxing · Audio";
    if (delivery.mode === "remux" || delivery.video_mode === "copy") return "Transmuxing";
    if (delivery.mode === "transcode" || delivery.video_mode === "encode") return "Transcoding";
    return "Gateway";
  }
  return "";
}
export const SOUND_RECOVERY_APPLIED = "Switched to compatible audio";
export const SOUND_RECOVERY_FAILED = "Couldn't restore sound. Try again or choose a source.";
export class SoundRecoveryError extends Error {
  constructor() {
    super(SOUND_RECOVERY_FAILED);
    this.name = "SoundRecoveryError";
  }
}
export class VideoRecoveryError extends Error {
  readonly code: string;
  constructor(conversion: PlaybackConversion, error?: unknown) {
    const code = error instanceof RemoteError && playbackFailureMessage(error.code)
      ? error.code : conversion === "video" ? "compatible_delivery_required" : "playback_failed";
    super(playbackFailureMessage(code) ?? VIDEO_PLAYBACK_FAILED);
    this.code = code;
    this.name = "VideoRecoveryError";
  }
}
export type SoundRecoveryState = "idle" | "fixing" | "applied" | "failed" | "diagnosed";

type PlaybackSelection = { audio_track?: number; subtitle_track?: number; subtitles_off?: boolean };
type PlaybackConversion = AdmitOptions["conversion"];
type NativeTrackIntent = Pick<RokuOpenPlayerRequest, "audioTrackId" | "textTrackId" | "preferredAudioLanguage" | "preferredSubtitleLanguage">;
type PlaybackStartOptions = {
  position?: number;
  selection?: PlaybackSelection;
  replacement?: SourceReplacement;
  direct?: boolean;
  paused?: boolean;
  retireForSeek?: boolean;
  safeBaseline?: boolean;
  forceGateway?: boolean;
  isFallback?: boolean;
  conversion?: PlaybackConversion;
  preservedProvider?: ProviderSubtitleIntent;
  preserveIntent?: boolean;
  episodeSignal?: AbortSignal;
  retainLeaseId?: string;
  restoreLease?: { lease: Lease; position: number; sequence: number };
  restoredNative?: NativeTrackIntent;
  sound?: { nativeTracks: NativeTrackIntent; enforceConversion: boolean };
};
type SoundConversion = "audio" | "audio_video";
type SoundRecoveryOrigin = {
  card: Card;
  source: Source;
  position: number;
  selection: PlaybackSelection;
  nativeTracks: NativeTrackIntent;
  conversion: PlaybackConversion;
  provider?: ProviderSubtitleIntent;
  leaseId?: string;
  live?: boolean;
  videoOnly: boolean;
  playable: boolean;
  picture: boolean;
};
type SoundRecoveryRun = {
  origin: SoundRecoveryOrigin;
  control: AbortController;
  progress: () => void;
};

function canEscalateSoundRecovery(error: unknown): boolean {
  if (error instanceof PlayerOperationError) {
    return error.code === "unsupported-format" &&
      (error.reason === "audio-codec" || error.reason === "video-codec" || error.reason === "container");
  }
  return error instanceof RemoteError && (error.status === 406 || error.status === 422) &&
    ["delivery_unsupported", "unsupported_format", "unsupported-format", "unsupported_conversion",
      "compatible_delivery_required", "not_acceptable"].includes(error.code);
}

const noActions: PlaybackActions = {
  pause: false,
  seek: false,
  restart: false,
  change_source: false,
  episodes: false,
  next_episode: false,
  tracks: false,
  subtitle_style: false,
  report_progress: false,
};

type VideoEvidence = "compositor" | "playback-quality" | "decoded-counter" | "adapter-first-frame" | "native-progress" | "sound-only";

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function observedVideoEvidence(
  snapshot: PlayerSnapshot,
  platform: string,
  startPosition: number,
  delivery?: Delivery,
): VideoEvidence | undefined {
  if (soundOnlyClockAdvanced(delivery, snapshot.time.positionSeconds, startPosition)) return "sound-only";
  const facts = snapshot.diagnostics;
  if (Number.isFinite(facts?.presentedFrames) && (facts?.presentedFrames ?? 0) > 0) return "compositor";
  const total = facts?.videoFrames, dropped = facts?.droppedFrames;
  if (typeof total === "number" && Number.isFinite(total) && total >= 0 &&
      typeof dropped === "number" && Number.isFinite(dropped) && dropped >= 0 && dropped <= total)
    return total > dropped ? "playback-quality" : undefined;
  if (Number.isFinite(facts?.decodedFrames) && (facts?.decodedFrames ?? 0) > 0) return "decoded-counter";
  if (typeof facts?.firstFrameMs === "number" && Number.isFinite(facts.firstFrameMs) && facts.firstFrameMs >= 0) return "adapter-first-frame";
  if (platform === "tizen" && snapshot.time.positionSeconds > startPosition) return "native-progress";
}

/** Decoder effects and lease lifetimes only. The server selects every source,
 * episode, resume position and output; this class never chooses a fallback. */
export class RemotePlayback {
  readonly player: Player;
  readonly supportsVideoAspect: boolean;
  /** The engine holder, when the platform needs one fetched. */
  private readonly prewarmable?: { prewarm: () => void };
  private readonly videoAspect: VideoAspectController;
  private providerCaption?: ProviderSubtitles;
  private embeddedCaption?: EmbeddedSubtitleTiming;
  private embeddedDelays = new WeakMap<TextTrack, number>();
  private pendingProviderCaption?: ProviderSubtitles;
  private readonly subtitleObservationQueue = { tail: Promise.resolve() as Promise<unknown> };
  private readonly subtitleTimingMemory = new SubtitleDelayMemory();
  private providerOperation = 0;
  private providerIntentGeneration = 0;
  private embeddedCaptionSuppressed = false;
  private lease?: Lease;
  private card?: Card;
  private source?: Source;
  private directMode = false;
  private forceGatewayMode = false;
  private conversionMode?: PlaybackConversion;
  private seekView?: { time: PlayerSnapshot["time"]; actions: PlaybackActions; lease: Lease; opened: boolean };
  private sourceRetry?: { card: Card; request: SourceReplacement };
  private heartbeat?: ReturnType<typeof setTimeout>;
  private expiry?: ReturnType<typeof setTimeout>;
  private leaseDeadline = 0;
  private leaseScopeEpoch?: number;
  private renewal?: { id: string; generation: number; controller: AbortController; promise: Promise<boolean> };
  private foregroundFlight?: Promise<void>;
  private operation?: AbortController;
  private admitting = false;
  private episodeSwitch?: { lease: Lease; snapshot: PlayerSnapshot; error?: Error; sequence?: number; parked: boolean; retired: boolean };
  private generation = 0;
  private intentGeneration=0;
  private externalIntent = 0;
  private sequence = 0;
  private events: Promise<unknown> = Promise.resolve();
  private pendingEvents = 0;
  private started = false;
  private firstVideo = false;
  private firstFrameAcknowledged = false;
  private presentedNotified = false;
  private videoEvidence?: VideoEvidence;
  private wantedPlaying = true;
  private pending?: { intent: number; playing: boolean; committed: boolean };
  private transitionHeld = false;
  private transitionMuted = false;
  private mutedBeforeTransition = false;
  private awaitingFirstFrame = false;
  private frameTimer?: ReturnType<typeof setTimeout>;
  private frameStallTimer?: ReturnType<typeof setTimeout>;
  private bufferingStallTimer?: ReturnType<typeof setTimeout>;
  private failing = false;
  private readmitUsed = false;
  private pendingStandIn?: StandInRefusal;
  private fallbackStage?: "gateway" | "baseline";
  private fallbackRetry?: {
    card: Card;
    source: Source;
    resume: boolean;
    selection: { audio_track?: number; subtitle_track?: number; subtitles_off?: boolean };
  };
  private suspended?: {
    card: Card;
    source: Source;
    position: number;
    selection: { audio_track?: number; subtitle_track?: number; subtitles_off?: boolean };
    directMode: boolean;
    forceGatewayMode: boolean;
    conversionMode?: PlaybackConversion;
    providerIntent?: ProviderSubtitleIntent;
  };
  private fallbackInProgress = false;
  private openingActive = false;
  private openingError?: Error;
  private openingFailure?: PlayerSnapshot["error"];
  private checkingPlaylist?: AbortController;
  private lastProgress = 0;
  private startPosition = 0;
  private activity = 0;
  private lastState: PlayerSnapshot["state"] = "idle";
  private unsubscribe: () => void;
  private selection: PlaybackSelection = {};
  private nativeTrackIntent: NativeTrackIntent = {};
  private soundOrigin?: SoundRecoveryOrigin;
  private soundRun?: SoundRecoveryRun;
  private soundOutcome: SoundRecoveryState = "idle";
  private soundAttempted = false;
  private soundPendingConfirmation?: { leaseId: string; next?: SoundConversion; origin: SoundRecoveryOrigin };
  private soundProgress?: { leaseId: string; bufferedEnd: number; picture: boolean };

  constructor(
    private api: RemoteTvApi,
    private readonly platform: string,
    private readonly video: HTMLVideoElement,
    private publish: (snapshot: PlayerSnapshot) => void,
    private failure: (error: Error, position?: number) => void,
    private presented?: (leaseId: string, card: Card, source: Source) => void,
    private onSubtitleSync?: (state: SubtitleSyncUiState | undefined) => void,
    onAspectModeChange?: (mode: VideoAspectMode) => void,
    private onSubtitleCue?: (text: string) => unknown,
    private expectedTitle: (card: Card, source: Source, positionMillis: number) => ExpectedTitle =
      (card, source, positionMillis) => expectedTitleFor(card, undefined, source, positionMillis),
    private readonly withSessionAuthority?: WithSessionAuthority,
  ) {
    // AVPlay is a small SDK shim the platform needs from the first session, so
    // it stays in the boot graph. The HTML/HLS engine drags in hls.js (1450 KiB
    // of source, most of the TV entry's largest chunk) and is only reachable
    // from a session, so `playback.ts` fetches it through `import()` in
    // `hls-engine.ts` instead of importing it here.
    const nativePlayer = (globalThis as any).__viptvCreatePlayer;
    const isRokuUi = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
    const isTizenAvplay = typeof nativePlayer !== "function" && platform === "tizen" && Boolean((window as any).webapis?.avplay);
    this.supportsVideoAspect = !isRokuUi && !isTizenAvplay;
    this.videoAspect = bindVideoAspect(this.video, { onChange: onAspectModeChange });
    if (typeof nativePlayer === "function") {
      this.player = nativePlayer();
    } else if (isTizenAvplay) {
      ensureTizenSurface();
      this.player = new TizenAvplayAdapter();
    } else {
      const deferred = new DeferredPlayer(async () =>
        (await import("./hls-engine")).createHtmlHlsPlayer(video),
      );
      this.player = deferred;
      this.prewarmable = deferred;
    }
    this.unsubscribe = this.player.subscribe((snapshot) => {
      if (this.pendingStandIn) return;
      if (this.refuseStandIn(snapshot)) return;
      const previous = this.lastState;
      this.lastState = snapshot.state;
      this.present(snapshot);
      const lease = this.lease;
      if (lease && this.soundRun && lease.id !== this.soundRun.origin.leaseId) {
        this.observeSoundProgress(lease, snapshot);
      }
      if (lease && this.nativeTrackSource()) {
        const decoder = this.rokuDecoderFacts;
        if (snapshot.diagnostics?.firstFrameMs !== undefined ||
            (decoder.presentationSampling === false && decoder.decoderStarted === true)) this.acknowledgeFirstFrame(lease);
        this.confirmReopenedAudio(lease);
      }
      if (lease && this.episodeSwitch?.parked && lease.id !== this.episodeSwitch.lease.id && snapshot.state === "paused") {
        const evidence = observedVideoEvidence(snapshot, this.player.capabilities.platform, this.startPosition, lease.delivery);
        if (evidence) {
          this.firstVideo = true;
          this.videoEvidence = evidence;
          this.acknowledgeFirstFrame(lease);
        }
      }
      if (snapshot.state === "playing" && lease) {
        const evidence = observedVideoEvidence(snapshot, this.player.capabilities.platform, this.startPosition, lease.delivery);
        const videoObserved = evidence !== undefined;
        const playbackObserved = videoObserved ||
          snapshot.diagnostics?.firstFrameMs !== undefined ||
          (snapshot.diagnostics?.decodedFrames ?? 0) > 0 ||
          Math.max(0, (snapshot.diagnostics?.videoFrames ?? 0) - (snapshot.diagnostics?.droppedFrames ?? 0)) > 0 ||
          snapshot.diagnostics?.presentationEvidence === "media-progress" ||
          (snapshot.diagnostics?.presentedFrames === undefined &&
            snapshot.diagnostics?.decodedFrames === undefined &&
            snapshot.diagnostics?.videoFrames === undefined &&
            this.player.capabilities.platform !== "tizen" &&
            video.readyState >= 2 && video.videoWidth > 0 &&
            snapshot.time.positionSeconds > this.startPosition);
        if (!this.firstVideo && videoObserved) {
          this.firstVideo = true;
          this.videoEvidence = evidence;
          if (!this.presentedNotified && this.card && this.source) {
            this.presentedNotified = true;
            try { this.presented?.(lease.id, this.card, this.source); } catch { /* persistence never interrupts video */ }
          }
          // Consumers read `hasPresentedFrame` from the snapshot they receive,
          // so this update must follow the flag rather than precede it.
          this.present(snapshot);
        }
        if (!this.presentedNotified && playbackObserved && this.card && this.source) {
          this.presentedNotified = true;
          try { this.presented?.(lease.id, this.card, this.source); } catch { /* persistence never interrupts video */ }
        }
        if (!this.started && playbackObserved) {
          this.started = true;
          this.sourceRetry = undefined;
          this.lastProgress = Date.now();
          if (!this.nativeTrackSource() || soundOnlyDelivery(lease.delivery)) this.acknowledgeFirstFrame(lease);
          this.event("start");
        } else if (this.started && previous !== "playing") {
          this.lastProgress = Date.now();
          this.event("start");
        } else if (this.started && Date.now() - this.lastProgress > 15000) {
          this.lastProgress = Date.now();
          // Do not accumulate periodic observations behind a stalled request.
          if (!this.pendingEvents) this.event("start");
        }
      }
      if (snapshot.state === "paused" && previous !== "paused")
        this.event("pause");
      if (snapshot.state === "ended" && previous !== "ended") {
        this.retireHeartbeat();
        this.event("stop", true);
      }
      if (snapshot.error && lease) this.decoderFailed(snapshot.error);
      else this.updateStallWatchdogs(snapshot);
    });
    this.video.addEventListener("loadeddata", this.videoHint);
    this.video.addEventListener("canplay", this.videoHint);
    this.video.addEventListener("timeupdate", this.videoHint);
    this.video.addEventListener("playing", this.videoPlaying);
    this.video.addEventListener("resize", this.videoHint);
    document.addEventListener("visibilitychange", this.foreground);
    window.addEventListener("keydown", this.interaction, true);
    window.addEventListener("pointerdown", this.interaction, true);
  }
  private acknowledgeFirstFrame(lease: Lease): void {
    if (this.firstFrameAcknowledged) return;
    this.firstFrameAcknowledged = true;
    void this.api.call(`/api/playback/${segment(lease.id)}/first-frame`, "POST", {}).catch(error => {
      if (this.lease?.id === lease.id && this.player.snapshot.state !== "ended") this.fail(error);
    });
  }

  private mediaDurationMilliseconds(): number | null {
    if (this.platform === "tizen" && typeof (globalThis as any).__viptvCreatePlayer !== "function") return null;
    if (typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined") return null;
    const seconds = this.video?.duration;
    return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
      ? Math.round(seconds * 1000)
      : null;
  }
  private refuseStandIn(snapshot: PlayerSnapshot): boolean {
    if (this.pendingStandIn || !this.lease || !this.card || !this.source) return false;
    const delivery = this.lease.delivery;
    if (isLiveDelivery(delivery, this.card, this.source) || growingDelivery(delivery)) return false;
    let length = knownDeliveryDurationMilliseconds(delivery);
    if (length === null) {
      const reported = snapshot.time.durationSeconds;
      length = typeof reported === "number" && Number.isFinite(reported) && reported > 0
        ? Math.round(reported * 1000)
        : this.mediaDurationMilliseconds();
    }
    if (length === null || !possibleStandIn(length)) return false;
    const positionMillis = Math.max(0, Math.round(this.startPosition * 1000));
    if (!standInClip(length, this.expectedTitle(this.card, this.source, positionMillis))) return false;
    const refusal: StandInRefusal = { card: this.card, source: this.source, positionMillis };
    this.pendingStandIn = refusal;
    if (this.openingActive) return true;
    this.stopForStandIn(refusal);
    return true;
  }
  private takePendingStandIn(): StandInRefusal | undefined {
    const value = this.pendingStandIn;
    this.pendingStandIn = undefined;
    return value;
  }
  private stopForStandIn(refusal: StandInRefusal): void {
    this.intentGeneration++;
    this.seekView = undefined;
    this.started = false;
    this.firstVideo = false;
    this.presentedNotified = false;
    this.failing = false;
    this.retireHeartbeat();
    const lease = this.lease;
    this.lease = undefined;
    this.leaseScopeEpoch = undefined;
    this.card = undefined;
    this.source = undefined;
    this.selection = {};
    this.hideUntilFrame();
    try { this.video.pause(); } catch { /* native surfaces own the media element */ }
    void this.player.stop().catch(() => {});
    if (lease) void this.api.release(`/api/playback/${segment(lease.id)}`).catch(() => {});
    this.failure(new StandInClipError(refusal), refusal.positionMillis);
  }
  private present(snapshot: PlayerSnapshot) {
    if (snapshot.error && (this.encodedVideo() || this.copiedHtmlPlaylist())) {
      const { code, reason } = snapshot.error;
      snapshot = { ...snapshot, error: { code, reason, message: VIDEO_PLAYBACK_FAILED } };
    }
    this.providerCaption?.tick(snapshot.time.positionSeconds);
    if (!this.providerCaption) this.updateEmbeddedTiming();
    const transfer = this.episodeSwitch;
    if (transfer?.parked && this.lease?.id !== transfer.lease.id) {
      this.publish(transfer.snapshot);
      return;
    }
    let held = this.seekView;
    if (held && held.opened &&
        ["ready", "playing", "paused"].includes(snapshot.state) &&
        Math.abs(snapshot.time.positionSeconds - held.time.positionSeconds) < 2 &&
        (snapshot.time.durationSeconds !== null || held.time.durationSeconds === null)) {
      this.seekView = undefined;
      held = undefined;
    }
    this.publish(held && (!snapshot.error || !this.lease)
      ? { ...snapshot, error: null, state: snapshot.state === "paused" ? "paused" : "buffering", time: held.time }
      : snapshot);
  }
  private interaction = () => {
    this.activity++;
  };
  /** Hold the decoder picture black until the incoming stream has a real frame.
   * Before metadata a `<video>` reports an intrinsic 300x150, so revealing it
   * early draws a full-width, short picture that snaps to the stream's aspect
   * ratio once the first frame decodes. */
  private hideUntilFrame() {
    this.awaitingFirstFrame = true;
    clearTimeout(this.frameTimer);
    this.frameTimer = undefined;
    this.videoAspect.reset(false);
    this.video.style.visibility = "hidden";
    this.video.style.opacity = "0";
  }
  private revealVideo = () => {
    clearTimeout(this.frameTimer);
    this.frameTimer = undefined;
    this.awaitingFirstFrame = false;
    this.videoAspect.sync();
    this.video.style.visibility = "visible";
    this.video.style.opacity = "1";
  };
  private presentedPicture() {
    const video = this.video;
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return false;
    return this.player.snapshot.state === "playing" || (!video.paused && !video.ended && video.currentTime > 0);
  }
  private videoHint = () => {
    if (this.awaitingFirstFrame && this.presentedPicture()) this.revealVideo();
  };
  private videoPlaying = () => {
    if (!this.awaitingFirstFrame) return;
    this.videoHint();
    if (!this.awaitingFirstFrame) return;
    // A presented frame callback is the strictest evidence of a picture. The
    // timer covers audio-only streams and engines that never call back.
    if (typeof this.video.requestVideoFrameCallback === "function") {
      try {
        this.video.requestVideoFrameCallback(() => {
          if (this.awaitingFirstFrame && this.presentedPicture()) this.revealVideo();
        });
      } catch { /* an unsupported callback must not block the fallback */ }
    }
    const fallbackDelayMs = this.video.readyState >= 2 && this.video.videoWidth > 0 ? 200 : 1500;
    clearTimeout(this.frameTimer);
    this.frameTimer = setTimeout(() => {
      if (!this.awaitingFirstFrame) return;
      if (this.video.readyState >= 2 && !this.video.paused && !this.video.ended) this.revealVideo();
    }, fallbackDelayMs);
  };
  async setPlaying(playing: boolean): Promise<void> {
    const pending = this.pending;
    if (pending) {
      pending.playing = playing;
      if (pending.committed) this.wantedPlaying = playing;
    } else {
      this.wantedPlaying = playing;
    }
    if (!this.lease || this.fallbackInProgress || this.soundRun && !this.openingActive) return;
    if (playing) {
      if (this.transitionHeld || (pending && !pending.committed)) return;
      try {
        await this.player.play();
        if (this.lease) this.confirmReopenedAudio(this.lease);
      } catch (error) {
        if (!(error instanceof PlayerOperationError) || error.reason !== "audio-codec" || !this.nativeTrackSource()) throw error;
        await this.recoverDiagnosedAudio();
      }
    } else {
      await this.player.pause();
    }
  }
  private discardPending(intent: number): void {
    if (this.pending?.intent !== intent) return;
    this.pending = undefined;
  }
  private async applyPlaybackIntent(current: () => boolean): Promise<void> {
    for (;;) {
      if (!current()) return;
      const playing = this.wantedPlaying;
      try {
        if (playing) await this.player.play();
        else await this.player.pause();
      } catch (error) {
        if (!current() || playing === this.wantedPlaying || !isAbortError(error)) throw error;
      }
      if (!current() || playing === this.wantedPlaying) return;
    }
  }
  /** Silence the outgoing stream the moment the viewer commits to a transition.
   * The lease stays alive so a cancelled admission can restore its picture. */
  pauseForTransition(): void {
    if (!this.lease) return;
    this.transitionHeld = true;
    if (!this.video.paused) {
      try { this.video.pause(); } catch { /* native surfaces own the media element */ }
    }
    void this.player.pause().catch(() => {});
  }
  async resumeFromCancelledTransition(): Promise<void> {
    this.transitionHeld = false;
    if (!this.wantedPlaying || !this.lease || this.player.snapshot.state === "ended") return;
    try { await this.player.play(); } catch { /* the retained lease may have ended */ }
  }
  // The decoder clock is 0 until it is positioned; a real 0 after playback started must stay 0.
  private playbackPosition(): number {
    const raw = this.seekView?.time.positionSeconds
      ?? (this.started ? this.player.snapshot.time.positionSeconds : this.startPosition);
    return Math.max(0, Number.isFinite(raw) ? raw : this.startPosition);
  }
  get hasSuspended(): boolean {
    return this.suspended !== undefined;
  }
  async suspend(): Promise<void> {
    if (this.suspended || !this.lease || !this.card || !this.source) return;
    const live = this.lease.delivery?.live === true;
    const capture = {
      card: this.card,
      source: this.source,
      position: live ? 0 : this.playbackPosition(),
      selection: { ...this.selection },
      directMode: this.directMode,
      forceGatewayMode: this.forceGatewayMode,
      conversionMode: this.conversionMode,
      providerIntent: this.providerIntent(),
    };
    this.suspended = capture;
    try {
      await this.stopPlayback(false);
    } catch (error) {
      if (this.suspended === capture) this.suspended = undefined;
      throw error;
    }
  }
  async restoreSuspended(): Promise<boolean> {
    const suspended = this.suspended;
    if (!suspended) return false;
    this.suspended = undefined;
    this.readmitUsed = false;
    await this.startInternal(suspended.card, suspended.source, false, {
      position: suspended.position, selection: suspended.selection,
      direct: suspended.directMode, paused: true, forceGateway: suspended.forceGatewayMode,
      conversion: suspended.conversionMode, preservedProvider: suspended.providerIntent,
    });
    return true;
  }
  /** Mute the decoder while an opaque preparation screen covers it. */
  setTransitionMute(active: boolean): void {
    if (active === this.transitionMuted) return;
    this.transitionMuted = active;
    try {
      if (active) { this.mutedBeforeTransition = this.video.muted; this.video.muted = true; }
      else this.video.muted = this.mutedBeforeTransition;
    } catch { /* native surfaces own the media element */ }
  }
  get aspectMode(): VideoAspectMode {
    return this.videoAspect.mode();
  }
  setAspectMode(mode: VideoAspectMode): void {
    this.videoAspect.setMode(mode);
    void this.player.setPictureMode?.(mode)?.catch(() => {});
  }
  toggleAspectMode(): VideoAspectMode {
    const next = this.videoAspect.toggle();
    void this.player.setPictureMode?.(next)?.catch(() => {});
    return next;
  }
  get subtitleAppearance() {
    return (this.lease ?? this.seekView?.lease)?.delivery?.subtitle_appearance;
  }
  get leaseId() {
    return this.lease?.id;
  }
  get deliveryBadge(): string {
    return formatDeliveryBadge((this.lease ?? this.seekView?.lease)?.delivery);
  }
  get isRetrying(): boolean {
    return this.fallbackInProgress || !!this.checkingPlaylist || !!this.soundRun;
  }
  get hasPresentedFrame() {
    if (this.soundRun?.origin.picture) return true;
    return this.firstVideo && !!this.lease && !this.fallbackInProgress;
  }
  get soundOnly(): boolean {
    return soundOnlyDelivery(this.lease?.delivery);
  }
  get firstVideoEvidence() { return this.lease ? this.videoEvidence : undefined; }
  get playingIntent() { return this.wantedPlaying; }

  async startEpisode(card: Card, source: Source, options: {
    position?: number; resume: boolean; direct: boolean; forceGateway: boolean; signal: AbortSignal;
  }) {
    const { signal } = options;
    const lease = this.lease, outgoingCard = this.card, outgoingSource = this.source;
    if (!lease || !outgoingCard || !outgoingSource || this.episodeSwitch || signal.aborted) {
      throw new DOMException("Episode change cancelled", "AbortError");
    }
    const scope = this.api.scopeEpoch;
    const transfer: NonNullable<RemotePlayback["episodeSwitch"]> = {
      lease, snapshot: this.player.snapshot, parked: false, retired: false,
    };
    const previous = {
      position: this.playbackPosition(), selection: { ...this.selection }, provider: this.providerIntent(),
      direct: this.directMode, forceGateway: this.forceGatewayMode, conversion: this.conversionMode,
      native: { ...this.nativeTrackIntent }, playing: this.wantedPlaying,
    };
    this.episodeSwitch = transfer;
    const expectedIntent = this.externalIntent + 1;
    const owns = () => this.episodeSwitch === transfer && !transfer.retired && this.api.scopeEpoch === scope && this.externalIntent === expectedIntent;
    const cancel = () => { if (owns()) this.operation?.abort(); };
    signal.addEventListener("abort", cancel, { once: true });
    let completed = false;
    try {
      await this.startInternal(card, source, options.resume, {
        position: options.position, direct: options.direct, forceGateway: options.forceGateway,
        episodeSignal: signal, retainLeaseId: lease.id, paused: !previous.playing,
      });
      if (!owns() || signal.aborted) throw new DOMException("Episode change cancelled", "AbortError");
      if (!this.lease || !this.firstFrameAcknowledged || transfer.error) throw transfer.error ?? new Error("The episode did not start playback.");
      completed = true;
      this.episodeSwitch = undefined;
      this.present({ ...this.player.snapshot });
      if (this.started) this.event(this.wantedPlaying ? "start" : "pause");
    } catch (error) {
      if (owns() && transfer.parked) {
        try {
          if (this.lease?.id !== lease.id && this.lease) await this.stopCurrent(true, true);
          if (owns()) {
            const restoredPosition = Math.max(previous.position, transfer.snapshot.time.positionSeconds);
            const sequence = transfer.sequence ?? 0;
            const remaining = (lease.expires_at ?? 0) * 1000 - this.api.serverNow;
            await this.startInternal(outgoingCard, outgoingSource, false, {
              position: restoredPosition, selection: previous.selection, direct: previous.direct, forceGateway: previous.forceGateway,
              conversion: previous.conversion, preservedProvider: previous.provider, paused: !previous.playing, isFallback: true,
              restoreLease: remaining > 2_000 ? { lease, position: restoredPosition, sequence } : undefined,
              restoredNative: previous.native,
            });
          }
        } catch (failure) {
          if (owns()) this.failure(failure instanceof Error ? failure : new Error(String(failure)), previous.position);
        }
      }
      throw error;
    } finally {
      signal.removeEventListener("abort", cancel);
      if (this.episodeSwitch === transfer) {
        this.episodeSwitch = undefined;
        if (this.lease) this.present({ ...this.player.snapshot });
      }
      if (transfer.parked && (completed || this.lease?.id !== lease.id) && !transfer.retired) {
        void this.api.release(`/api/playback/${segment(lease.id)}`).catch(() => {});
      }
    }
  }
  get hasPlaybackProgress() { return this.started && !!this.lease; }
  /**
   * Fetch the playback engine before a session needs it.
   *
   * The engine chunk is the biggest part of the path between pressing Play and
   * the first frame. Warming it takes that wait out of the play path; it
   * changes nothing about what plays.
   */
  prewarm(): void {
    this.prewarmable?.prewarm();
  }
  get actions(): PlaybackActions {
    return this.lease?.actions ?? this.seekView?.actions ?? noActions;
  }
  private replacementObservation() {
    if (!this.lease || !this.card || !this.actions.change_source)
      return undefined;
    return {
      card: this.card,
      request: {
        playback_id: this.lease.id,
        observed_position: this.playbackPosition(),
      },
    };
  }
  get canReplaceSource() {
    return !!(this.sourceRetry ?? this.replacementObservation());
  }
  async replaceSource(source: Source, forceGateway = false, direct = false) {
    const context = this.sourceRetry ?? this.replacementObservation();
    if (!context)
      throw new Error("Source changes are unavailable for this playback.");
    await this.replaceWith(source, context, {}, forceGateway, direct);
  }
  private async replaceWith(
    source: Source,
    context: { card: Card; request: SourceReplacement },
    selection: typeof this.selection = {},
    forceGateway = false,
    direct = false,
  ) {
    this.sourceRetry = context;
    try {
      await this.start(
        context.card,
        source,
        false,
        undefined,
        selection,
        context.request,
        direct,
        false,
        false,
        false,
        forceGateway,
        true,
      );
      if (this.sourceRetry === context) this.sourceRetry = undefined;
    } catch (error) {
      if (
        this.sourceRetry === context &&
        (this.lease?.id !== context.request.playback_id ||
          (error instanceof RemoteError && [
            "playback_replacement_invalid", "playback_not_found",
            "playback_expired", "authorization_expired",
          ].includes(error.code)))
      )
        this.sourceRetry = undefined;
      throw error;
    }
  }
  get providerSubtitleSupport() {
    const canRender = this.nativeTrackSource() ? Boolean(this.onSubtitleCue) :
      typeof this.video.addTextTrack === "function" && typeof VTTCue === "function" &&
        this.player.capabilities.platform !== "tizen" && !(globalThis as any).__viptvCreatePlayer;
    return this.lease?.delivery?.provider_subtitles_version === 1 && !!this.lease?.delivery?.external_subtitles_supported && canRender;
  }
  get providerSubtitleSelected() { return this.providerCaption?.ready ? this.providerCaption.selected.id : undefined; }
  get providerSubtitleTiming() { return this.providerCaption?.state; }
  get providerSubtitleDelay() { return this.providerCaption?.manualSeconds ?? 0; }
  get providerSubtitleAutoOffset() { return this.providerCaption?.autoOffsetSeconds ?? null; }
  get subtitleTiming() { return this.providerCaption?.uiState ?? this.embeddedCaption?.uiState; }
  get providerSubtitle() { return this.providerCaption?.selected; }
  private subtitleRequest<T>(epoch: number | undefined, ...request: [path: string, method?: string, body?: unknown, signal?: AbortSignal]) {
    const work = () => this.api.call<T>(...request);
    if (this.api.scopeEpoch !== epoch) return Promise.reject(new DOMException("Session changed", "AbortError"));
    return this.withSessionAuthority ? this.withSessionAuthority(work) : work();
  }
  async providerSubtitles(): Promise<ProviderSubtitle[]> {
    const lease = this.lease, card = this.card;
    if (!lease || !card || !this.providerSubtitleSupport) return [];
    const result = await this.subtitleRequest<{ candidates: ProviderSubtitle[]; providers?: { state?: string }[] }>(
      this.leaseScopeEpoch, `/api/subtitles/${segment(card.identity.kind)}/${segment(card.identity.id)}?${query(originFields(card))}`);
    if (this.lease?.id !== lease.id) return [];
    if (!result.candidates.length && result.providers?.some(provider => provider.state === "failed")) {
      throw new Error("Couldn't find subtitles. Try again.");
    }
    return result.candidates.slice(0, 80);
  }
  async selectProviderSubtitle(candidate: ProviderSubtitle | null): Promise<void> {
    if (candidate && candidate.id === this.providerSubtitleSelected) return;
    const intent = ++this.providerIntentGeneration;
    await this.applyProviderSubtitle(candidate, intent);
  }
  private async applyProviderSubtitle(candidate: ProviderSubtitle | null, intent: number, retained?: ProviderSubtitleIntent): Promise<void> {
    if (intent !== this.providerIntentGeneration) return;
    const token = ++this.providerOperation, lease = this.lease, scope = this.providerContext();
    const epoch = this.leaseScopeEpoch;
    this.pendingProviderCaption?.dispose();
    this.pendingProviderCaption = undefined;
    const previous = this.providerCaption;
    if (!candidate) {
      this.providerCaption?.rememberTiming();
      previous?.dispose();
      if (previous) this.onSubtitleCue?.("");
      this.providerCaption = undefined;
      this.onSubtitleSync?.(undefined);
      return;
    }
    if (!lease || !this.providerSubtitleSupport || !this.actions.tracks) throw new Error("Provider subtitles are unavailable.");
    const current = () => intent === this.providerIntentGeneration && token === this.providerOperation &&
      this.lease?.id === lease.id && this.api.scopeEpoch === epoch;
    const delivery = lease.delivery;
    const memoryScope = this.providerTimingScope(candidate, delivery);
    const currentText = this.player.snapshot.tracks.selectedTextId;
    const autoReason = providerAutoUnavailable(candidate, delivery);
    const captions: ProviderSubtitles = new ProviderSubtitles(this.video,
      (...request) => this.subtitleRequest(epoch, ...request), `/api/playback/${segment(lease.id)}`, candidate,
      state => { if (this.providerCaption === captions) this.onSubtitleSync?.(state); },
      text => {
        const active = this.providerCaption === captions && this.lease?.id === lease.id && this.api.scopeEpoch === epoch;
        return (active || current()) && this.onSubtitleCue ? this.onSubtitleCue(text) : false;
      }, {
        overlay: this.nativeTrackSource(),
        autoAvailable: !autoReason,
        autoReason,
        observationQueue: this.subtitleObservationQueue,
        memory: {
          get: hash => this.subtitleTimingMemory.get(memoryScope(hash)),
          set: (hash, delay) => this.api.scopeEpoch === epoch
            ? this.subtitleTimingMemory.set(memoryScope(hash), delay) : Promise.resolve(),
        },
      });
    this.pendingProviderCaption = captions;
    let suppressed = false;
    try {
      const verified = retained && { ...retained, manual: retained.manual && scope !== undefined && retained.scope === scope };
      await captions.prepare(verified);
      if (!current()) throw new DOMException("Subtitle selection cancelled", "AbortError");
      if (!previous && (currentText !== null || this.tracks.text.some(track => track.selected))) {
        this.retireEmbeddedTiming();
        await this.player.selectTextTrack(null);
        suppressed = true;
      }
      if (!current()) throw new DOMException("Subtitle selection cancelled", "AbortError");
      captions.activate(this.player.snapshot.time.positionSeconds);
      this.providerCaption?.rememberTiming();
      previous?.dispose(true);
      this.embeddedCaptionSuppressed = true;
      this.providerCaption = captions;
      this.onSubtitleSync?.(captions.uiState);
      this.present({ ...this.player.snapshot });
    } catch (error) {
      captions.dispose();
      if (suppressed && current() && currentText !== null) await this.player.selectTextTrack(currentText).catch(() => {});
      throw error;
    } finally {
      if (this.pendingProviderCaption === captions) this.pendingProviderCaption = undefined;
    }
  }
  private verifiedProviderAudio(delivery: Delivery | undefined) {
    const selected = delivery?.audio_tracks?.filter(track => track.selected === true) ?? [];
    const audio = selected[0];
    const reported = delivery?.selected_audio;
    if (selected.length !== 1 || !Number.isSafeInteger(audio.input_index) || audio.input_index < 0 ||
        (reported && reported.input_index !== audio.input_index) ||
        (this.selection.audio_track !== undefined && this.selection.audio_track !== audio.input_index)) return undefined;
    const tracks = this.player.snapshot.tracks;
    const actual = tracks.audio.find(track => track.id === tracks.selectedAudioId);
    if (actual?.inputIndex !== undefined && actual.inputIndex !== audio.input_index) return undefined;
    if (this.nativeTrackSource()) {
      if (tracks.audio.length > 1 && actual?.inputIndex === undefined) return undefined;
      const language = reported?.language ?? audio.language;
      if (actual?.language && language && mediaLanguage(actual.language.toLowerCase()) !== mediaLanguage(language.toLowerCase())) return undefined;
    }
    return audio;
  }
  private providerContext(card = this.card, source = this.source, lease = this.lease): string | undefined {
    const audio = this.verifiedProviderAudio(lease?.delivery);
    if (!card || !source || !this.api.profile || !audio) return undefined;
    return JSON.stringify([this.api.origin, this.api.profile, card.identity, card.metadata_origin ?? null,
      source.id, streamFingerprint(source), audio.input_index, audio.language ?? null, audio.title ?? null]);
  }
  private providerTimingScope(candidate: ProviderSubtitle, delivery?: Delivery) {
    const card = this.card, source = this.source;
    const { accountId, origin, profile } = this.api;
    const audio = this.verifiedProviderAudio(delivery);
    const episode = card?.identity.episode;
    const media = card && [card.provider_id, card.metadata_origin ?? null, card.identity.kind, card.identity.id,
      episode ? [episode.order, episode.season, episode.episode] : null, card.identity.edition ?? null];
    const release = delivery?.timing_release;
    const fingerprint = source?.source_fingerprint;
    // Ordinary HTTP add-on fingerprints can be based only on labels.
    const fingerprintProven = source?.delivery === "direct" && /^vsources:[1-9][0-9]*$/.test(source?.source_addon_id ?? source?.source ?? "");
    const digest = /^[a-f0-9]{64}$/;
    const sourceIdentity = release && digest.test(release) ? ["delivery", release]
      : fingerprintProven && fingerprint && digest.test(fingerprint) ? ["discovery", fingerprint] : undefined;
    const stable = media && origin && accountId && profile && sourceIdentity && audio && candidate.provider_id && candidate.language
      ? [origin, accountId, profile, media, sourceIdentity, [audio.input_index, audio.language, audio.title],
        candidate.provider_id, candidate.language, candidate.release_identity ?? null]
      : undefined;
    const session = [this.generation, this.leaseScopeEpoch, candidate.id,
      this.nativeTrackIntent.audioTrackId ?? this.player.snapshot.tracks.selectedAudioId];
    return (hash: string) => ({
      session: JSON.stringify([...session, hash]),
      durable: stable ? JSON.stringify(["provider-release", ...stable, hash]) : undefined,
    });
  }
  private providerIntent(): ProviderSubtitleIntent | undefined {
    const intent = this.providerCaption?.intent;
    return intent ? { ...intent, scope: this.providerContext() } : undefined;
  }
  private updateEmbeddedTiming() {
    if (this.nativeTrackSource() || this.player.capabilities.platform === "tizen" || !this.lease ||
        !this.actions.tracks || this.lease.delivery?.live || this.embeddedCaptionSuppressed) return;
    if (this.embeddedCaption?.ownsCaption) {
      this.embeddedCaption.tick();
      return;
    }
    this.retireEmbeddedTiming(false);
    const source = controllableEmbeddedTrack(this.video);
    if (!source) return;
    const controller = new EmbeddedSubtitleTiming(this.video, source, state => this.onSubtitleSync?.(state));
    this.embeddedCaption = controller;
    const seconds = this.embeddedDelays.get(source);
    if (seconds !== undefined) controller.restore(seconds);
  }
  private retireEmbeddedTiming(restore = true) {
    const caption = this.embeddedCaption;
    if (!caption) return;
    caption.dispose(restore);
    this.embeddedCaption = undefined;
    if (!this.providerCaption) this.onSubtitleSync?.(undefined);
  }
  async runSubtitleTiming(action: SubtitleTimingAction, step?: number) {
    const captions = this.providerCaption;
    if (!captions && this.embeddedCaption) {
      this.embeddedCaption.act(action, step);
      if (this.embeddedCaption.manual) this.embeddedDelays.set(this.embeddedCaption.source, this.embeddedCaption.delaySeconds);
      else this.embeddedDelays.delete(this.embeddedCaption.source);
      return;
    }
    if (!captions) return;
    const clear = action === "reset" || (action === "auto" && captions.uiState?.autoAvailable) ||
      (action === "undo" && captions.uiState?.canUndo);
    const applied = captions.act(action, step);
    if (captions === this.providerCaption) captions.rememberTiming(clear);
    await applied;
  }
  async adjustProviderSubtitle(seconds: number): Promise<void> {
    const captions = this.providerCaption;
    await captions?.manual(seconds);
    if (captions === this.providerCaption) captions?.rememberTiming();
  }
  async resetProviderSubtitle(): Promise<void> { await this.runSubtitleTiming("reset"); }
  disableSubtitleAutomaticTiming() {
    this.providerCaption?.disableAuto();
    this.providerCaption?.rememberTiming();
  }
  private get rokuDecoderFacts(): Partial<RokuDecoderFacts> {
    return this.player as Player & Partial<RokuDecoderFacts>;
  }

  private confirmReopenedAudio(lease: Lease): void {
    if (this.soundPendingConfirmation?.leaseId !== lease.id || this.rokuDecoderFacts.audioConfirmed !== true) return;
    this.soundPendingConfirmation = undefined;
    this.soundOrigin = undefined;
    this.setSoundRecoveryState("applied");
  }

  private finishSoundRoute(origin: SoundRecoveryOrigin, next?: SoundConversion): SoundRecoveryState {
    if (this.rokuDecoderFacts.audioConfirmed === true) return "applied";
    if (!this.lease) return "failed";
    this.soundPendingConfirmation = { leaseId: this.lease.id, next, origin };
    return "idle";
  }

  get soundRecoveryState(): SoundRecoveryState { return this.soundOutcome; }
  get awaitingSoundConfirmation(): boolean {
    return !!this.lease && this.soundPendingConfirmation?.leaseId === this.lease.id;
  }
  get requiresInspectedDelivery(): boolean { return this.nativeTrackSource(); }
  get canFixMissingSound(): boolean {
    return this.nativeTrackSource() && (!!this.soundOrigin || (!!this.card && !!this.source && !!this.lease));
  }
  get soundRecoveryPosition(): number | undefined { return this.soundOrigin?.position; }

  private setSoundRecoveryState(state: SoundRecoveryState) {
    this.soundOutcome = state;
    this.present({ ...this.player.snapshot });
  }

  private withSelectedTracks(lease: Lease): PlaybackSelection {
    const audio = lease.delivery?.audio_tracks?.find(track => track.selected);
    const text = lease.delivery?.subtitle_tracks?.find(track => track.selected);
    return {
      ...this.selection,
      ...(audio ? { audio_track: audio.input_index } : {}),
      ...(text ? { subtitle_track: text.input_index, subtitles_off: false } : {}),
    };
  }

  private rememberSoundOrigin(): SoundRecoveryOrigin | undefined {
    const card = this.card, source = this.source, lease = this.lease;
    if (!card || !source || !lease) return this.soundOrigin;
    const { audio, text } = this.tracks;
    const selectedAudio = audio.find(track => track.selected);
    const selectedText = text.find(track => track.selected);
    const serverAudio = lease.delivery?.audio_tracks?.find(track => track.selected);
    const serverText = lease.delivery?.subtitle_tracks?.find(track => track.selected);
    const selection = this.withSelectedTracks(lease);
    const snapshot = this.player.snapshot;
    return {
      card, source, selection,
      position: lease.delivery?.live ? 0
        : snapshot.diagnostics?.firstFrameMs !== undefined ? snapshot.time.positionSeconds : this.playbackPosition(),
      nativeTracks: {
        ...this.nativeTrackIntent,
        ...(!serverAudio && (selectedAudio?.language || source.reuse_audio_language)
          ? { preferredAudioLanguage: selectedAudio?.language ?? source.reuse_audio_language }
          : {}),
        ...(!serverText && selectedText?.language ? { preferredSubtitleLanguage: selectedText.language } : {}),
      },
      conversion: this.conversionMode, provider: this.providerIntent(), leaseId: lease.id, live: lease.delivery?.live,
      videoOnly: lease.delivery?.audio_mode === "none",
      playable: (this.started || snapshot.state === "paused") && !snapshot.error,
      picture: this.firstVideo || snapshot.diagnostics?.firstFrameMs !== undefined,
    };
  }

  private async recoverDiagnosedAudio(): Promise<void> {
    if (this.soundRun || this.soundOutcome === "failed" || this.soundOutcome === "diagnosed") return;
    const pending = this.soundPendingConfirmation;
    if (pending && pending.leaseId === this.lease?.id) {
      this.soundPendingConfirmation = undefined;
      await this.runSoundRecovery(pending);
      return;
    }
    if (!this.soundAttempted) await this.fixMissingSound();
    else {
      this.soundOrigin = this.rememberSoundOrigin();
      this.setSoundRecoveryState("diagnosed");
    }
  }

  private observeSoundProgress(lease: Lease, snapshot: PlayerSnapshot) {
    if (!this.soundRun || !["opening", "buffering", "ready"].includes(snapshot.state)) return;
    const baseline = this.soundProgress?.leaseId === lease.id ? this.soundProgress : {
      leaseId: lease.id, bufferedEnd: this.startPosition, picture: false,
    };
    const bufferedEnd = Math.max(baseline.bufferedEnd,
      ...(snapshot.time.bufferedRanges ?? []).map(range => range.end));
    const picture = snapshot.diagnostics?.firstFrameMs !== undefined;
    if ((picture && !baseline.picture) ||
        (bufferedEnd > baseline.bufferedEnd && baseline.bufferedEnd - snapshot.time.positionSeconds < 2)) {
      this.soundRun.progress();
    }
    this.soundProgress = { leaseId: lease.id, bufferedEnd, picture };
  }

  fixMissingSound(): Promise<void> {
    return this.runSoundRecovery();
  }

  private async runSoundRecovery(afterResume?: { origin: SoundRecoveryOrigin; next?: SoundConversion }): Promise<void> {
    if (!this.canFixMissingSound || this.soundRun) return;
    this.soundPendingConfirmation = undefined;
    const origin = afterResume?.origin ?? this.rememberSoundOrigin();
    if (!origin) return;
    this.soundOrigin = origin;
    this.soundAttempted = true;
    if (origin.videoOnly) {
      this.setSoundRecoveryState("failed");
      return;
    }
    const control = new AbortController();
    const recoveryLimit = origin.live ? 30_000 : 120_000;
    const recoveryDeadline = Date.now() + recoveryLimit;
    const absoluteTimeout = setTimeout(() => control.abort(), recoveryLimit);
    let idleTimeout: ReturnType<typeof setTimeout>;
    const progress = () => {
      clearTimeout(idleTimeout);
      idleTimeout = setTimeout(() => control.abort(), 30_000);
    };
    const run = { origin, control, progress };
    this.soundRun = run;
    progress();
    this.setSoundRecoveryState("fixing");
    let outcome: SoundRecoveryState = "failed";
    try {
      if (afterResume) {
        await inScope(this.stopCurrent(true), control.signal);
        if (!afterResume.next) throw new SoundRecoveryError();
      }
      if (!afterResume && await this.tryCompatibleAudioTrack(run)) {
        outcome = this.finishSoundRoute(origin, "audio");
        return;
      }
      if (this.lease?.id === origin.leaseId && this.wantedPlaying && this.player.snapshot.state !== "paused") {
        await inScope(this.player.pause().catch(() => {}), control.signal);
      }
      let conversion: SoundConversion = afterResume?.next ?? "audio";
      try {
        await this.openSoundRoute(origin, control.signal, conversion);
      } catch (error) {
        if (conversion !== "audio" || control.signal.aborted || !canEscalateSoundRecovery(error)) throw error;
        conversion = "audio_video";
        await this.openSoundRoute(origin, control.signal, conversion);
      }
      outcome = this.finishSoundRoute(origin, conversion === "audio" ? "audio_video" : undefined);
    } catch {
      if (this.soundRun !== run) return;
      const cancelled = this.soundOutcome === "idle";
      const rollbackBudget = Math.min(30_000, recoveryDeadline - Date.now());
      if (origin.playable && this.lease?.id !== origin.leaseId && rollbackBudget > 0) {
        const rollback = new AbortController();
        run.control = rollback;
        const timeout = setTimeout(() => rollback.abort(), rollbackBudget);
        try { await this.openSoundRoute(origin, rollback.signal, origin.conversion, true); }
        catch { /* Keep the saved place for an explicit retry. */ }
        finally { clearTimeout(timeout); }
      } else if (this.lease && this.lease.id !== origin.leaseId) {
        await this.stopCurrent(false);
      } else if (origin.playable && this.lease?.id === origin.leaseId) {
        if (this.wantedPlaying && this.player.snapshot.state !== "playing") void this.player.play().catch(() => {});
        if (!this.wantedPlaying && this.player.snapshot.state === "playing") void this.player.pause().catch(() => {});
      }
      outcome = cancelled ? "idle" : "failed";
    } finally {
      clearTimeout(absoluteTimeout);
      clearTimeout(idleTimeout!);
      if (this.soundRun === run) {
        this.soundProgress = undefined;
        this.soundRun = undefined;
        if (outcome === "applied") this.soundOrigin = undefined;
        this.setSoundRecoveryState(outcome);
      }
    }
  }

  cancelSoundRecovery(): boolean {
    const run = this.soundRun;
    if (!run || this.soundOutcome === "idle") return false;
    this.setSoundRecoveryState("idle");
    run.control.abort();
    return true;
  }

  private clearSoundRecovery(): void {
    const run = this.soundRun;
    this.soundRun = undefined;
    this.soundOrigin = undefined;
    this.soundPendingConfirmation = undefined;
    this.soundOutcome = "idle";
    this.soundProgress = undefined;
    run?.control.abort();
  }

  private async tryCompatibleAudioTrack(run: SoundRecoveryRun): Promise<boolean> {
    if (!this.lease || this.lease.id !== run.origin.leaseId) return false;
    const original = this.tracks.audio.find(track => track.selected);
    const language = original?.language ?? run.origin.nativeTracks.preferredAudioLanguage;
    if (!language || !original) return false;
    const normalized = mediaLanguage(language.toLowerCase());
    const candidate = this.tracks.audio.find(track => !track.selected && track.selectable === true &&
      track.supported === true && track.codec?.toLowerCase() === "aac" &&
      track.channels !== undefined && track.channels > 0 && track.channels <= 2 &&
      track.language && mediaLanguage(track.language.toLowerCase()) === normalized);
    if (!candidate) return false;
    const delivery = this.lease.delivery;
    if (delivery?.audio_tracks?.length) {
      try {
        await this.openSoundRoute({
          ...run.origin, selection: { ...run.origin.selection, audio_track: candidate.input_index },
        }, run.control.signal, run.origin.conversion);
      } catch (error) {
        if (run.control.signal.aborted || isAbortError(error)) throw error;
        return false;
      }
    } else {
      const originalId = this.player.snapshot.tracks.selectedAudioId;
      try { await inScope(this.selectTrack("audio", candidate.input_index), run.control.signal); }
      catch (error) {
        if (originalId && this.soundRun === run && this.lease?.id === run.origin.leaseId) {
          const restore = this.player.selectAudioTrack(originalId).catch(() => {});
          if (!run.control.signal.aborted) await inScope(restore, run.control.signal);
        }
        if (run.control.signal.aborted || isAbortError(error)) throw error;
        return false;
      }
    }
    return true;
  }

  private async openSoundRoute(
    origin: SoundRecoveryOrigin, signal: AbortSignal, conversion: PlaybackConversion, rollback = false,
  ): Promise<void> {
    if (signal.aborted) throw new DOMException("Playback cancelled", "AbortError");
    const previousLease = this.lease?.id;
    const abort = () => {
      this.intentGeneration++;
      this.pending = undefined;
      this.operation?.abort();
      if (this.lease?.id !== previousLease) void this.stopCurrent(false);
    };
    signal.addEventListener("abort", abort, { once: true });
    const startedAt = Date.now();
    let result = "applied";
    try {
      const start = this.startInternal(origin.card, origin.source, false, {
        position: origin.position, selection: origin.selection, conversion, preservedProvider: origin.provider,
        forceGateway: true, isFallback: true, preserveIntent: true,
        sound: { nativeTracks: origin.nativeTracks, enforceConversion: !rollback },
      });
      await inScope(start, signal);
    } catch (error) {
      result = signal.aborted ? "cancelled" : canEscalateSoundRecovery(error) ? "incompatible" : "failed";
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
      const at = Date.now();
      runtimeObserver()?.({
        phase: "roku-sound-recovery", at, operation: rollback ? "restore" : conversion ?? "track",
        latencyMs: Math.max(0, at - startedAt), result,
      });
    }
  }

  private nativeTrackSource(): boolean {
    return this.platform === "roku" || this.player.capabilities.engine === "roku-native";
  }
  private nativePickerTracks(kind: "audio" | "text"): ServerTrack[] {
    if (!this.nativeTrackSource()) return [];
    const delivery = (this.lease ?? this.seekView?.lease)?.delivery;
    const serverTracks = kind === "audio" ? delivery?.audio_tracks : delivery?.subtitle_tracks;
    if (serverTracks?.length) return [];
    const tracks = this.player.snapshot.tracks;
    const nativeTracks = kind === "audio" ? tracks.audio : tracks.text;
    if (!nativeTracks.length) return [];
    const selectedId = kind === "audio" ? tracks.selectedAudioId : tracks.selectedTextId;
    const selectable = kind === "audio"
      ? this.player.capabilities.canSelectAudioTrack
      : this.player.capabilities.canSelectTextTrack;
    const suppressed = kind === "text" && (this.embeddedCaptionSuppressed || !!this.providerCaption);
    return nativeTracks.map((track, index) => ({
      input_index: index,
      title: track.label,
      ...(track.language ? { language: track.language } : {}),
      ...(track.codec ? { codec: track.codec } : {}),
      ...("channels" in track && typeof track.channels === "number" ? { channels: track.channels } : {}),
      selected: !suppressed && track.id === selectedId,
      selectable: selectable && track.available,
      supported: track.available,
    }));
  }
  get tracks() {
    const lease = this.lease ?? this.seekView?.lease;
    const delivery = lease?.delivery;
    const audio = delivery?.audio_tracks ?? [];
    const serverText = this.embeddedCaptionSuppressed
      ? (delivery?.subtitle_tracks ?? []).map(track => ({ ...track, selected: false }))
      : delivery?.subtitle_tracks ?? [];
    const nativeAudio = this.nativePickerTracks("audio");
    const nativeText = this.nativePickerTracks("text");
    return {
      audio: audio.length ? audio : nativeAudio,
      text: serverText.length ? serverText : nativeText,
      subtitlesSupported: delivery?.subtitles_supported === true || nativeText.length > 0,
    };
  }
  async selectTrack(kind: "audio" | "text", index: number | null) {
    if (!this.card || !this.source) return;
    if (!this.actions.tracks)
      throw new Error("Track selection is unavailable for this playback.");
    if (kind === "text") {
      this.providerIntentGeneration++;
      this.pendingProviderCaption?.dispose();
      this.pendingProviderCaption = undefined;
      if (index === null && this.providerCaption) { await this.selectProviderSubtitle(null); return; }
    }
    const previousProvider = this.providerIntent();
    const native = this.nativePickerTracks(kind);
    if (native.length) {
      const snapshotTracks = this.player.snapshot.tracks;
      const tracks = kind === "audio" ? snapshotTracks.audio : snapshotTracks.text;
      const selectedId = kind === "audio" ? snapshotTracks.selectedAudioId : snapshotTracks.selectedTextId;
      if (index === null) {
        if (kind === "audio") return;
        if (selectedId === null && !this.embeddedCaptionSuppressed) return;
        await this.player.selectTextTrack(null);
        this.retireEmbeddedTiming(false);
        this.nativeTrackIntent = { ...this.nativeTrackIntent, textTrackId: null, preferredSubtitleLanguage: undefined };
        this.present({ ...this.player.snapshot });
        return;
      }
      const track = tracks[index];
      if (!track || !track.available) throw new Error("That track is not available for this playback.");
      if (track.id === selectedId && !(kind === "text" && this.embeddedCaptionSuppressed)) return;
      if (kind === "audio") {
        if (!this.player.capabilities.canSelectAudioTrack) throw new Error("This player cannot select audio tracks.");
        await this.player.selectAudioTrack(track.id);
        this.retireEmbeddedTiming();
        this.nativeTrackIntent = { ...this.nativeTrackIntent, audioTrackId: track.id, preferredAudioLanguage: track.language };
      } else {
        if (!this.player.capabilities.canSelectTextTrack) throw new Error("This player cannot select subtitle tracks.");
        await this.player.selectTextTrack(track.id);
        this.retireEmbeddedTiming(false);
        this.embeddedCaptionSuppressed = false;
        if (this.providerCaption) {
          this.providerCaption.dispose();
          this.providerCaption = undefined;
          this.onSubtitleSync?.(undefined);
          this.onSubtitleCue?.("");
        }
        this.nativeTrackIntent = { ...this.nativeTrackIntent, textTrackId: track.id, preferredSubtitleLanguage: track.language };
      }
      if (kind === "audio" && previousProvider) {
        const nextIntent = ++this.providerIntentGeneration;
        await this.applyProviderSubtitle(previousProvider.selected, nextIntent, { ...previousProvider, manual: false }).catch(() => {});
      }
      this.present({ ...this.player.snapshot });
      return;
    }
    const tracks = kind === "audio" ? this.tracks.audio : this.tracks.text;
    if (tracks.some(track => track.selected && track.input_index === index) ||
        (kind === "text" && index === null && this.tracks.subtitlesSupported &&
          !tracks.some(track => track.selected))) return;
    const selection = {
      ...this.selection,
      ...(kind === "audio"
        ? { audio_track: index ?? undefined }
        : {
            subtitle_track: index ?? undefined,
            subtitles_off: index === null,
          }),
    };
    await this.replaceWith(
      this.source,
      {
        card: this.card,
        request: {
          playback_id: this.lease!.id,
          observed_position: this.playbackPosition(),
        },
      },
      selection,
    );
  }
  private foreground = () => {
    // Hidden tabs stop presenting frames; clear watchdogs until visible again.
    if (document.visibilityState === "visible")
      this.updateStallWatchdogs(this.player.snapshot);
    else if (document.hidden)
      this.clearStallWatchdogs();
    if (this.foregroundFlight || document.visibilityState !== "visible" || !this.lease || this.player.snapshot.state === "ended") return;
    const lease = this.lease, generation = this.generation, intent = this.intentGeneration,
      activity = this.activity, playing = this.player.snapshot.state === "playing";
    const current = () => this.generation === generation && this.lease?.id === lease.id && this.player.snapshot.state !== "ended";
    const completion = Promise.all([Promise.resolve().then(() => { if (current()) return this.player.pause(); }), this.renew(lease, generation)])
      .then(async ([, renewed]) => {
        if (renewed && current() && intent === this.intentGeneration && playing && activity === this.activity && document.visibilityState === "visible")
          await this.player.play();
      })
      .catch(error => { if (current()) this.fail(error); })
      .finally(() => { if (this.foregroundFlight === completion) this.foregroundFlight = undefined; });
    this.foregroundFlight = completion;
  };
  private retireHeartbeat() {
    clearTimeout(this.heartbeat);
    clearTimeout(this.expiry);
    this.renewal?.controller.abort();
    this.renewal = undefined;
    this.foregroundFlight = undefined;
    this.leaseDeadline = 0;
  }
  private renew(lease: Lease, generation: number): Promise<boolean> {
    const current = () => this.generation === generation && this.lease?.id === lease.id && this.player.snapshot.state !== "ended";
    if (!current()) return Promise.resolve(false);
    if (this.api.scopeEpoch !== this.leaseScopeEpoch) {
      this.fail(new Error("Playback authorization changed."));
      return Promise.resolve(false);
    }
    if (this.renewal?.id === lease.id && this.renewal.generation === generation) return this.renewal.promise;
    clearTimeout(this.heartbeat);
    const controller = new AbortController(), epoch = this.leaseScopeEpoch;
    const remaining = () => Math.min(this.leaseDeadline - Date.now(), Number(lease.expires_at) * 1000 - this.api.serverNow - 1000);
    const promise = renewWithinLease({
      request: signal => this.api.call<Lease>(`/api/playback/${segment(lease.id)}/heartbeat`, "POST", undefined, signal),
      remaining, current: () => current() && this.api.scopeEpoch === epoch, signal: controller.signal,
    }).then(value => {
      if (!current() || controller.signal.aborted) return false;
      if (this.api.scopeEpoch !== epoch) throw new Error("Playback authorization changed.");
      if (!value || value.id !== lease.id || value.status !== "ready") throw new Error("Playback authorization ended.");
      if (!Number.isFinite(Number(value.expires_at)) || Number(value.expires_at) * 1000 - this.api.serverNow <= 1000 || !Number.isFinite(value.renew_after_seconds))
        throw new Error("Playback authorization expired.");
      this.lease = value;
      this.present({ ...this.player.snapshot });
      this.schedule();
      return current();
    }).catch(error => {
      if (!current() || controller.signal.aborted) return false;
      if (error instanceof RemoteError && error.code === "playback_not_found" && !this.readmitUsed && this.card && this.source)
        return this.readmit(lease, generation, error);
      this.fail(error);
      return false;
    }).finally(() => { if (this.renewal?.controller === controller) this.renewal = undefined; });
    this.renewal = { id: lease.id, generation, controller, promise };
    return promise;
  }
  private async readmit(lease: Lease, generation: number, failure: unknown): Promise<boolean> {
    this.readmitUsed = true;
    const card = this.card, source = this.source;
    if (!card || !source) return false;
    const epoch = this.api.scopeEpoch;
    const retryExternal = this.externalIntent;
    const live = source.live === true || this.lease?.delivery?.live === true;
    const position = live ? 0 : this.playbackPosition();
    const selection = { ...this.selection };
    const retainedProvider = this.providerIntent();
    const directMode = this.directMode, forceGatewayMode = this.forceGatewayMode, conversionMode = this.conversionMode;
    clearTimeout(this.heartbeat);
    clearTimeout(this.expiry);
    this.leaseDeadline = 0;
    const resolution = new AbortController();
    this.checkingPlaylist?.abort();
    this.operation = resolution;
    try {
      const channel = source.live && card.identity.kind === "live" ? card.identity.id : undefined;
      const streams = await this.api.sources(card, () => {}, resolution.signal, channel, () => undefined);
      if (this.externalIntent !== retryExternal || this.generation !== generation || this.lease?.id !== lease.id || this.player.snapshot.state === "ended") return false;
      if (this.api.scopeEpoch !== epoch || this.api.scopeEpoch !== this.leaseScopeEpoch) {
        this.fail(new Error("Playback authorization changed."));
        return false;
      }
      const fingerprint = streamFingerprint(source);
      const next = streams.find(item => item.id === source.id)
        ?? streams.find(item => streamFingerprint(item) === fingerprint);
      if (!next) {
        this.fail(failure instanceof Error ? failure : new Error(String(failure)));
        return false;
      }
      await this.startInternal(card, next, false, {
        position, selection, direct: directMode, forceGateway: forceGatewayMode,
        conversion: conversionMode, preservedProvider: retainedProvider, isFallback: true, preserveIntent: true,
      });
      return true;
    } catch (error) {
      if (this.externalIntent !== retryExternal || isAbortError(error)) return false;
      if (this.api.scopeEpoch !== epoch) {
        this.fail(new Error("Playback authorization changed."));
        return false;
      }
      this.fail(error instanceof Error ? error : new Error(String(error)));
      return false;
    } finally {
      if (this.operation === resolution) this.operation = undefined;
    }
  }
  private clearStallWatchdogs(): void {
    clearTimeout(this.frameStallTimer);
    this.frameStallTimer = undefined;
    clearTimeout(this.bufferingStallTimer);
    this.bufferingStallTimer = undefined;
  }
  private isCopiedHlsWatchdogEligible(): boolean {
    const isHtmlPlatform =
      this.platform === "web" ||
      this.platform === "vizio" ||
      this.platform === "webos" ||
      this.platform === "tizen";
    return (
      isHtmlPlatform &&
      this.started &&
      !this.fallbackInProgress &&
      this.lease?.delivery?.kind === "gateway" &&
      this.lease.delivery.video_mode === "copy" &&
      this.conversionMode !== "video" && this.conversionMode !== "audio_video" &&
      !!this.card &&
      !!this.source
    );
  }
  private updateStallWatchdogs(snapshot: PlayerSnapshot): void {
    if (typeof document !== "undefined" && document.hidden === true) {
      this.clearStallWatchdogs();
      return;
    }
    if (
      !this.isCopiedHlsWatchdogEligible() ||
      snapshot.state === "paused" ||
      snapshot.state === "ended" ||
      snapshot.state === "stopped" ||
      snapshot.error
    ) {
      this.clearStallWatchdogs();
      return;
    }
    if (snapshot.diagnostics?.videoFrameProgress === "stalled") {
      if (!this.frameStallTimer) {
        const leaseId = this.lease?.id;
        const generation = this.generation;
        this.frameStallTimer = setTimeout(() => {
          this.frameStallTimer = undefined;
          if (this.generation !== generation || this.lease?.id !== leaseId || !this.isCopiedHlsWatchdogEligible()) return;
          this.fail(
            new Error("Video frames stalled during copied HLS playback."),
            true,
            { code: "performance-limited", reason: "rendering", message: "Video frames stalled during copied HLS playback." },
          );
        }, 4500);
      }
    } else if (this.frameStallTimer) {
      clearTimeout(this.frameStallTimer);
      this.frameStallTimer = undefined;
    }
    if (snapshot.state === "buffering") {
      if (!this.bufferingStallTimer) {
        const leaseId = this.lease?.id;
        const generation = this.generation;
        this.bufferingStallTimer = setTimeout(() => {
          this.bufferingStallTimer = undefined;
          if (this.generation !== generation || this.lease?.id !== leaseId || !this.isCopiedHlsWatchdogEligible()) return;
          this.fail(
            new Error("Copied HLS buffering stalled."),
            true,
            { code: "performance-limited", reason: "rendering", message: "Copied HLS buffering stalled." },
          );
        }, 18000);
      }
    } else if (this.bufferingStallTimer) {
      clearTimeout(this.bufferingStallTimer);
      this.bufferingStallTimer = undefined;
    }
  }
  private canEscalateMidPlaybackDirect(failure?: PlayerSnapshot["error"]): boolean {
    return (
      this.started &&
      !!failure &&
      (!this.nativeTrackSource() || failure.reason === "video-codec" || failure.reason === "container") &&
      this.lease?.delivery?.kind === "direct" &&
      !this.forceGatewayMode &&
      !!this.card &&
      !!this.source
    );
  }
  private htmlPlayer(): boolean {
    const platform = this.player.capabilities.platform;
    return !this.nativeTrackSource() && (platform === "vizio" || platform === "html5");
  }
  private encodedVideo(delivery = this.lease?.delivery, requested = this.conversionMode === "video"): boolean {
    return requested ||
      (delivery?.kind === "gateway" && delivery.video_mode === "encode" && this.htmlPlayer());
  }
  private copiedHtmlPlaylist(): string | undefined {
    const delivery = this.lease?.delivery;
    if (this.htmlPlayer() && delivery?.kind === "gateway" &&
        delivery.video_mode === "copy" && delivery.mode !== "direct" && isHlsDelivery(delivery) &&
        !isLiveDelivery(delivery, this.card, this.source) &&
        this.conversionMode !== "video" && this.conversionMode !== "audio_video") return delivery.url;
  }
  private decoderFailed(failure: PlayerFailure) {
    const playlist = this.copiedHtmlPlaylist();
    const encoded = this.encodedVideo();
    if ((playlist || encoded) && this.admitting) return;
    if ((playlist || encoded) && this.openingActive) {
      if (!isPlaylistRefusal(this.openingFailure)) {
        this.openingError = new Error(failure.message);
        this.openingFailure = failure;
      }
      return;
    }
    const operation = this.operation;
    if ((playlist || encoded) && mediaCancelled(failure)) {
      if (!operation?.signal.aborted) this.fail(new Error("Playback was interrupted. Retry playback or choose another source."));
      return;
    }
    if (playlist && operation && hiddenPlaylistStatus(failure)) {
      if (operation.signal.aborted || this.checkingPlaylist === operation) return;
      const generation = this.generation, leaseId = this.lease?.id;
      this.clearStallWatchdogs();
      this.checkingPlaylist = operation;
      void checkPlaylistRefusal(playlist, operation.signal).then(result => {
        if (this.checkingPlaylist === operation) this.checkingPlaylist = undefined;
        if (operation.signal.aborted || this.operation !== operation ||
            this.generation !== generation || this.lease?.id !== leaseId) return;
        if (this.api.scopeEpoch !== this.leaseScopeEpoch) {
          void this.stop();
          return;
        }
        this.fail(new Error(result.message), !result.reason || isPlaylistRefusal(result), result);
      });
      return;
    }
    this.fail(encoded ? new VideoRecoveryError(this.conversionMode) : new Error(failure.message), true, failure);
  }
  private canEscalateCompatibleDelivery(failure?: PlayerSnapshot["error"]): boolean {
    const containerRefused = isPlaylistRefusal(failure) && (!this.htmlPlayer() || !!this.copiedHtmlPlaylist());
    const isCopiedHlsStall =
      failure?.code === "performance-limited" && failure?.reason === "rendering";
    const isRokuVideoFailure = this.nativeTrackSource() && failure?.reason === "video-codec";
    return (
      !this.soundRun &&
      (containerRefused || isCopiedHlsStall || isRokuVideoFailure) &&
      this.lease?.delivery?.kind === "gateway" &&
      pictureExpected(this.lease.delivery) &&
      this.lease.delivery.video_mode !== "encode" &&
      this.conversionMode !== "video" && this.conversionMode !== "audio_video" &&
      !!this.card &&
      !!this.source
    );
  }
  // Don't re-admit a failed copied delivery without dropping to baseline.
  private shouldResetEscalationToBaseline(failure?: PlayerSnapshot["error"]): boolean {
    if (!failure) return false;
    return failure.code === "performance-limited"
      || failure.reason === "rendering"
      || failure.reason === "performance"
      || failure.reason === "video-codec"
      || failure.reason === "audio-codec";
  }
  private fail(error: Error, fromDecoder = false, decoderFailure?: PlayerSnapshot["error"]) {
    this.clearStallWatchdogs();
    if (this.episodeSwitch?.parked && this.lease?.id !== this.episodeSwitch.lease.id) {
      this.episodeSwitch.error = error;
      this.openingError = error;
      this.openingFailure = decoderFailure;
      return;
    }
    if (fromDecoder && this.nativeTrackSource() && decoderFailure?.reason === "audio-codec") {
      const audioError = new PlayerOperationError(decoderFailure.code, decoderFailure.message, undefined, decoderFailure.reason);
      if (this.openingActive) {
        this.openingError = audioError;
        this.openingFailure = decoderFailure;
      } else {
        void this.recoverDiagnosedAudio();
      }
      return;
    }
    if (fromDecoder && !isAbortError(error) && this.canEscalateMidPlaybackDirect(decoderFailure ?? { code: "unknown", message: error.message })) {
      if (this.openingActive) {
        this.openingError = error;
        this.openingFailure = decoderFailure;
        return;
      }
      const card = this.card!;
      const source = this.source!;
      const live = this.lease?.delivery?.live === true;
      const position = live ? 0 : this.playbackPosition();
      const selection = { ...this.selection };
      const retainedProvider = this.providerIntent();
      const retryIntent = this.intentGeneration;
      const retryExternal = this.externalIntent;
      this.fallbackStage = undefined;
      this.fallbackRetry = undefined;
      this.fallbackInProgress = true;
      this.present({ ...this.player.snapshot });
      void (async () => {
        try {
          try { await this.stopCurrent(true); } catch { /* dead decoder already errored */ }
          if (retryIntent !== this.intentGeneration) return;
          await this.startInternal(card, source, false, {
            position, selection, forceGateway: true, preservedProvider: retainedProvider,
            isFallback: true, preserveIntent: true,
          });
        } catch (retryError) {
          if (isAbortError(retryError)) return;
          if (retryExternal === this.externalIntent) {
            this.fail(retryError instanceof Error ? retryError : new Error(String(retryError)));
          }
        } finally {
          if (retryExternal === this.externalIntent) {
            this.fallbackInProgress = false;
            this.present({ ...this.player.snapshot });
          }
        }
      })();
      return;
    }
    if (fromDecoder && !isAbortError(error) && this.canEscalateCompatibleDelivery(decoderFailure)) {
      if (this.openingActive) {
        this.openingError = error;
        this.openingFailure = decoderFailure;
        return;
      }
      const card = this.card!;
      const source = this.source!;
      const live = this.lease?.delivery?.live === true;
      const position = live ? 0 : this.playbackPosition();
      const selection = this.withSelectedTracks(this.lease!);
      const retainedProvider = this.providerIntent();
      const retryIntent = this.intentGeneration;
      const retryExternal = this.externalIntent;
      const retryEpoch = this.leaseScopeEpoch;
      const resetBaseline = this.shouldResetEscalationToBaseline(decoderFailure);
      this.fallbackStage = undefined;
      this.fallbackRetry = undefined;
      this.fallbackInProgress = true;
      this.present({ ...this.player.snapshot });
      void (async () => {
        try {
          try { await this.stopCurrent(true); } catch { /* dead decoder already errored */ }
          if (retryIntent !== this.intentGeneration || retryEpoch !== this.api.scopeEpoch) return;
          await this.startInternal(card, source, false, {
            position, selection, forceGateway: true, safeBaseline: resetBaseline, conversion: "video",
            preservedProvider: retainedProvider, isFallback: true, preserveIntent: true,
          });
        } catch (retryError) {
          if (isAbortError(retryError)) return;
          if (retryExternal === this.externalIntent) {
            this.fail(retryError instanceof Error ? retryError : new Error(String(retryError)));
          }
        } finally {
          if (retryExternal === this.externalIntent) {
            this.fallbackInProgress = false;
            this.present({ ...this.player.snapshot });
          }
        }
      })();
      return;
    }
    if (fromDecoder && this.fallbackStage !== undefined && !this.firstVideo && !this.started && !isAbortError(error)) {
      if (this.openingActive) {
        this.openingError = error;
        this.openingFailure = decoderFailure;
        return;
      }
      const stage = this.fallbackStage;
      const retry = this.fallbackRetry;
      if (retry) {
        const retryIntent = this.intentGeneration;
        const retryExternal = this.externalIntent;
        this.fallbackStage = undefined;
        this.fallbackRetry = undefined;
        this.fallbackInProgress = true;
        this.present({ ...this.player.snapshot });
        void (async () => {
          try {
            try { await this.stopCurrent(true); } catch { /* dead decoder already errored */ }
            if (retryIntent !== this.intentGeneration) return;
            await this.startInternal(retry.card, retry.source, retry.resume, {
              position: this.playbackPosition(), selection: retry.selection,
              safeBaseline: stage === "baseline", forceGateway: stage === "gateway",
              isFallback: true, preserveIntent: true,
            });
          } catch (retryError) {
            if (isAbortError(retryError)) return;
            if (retryExternal === this.externalIntent) {
              this.fail(retryError instanceof Error ? retryError : new Error(String(retryError)));
            }
          } finally {
            if (retryExternal === this.externalIntent) {
              this.fallbackInProgress = false;
              this.present({ ...this.player.snapshot });
            }
          }
        })();
        return;
      }
    }
    if (this.failing) return;
    this.failing = true;
    const position = this.playbackPosition();
    // A terminal decoder failure retires its lease. Only an admission failure
    // with a still-live outgoing lease can retain a replacement binding.
    this.sourceRetry = undefined;
    const failedIntent = ++this.intentGeneration;
    const report = () => this.failure(error, Number.isFinite(position) ? Math.max(0, position) : undefined);
    if (this.lease && this.encodedVideo() && !this.started) {
      const epoch = this.leaseScopeEpoch;
      this.fallbackInProgress = true;
      void this.stopCurrent(true).catch(() => {}).then(() => {
        if (failedIntent !== this.intentGeneration) return;
        this.fallbackInProgress = false;
        if (epoch === this.api.scopeEpoch) report();
      });
      return;
    }
    void this.stopCurrent(false).catch(() => {});
    report();
  }
  private schedule() {
    clearTimeout(this.heartbeat);
    if (this.player.snapshot.state === "ended") return;
    clearTimeout(this.expiry);
    const lease = this.lease, generation = this.generation;
    if (!lease) return;
    const remaining = Number(lease.expires_at) * 1000 - this.api.serverNow - 1000;
    if (!Number.isFinite(remaining) || remaining <= 0 || !Number.isFinite(lease.renew_after_seconds)) {
      this.fail(new Error("Playback authorization expired."));
      return;
    }
    this.leaseDeadline = Date.now() + remaining;
    // A failed renewal cannot move this independent authorization deadline.
    this.expiry = setTimeout(() => {
      if (this.generation === generation && this.lease?.id === lease.id)
        this.fail(new Error("Playback authorization expired."));
    }, remaining);
    this.heartbeat = setTimeout(() => { void this.renew(lease, generation); }, Math.max(1, lease.renew_after_seconds) * 1000);
  }
  private event(event: string, ended = false) {
    if (
      !this.lease ||
      (this.episodeSwitch?.parked && this.lease.id !== this.episodeSwitch.lease.id) ||
      !this.card ||
      !this.started ||
      !this.api.profile ||
      !this.actions.report_progress
    )
      return;
    const card = this.card,
      time = this.player.snapshot.time,
      profilePath = this.api.scoped("");
    const epoch = this.api.scopeEpoch;
    const milliseconds = (value: number | null) =>
      Number.isFinite(value) ? Math.max(0, Math.round((value ?? 0) * 1000)) : 0;
    const body = {
      attempt_id: this.lease.id,
      sequence: ++this.sequence,
      identity: card.identity,
      parent_identity: card.parent_identity,
      event,
      position_millis: milliseconds(time.positionSeconds),
      duration_millis: milliseconds(time.durationSeconds),
      ended,
    };
    const record = {
      presentation: card,
      identity: card.identity,
      parent_identity: card.parent_identity,
      metadata_origin: card.metadata_origin,
      provider_id: card.provider_id,
      title: card.title,
      poster: card.poster ?? null,
      landscape: card.landscape ?? null,
      position_millis: body.position_millis,
      duration_millis: body.duration_millis,
      updated_at_millis: 0,
      completed_at_millis: null,
    };
    this.pendingEvents++;
    this.events = this.events
      .catch(() => {})
      .then(async () => {
        if (epoch !== this.api.scopeEpoch || !this.api.profile) return;
        if (this.api.v4Supported) {
          await this.api.savePlaybackStateV4(this.leaseId || "direct", {
            progress: { record, ended },
            event: body,
          });
        } else {
          await this.api.call(`${profilePath}/progress`, "PUT", {
            record,
            ended,
          });
          if (epoch === this.api.scopeEpoch && this.api.profile)
            await this.api.call(`${profilePath}/playback-events`, "POST", body);
        }
      })
      .finally(() => {
        this.pendingEvents--;
      });
    void this.events.catch(() => {});
  }
  async start(
    card: Card,
    source: Source,
    resume: boolean,
    position?: number,
    selection: typeof this.selection = {},
    replacement?: SourceReplacement,
    direct = false,
    paused = false,
    retireForSeek = false,
    safeBaseline = false,
    forceGateway = false,
    preserveIntent = false,
  ): Promise<void> {
    this.readmitUsed = false;
    return this.startInternal(card, source, resume, {
      position, selection, replacement, direct, paused, retireForSeek, safeBaseline, forceGateway, preserveIntent,
    });
  }

  private async startInternal(
    card: Card,
    source: Source,
    resume: boolean,
    {
      position, selection = {}, replacement, direct = false, paused = false, retireForSeek = false,
      safeBaseline = false, forceGateway = false, isFallback = false, conversion, preservedProvider,
      preserveIntent = false, sound, episodeSignal, retainLeaseId, restoreLease, restoredNative,
    }: PlaybackStartOptions,
  ): Promise<void> {
    const epoch = this.api.scopeEpoch;
    const pendingSoundProof = retireForSeek ? this.soundPendingConfirmation : undefined;
    if (!isFallback) {
      if ((this.source ?? this.soundOrigin?.source)?.id !== source.id) this.soundAttempted = false;
      this.clearSoundRecovery();
    }
    this.pendingStandIn = undefined;
    this.seekView = undefined;
    const outgoingCaption = this.providerIntent();
    const sameRelease = card.identity.id === this.card?.identity.id && source.id === this.source?.id;
    const retainedOnReplacement = retireForSeek || (sameRelease && selection.subtitles_off === undefined && selection.subtitle_track === undefined)
      ? outgoingCaption : undefined;
    const nativeTracks = restoredNative ?? sound?.nativeTracks ?? (this.nativeTrackSource() && (retireForSeek || this.source?.id === source.id)
      ? this.nativeTrackIntent : {});
    if (!retireForSeek && !preservedProvider) this.providerIntentGeneration++;
    const effectiveConversion = conversion ?? (retireForSeek || (replacement && this.source?.id === source.id) ? this.conversionMode : undefined);
    const effectiveForceGateway = forceGateway || Boolean(effectiveConversion);
    const directMode = direct && !effectiveForceGateway && !this.nativeTrackSource();
    if (!isFallback) {
      this.externalIntent++;
      this.fallbackInProgress = false;
    }
    const intent = ++this.intentGeneration;
    this.pending = {
      intent,
      playing: preserveIntent ? (this.pending?.playing ?? this.wantedPlaying) : !paused,
      committed: preserveIntent,
    };
    if (!replacement) this.sourceRetry = undefined;
    this.failing = false;
    // Admit the replacement while the current picture is still playing. A
    // gateway cut can take many seconds; stopping first left the viewer on a
    // black screen for the whole admission.
    // A new start supersedes any admission still polling for a previous one.
    this.operation?.abort();
    if (retireForSeek && this.lease) {
      // Hold the paused decoder picture while freeing the old gateway slot.
      // Managed seeks need a new producer; overlapping leases can exhaust it.
      try {
        if (this.player.snapshot.state !== "paused") await this.player.pause();
        if (intent !== this.intentGeneration) throw new DOMException("Playback cancelled", "AbortError");
        const outgoing = this.lease;
        this.event("stop");
        this.retireHeartbeat();
        this.lease = undefined;
        if (outgoing) await this.api.release(`/api/playback/${segment(outgoing.id)}`);
        if (intent !== this.intentGeneration) throw new DOMException("Playback cancelled", "AbortError");
      } catch (error) {
        this.discardPending(intent);
        throw error;
      }
    }
    const admitScope = new AbortController();
    this.operation = admitScope;
    this.admitting = true;
    let capabilities: PlaybackClientCapabilities | undefined;
    let lease: Lease;
    try {
      if (!restoreLease && !directMode && !safeBaseline && typeof this.api.resolveCapabilities === "function") {
        capabilities = await this.api.resolveCapabilities(undefined, this.nativeTrackSource());
        if (intent !== this.intentGeneration || admitScope.signal.aborted || this.api.scopeEpoch !== epoch)
          throw new DOMException("Playback cancelled", "AbortError");
      }
      const passCapabilities = !directMode && !safeBaseline && capabilities &&
        (capabilities.enhanced || this.nativeTrackSource());
      const admitOptions: AdmitOptions | undefined = safeBaseline
        ? { safeBaseline: true, ...(effectiveConversion ? { conversion: effectiveConversion } : {}) }
        : passCapabilities
          ? {
              capabilities,
              ...(effectiveForceGateway ? { forceGateway: true } : {}),
              ...(effectiveConversion ? { conversion: effectiveConversion } : {}),
            }
          : effectiveForceGateway || effectiveConversion
            ? {
                ...(effectiveForceGateway ? { forceGateway: true } : {}),
                ...(effectiveConversion ? { conversion: effectiveConversion } : {}),
              }
            : undefined;
      lease = restoreLease?.lease ?? (admitOptions
        ? await this.api.admit(source, resume, admitScope.signal, position, selection, replacement, directMode, admitOptions)
        : await this.api.admit(source, resume, admitScope.signal, position, selection, replacement, directMode));
    } catch (error) {
      this.discardPending(intent);
      if (effectiveConversion === "video" && !isAbortError(error)) throw new VideoRecoveryError(effectiveConversion, error);
      throw error;
    } finally {
      if (this.operation === admitScope) this.admitting = false;
    }
    if (intent !== this.intentGeneration || episodeSignal?.aborted || this.api.scopeEpoch !== epoch) {
      void this.api.release(`/api/playback/${segment(lease.id)}`);
      this.discardPending(intent);
      throw new DOMException("Playback cancelled", "AbortError");
    }
    const admittedDelivery = lease.delivery!;
    const audioConverted = admittedDelivery.audio_mode === "encode";
    const picture = pictureExpected(admittedDelivery);
    if (sound?.enforceConversion && conversion && admittedDelivery.audio_mode === "none") {
      void this.api.release(`/api/playback/${segment(lease.id)}`);
      this.discardPending(intent);
      throw new RemoteError(422, "source_audio_missing", "This source does not include audio.");
    }
    if (sound?.enforceConversion && ((conversion === "audio" && (!audioConverted || admittedDelivery.video_mode === "encode")) ||
        (conversion === "audio_video" && (!audioConverted || (picture && admittedDelivery.video_mode !== "encode"))))) {
      void this.api.release(`/api/playback/${segment(lease.id)}`);
      this.discardPending(intent);
      throw new RemoteError(406, "unsupported_conversion", "The server could not provide this sound recovery path.");
    }
    const admittedPositionMillis = Math.max(0, Math.round(
      ((admittedDelivery.position ?? 0) + (admittedDelivery.timeline_offset_seconds ?? 0)) * 1000,
    ));
    if (!isLiveDelivery(admittedDelivery, card, source) && !growingDelivery(admittedDelivery)) {
      const admittedLength = knownDeliveryDurationMilliseconds(admittedDelivery);
      if (admittedLength !== null &&
          standInClip(admittedLength, this.expectedTitle(card, source, admittedPositionMillis))) {
        await this.api.release(`/api/playback/${segment(lease.id)}`).catch(() => {});
        this.discardPending(intent);
        throw new StandInClipError({ card, source, positionMillis: admittedPositionMillis });
      }
    }
    const retainedProvider = preservedProvider ?? retainedOnReplacement;
    const retainedProviderGeneration = this.providerIntentGeneration;
    if (retainLeaseId && this.episodeSwitch && this.lease?.id === retainLeaseId) {
      this.episodeSwitch.snapshot = this.player.snapshot;
      this.episodeSwitch.sequence = this.sequence + 1;
      this.episodeSwitch.parked = true;
    }
    const encoded = this.encodedVideo(admittedDelivery, effectiveConversion === "video");
    const retiring = this.stopCurrent(true, retireForSeek || Boolean(retainLeaseId), retainLeaseId);
    const handoff = new AbortController();
    this.operation = handoff;
    this.admitting = true;
    try {
      await inScope(retiring, handoff.signal);
      if (intent !== this.intentGeneration || this.api.scopeEpoch !== epoch)
        throw new DOMException("Playback cancelled", "AbortError");
    } catch (error) {
      const cleanup = this.api.release(`/api/playback/${segment(lease.id)}`);
      this.discardPending(intent);
      if (encoded) {
        await inScope(cleanup, handoff.signal);
        if (intent !== this.intentGeneration || this.api.scopeEpoch !== epoch || episodeSignal?.aborted)
          throw new DOMException("Playback cancelled", "AbortError");
        throw new VideoRecoveryError(effectiveConversion);
      }
      throw error;
    } finally {
      if (this.operation === handoff) this.admitting = false;
    }
    if (this.pending?.intent === intent) {
      this.wantedPlaying = this.pending.playing;
      this.pending = undefined;
    }
    const generation = ++this.generation,
      scope = new AbortController();
    this.operation = scope;
    this.lease = lease;
    if (this.episodeSwitch && lease.id !== this.episodeSwitch.lease.id) this.episodeSwitch.error = undefined;
    if (pendingSoundProof) {
      this.soundPendingConfirmation = {
        ...pendingSoundProof, leaseId: lease.id,
        origin: { ...pendingSoundProof.origin, position: position ?? pendingSoundProof.origin.position },
      };
    }
    this.leaseScopeEpoch = this.api.scopeEpoch;
    this.card = card;
    this.source = source;
    this.selection = selection;
    this.nativeTrackIntent = nativeTracks;
    this.directMode = directMode;
    this.forceGatewayMode = effectiveForceGateway;
    this.conversionMode = effectiveConversion;
    this.sequence = restoreLease?.sequence ?? 0;
    this.started = false;
    this.firstVideo = false;
    this.firstFrameAcknowledged = false;
    this.presentedNotified = false;
    this.videoEvidence = undefined;
    const delivery = lease.delivery!;
    const playlist = this.copiedHtmlPlaylist();
    const autoDirectAttempt = !directMode && !effectiveForceGateway && !safeBaseline && delivery.kind === "direct";
    const enhancedAttempt = !directMode && !safeBaseline && capabilities?.enhanced === true && delivery.kind === "gateway" &&
      effectiveConversion !== "video" && effectiveConversion !== "audio_video" && delivery.video_mode !== "encode";
    const nextFallback: "gateway" | "baseline" | undefined = this.nativeTrackSource()
      ? undefined : autoDirectAttempt ? "gateway" : enhancedAttempt ? "baseline" : undefined;
    this.fallbackStage = sound ? undefined : nextFallback;
    this.fallbackRetry = !sound && nextFallback
      ? {
          card,
          source,
          resume: replacement ? false : resume,
          selection: { ...selection },
        }
      : undefined;
    this.startPosition =
      restoreLease?.position ?? (delivery.position ?? 0) + (delivery.timeline_offset_seconds ?? 0);
    this.schedule();
    this.present({ ...this.player.snapshot });
    this.openingActive = true;
    this.openingError = undefined;
    this.openingFailure = undefined;
    try {
      if (generation !== this.generation || intent !== this.intentGeneration)
        throw new DOMException("Playback cancelled", "AbortError");
      const selectedAudio = delivery.audio_tracks?.find(track => track.selected);
      const selectedText = delivery.subtitle_tracks?.find(track => track.selected);
      const request: RokuOpenPlayerRequest = {
        url: delivery.url,
        kind: delivery.live ? "live" : "vod",
        startAtSeconds: restoreLease ? Math.max(0, restoreLease.position - (delivery.timeline_offset_seconds ?? 0)) : delivery.position ?? 0,
        timelineOffsetSeconds: delivery.timeline_offset_seconds ?? 0,
        timelineDurationSeconds: delivery.duration,
        ...(soundOnlyDelivery(delivery) ? { expectedVideo: false } : {}),
        deliveryMode: delivery.kind === "direct" ? "direct" : "managed",
        deliveryFormat: delivery.format === "original" ? (delivery.container ?? undefined) : delivery.format,
        paused: !this.wantedPlaying,
        // The gateway publishes only the server-selected subtitle rendition.
        // Language carries that presentation intent without passing input-track
        // indices to a native output-track API.
        preferredSubtitleLanguage: selectedText?.language ?? (selectedText ? "und" : undefined),
        ...(delivery.subtitle_tracks && !selectedText ? { textTrackId: null } : {}),
        ...(this.nativeTrackSource() ? {
          ...(!delivery.subtitle_tracks?.length ? {
            preferredSubtitleLanguage: nativeTracks.preferredSubtitleLanguage,
            textTrackId: selection.subtitles_off ? null : nativeTracks.textTrackId,
          } : {}),
          preferredAudioLanguage: selectedAudio?.language ?? nativeTracks.preferredAudioLanguage ?? source.reuse_audio_language,
          ...(!delivery.audio_tracks?.length ? { audioTrackId: nativeTracks.audioTrackId } : {}),
          expectedAudio: delivery.audio_mode === "none" ? false : delivery.audio_mode !== undefined || !!selectedAudio || undefined,
          audioChannels: delivery.audio_mode === "encode" ? 2 : selectedAudio?.channels,
        } : {}),
      };
      const opening = this.player.open(request);
      await (episodeSignal ? inScope(opening, episodeSignal) : opening);
      if (generation !== this.generation || intent !== this.intentGeneration) {
        await this.dropIncoming(lease);
        throw new DOMException("Playback cancelled", "AbortError");
      }
      const refusedAfterOpen = this.takePendingStandIn();
      if (refusedAfterOpen) {
        await this.dropIncoming(lease);
        throw new StandInClipError(refusedAfterOpen);
      }
      if (delivery.kind === "direct" && selection.audio_track === undefined && source.reuse_audio_language) {
        await this.applyRememberedAudio(source.reuse_audio_language);
        if (generation !== this.generation || intent !== this.intentGeneration) {
          await this.dropIncoming(lease);
          throw new DOMException("Playback cancelled", "AbortError");
        }
      }
      await this.applyPlaybackIntent(() => generation === this.generation && intent === this.intentGeneration);
      if (episodeSignal) {
        const timeout = Date.now() + 20_000;
        while (generation === this.generation && intent === this.intentGeneration && epoch === this.api.scopeEpoch &&
               this.lease?.id === lease.id && !this.firstFrameAcknowledged && !this.openingError &&
               !this.pendingStandIn && Date.now() < timeout) {
          await inScope(new Promise(resolve => setTimeout(resolve, 40)), episodeSignal);
        }
      }
      const refusedAfterPlay = this.takePendingStandIn();
      if (refusedAfterPlay) {
        await this.dropIncoming(lease);
        throw new StandInClipError(refusedAfterPlay);
      }
      if (generation !== this.generation || intent !== this.intentGeneration) {
        await this.dropIncoming(lease);
        throw new DOMException("Playback cancelled", "AbortError");
      }
      if (this.openingError) throw this.openingError;
      if (retainedProvider && retainedProviderGeneration === this.providerIntentGeneration &&
          (!retireForSeek || !retainedProvider.scope || retainedProvider.scope === this.providerContext())) {
        void this.applyProviderSubtitle(retainedProvider.selected, retainedProviderGeneration, retainedProvider).catch(() => {});
      }
    } catch (error) {
      if (error instanceof StandInClipError) throw error;
      // A superseded start already dropped its decoder; stopping again here
      // would abort the admission that superseded it.
      const failureFromError = error instanceof PlayerOperationError ? error.toFailure() : undefined;
      const audioFailure = (this.openingFailure as PlayerSnapshot["error"] | undefined)?.reason === "audio-codec" ||
        (error instanceof PlayerOperationError && error.reason === "audio-codec");
      if (audioFailure && this.nativeTrackSource() && !sound && !this.episodeSwitch && generation === this.generation && intent === this.intentGeneration) {
        await this.recoverDiagnosedAudio();
        if (this.soundOutcome === "applied" || this.soundPendingConfirmation) return;
        if (this.soundOutcome === "failed" || this.soundOutcome === "diagnosed") throw new SoundRecoveryError();
        throw new DOMException("Playback cancelled", "AbortError");
      }
      const failure = isPlaylistRefusal(failureFromError) ? failureFromError : this.openingFailure ?? failureFromError;
      const confirmed = generation === this.generation && intent === this.intentGeneration && !isAbortError(error) &&
        playlist && hiddenPlaylistStatus(failure) ? await checkPlaylistRefusal(playlist, scope.signal) : undefined;
      if ((playlist || encoded) && (this.operation !== scope || this.lease?.id !== lease.id || this.generation !== generation))
        throw new DOMException("Playback cancelled", "AbortError");
      if ((playlist || encoded) && (scope.signal.aborted || epoch !== this.api.scopeEpoch || episodeSignal?.aborted || mediaCancelled(failure))) {
        if (generation === this.generation && intent === this.intentGeneration) await this.stopCurrent(false);
        throw new DOMException("Playback cancelled", "AbortError");
      }
      const observed = isPlaylistRefusal(this.openingFailure) ? this.openingFailure : confirmed ?? failure;
      const escalateCompatible =
        !sound &&
        generation === this.generation &&
        intent === this.intentGeneration &&
        !isAbortError(error) &&
        this.canEscalateCompatibleDelivery(observed);
      const canFallback =
        !confirmed?.reason &&
        generation === this.generation &&
        intent === this.intentGeneration &&
        this.fallbackStage !== undefined &&
        !this.firstVideo &&
        !this.started &&
        !isAbortError(error);
      const stage = this.fallbackStage;
      const retry = this.fallbackRetry;
      const retrySelection = escalateCompatible ? this.withSelectedTracks(lease) : selection;
      const retryPosition = this.playbackPosition();
      const waitForRelease = escalateCompatible || canFallback || (encoded && !isAbortError(error));
      if (generation === this.generation && intent === this.intentGeneration) {
        if (waitForRelease) {
          try { await this.stopCurrent(true); } catch { /* dead decoder already errored */ }
        } else {
          await this.stopCurrent(false);
        }
      }
      if (waitForRelease &&
          (intent !== this.intentGeneration || epoch !== this.api.scopeEpoch || episodeSignal?.aborted))
        throw new DOMException("Playback cancelled", "AbortError");
      if (escalateCompatible) {
        return await this.startInternal(card, source, false, {
          position: retryPosition, selection: retrySelection, forceGateway: true, conversion: "video",
          preservedProvider: retainedProvider, isFallback: true, preserveIntent: true, episodeSignal,
        });
      }
      if (canFallback && stage && retry) {
        return await this.startInternal(retry.card, retry.source, retry.resume, {
          position: retryPosition, selection: retry.selection,
          safeBaseline: stage === "baseline", forceGateway: stage === "gateway",
          isFallback: true, preserveIntent: true, episodeSignal,
        });
      }
      if (encoded && !isAbortError(error)) throw new VideoRecoveryError(effectiveConversion, error);
      if (confirmed) throw new PlayerOperationError(confirmed.code, confirmed.message, undefined, confirmed.reason);
      throw error;
    } finally {
      if (generation === this.generation) {
        this.openingActive = false;
        this.openingError = undefined;
        this.openingFailure = undefined;
      }
    }
  }
  private async applyRememberedAudio(language: string): Promise<void> {
    if (!this.player.capabilities.canSelectAudioTrack) return;
    try {
      await this.player.loadAudioTracks?.();
      const id = rememberedAudioTrackId(this.player.snapshot.tracks, language);
      if (id) await this.player.selectAudioTrack(id);
    } catch {
      return;
    }
  }
  /** Stop and release a decoder whose start a newer intent superseded. */
  private async dropIncoming(lease: Lease): Promise<void> {
    if (this.lease?.id !== lease.id) return;
    this.lease = undefined;
    this.leaseScopeEpoch = undefined;
    this.card = undefined;
    this.source = undefined;
    this.retireHeartbeat();
    try { await this.player.stop(); } catch { /* the decoder may already be closed */ }
    await this.api.release(`/api/playback/${segment(lease.id)}`);
  }
  /** Seek without losing the current track selection, direct-play mode, or
   * paused intent. Prefers instant local engine seek for direct play, gateway
   * range-proxied MP4s, and in-buffer HLS windows before falling back to a
   * server session teardown and re-admission. */
  async seek(
    positionSeconds: number,
    paused = !this.wantedPlaying,
  ): Promise<void> {
    if (!this.lease || !this.card || !this.source) return;
    this.wantedPlaying = !paused;
    const delivery = this.lease.delivery;
    const duration = this.player.snapshot.time.durationSeconds ?? delivery?.duration ?? null;
    const clampedTarget = Math.max(
      0,
      typeof duration === "number" && Number.isFinite(duration) && duration > 0
        ? Math.min(duration, positionSeconds)
        : positionSeconds,
    );
    if (this.started && delivery && !delivery.live) {
      const isDirectOrRangeProxied =
        delivery.kind === "direct" ||
        (delivery.kind === "gateway" &&
          (delivery.mode === "direct" ||
            delivery.format?.toLowerCase() === "mp4" ||
            /\.(?:mp4|m4v|mov|mkv|webm)(?:[?#]|$)/i.test(delivery.url)));
      const timelineOffset = Number(delivery.timeline_offset_seconds) || 0;
      const bufferedRanges = this.player.snapshot.time.bufferedRanges ?? [];
      const inBufferedWindow =
        delivery.kind === "gateway" &&
        clampedTarget >= timelineOffset &&
        bufferedRanges.some(
          (range) => clampedTarget >= range.start + 0.25 && clampedTarget <= range.end - 1.0,
        );
      if (isDirectOrRangeProxied || inBufferedWindow) {
        try {
          this.providerCaption?.discontinuity();
          await this.player.seek(clampedTarget);
          if (this.wantedPlaying && this.player.snapshot.state === "paused") {
            await this.player.play().catch(() => {});
          } else if (!this.wantedPlaying && this.player.snapshot.state === "playing") {
            await this.player.pause().catch(() => {});
          }
          this.lastProgress = Date.now();
          this.event(this.wantedPlaying ? "start" : "pause");
          this.present(this.player.snapshot);
          return;
        } catch {
          // Local engine seek failed; fall back cleanly to server re-admission.
        }
      }
    }
    const held = { time: { ...(this.seekView?.time ?? this.player.snapshot.time), positionSeconds: clampedTarget }, actions: this.actions, lease: this.lease, opened: false };
    const selection = this.nativeTrackSource() ? this.withSelectedTracks(this.lease) : this.selection;
    const opening = this.start(
      this.card, this.source, false, clampedTarget, selection,
      undefined, this.directMode, false, true, false, this.forceGatewayMode, true,
    );
    this.seekView = held;
    this.present(this.player.snapshot);
    let completed = false;
    try { await opening; completed = true; }
    finally {
      if (this.seekView === held) {
        if (!completed) this.seekView = undefined;
        held.opened = true;
        if (this.lease) this.present(this.player.snapshot);
        else this.seekView = undefined;
      }
    }
  }

  async stop() {
    await this.stopPlayback(true);
  }
  private async stopPlayback(clearSuspended: boolean) {
    const transfer = this.episodeSwitch;
    if (transfer) {
      transfer.retired = true;
      this.episodeSwitch = undefined;
      if (transfer.parked && this.lease?.id !== transfer.lease.id) {
        void this.api.release(`/api/playback/${segment(transfer.lease.id)}`).catch(() => {});
      }
    }
    this.clearSoundRecovery();
    this.soundAttempted = false;
    if (clearSuspended) this.suspended = undefined;
    this.providerIntentGeneration++;
    this.seekView = undefined;
    this.pendingStandIn = undefined;
    this.externalIntent++;
    this.fallbackInProgress = false;
    this.pending = undefined;
    this.transitionHeld = false;
    this.intentGeneration++;
    this.sourceRetry = undefined;
    this.directMode = false;
    this.forceGatewayMode = false;
    this.conversionMode = undefined;
    this.videoAspect.reset(true);
    void this.player.setPictureMode?.("fit")?.catch(() => {});
    await this.stopCurrent(false);
    void this.subtitleTimingMemory.flush();
    this.setTransitionMute(false);
  }
  flushProgress(): Promise<void> {
    const captured = this.events;
    return captured.then(() => {});
  }
  /** Cancel an incoming admission without stopping its outgoing picture. */
  cancelPendingStart(): boolean {
    if (!this.admitting) return false;
    this.pending = undefined;
    this.intentGeneration++;
    this.operation?.abort();
    if (this.lease) {
      this.operation = new AbortController();
      this.admitting = false;
    }
    return true;
  }
  private async stopCurrent(waitForControl: boolean, keepPicture = false, keepLeaseId?: string) {
    this.clearStallWatchdogs();
    this.providerOperation++;
    this.pendingProviderCaption?.dispose();
    this.pendingProviderCaption = undefined;
    this.providerCaption?.rememberTiming();
    this.retireEmbeddedTiming(false);
    this.embeddedDelays = new WeakMap();
    this.providerCaption?.dispose();
    this.providerCaption = undefined;
    this.embeddedCaptionSuppressed = false;
    this.onSubtitleSync?.(undefined);
    this.onSubtitleCue?.("");
    this.transitionHeld = false;
    this.firstVideo = false;
    this.presentedNotified = false;
    this.videoEvidence = undefined;
    this.fallbackStage = undefined;
    this.fallbackRetry = undefined;
    this.openingActive = false;
    this.openingError = undefined;
    this.openingFailure = undefined;
    // Silent on this JS turn: a native stop may wait for a pending seek, and
    // the picture it keeps for a managed seek must not be hidden.
    if (!keepPicture) this.hideUntilFrame();
    if (!this.video.paused) {
      try { this.video.pause(); } catch { /* native surfaces own the media element */ }
    }
    this.generation++;
    this.operation?.abort();
    this.retireHeartbeat();
    // Observation bookkeeping must never prevent the platform decoder stopping.
    try {
      if (this.player.snapshot.state !== "ended") this.event("stop");
    } catch {
      /* the view/auth scope may already be retired */
    }
    const lease = this.lease;
    this.lease = undefined;
    this.leaseScopeEpoch = undefined;
    this.card = undefined;
    this.source = undefined;
    this.selection = {};
    this.nativeTrackIntent = {};
    let stopping: Promise<void>;
    try { stopping = this.player.stop(); }
    catch (error) { stopping = Promise.reject(error); }
    const cleanup = async () => {
      if (lease && lease.id !== keepLeaseId) await this.api.release(`/api/playback/${segment(lease.id)}`);
      await this.events.catch(() => {});
    };
    const cleaned = cleanup();
    const complete = Promise.all([stopping, cleaned]);
    // Native Stop may wait for a pending seek; Back must still retire its lease and view.
    if (waitForControl) await complete.finally(() => cleaned);
    else void complete.catch(() => {});
  }
  async dispose() {
    this.clearStallWatchdogs();
    this.videoAspect.dispose();
    this.video.removeEventListener("loadeddata", this.videoHint);
    this.video.removeEventListener("canplay", this.videoHint);
    this.video.removeEventListener("timeupdate", this.videoHint);
    this.video.removeEventListener("playing", this.videoPlaying);
    this.video.removeEventListener("resize", this.videoHint);
    clearTimeout(this.frameTimer);
    document.removeEventListener("visibilitychange", this.foreground);
    window.removeEventListener("keydown", this.interaction, true);
    window.removeEventListener("pointerdown", this.interaction, true);
    this.unsubscribe();
    await this.stop();
    await this.player.dispose();
  }
}
