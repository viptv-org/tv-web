/**
 * Native SceneGraph Video backend for the shared playback controller.
 *
 * The shared RemotePlayback owns the lease, heartbeats, events and resume
 * policy. This adapter only translates its Player contract to the host's
 * native Video node.
 */
import {
  IDLE_SNAPSHOT,
  type OpenPlayerRequest,
  type Player,
  type PlayerCapabilities,
  type PlayerListener,
  type PlayerSnapshot,
  type PlayerState,
} from "../../../vendor/video/src/types";
import * as nativeVideo from "../../../roku/src/roku/video";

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
  // Live sources are always segment-based; an opaque live URL is never a
  // range-served MP4 even when the delivery mode is direct.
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
    canSelectAudioTrack: false,
    canSelectTextTrack: false,
    canDisableTextTrack: false,
    canUseCookies: false,
    canUseUserAgent: false,
    limitations: ["Native SceneGraph Video selects the stream's audio and subtitle tracks."],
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
      // Roku reports `playing` before it decodes the audio track. While a
      // stream is opening, a silent/unknown audio format must not look like a
      // first frame: RemotePlayback would then lose its fallback window.
      const state =
        (this.opening || (this.awaitingAudioConfirmation && audioFormat === "none")) &&
        !this.audioConfirmed &&
        reportedState === "playing" &&
        audioMissing
          ? "buffering"
          : reportedState;
      const nativePosition = Number(event.position) || 0;
      const nativeDuration = Number(event.duration) || 0;
      let positionSeconds = this.timelineOffset + nativePosition;
      const durationSeconds =
        this.timelineDuration ??
        (nativeDuration > 0 ? this.timelineOffset + nativeDuration : null);
      // A native seek clears the decoder before the new position is reported.
      // Hold the requested title time until the host acknowledges it, but never
      // latch forever when the keyframe lands far from the requested second.
      if (this.seekTarget !== null) {
        if (state === "playing" && this.seekBaselineNative === null) {
          this.seekBaselineNative = nativePosition;
        }
        const landed =
          (state === "playing" || state === "paused") &&
          Math.abs(positionSeconds - this.seekTarget) <=
            SEEK_LANDING_TOLERANCE_SECONDS;
        const expired =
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

  /** Confirm real playback only once audio has been decoded or declared. */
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
      });
      if (generation !== this.openGeneration)
        throw new DOMException("Playback replaced", "AbortError");
      if (this.openingFailure) throw this.openingFailure;
    } finally {
      if (generation === this.openGeneration) this.opening = false;
    }
    if (request.paused) {
      // `load()` already carries PlayStart on the ContentNode; seeking again
      // here double-seeks the native decoder on Roku OS 11-14.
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
          const audioFormat = (event.audioFormat ?? "").toLowerCase();
          const audioMissing = SILENT_AUDIO_FORMATS.has(audioFormat);
          if (!audioMissing) {
            // A real audio codec was decoded; startup is genuine.
            if (event.state === "playing" || this.latest.state === "playing") {
              this.markPlaying();
              finish();
            }
            return;
          }
          if (event.state !== "playing") return;
          if (silentTimer !== undefined) return;
          // Roku reports `playing` before `onAudioFormat` on some firmware.
          // Wait for the audio callback before declaring success or failure.
          silentTimer = setTimeout(() => {
            const latestFormat = (this.latestAudioFormat ?? "").toLowerCase();
            if (!SILENT_AUDIO_FORMATS.has(latestFormat)) {
              this.markPlaying();
              finish();
              return;
            }
            if (directDelivery || latestFormat === "none") {
              // Never emit a first frame here: RemotePlayback must keep its
              // fallback window open so it can escalate to the gateway.
              finish(new Error("Roku could not decode this stream's audio."));
              return;
            }
            // Managed delivery with an empty format: older firmware never
            // fires `onAudioFormat`, so healthy playback must not false-fail.
            this.markPlaying();
            finish();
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

  async selectAudioTrack(): Promise<void> {
    throw new Error("Native SceneGraph Video selects audio from the stream.");
  }

  async selectTextTrack(id: string | null): Promise<void> {
    if (id === null) {
      // Disabling subtitles must actually turn off Roku's native captions;
      // otherwise the native track keeps painting over the UI.
      nativeVideo.selectTextTrack(null);
      return;
    }
    throw new Error("Native SceneGraph Video selects subtitles from the stream.");
  }
}

export function createRokuPlayer(): Player {
  return new RokuPlayer();
}
