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
  type OpenPlayerRequest,
  type Player,
  type PlayerCapabilities,
  type PlayerListener,
  type PlayerFailure,
  type PlayerSnapshot,
  type PlayerState,
} from "../../../vendor/video/src/types";
import * as nativeVideo from "../../../roku/src/roku/video";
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

function resolveRokuStreamFormat(request: OpenPlayerRequest): string {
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
const PLAY_TIMEOUT_MS = 15000;

function nativeFailure(message = "Roku could not decode this source."): PlayerOperationError {
  if (/\b406\b|not acceptable|compatible_delivery_required/i.test(message)) {
    return new PlayerOperationError("unsupported-format", message, undefined, "container");
  }
  return new PlayerOperationError("unknown", message);
}
const SEEK_TARGET_TIMEOUT_MS = 3000;
const SEEK_LANDING_TOLERANCE_SECONDS = 2.5;

export class RokuPlayer implements Player {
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
  private firstFrameMs: number | undefined;
  private expectedAudio: boolean | undefined;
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
      const tracks = event.tracks ? tracksFromRokuTracks(event.tracks) : this.latest.tracks;
      const audioFormat = (event.audioFormat ?? "").trim().toLowerCase();
      const playableAudio = audioFormat !== "" && audioFormat !== "none" && audioFormat !== "unknown";
      if (tracks.audio.length || event.tracks?.selectedAudioId || playableAudio) this.audioObserved = true;
      const checkAudio = (this.expectedAudio ?? this.audioObserved) && !this.paused;
      const audioPending = reportedState === "playing" && checkAudio && !playableAudio;
      if (reportedState === "playing" && this.firstFrameMs === undefined) {
        this.firstFrameMs = Math.max(0, Date.now() - this.openedAt);
      }
      if (audioPending && !this.audioTimer && !this.audioFailure) {
        this.audioTimer = setTimeout(() => {
          this.audioTimer = undefined;
          this.failAudio();
        }, audioFormat === "none" ? AUDIO_MISSING_GRACE_MS : AUDIO_UNKNOWN_GRACE_MS);
      } else if (!audioPending) {
        this.clearAudioTimer();
      }
      const state = reportedState === "playing"
        ? this.audioFailure ? "error" : audioPending ? "buffering" : this.paused ? "paused" : "playing"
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
        diagnostics: this.firstFrameMs === undefined ? undefined : {
          engine: "native-html",
          transport: this.activeTransport,
          networkTransport: "native-http",
          firstFrameMs: this.firstFrameMs,
          ...(playableAudio ? { audioCodec: audioFormat } : {}),
        },
        error: failure?.toFailure() ?? this.audioFailure ?? null,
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
  }

  private resetAudioCheck(): void {
    this.clearAudioTimer();
    this.audioFailure = undefined;
  }

  private failAudio(): void {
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

  get snapshot(): PlayerSnapshot {
    return this.latest;
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async open(request: OpenPlayerRequest): Promise<void> {
    const generation = ++this.openGeneration;
    this.playingAttempt?.finish(new DOMException("Playback replaced", "AbortError"));
    this.resetAudioCheck();
    this.active = true;
    this.opening = true;
    this.openingFailure = undefined;
    this.openedAt = Date.now();
    this.firstFrameMs = undefined;
    this.expectedAudio = request.expectedAudio ?? (request.deliveryMode === "direct" ? true : undefined);
    this.audioObserved = false;
    this.paused = request.paused === true;
    this.timelineOffset = Number(request.timelineOffsetSeconds) || 0;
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
        positionSeconds:
          this.timelineOffset + (Number(request.startAtSeconds) || 0),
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
        captionsEnabled: request.preferredSubtitleLanguage !== undefined && request.textTrackId !== null,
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

  async pause(): Promise<void> {
    this.paused = true;
    this.resetAudioCheck();
    this.playingAttempt?.finish(new DOMException("Playback paused", "AbortError"));
    nativeVideo.pause();
  }

  async seek(positionSeconds: number): Promise<void> {
    const target = Math.max(0, Number(positionSeconds) || 0);
    this.resetAudioCheck();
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
    this.openGeneration++;
    this.opening = false;
    this.openingFailure = undefined;
    this.active = false;
    this.playingAttempt?.finish(new DOMException("Playback stopped", "AbortError"));
    this.resetAudioCheck();
    await nativeVideo.destroy();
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
    await nativeVideo.selectAudioTrack(track.id);
    this.latest = {
      ...this.latest,
      tracks: { ...this.latest.tracks, selectedAudioId: track.id },
    };
    this.emit();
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
