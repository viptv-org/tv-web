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

const SILENT_AUDIO_FORMATS = new Set(["", "none", "unknown"]);
const SILENT_AUDIO_GRACE_MS = 1500;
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
  private activeDeliveryMode: "direct" | "managed" = "managed";
  private latestAudioFormat = "";
  private openGeneration = 0;
  private opening = false;
  private openingFailure: Error | undefined;
  private audioConfirmed = false;
  private awaitingAudioConfirmation = false;
  private seekTargetAt = 0;
  private seekBaselineNative: number | null = null;

  constructor() {
    this.detach = nativeVideo.subscribe((event) => {
      const audioFormat = (event.audioFormat ?? "").toLowerCase();
      this.latestAudioFormat = audioFormat;
      const audioMissing = SILENT_AUDIO_FORMATS.has(audioFormat);
      if (!audioMissing) this.audioConfirmed = true;
      const reportedState = mapState(event.state);
      const state =
        reportedState === "playing" &&
        audioMissing &&
        !this.audioConfirmed &&
        (this.opening || this.awaitingAudioConfirmation)
          ? "buffering"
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
        if (state === "playing" && this.seekBaselineNative === null) {
          this.seekBaselineNative = nativePosition;
        }
        const landed =
          (state === "playing" || state === "paused") &&
          Math.abs(positionSeconds - this.seekTarget) <=
            SEEK_LANDING_TOLERANCE_SECONDS;
        const expired =
          (state === "playing" || state === "paused") &&
          this.seekTargetAt > 0 &&
          Date.now() - this.seekTargetAt > SEEK_TARGET_TIMEOUT_MS;
        const advanced =
          state === "playing" &&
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
      this.latest = {
        ...this.latest,
        state,
        time: {
          positionSeconds,
          durationSeconds,
          bufferedRanges,
        },
        ...(event.tracks ? { tracks: tracksFromRokuTracks(event.tracks) } : {}),
        diagnostics:
          state === "playing"
            ? {
                engine: "native-html",
                transport: this.activeTransport,
                networkTransport: "native-http",
                firstFrameMs: 0,
              }
            : this.latest.diagnostics,
        error: event.error
          ? /\b406\b|not acceptable|compatible_delivery_required/i.test(String(event.error))
            ? { code: "unsupported-format", message: String(event.error), reason: "container" }
            : { code: "unknown", message: String(event.error) }
          : null,
      };
      if (this.opening && state === "error") {
        this.openingFailure = new Error(event.error || "Roku could not open this source.");
        return;
      }
      this.emit();
    });
  }

  private markPlaying(): void {
    this.audioConfirmed = true;
    this.awaitingAudioConfirmation = false;
    if (this.latest.state === "playing") return;
    this.latest = {
      ...this.latest,
      state: "playing",
      diagnostics: {
        engine: "native-html",
        transport: this.activeTransport,
        networkTransport: "native-http",
        firstFrameMs: 0,
      },
    };
    this.emit();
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
    this.opening = true;
    this.openingFailure = undefined;
    this.timelineOffset = Number(request.timelineOffsetSeconds) || 0;
    this.timelineDuration =
      Number(request.timelineDurationSeconds) > 0
        ? Number(request.timelineDurationSeconds)
        : null;
    this.seekTarget = null;
    this.seekTargetAt = 0;
    this.seekBaselineNative = null;
    this.audioConfirmed = false;
    this.awaitingAudioConfirmation = true;
    this.latest = {
      ...this.latest,
      state: "opening",
      kind: request.kind,
      tracks: EMPTY_TRACKS,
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
    this.activeDeliveryMode = request.deliveryMode === "direct" ? "direct" : "managed";
    this.latestAudioFormat = "";
    const startAt = request.kind !== "live" && Number(request.startAtSeconds) > 0 ? Number(request.startAtSeconds) : 0;
    try {
      await nativeVideo.init();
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

  async play(): Promise<void> {
    if (
      this.latest.state === "playing" &&
      !(this.activeDeliveryMode === "direct" && this.latestAudioFormat === "none")
    ) {
      return;
    }
    const generation = this.openGeneration;
    const directDelivery = this.activeDeliveryMode === "direct";
    this.opening = true;
    this.openingFailure = undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let silentTimer: ReturnType<typeof setTimeout> | undefined;
        let detach = () => {};
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (silentTimer !== undefined) clearTimeout(silentTimer);
          detach();
          if (error) reject(error); else resolve();
        };
        const timer = setTimeout(() => finish(new Error("Roku playback did not start.")), 15000);
        detach = nativeVideo.subscribe(event => {
          if (generation !== this.openGeneration) {
            finish(new DOMException("Playback replaced", "AbortError"));
            return;
          }
          if (event.state === "error") {
            finish(new Error(event.error || "Roku could not decode this source."));
            return;
          }
          if (!directDelivery) {
            if (event.state === "playing") {
              this.markPlaying();
              finish();
            }
            return;
          }
          const audioFormat = (event.audioFormat ?? "").toLowerCase();
          if (!SILENT_AUDIO_FORMATS.has(audioFormat)) {
            if (event.state === "playing" || this.latest.state === "playing") {
              this.markPlaying();
              finish();
            }
            return;
          }
          if (event.state !== "playing" || silentTimer !== undefined) return;
          silentTimer = setTimeout(() => {
            const latestFormat = (this.latestAudioFormat ?? "").toLowerCase();
            if (!SILENT_AUDIO_FORMATS.has(latestFormat)) {
              this.markPlaying();
              finish();
              return;
            }
            // Stay buffering so RemotePlayback can still fall back to the gateway.
            finish(new Error("Roku could not decode this stream's audio."));
          }, SILENT_AUDIO_GRACE_MS);
        });
        if (settled) detach();
        else nativeVideo.play();
      });
    } finally {
      if (generation === this.openGeneration) this.opening = false;
    }
  }

  async pause(): Promise<void> {
    nativeVideo.pause();
  }

  async seek(positionSeconds: number): Promise<void> {
    const target = Math.max(0, Number(positionSeconds) || 0);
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
    this.audioConfirmed = false;
    this.awaitingAudioConfirmation = false;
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
