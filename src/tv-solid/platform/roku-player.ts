/**
 * Native SceneGraph Video backend for the shared playback controller.
 *
 * The shared RemotePlayback owns the lease, heartbeats, events and resume
 * policy. This adapter only translates its Player contract to the host's
 * native Video node.
 */
import {
  EMPTY_TRACKS,
  IDLE_SNAPSHOT,
  PlayerOperationError,
  type Player,
  type PlayerCapabilities,
  type PlayerListener,
  type PlayerFailure,
  type PlayerSnapshot,
  type PlayerState,
} from "../../../vendor/video/src/types";
import * as nativeVideo from "../../../roku/src/roku/video";
import type { RokuAudioOutput } from "../../../roku/src/roku/capabilities";
import { runtimeObserver } from "./runtime-observation";
import type { RokuDecoderFacts, RokuOpenPlayerRequest } from "./roku-open-request";
import { tracksFromRokuTracks } from "./roku-tracks";

function mapState(value: string): PlayerState {
  switch (String(value || "")) {
    case "playing":
      return "playing";
    case "paused":
      return "paused";
    case "buffering":
      return "buffering";
    case "finished":
    case "ended":
      return "ended";
    case "error":
      return "error";
    case "stopped":
      return "stopped";
    case "loading":
      return "opening";
    default:
      return "ready";
  }
}

function resolveRokuStreamFormat(request: RokuOpenPlayerRequest): string {
  const fmt = request.deliveryFormat?.toLowerCase();
  if (fmt === "mp4" || fmt === "m4v" || fmt === "mov") return "mp4";
  if (fmt === "mkv") return "mkv";
  if (fmt === "dash") return "dash";
  if (fmt === "hls") return "hls";
  if (/\.(?:mp4|m4v|mov)(?:[?#]|$)/i.test(request.url)) return "mp4";
  if (/\.mkv(?:[?#]|$)/i.test(request.url)) return "mkv";
  if (/\.mpd(?:[?#]|$)/i.test(request.url)) return "dash";
  if (/\.m3u8(?:[?#]|$)/i.test(request.url)) return "hls";
  if (request.kind === "live") return "hls";
  return request.deliveryMode === "direct" ? "mp4" : "hls";
}

const AUDIO_MISSING_GRACE_MS = 1500;
const AUDIO_UNKNOWN_GRACE_MS = 2500;
const INITIAL_MANAGED_AUDIO_GRACE_MS = 5000;
const PLAY_TIMEOUT_MS = 15000;

function activeAudioPath(format: string, output: RokuAudioOutput | undefined, channels?: number): boolean {
  if (format === "ac3") {
    return channels !== undefined && channels <= 6 &&
      (output?.ac3?.decode === true || (output?.passthrough_active === true && output.ac3?.passthrough === true));
  }
  if (format === "eac3") {
    const limit = Math.max(output?.eac3?.decode_channels ?? 0,
      output?.passthrough_active === true ? output.eac3?.passthrough_channels ?? 0 : 0);
    return channels !== undefined && channels <= limit;
  }
  return !["ac4", "dts", "mat"].includes(format);
}

function reportsFormat(format: string): boolean {
  return format !== "" && format !== "none" && format !== "unknown";
}

function nativeFailure(message = ""): PlayerOperationError {
  if (/\b406\b|not acceptable|compatible_delivery_required/i.test(message)) {
    return new PlayerOperationError("unsupported-format", "Roku could not play this delivery format.", undefined, "container");
  }
  if (/\bHTTP (?:401|403)\b/i.test(message)) {
    return new PlayerOperationError("authorization-failed", "Roku could not access this stream.", undefined, "authorization");
  }
  if (/\bHTTP (?:404|410)\b/i.test(message)) {
    return new PlayerOperationError("expired-source", "This stream is no longer available.");
  }
  if (/audio (?:codec|format).*unsupported|(?:decode|decoding).*audio|audio.*(?:decode|decoding)/i.test(message)) {
    return new PlayerOperationError("unsupported-format", "Roku could not decode this stream's audio.", undefined, "audio-codec");
  }
  if (/video (?:codec|format).*unsupported|(?:decode|decoding).*video|video.*(?:decode|decoding)/i.test(message)) {
    return new PlayerOperationError("unsupported-format", "Roku could not decode this stream's video.", undefined, "video-codec");
  }
  if (/\bHTTP (?:408|5\d\d)\b|connection|timed out/i.test(message)) {
    return new PlayerOperationError("connection-failed", "Roku lost its connection to this stream.", undefined, "network");
  }
  return new PlayerOperationError("unknown", "Roku could not decode this source.");
}
const SEEK_TARGET_TIMEOUT_MS = 3000;
const SEEK_LANDING_TOLERANCE_SECONDS = 2.5;

export class RokuPlayer implements Player, RokuDecoderFacts {
  readonly capabilities: PlayerCapabilities = {
    platform: "html5",
    engine: "roku-native",
    directNative: "supported",
    adaptiveStreaming: "supported",
    drm: "unsupported",
    canPause: true,
    canSeek: true,
    canSelectAudioTrack: true,
    canSelectTextTrack: true,
    canDisableTextTrack: true,
    canUseCookies: false,
    canUseUserAgent: false,
    limitations: [],
  };

  private listeners = new Set<PlayerListener>();
  private latest: PlayerSnapshot = { ...IDLE_SNAPSHOT, sessionId: 1 };
  private detach: () => void;
  private timelineOffset = 0;
  private timelineDuration: number | null = null;
  private seekTarget: number | null = null;
  private activeTransport: "hls" | "file" = "hls";
  private openGeneration = 0;
  private active = false;
  private opening = false;
  private openingFailure: Error | undefined;
  private openedAt = 0;
  private didStartDecoder = false;
  private canSamplePresentation: boolean | undefined;
  private didConfirmAudio = false;
  private initialPosition = 0;
  private firstFrameMs: number | undefined;
  private expectedAudio: boolean | undefined;
  private audioChannels: number | undefined;
  private wantedAudioId: string | undefined;
  private initialManagedAudio = false;
  private audioCheckStartedAt: number | undefined;
  private lastNativeState: PlayerState = "idle";
  private audioObserved = false;
  private audioTimer: ReturnType<typeof setTimeout> | undefined;
  private audioFailure: PlayerFailure | undefined;
  private paused = false;
  private playingAttempt: { promise: Promise<void>; finish: (error?: Error) => void } | undefined;
  private seekTargetAt = 0;
  private seekBaselineNative: number | null = null;

  constructor() {
    this.detach = nativeVideo.subscribe((event) => {
      if (!this.active) return;
      const reportedState = mapState(event.state);
      this.lastNativeState = reportedState;
      const tracks = event.tracks ? tracksFromRokuTracks(event.tracks) : this.latest.tracks;
      const audioFormat = (event.audioFormat ?? "").trim().toLowerCase();
      const detectedAudio = reportsFormat(audioFormat);
      if (tracks.audio.length || event.tracks?.selectedAudioId || detectedAudio) this.audioObserved = true;
      const selected = !this.wantedAudioId || this.wantedAudioId === tracks.selectedAudioId;
      const actualTrack = event.tracks?.audio.find(track => track.id === tracks.selectedAudioId);
      const compatible = activeAudioPath(audioFormat, event.audioOutput, actualTrack?.channels ?? this.audioChannels);
      const checkingOutput = event.audioObservationPending ||
        (event.audioOutputChecking && (audioFormat === "ac3" || audioFormat === "eac3"));
      const playableAudio = detectedAudio && selected && compatible && !checkingOutput;
      const incompatible = !compatible && !checkingOutput;
      this.didConfirmAudio = playableAudio && (reportedState === "playing" || reportedState === "paused");
      const checkAudio = (this.expectedAudio ?? this.audioObserved) && !this.paused && event.muted !== true;
      const audioPending = reportedState === "playing" && checkAudio && !playableAudio;
      if (reportedState === "playing" || event.decoderStarted) this.didStartDecoder = true;
      this.canSamplePresentation = event.presentationSampling;
      const pictureObserved = event.videoPresented ||
        (this.canSamplePresentation === false && reportedState === "playing" && reportsFormat(event.videoFormat ?? "") &&
          this.timelineOffset + (Number(event.position) || 0) > this.initialPosition);
      if (this.didStartDecoder && this.firstFrameMs === undefined && pictureObserved) {
        this.firstFrameMs = Math.max(0, Date.now() - this.openedAt);
      }
      if (audioPending && !this.audioTimer && !this.audioFailure) {
        const reason = incompatible ? "output-unsupported" : !selected ? "track-unconfirmed" : audioFormat === "none" ? "no-playable-audio" : "decoder-metadata-pending";
        const wait = this.initialManagedAudio && !incompatible ? INITIAL_MANAGED_AUDIO_GRACE_MS
          : audioFormat === "none" || incompatible ? AUDIO_MISSING_GRACE_MS : AUDIO_UNKNOWN_GRACE_MS;
        this.audioCheckStartedAt = Date.now();
        this.audioTimer = setTimeout(() => {
          this.audioTimer = undefined;
          this.failAudio(reason);
        }, wait);
      } else if (!audioPending) {
        if (playableAudio && reportedState === "playing") {
          if (this.audioCheckStartedAt !== undefined || this.initialManagedAudio) this.reportAudio("confirmed");
          this.initialManagedAudio = false;
        }
        this.clearAudioTimer();
      }
      const state = reportedState === "playing"
        ? this.audioFailure && checkAudio ? "error" : audioPending ? "buffering" : this.paused ? "paused" : "playing"
        : reportedState;
      const nativePosition = Number(event.position) || 0;
      const nativeDuration = Number(event.duration) || 0;
      let positionSeconds = this.timelineOffset + nativePosition;
      const durationSeconds =
        this.timelineDuration ??
        (nativeDuration > 0 ? this.timelineOffset + nativeDuration : null);
      // A native seek clears the decoder before the new position is reported;
      // hold the requested title time until the host acknowledges it.
      if (this.seekTarget !== null) {
        if (reportedState === "playing" && this.seekBaselineNative === null) {
          this.seekBaselineNative = nativePosition;
        }
        const landed =
          (reportedState === "playing" || reportedState === "paused") &&
          Math.abs(positionSeconds - this.seekTarget) <=
            SEEK_LANDING_TOLERANCE_SECONDS;
        const expired =
          (reportedState === "playing" || reportedState === "paused") &&
          this.seekTargetAt > 0 &&
          Date.now() - this.seekTargetAt > SEEK_TARGET_TIMEOUT_MS;
        const advanced =
          reportedState === "playing" &&
          this.seekBaselineNative !== null &&
          nativePosition > this.seekBaselineNative + 0.25;
        if (landed || expired || advanced) {
          this.seekTarget = null;
          this.seekTargetAt = 0;
          this.seekBaselineNative = null;
        } else {
          positionSeconds = this.seekTarget;
        }
      }
      // Firmware may finish between one-second clock notifications. The
      // known VOD end is authoritative for the UI and completion observation.
      if (state === "ended" && this.latest.kind === "vod" && durationSeconds !== null && Number.isFinite(durationSeconds)) {
        this.seekTarget = null;
        this.seekTargetAt = 0;
        this.seekBaselineNative = null;
        positionSeconds = durationSeconds;
      }
      const bufferedRanges = (event.bufferedRanges ?? []).map(range => ({
        start: Math.max(0, this.timelineOffset + range.start),
        end: Math.min(durationSeconds ?? Infinity, this.timelineOffset + range.end),
      })).filter(range => range.end > range.start);
      const failure = reportedState === "error" ? nativeFailure(event.error) : undefined;
      this.latest = {
        ...this.latest,
        state,
        time: { positionSeconds, durationSeconds, bufferedRanges },
        tracks,
        diagnostics: this.didStartDecoder ? {
          engine: "native-html",
          transport: this.activeTransport,
          networkTransport: "native-http",
          ...(this.firstFrameMs !== undefined ? { firstFrameMs: this.firstFrameMs } : {}),
          ...(this.canSamplePresentation === false && positionSeconds > this.initialPosition && state === "playing"
            ? { presentationEvidence: "media-progress" } : {}),
          ...(playableAudio && /^[a-z][a-z0-9_]{0,15}$/.test(audioFormat) ? { audioCodec: audioFormat } : {}),
        } : undefined,
        error: failure?.toFailure() ?? (checkAudio ? this.audioFailure ?? null : null),
      };
      if (failure && (this.opening || this.playingAttempt)) {
        if (this.opening) this.openingFailure = failure;
        this.playingAttempt?.finish(failure);
        return;
      }
      if (state === "playing") this.playingAttempt?.finish();
      this.emit();
    });
  }

  private clearAudioTimer(): void {
    if (this.audioTimer !== undefined) clearTimeout(this.audioTimer);
    this.audioTimer = undefined;
    this.audioCheckStartedAt = undefined;
  }

  private resetAudioCheck(): void {
    this.clearAudioTimer();
    this.audioFailure = undefined;
  }

  private reportAudio(result: string) {
    const at = Date.now();
    runtimeObserver()?.({
      phase: "roku-audio-check", at, result,
      latencyMs: Math.max(0, at - (this.audioCheckStartedAt ?? this.openedAt)),
    });
  }

  private failAudio(reason: string): void {
    this.reportAudio(reason);
    const error = new PlayerOperationError(
      "unsupported-format", "Roku could not decode this stream's audio.", undefined, "audio-codec",
    );
    this.audioFailure = error.toFailure();
    this.latest = { ...this.latest, state: "error", error: this.audioFailure };
    if (this.playingAttempt) this.playingAttempt.finish(error);
    else this.emit();
  }

  private emit() {
    this.listeners.forEach((listener) => {
      try {
        listener(this.latest);
      } catch (error) {
        console.error("ROKU_PLAYER listener failure " + String(error));
      }
    });
  }

  get decoderStarted(): boolean { return this.didStartDecoder; }
  get presentationSampling(): boolean | undefined { return this.canSamplePresentation; }
  get audioConfirmed(): boolean { return this.didConfirmAudio; }

  get snapshot(): PlayerSnapshot {
    return this.latest;
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async open(request: RokuOpenPlayerRequest): Promise<void> {
    const generation = ++this.openGeneration;
    this.playingAttempt?.finish(new DOMException("Playback replaced", "AbortError"));
    this.resetAudioCheck();
    this.active = true;
    this.opening = true;
    this.openingFailure = undefined;
    this.openedAt = Date.now();
    this.didStartDecoder = false;
    this.canSamplePresentation = undefined;
    this.didConfirmAudio = false;
    this.firstFrameMs = undefined;
    this.expectedAudio = request.expectedAudio ?? (request.deliveryMode === "direct" ? true : undefined);
    this.audioObserved = false;
    this.audioChannels = request.audioChannels && request.audioChannels > 0 ? request.audioChannels : undefined;
    this.wantedAudioId = request.audioTrackId;
    this.initialManagedAudio = request.deliveryMode === "managed";
    this.paused = request.paused === true;
    this.timelineOffset = Number(request.timelineOffsetSeconds) || 0;
    this.initialPosition = this.timelineOffset + (Number(request.startAtSeconds) || 0);
    this.timelineDuration =
      Number(request.timelineDurationSeconds) > 0
        ? Number(request.timelineDurationSeconds)
        : null;
    this.seekTarget = null;
    this.seekTargetAt = 0;
    this.seekBaselineNative = null;
    this.latest = {
      ...this.latest,
      state: "opening",
      kind: request.kind,
      tracks: EMPTY_TRACKS,
      diagnostics: undefined,
      error: null,
      time: {
        positionSeconds: this.initialPosition,
        durationSeconds: this.timelineDuration,
        bufferedRanges: [],
      },
    };
    this.emit();
    const streamFormat = resolveRokuStreamFormat(request);
    this.activeTransport = streamFormat === "mp4" || streamFormat === "mkv" ? "file" : "hls";
    const startAt = request.kind !== "live" && Number(request.startAtSeconds) > 0 ? Number(request.startAtSeconds) : 0;
    try {
      await nativeVideo.init();
      if (generation !== this.openGeneration) throw new DOMException("Playback replaced", "AbortError");
      await nativeVideo.load({
        streamUrl: request.url,
        streamFormat,
        ...(startAt > 0 ? { startAtSeconds: startAt } : {}),
        live: request.kind === "live",
        paused: request.paused,
        expectedAudio: this.expectedAudio,
        captionsEnabled: request.textTrackId !== null &&
          (request.textTrackId !== undefined || request.preferredSubtitleLanguage !== undefined),
        preferredSubtitleLanguage: request.preferredSubtitleLanguage,
        textTrackId: request.textTrackId,
        preferredAudioLanguage: request.preferredAudioLanguage,
        audioTrackId: request.audioTrackId,
      });
      if (generation !== this.openGeneration)
        throw new DOMException("Playback replaced", "AbortError");
      if (this.openingFailure) throw this.openingFailure;
    } finally {
      if (generation === this.openGeneration) this.opening = false;
    }
    if (request.paused) {
      // PlayStart is on the ContentNode; seeking here double-seeks the decoder.
      nativeVideo.pause();
    }
  }

  play(): Promise<void> {
    if (this.playingAttempt) return this.playingAttempt.promise;
    if (this.latest.state === "playing" && !this.paused) return Promise.resolve();
    this.paused = false;
    this.didConfirmAudio = false;
    this.resetAudioCheck();
    let finish!: (error?: Error) => void;
    const promise = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new PlayerOperationError("prepare-failed", "Roku playback did not start.")), PLAY_TIMEOUT_MS);
      finish = (error) => {
        clearTimeout(timer);
        this.playingAttempt = undefined;
        if (error) {
          this.clearAudioTimer();
          reject(error);
        } else {
          resolve();
        }
      };
    });
    this.playingAttempt = { promise, finish };
    nativeVideo.play();
    return promise;
  }

  async setMuted(muted: boolean): Promise<void> {
    nativeVideo.setMuted(muted);
  }

  async pause(): Promise<void> {
    this.paused = true;
    this.resetAudioCheck();
    this.playingAttempt?.finish(new DOMException("Playback paused", "AbortError"));
    nativeVideo.pause();
  }

  async seek(positionSeconds: number): Promise<void> {
    const target = Math.max(0, Number(positionSeconds) || 0);
    this.resetAudioCheck();
    this.didConfirmAudio = false;
    this.seekTarget = target;
    this.seekTargetAt = Date.now();
    this.seekBaselineNative = null;
    this.latest = {
      ...this.latest,
      time: {
        ...this.latest.time,
        positionSeconds: target,
      },
    };
    this.emit();
    nativeVideo.seek(Math.max(0, target - this.timelineOffset));
  }

  async stop(): Promise<void> {
    const generation = ++this.openGeneration;
    this.opening = false;
    this.openingFailure = undefined;
    this.active = false;
    this.didStartDecoder = false;
    this.canSamplePresentation = undefined;
    this.didConfirmAudio = false;
    this.playingAttempt?.finish(new DOMException("Playback stopped", "AbortError"));
    this.resetAudioCheck();
    await nativeVideo.destroy();
    if (generation !== this.openGeneration) return;
    this.timelineOffset = 0;
    this.timelineDuration = null;
    this.seekTarget = null;
    this.seekTargetAt = 0;
    this.seekBaselineNative = null;
    this.latest = { ...this.latest, state: "stopped", error: null };
    this.emit();
  }

  async dispose(): Promise<void> {
    await this.stop();
    this.detach();
    this.listeners.clear();
    this.latest = { ...this.latest, state: "disposed" };
  }

  async selectAudioTrack(id: string): Promise<void> {
    const track = this.latest.tracks.audio.find(candidate => candidate.id === id);
    if (!track || !track.available) {
      throw new PlayerOperationError("unsupported-operation", "That audio track is not available in this stream.");
    }
    this.wantedAudioId = track.id;
    this.didConfirmAudio = false;
    this.audioChannels = undefined;
    this.resetAudioCheck();
    if (this.lastNativeState !== "playing" || this.paused) {
      await nativeVideo.selectAudioTrack(track.id);
      return;
    }
    const generation = this.openGeneration;
    await nativeVideo.selectAudioTrack(track.id);
    if (generation !== this.openGeneration) throw new DOMException("Playback replaced", "AbortError");
    if (this.latest.tracks.selectedAudioId === track.id && this.latest.state === "playing") return;
    await new Promise<void>((resolve, reject) => {
      const unsubscribe = this.subscribe(snapshot => {
        if (generation !== this.openGeneration) finish(new DOMException("Playback replaced", "AbortError"));
        else if (snapshot.error) finish(new PlayerOperationError(snapshot.error.code, snapshot.error.message, undefined, snapshot.error.reason));
        else if (snapshot.tracks.selectedAudioId === track.id && snapshot.state === "playing") finish();
        else if (this.wantedAudioId !== track.id) finish(new DOMException("Audio selection replaced", "AbortError"));
      });
      const timer = setTimeout(() => finish(new PlayerOperationError(
        "unsupported-format", "Roku could not play the selected audio track.", undefined, "audio-codec",
      )), INITIAL_MANAGED_AUDIO_GRACE_MS + AUDIO_MISSING_GRACE_MS);
      const finish = (error?: Error) => {
        clearTimeout(timer);
        unsubscribe();
        if (error) reject(error);
        else resolve();
      };
    });
  }

  async selectTextTrack(id: string | null): Promise<void> {
    if (id === null) {
      await nativeVideo.selectTextTrack(null);
      this.latest = {
        ...this.latest,
        tracks: { ...this.latest.tracks, selectedTextId: null },
      };
      this.emit();
      return;
    }
    const track = this.latest.tracks.text.find(candidate => candidate.id === id);
    if (!track || !track.available) {
      throw new PlayerOperationError("unsupported-operation", "That subtitle track is not available in this stream.");
    }
    await nativeVideo.selectTextTrack(track.id);
    this.latest = {
      ...this.latest,
      tracks: { ...this.latest.tracks, selectedTextId: track.id },
    };
    this.emit();
  }
}

export function createRokuPlayer(): Player {
  return new RokuPlayer();
}
