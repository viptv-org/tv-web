import { qualifiedVizioEvidence } from "../../../vendor/video/src/vizio-evidence";
import type { Source } from "../remote/types";

export type HdrPassthroughMode = "auto" | "on" | "off";
export type HdrFormat = "hdr10" | "hlg" | "dolby_vision";
export type PlaybackContainer = "hls_fmp4" | "hls_ts" | "mp4" | "mkv" | "dash";
export type VideoCodec = "h264" | "hevc" | "vp9" | "av1";
export type CapabilityPlatform = "roku" | "webos" | "tizen" | "vizio" | "web";

export interface VideoCapabilityFact {
  codec: VideoCodec;
  max_width?: number;
  max_height: number;
  max_level?: number;
  ten_bit: boolean;
  hdr: HdrFormat[];
}

export interface PlaybackClientCapabilities {
  containers: PlaybackContainer[];
  video: VideoCapabilityFact[];
  video_codecs: string[];
  audio_codecs: string[];
  max_width: number;
  max_height: number;
  enhanced: boolean; // true when requesting beyond safe 1080p SDR h264/aac baseline
  /** Roku E-AC-3 max channels. */
  eac3_max_channels?: 6 | 8;
}

export const SAFE_BASELINE_CAPABILITIES: PlaybackClientCapabilities = {
  containers: [],
  video: [],
  video_codecs: ["h264"],
  audio_codecs: ["aac"],
  max_width: 1920,
  max_height: 1080,
  enhanced: false,
};

interface RokuVideoProbeResult {
  supported?: boolean;
  max_level?: number;
  ten_bit?: boolean;
  dolby_vision?: boolean;
  disphres?: number;
  dispvres?: number;
}

interface RokuProbeResult {
  videoMode?: string;
  videomode?: string;
  display?: {
    hdr10?: boolean;
    hlg?: boolean;
    dolbyVision?: boolean;
    dolbyvision?: boolean;
  };
  video?: {
    h264?: RokuVideoProbeResult;
    hevc?: RokuVideoProbeResult;
    vp9?: RokuVideoProbeResult;
    av1?: RokuVideoProbeResult;
  };
  audio?: {
    aac?: boolean | { supported?: boolean };
    ac3?: boolean | { decode?: boolean; passthrough?: boolean };
    eac3?: boolean | {
      supported?: boolean;
      max_channels?: number;
      maxChannels?: number;
      decode_channels?: number;
      passthrough_channels?: number;
    };
    eac3_channels?: number;
    passthrough_active?: boolean;
  };
}

interface WebOsDeviceInfo {
  uhd?: boolean;
  hdr10?: boolean;
  dolbyVision?: boolean;
  hdr10Plus?: boolean;
  hlg?: boolean;
  screenWidth?: number;
  screenHeight?: number;
}

type PlatformGlobals = typeof globalThis & {
  __viptvProbeRokuCapabilities?: () => Promise<RokuProbeResult>;
  webOS?: {
    deviceInfo?: (callback: (info: WebOsDeviceInfo) => void) => void;
  };
  webapis?: {
    avplay?: unknown;
    productinfo?: {
      isUdPanelSupported?: () => boolean;
    };
    avinfo?: {
      isHdrTvSupport?: () => boolean | number;
    };
  };
};

const PROBE_CACHE_TTL_MS = 30_000;
const rawProbeCache = new Map<CapabilityPlatform, { at: number; raw: PlaybackClientCapabilities }>();
const rawProbeInFlight = new Map<CapabilityPlatform, Promise<PlaybackClientCapabilities>>();

export function resetPlaybackCapabilitiesCache(): void {
  rawProbeCache.clear();
  rawProbeInFlight.clear();
}

function cloneCapabilities(caps: PlaybackClientCapabilities): PlaybackClientCapabilities {
  return {
    containers: [...caps.containers],
    video: caps.video.map((fact) => ({
      ...fact,
      hdr: [...fact.hdr],
    })),
    video_codecs: [...caps.video_codecs],
    audio_codecs: [...caps.audio_codecs],
    max_width: caps.max_width,
    max_height: caps.max_height,
    enhanced: caps.enhanced,
    ...(caps.eac3_max_channels ? { eac3_max_channels: caps.eac3_max_channels } : {}),
  };
}

function isEnhancedCapabilities(caps: Omit<PlaybackClientCapabilities, "enhanced">): boolean {
  if (caps.max_height > 1080 || caps.max_width > 1920) return true;
  if (caps.video_codecs.some((codec) => codec !== "h264")) return true;
  if (caps.audio_codecs.some((codec) => codec !== "aac")) return true;
  if (caps.video.some((fact) => fact.ten_bit || fact.hdr.length > 0 || fact.max_height > 1080)) {
    return true;
  }
  return false;
}

interface FinalizeOptions {
  /** Keep a 720p Roku's facts instead of collapsing to the 1080p baseline. */
  preserveFacts?: boolean;
  eac3MaxChannels?: 6 | 8;
}

function finalizeCapabilities(
  containers: PlaybackContainer[],
  video: VideoCapabilityFact[],
  audioCodecs: string[],
  fallbackDims: { width: number; height: number } = { width: 1920, height: 1080 },
  options: FinalizeOptions = {},
): PlaybackClientCapabilities {
  if (!video.length) return cloneCapabilities(SAFE_BASELINE_CAPABILITIES);
  const video_codecs = [...new Set(video.map((fact) => fact.codec))];
  const audio_codecs = audioCodecs.length ? [...new Set(audioCodecs)] : ["aac"];
  let max_width = 0;
  let max_height = 0;
  for (const fact of video) {
    if (fact.max_height > max_height) max_height = fact.max_height;
    const width = fact.max_width ?? dimensionsForHeight(fact.max_height).width;
    if (width > max_width) max_width = width;
  }
  if (max_height <= 0) max_height = fallbackDims.height;
  if (max_width <= 0) max_width = fallbackDims.width;

  const base = {
    containers,
    video,
    video_codecs,
    audio_codecs,
    max_width,
    max_height,
    ...(options.eac3MaxChannels ? { eac3_max_channels: options.eac3MaxChannels } : {}),
  };
  const enhanced = isEnhancedCapabilities(base);
  if (!enhanced && !options.preserveFacts) {
    return cloneCapabilities(SAFE_BASELINE_CAPABILITIES);
  }
  return { ...base, enhanced };
}

export function applyHdrPassthroughMode(
  caps: PlaybackClientCapabilities,
  hdrMode: HdrPassthroughMode,
): PlaybackClientCapabilities {
  const next = cloneCapabilities(caps);
  if (hdrMode === "auto") {
    next.enhanced = isEnhancedCapabilities(next);
    return next;
  }
  if (hdrMode === "off") {
    for (const fact of next.video) {
      fact.hdr = [];
    }
    next.enhanced = isEnhancedCapabilities(next);
    if (!next.enhanced) return cloneCapabilities(SAFE_BASELINE_CAPABILITIES);
    return next;
  }
  // hdrMode === "on": on 10-bit HEVC (if supported), ensure at least HDR10 + HLG,
  // preserving Dolby Vision only if the probe reported it.
  for (const fact of next.video) {
    if (fact.codec === "hevc" && fact.ten_bit) {
      const formats: HdrFormat[] = ["hdr10", "hlg"];
      if (fact.hdr.includes("dolby_vision")) formats.push("dolby_vision");
      fact.hdr = formats;
    }
  }
  next.enhanced = isEnhancedCapabilities(next);
  return next;
}

function dimensionsForHeight(height: number): { width: number; height: number } {
  if (height >= 2160) return { width: 3840, height: 2160 };
  if (height >= 1440) return { width: 2560, height: 1440 };
  if (height >= 1080) return { width: 1920, height: 1080 };
  if (height >= 720) return { width: 1280, height: 720 };
  if (height >= 480) return { width: 720, height: 480 };
  return { width: 1920, height: 1080 };
}

function parseRokuVideoMode(videoMode: unknown): { width: number; height: number } {
  const text = String(videoMode ?? "");
  const match = /(\d{3,4})[pi]/i.exec(text);
  if (!match) return { width: 1920, height: 1080 };
  const height = Number(match[1]);
  if (!Number.isFinite(height) || height <= 0) return { width: 1920, height: 1080 };
  return dimensionsForHeight(height);
}

function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work.catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    }),
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

function mseIsTypeSupported(mime: string): boolean {
  try {
    if (typeof MediaSource === "undefined" || typeof MediaSource.isTypeSupported !== "function") {
      return false;
    }
    return MediaSource.isTypeSupported(mime) === true;
  } catch {
    return false;
  }
}

function videoCanPlayType(mime: string): boolean {
  try {
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      return false;
    }
    const video = document.createElement("video");
    if (!video || typeof video.canPlayType !== "function") return false;
    return video.canPlayType(mime) !== "";
  } catch {
    return false;
  }
}

function probeMseAudio(platform?: CapabilityPlatform): string[] {
  const audio: string[] = [];
  if (mseIsTypeSupported('audio/mp4; codecs="mp4a.40.2"')) audio.push("aac");
  const tvCanPlayFallback = platform === "webos" || platform === "tizen";
  if (
    mseIsTypeSupported('audio/mp4; codecs="ac-3"') ||
    (tvCanPlayFallback &&
      (videoCanPlayType('audio/mp4; codecs="ac-3"') ||
        videoCanPlayType('video/mp4; codecs="avc1.640028, ac-3"')))
  ) {
    audio.push("ac3");
  }
  if (
    mseIsTypeSupported('audio/mp4; codecs="ec-3"') ||
    (tvCanPlayFallback &&
      (videoCanPlayType('audio/mp4; codecs="ec-3"') ||
        videoCanPlayType('video/mp4; codecs="avc1.640028, ec-3"')))
  ) {
    audio.push("eac3");
  }
  if (mseIsTypeSupported('audio/webm; codecs="opus"')) audio.push("opus");
  if (mseIsTypeSupported('audio/mp4; codecs="flac"')) audio.push("flac");
  if (mseIsTypeSupported("audio/mpeg")) audio.push("mp3");
  if (!audio.includes("aac")) audio.unshift("aac");
  return audio;
}

function firstSupportedMime(candidates: readonly { mime: string; level?: number; tenBit?: boolean }[]) {
  for (const candidate of candidates) {
    if (mseIsTypeSupported(candidate.mime)) return candidate;
  }
  return undefined;
}

async function boundedDecodingInfo(
  config: MediaDecodingConfiguration,
  timeoutMs = 1000,
): Promise<MediaCapabilitiesDecodingInfo | null> {
  const api = typeof navigator !== "undefined" ? navigator.mediaCapabilities : undefined;
  if (!api || typeof api.decodingInfo !== "function") return null;
  try {
    return await withTimeout(Promise.resolve().then(() => api.decodingInfo(config)), timeoutMs);
  } catch {
    return null;
  }
}

function rokuEac3Channels(audio: RokuProbeResult["audio"]): 6 | 8 | undefined {
  const eac3 = audio?.eac3;
  const channels = typeof eac3 === "object"
    ? Math.max(
        eac3.decode_channels ?? ((eac3.supported === true) ? eac3.max_channels ?? eac3.maxChannels ?? 0 : 0),
        audio?.passthrough_active === true ? eac3.passthrough_channels ?? 0 : 0,
      )
    : eac3 === true ? audio?.eac3_channels : undefined;
  return channels === 6 || channels === 8 ? channels : undefined;
}

async function probeRoku(): Promise<PlaybackClientCapabilities> {
  const g = globalThis as PlatformGlobals;
  if (typeof g.__viptvProbeRokuCapabilities !== "function") {
    return cloneCapabilities(SAFE_BASELINE_CAPABILITIES);
  }
  const raw = await withTimeout(
    Promise.resolve().then(() => g.__viptvProbeRokuCapabilities!()),
    4000,
  );
  if (!raw || typeof raw !== "object") {
    throw new Error("Roku capability probe failed.");
  }

  const modeDims = parseRokuVideoMode(raw.videoMode ?? raw.videomode);
  const displayHdr: HdrFormat[] = [];
  if (raw.display?.hdr10 === true) displayHdr.push("hdr10");
  if (raw.display?.hlg === true) displayHdr.push("hlg");
  const displayDv = raw.display?.dolbyVision === true || raw.display?.dolbyvision === true;

  const resolveDims = (
    entry: RokuVideoProbeResult,
    defaultDims: { width: number; height: number },
  ): { width: number; height: number } => {
    const vres = Number(entry.dispvres);
    const hres = Number(entry.disphres);
    if (Number.isFinite(vres) && vres > 0) {
      const height = Math.min(modeDims.height, Math.round(vres));
      const width =
        Number.isFinite(hres) && hres > 0
          ? Math.min(modeDims.width, Math.round(hres))
          : dimensionsForHeight(height).width;
      return { width, height };
    }
    return defaultDims;
  };

  const video: VideoCapabilityFact[] = [];

  const h264 = raw.video?.h264;
  if (h264?.supported) {
    const maxLevel = Number(h264.max_level) || undefined;
    const defaultDims =
      maxLevel !== undefined && maxLevel <= 42
        ? { width: Math.min(modeDims.width, 1920), height: Math.min(modeDims.height, 1080) }
        : modeDims;
    const dims = resolveDims(h264, defaultDims);
    video.push({
      codec: "h264",
      max_width: dims.width,
      max_height: dims.height,
      ...(maxLevel ? { max_level: maxLevel } : {}),
      ten_bit: false,
      hdr: [],
    });
  }

  const hevc = raw.video?.hevc;
  if (hevc?.supported) {
    const maxLevel = Number(hevc.max_level) || undefined;
    const tenBit = hevc.ten_bit === true;
    const dims = resolveDims(hevc, modeDims);
    const hdr: HdrFormat[] = tenBit ? [...displayHdr] : [];
    if (tenBit && displayDv && hevc.dolby_vision === true) hdr.push("dolby_vision");
    video.push({
      codec: "hevc",
      max_width: dims.width,
      max_height: dims.height,
      ...(maxLevel ? { max_level: maxLevel } : {}),
      ten_bit: tenBit,
      hdr,
    });
  }

  const vp9 = raw.video?.vp9;
  if (vp9?.supported) {
    const tenBit = vp9.ten_bit === true;
    const dims = resolveDims(vp9, modeDims);
    video.push({
      codec: "vp9",
      max_width: dims.width,
      max_height: dims.height,
      ten_bit: tenBit,
      hdr: tenBit ? [...displayHdr] : [],
    });
  }

  const av1 = raw.video?.av1;
  if (av1?.supported) {
    const tenBit = av1.ten_bit === true;
    const dims = resolveDims(av1, modeDims);
    video.push({
      codec: "av1",
      max_width: dims.width,
      max_height: dims.height,
      ten_bit: tenBit,
      hdr: tenBit ? [...displayHdr] : [],
    });
  }

  if (!video.some((fact) => fact.codec === "h264")) {
    video.unshift({
      codec: "h264",
      max_width: Math.min(modeDims.width, 1920),
      max_height: Math.min(modeDims.height, 1080),
      ten_bit: false,
      hdr: [],
    });
  }

  const audio: string[] = ["aac"];
  const aac = raw.audio?.aac;
  const probeHasAac = aac === true || (typeof aac === "object" && aac.supported === true);
  const ac3 = raw.audio?.ac3;
  const ac3Supported = ac3 === true || (typeof ac3 === "object" &&
    (ac3.decode === true || (raw.audio?.passthrough_active === true && ac3.passthrough === true)));
  if (probeHasAac && ac3Supported) audio.push("ac3");
  const eac3MaxChannels = probeHasAac ? rokuEac3Channels(raw.audio) : undefined;
  if (eac3MaxChannels) audio.push("eac3");

  return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4", "mkv"], video, audio, modeDims, {
    preserveFacts: true,
    ...(eac3MaxChannels ? { eac3MaxChannels } : {}),
  });
}

async function queryWebOsDeviceInfo(): Promise<WebOsDeviceInfo | null> {
  const g = globalThis as PlatformGlobals;
  const deviceInfo = g.webOS?.deviceInfo;
  if (typeof deviceInfo !== "function") return null;
  return withTimeout(
    new Promise<WebOsDeviceInfo | null>((resolve) => {
      try {
        deviceInfo((info) => resolve(info ?? null));
      } catch {
        resolve(null);
      }
    }),
    1500,
  );
}

const DOLBY_VISION_PROFILE_5_MIMES = [
  'video/mp4; codecs="dvh1.05.06"',
  'video/mp4; codecs="dvhe.05.06"',
];

async function probeDolbyVisionDecode(panel: { width: number; height: number }): Promise<boolean> {
  if (DOLBY_VISION_PROFILE_5_MIMES.some((mime) => mseIsTypeSupported(mime))) return true;
  for (const contentType of DOLBY_VISION_PROFILE_5_MIMES) {
    const info = await boundedDecodingInfo({
      type: "media-source",
      video: {
        contentType,
        width: panel.width,
        height: panel.height,
        bitrate: panel.height >= 2160 ? 20_000_000 : 15_000_000,
        framerate: 30,
      },
    });
    if (info?.supported === true && info.smooth !== false) return true;
  }
  return false;
}

async function probeWebOs(): Promise<PlaybackClientCapabilities> {
  const info = await queryWebOsDeviceInfo();
  const isUhd = info?.uhd === true || (Number(info?.screenHeight) || 0) >= 2160;
  const panel = isUhd ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };

  const displayHdr: HdrFormat[] = [];
  if (info?.hdr10 === true || info?.hdr10Plus === true) displayHdr.push("hdr10");
  if (info?.hlg === true) displayHdr.push("hlg");
  const dvSupported =
    info?.dolbyVision === true && (await probeDolbyVisionDecode(panel));

  const video: VideoCapabilityFact[] = [];

  const h264 = firstSupportedMime([
    { mime: 'video/mp4; codecs="avc1.640033"', level: 51 },
    { mime: 'video/mp4; codecs="avc1.64002a"', level: 42 },
    { mime: 'video/mp4; codecs="avc1.640029"', level: 41 },
    { mime: 'video/mp4; codecs="avc1.640028"', level: 40 },
  ]);
  if (h264) {
    const dims = (h264.level ?? 41) >= 51 && isUhd ? panel : { width: 1920, height: 1080 };
    video.push({
      codec: "h264",
      max_width: dims.width,
      max_height: dims.height,
      ...(h264.level ? { max_level: h264.level } : {}),
      ten_bit: false,
      hdr: [],
    });
  }

  const hevc = firstSupportedMime([
    { mime: 'video/mp4; codecs="hvc1.2.4.L153.B0"', level: 153, tenBit: true },
    { mime: 'video/mp4; codecs="hvc1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hev1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hvc1.1.6.L150.B0"', level: 150, tenBit: false },
    { mime: 'video/mp4; codecs="hev1.1.6.L150.B0"', level: 150, tenBit: false },
  ]);
  if (hevc) {
    const tenBit = hevc.tenBit === true;
    const hdr: HdrFormat[] = tenBit ? [...displayHdr] : [];
    if (tenBit && dvSupported) hdr.push("dolby_vision");
    video.push({
      codec: "hevc",
      max_width: panel.width,
      max_height: panel.height,
      ...(hevc.level ? { max_level: hevc.level } : {}),
      ten_bit: tenBit,
      hdr,
    });
  }

  const vp9 = firstSupportedMime([
    { mime: 'video/mp4; codecs="vp09.02.10.10"', tenBit: true },
    { mime: 'video/webm; codecs="vp09.02.10.10"', tenBit: true },
    { mime: 'video/mp4; codecs="vp09.00.41.08"', tenBit: false },
    { mime: 'video/webm; codecs="vp09.00.41.08"', tenBit: false },
  ]);
  if (vp9) {
    const tenBit = vp9.tenBit === true;
    video.push({
      codec: "vp9",
      max_width: panel.width,
      max_height: panel.height,
      ten_bit: tenBit,
      hdr: tenBit ? [...displayHdr] : [],
    });
  }

  const av1 = firstSupportedMime([
    { mime: 'video/mp4; codecs="av01.0.08M.10"', tenBit: true },
    { mime: 'video/mp4; codecs="av01.0.08M.08"', tenBit: false },
  ]);
  if (av1) {
    const tenBit = av1.tenBit === true;
    video.push({
      codec: "av1",
      max_width: panel.width,
      max_height: panel.height,
      ten_bit: tenBit,
      hdr: tenBit ? [...displayHdr] : [],
    });
  }

  return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4"], video, probeMseAudio("webos"), panel);
}

function safeWebapisFlag(getter: () => unknown): boolean {
  try {
    const value = getter();
    return value === true || value === 1;
  } catch {
    return false;
  }
}

async function probeTizen(): Promise<PlaybackClientCapabilities> {
  const g = globalThis as PlatformGlobals;
  const webapis = g.webapis;
  const isAvplay = Boolean(webapis?.avplay);
  const isUhd = safeWebapisFlag(() => webapis?.productinfo?.isUdPanelSupported?.());
  const isHdr = safeWebapisFlag(() => webapis?.avinfo?.isHdrTvSupport?.());

  if (isAvplay) {
    const panel = isUhd ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
    const hdr: HdrFormat[] = isHdr ? ["hdr10", "hlg"] : [];
    const video: VideoCapabilityFact[] = [
      {
        codec: "h264",
        max_width: panel.width,
        max_height: panel.height,
        max_level: isUhd ? 51 : 42,
        ten_bit: false,
        hdr: [],
      },
    ];
    video.push({
      codec: "hevc",
      max_width: panel.width,
      max_height: panel.height,
      max_level: isUhd || isHdr ? 153 : 150,
      ten_bit: true,
      hdr,
    });
    return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4", "mkv"], video, ["aac", "ac3", "eac3"], panel);
  }

  // Hosted Tizen browser without AVPlay falls back to MSE probing.
  const panel = isUhd ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
  const hdr: HdrFormat[] = isHdr ? ["hdr10", "hlg"] : [];
  const video: VideoCapabilityFact[] = [];
  const h264 = firstSupportedMime([
    { mime: 'video/mp4; codecs="avc1.640033"', level: 51 },
    { mime: 'video/mp4; codecs="avc1.64002a"', level: 42 },
    { mime: 'video/mp4; codecs="avc1.640029"', level: 41 },
    { mime: 'video/mp4; codecs="avc1.640028"', level: 40 },
  ]);
  if (h264) {
    const dims = (h264.level ?? 41) >= 51 && isUhd ? panel : { width: 1920, height: 1080 };
    video.push({
      codec: "h264",
      max_width: dims.width,
      max_height: dims.height,
      ...(h264.level ? { max_level: h264.level } : {}),
      ten_bit: false,
      hdr: [],
    });
  }
  const hevc = firstSupportedMime([
    { mime: 'video/mp4; codecs="hvc1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hev1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hvc1.1.6.L150.B0"', level: 150, tenBit: false },
  ]);
  if (hevc) {
    const tenBit = hevc.tenBit === true;
    video.push({
      codec: "hevc",
      max_width: panel.width,
      max_height: panel.height,
      ...(hevc.level ? { max_level: hevc.level } : {}),
      ten_bit: tenBit,
      hdr: tenBit ? [...hdr] : [],
    });
  }
  return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4"], video, probeMseAudio("tizen"), panel);
}

async function probeVizio(): Promise<PlaybackClientCapabilities> {
  const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const evidence = qualifiedVizioEvidence(userAgent, mseIsTypeSupported);
  const video: VideoCapabilityFact[] = [];

  const avcEvidence = evidence.find((entry) => entry.codec === "avc");
  if (avcEvidence) {
    video.push({
      codec: "h264",
      max_width: avcEvidence.maxWidth ?? 1920,
      max_height: avcEvidence.maxHeight ?? 1080,
      ...(avcEvidence.maxLevel ? { max_level: avcEvidence.maxLevel } : {}),
      ten_bit: false,
      hdr: [],
    });
  } else {
    const h264 = firstSupportedMime([
      { mime: 'video/mp4; codecs="avc1.640033"', level: 42 },
      { mime: 'video/mp4; codecs="avc1.64002a"', level: 42 },
      { mime: 'video/mp4; codecs="avc1.640028"', level: 40 },
    ]);
    if (h264) {
      video.push({
        codec: "h264",
        max_width: 1920,
        max_height: 1080,
        ...(h264.level ? { max_level: h264.level } : {}),
        ten_bit: false,
        hdr: [],
      });
    }
  }

  const hevc10Evidence = evidence.find((entry) => entry.codec === "hevc" && entry.bitDepth === 10);
  const hevc8Evidence = evidence.find((entry) => entry.codec === "hevc" && entry.bitDepth === 8);
  if (hevc10Evidence) {
    video.push({
      codec: "hevc",
      max_width: hevc10Evidence.maxWidth ?? 1920,
      max_height: hevc10Evidence.maxHeight ?? 1080,
      ...(hevc10Evidence.maxLevel ? { max_level: hevc10Evidence.maxLevel } : {}),
      ten_bit: true,
      hdr: [],
    });
  } else if (hevc8Evidence) {
    video.push({
      codec: "hevc",
      max_width: hevc8Evidence.maxWidth ?? 1920,
      max_height: hevc8Evidence.maxHeight ?? 1080,
      ...(hevc8Evidence.maxLevel ? { max_level: hevc8Evidence.maxLevel } : {}),
      ten_bit: false,
      hdr: [],
    });
  } else {
    const hevc = firstSupportedMime([
      { mime: 'video/mp4; codecs="hvc1.2.4.L150.B0"', level: 150, tenBit: true },
      { mime: 'video/mp4; codecs="hev1.2.4.L150.B0"', level: 150, tenBit: true },
      { mime: 'video/mp4; codecs="hvc1.1.6.L150.B0"', level: 150, tenBit: false },
      { mime: 'video/mp4; codecs="hev1.1.6.L150.B0"', level: 150, tenBit: false },
    ]);
    if (hevc) {
      video.push({
        codec: "hevc",
        max_width: 1920,
        max_height: 1080,
        ...(hevc.level ? { max_level: hevc.level } : {}),
        ten_bit: hevc.tenBit === true,
        // Chrome 85 cannot read panel HDR EDID; stay safe SDR in "auto" mode.
        hdr: [],
      });
    }
  }

  return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4"], video, probeMseAudio("vizio"));
}

function webPanelDimensions(): { width: number; height: number } {
  const cssHeight = Math.round(typeof screen !== "undefined" ? screen.height || 1080 : 1080);
  // devicePixelRatio tracks browser zoom; only scale panels already above 1080p.
  const scale = cssHeight > 1080
    ? Math.min(typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1, 1.5)
    : 1;
  const height = Math.min(2160, Math.round(cssHeight * scale));
  return height >= 1080 ? dimensionsForHeight(height) : { width: 1920, height: 1080 };
}

function isWebDynamicRangeHigh(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(dynamic-range: high)").matches === true;
  } catch {
    return false;
  }
}

async function probeWebHdr(
  contentType: string,
  target: { width: number; height: number },
): Promise<HdrFormat[]> {
  if (!isWebDynamicRangeHigh()) return [];
  const bitrate = target.height >= 2160 ? 20_000_000 : 15_000_000;
  const [pq, hlg] = await Promise.all([
    boundedDecodingInfo({
      type: "media-source",
      video: {
        contentType,
        width: target.width,
        height: target.height,
        bitrate,
        framerate: 30,
        transferFunction: "pq",
        colorGamut: "rec2020",
      },
    }),
    boundedDecodingInfo({
      type: "media-source",
      video: {
        contentType,
        width: target.width,
        height: target.height,
        bitrate,
        framerate: 30,
        transferFunction: "hlg",
        colorGamut: "rec2020",
      },
    }),
  ]);
  const formats: HdrFormat[] = [];
  if (pq?.supported === true && pq.smooth !== false) formats.push("hdr10");
  if (hlg?.supported === true && hlg.smooth !== false) formats.push("hlg");
  return formats;
}

async function probeWebCodecDimensions(
  contentType: string,
  panel: { width: number; height: number },
  allow4k: boolean,
): Promise<{ width: number; height: number } | null> {
  const info1080 = await boundedDecodingInfo({
    type: "media-source",
    video: {
      contentType,
      width: 1920,
      height: 1080,
      bitrate: 8_000_000,
      framerate: 30,
    },
  });
  if (info1080 !== null && (!info1080.supported || info1080.smooth === false)) return null;
  if (allow4k && panel.height >= 2160) {
    const info4k = await boundedDecodingInfo({
      type: "media-source",
      video: {
        contentType,
        width: 3840,
        height: 2160,
        bitrate: 20_000_000,
        framerate: 30,
      },
    });
    // Only a supported smooth 4K probe promotes the panel.
    if (info4k !== null && info4k.supported && info4k.smooth !== false) {
      return { width: 3840, height: 2160 };
    }
  }
  return { width: 1920, height: 1080 };
}

async function probeWeb(): Promise<PlaybackClientCapabilities> {
  const panel = webPanelDimensions();
  const video: VideoCapabilityFact[] = [];

  const h264 = firstSupportedMime([
    { mime: 'video/mp4; codecs="avc1.640033"', level: 51 },
    { mime: 'video/mp4; codecs="avc1.64002a"', level: 42 },
    { mime: 'video/mp4; codecs="avc1.640029"', level: 41 },
    { mime: 'video/mp4; codecs="avc1.640028"', level: 40 },
  ]);
  if (h264) {
    const dims = await probeWebCodecDimensions(h264.mime, panel, (h264.level ?? 41) >= 51);
    if (dims) {
      video.push({
        codec: "h264",
        max_width: dims.width,
        max_height: dims.height,
        ...(h264.level ? { max_level: h264.level } : {}),
        ten_bit: false,
        hdr: [],
      });
    }
  }

  // Prefer hvc1 sample entries; the gateway serves hvc1.
  const hevc = firstSupportedMime([
    { mime: 'video/mp4; codecs="hvc1.2.4.L153.B0"', level: 153, tenBit: true },
    { mime: 'video/mp4; codecs="hvc1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hvc1.1.6.L150.B0"', level: 150, tenBit: false },
    { mime: 'video/mp4; codecs="hev1.2.4.L150.B0"', level: 150, tenBit: true },
    { mime: 'video/mp4; codecs="hev1.1.6.L150.B0"', level: 150, tenBit: false },
  ]);
  if (hevc) {
    const dims = await probeWebCodecDimensions(hevc.mime, panel, true);
    if (dims) {
      const tenBit = hevc.tenBit === true;
      const hdr = tenBit ? await probeWebHdr(hevc.mime, dims) : [];
      video.push({
        codec: "hevc",
        max_width: dims.width,
        max_height: dims.height,
        ...(hevc.level ? { max_level: hevc.level } : {}),
        ten_bit: tenBit,
        hdr,
      });
    }
  }

  const vp9 = firstSupportedMime([
    { mime: 'video/mp4; codecs="vp09.02.10.10"', tenBit: true },
    { mime: 'video/webm; codecs="vp09.02.10.10"', tenBit: true },
    { mime: 'video/mp4; codecs="vp09.00.41.08"', tenBit: false },
    { mime: 'video/webm; codecs="vp09.00.41.08"', tenBit: false },
  ]);
  if (vp9) {
    const dims = await probeWebCodecDimensions(vp9.mime, panel, true);
    if (dims) {
      const tenBit = vp9.tenBit === true;
      const hdr = tenBit ? await probeWebHdr(vp9.mime, dims) : [];
      video.push({
        codec: "vp9",
        max_width: dims.width,
        max_height: dims.height,
        ten_bit: tenBit,
        hdr,
      });
    }
  }

  const av1 = firstSupportedMime([
    { mime: 'video/mp4; codecs="av01.0.08M.10"', tenBit: true },
    { mime: 'video/mp4; codecs="av01.0.08M.08"', tenBit: false },
  ]);
  if (av1) {
    const dims = await probeWebCodecDimensions(av1.mime, panel, true);
    if (dims) {
      const tenBit = av1.tenBit === true;
      const hdr = tenBit ? await probeWebHdr(av1.mime, dims) : [];
      video.push({
        codec: "av1",
        max_width: dims.width,
        max_height: dims.height,
        ten_bit: tenBit,
        hdr,
      });
    }
  }

  return finalizeCapabilities(["hls_fmp4", "hls_ts", "mp4"], video, probeMseAudio("web"), panel);
}

function runPlatformProbe(platform: CapabilityPlatform): Promise<PlaybackClientCapabilities> {
  switch (platform) {
    case "roku":
      return probeRoku();
    case "webos":
      return probeWebOs();
    case "tizen":
      return probeTizen();
    case "vizio":
      return probeVizio();
    case "web":
    default:
      return probeWeb();
  }
}

/** Resolve cached hardware/display playback capabilities and apply the HDR override. */
export async function probePlaybackCapabilities(
  platform: CapabilityPlatform,
  hdrMode: HdrPassthroughMode = "auto",
  fresh = false,
): Promise<PlaybackClientCapabilities> {
  const cached = rawProbeCache.get(platform);
  let raw: PlaybackClientCapabilities;
  if (!fresh && cached && Date.now() - cached.at < PROBE_CACHE_TTL_MS) {
    raw = cached.raw;
  } else {
    rawProbeCache.delete(platform);
    let pending = rawProbeInFlight.get(platform);
    if (!pending) {
      pending = runPlatformProbe(platform)
        .catch(() => cloneCapabilities(SAFE_BASELINE_CAPABILITIES))
        .then((result) => {
          rawProbeCache.set(platform, { at: Date.now(), raw: result });
          return result;
        })
        .finally(() => {
          if (rawProbeInFlight.get(platform) === pending) rawProbeInFlight.delete(platform);
        });
      rawProbeInFlight.set(platform, pending);
    }
    raw = await pending;
  }
  return applyHdrPassthroughMode(raw, hdrMode);
}

export interface RankingDeviceCapability {
  max_height?: number;
  video_codecs?: { codec: string; support: "supported" | "unsupported"; max_height?: number }[];
  dolby_vision?: "supported" | "unsupported";
  display_hdr?: { hdr: string; support: "supported" | "unsupported" }[];
  audio_codecs?: { codec: string; support: "supported" | "unsupported" }[];
  containers?: string[];
  can_play_direct?: boolean;
  max_bitrate_mbps?: number;
}

const RANKING_VIDEO_CODECS: readonly [VideoCodec, string][] = [
  ["h264", "avc"],
  ["hevc", "hevc"],
  ["vp9", "vp9"],
  ["av1", "av1"],
];

export function canPlatformAutoDirectPlay(
  platform: CapabilityPlatform,
  caps: PlaybackClientCapabilities,
): boolean {
  if (!caps.enhanced) return false;
  // Source rows do not carry inspected track, profile or container facts on Roku.
  return platform === "tizen" || platform === "webos" || platform === "web";
}

export function toRankingDeviceCapability(
  caps: PlaybackClientCapabilities,
  platform?: CapabilityPlatform,
): RankingDeviceCapability {
  if (!caps.enhanced) {
    return { max_height: caps.max_height };
  }
  const video_codecs = RANKING_VIDEO_CODECS.map(([codec, wireName]) => {
    const fact = caps.video.find((entry) => entry.codec === codec);
    if (fact) {
      return { codec: wireName, support: "supported" as const, max_height: fact.max_height };
    }
    if (caps.video_codecs.includes(codec)) {
      return { codec: wireName, support: "supported" as const, max_height: caps.max_height };
    }
    return { codec: wireName, support: "unsupported" as const };
  });

  const hasHdr = (format: HdrFormat) => caps.video.some((entry) => entry.hdr.includes(format));
  const hasHdr10 = hasHdr("hdr10");
  const hasHlg = hasHdr("hlg");
  const hasDv = hasHdr("dolby_vision");

  const audioSet = new Set(caps.audio_codecs.map((codec) => codec.toLowerCase()));
  const audio_codecs: { codec: string; support: "supported" | "unsupported" }[] = [
    { codec: "ac3", support: audioSet.has("ac3") ? "supported" : "unsupported" },
    { codec: "eac3", support: audioSet.has("eac3") ? "supported" : "unsupported" },
    { codec: "dts", support: "unsupported" },
  ];

  const maxBitrateMbps =
    platform === "vizio"
      ? 35
      : platform === "roku"
        ? caps.max_height >= 2160 ? 65 : 25
        : platform === "webos" || platform === "tizen"
          ? 65
          : undefined;

  return {
    max_height: caps.max_height,
    video_codecs,
    dolby_vision: hasDv ? "supported" : "unsupported",
    display_hdr: [
      { hdr: "hdr10", support: hasHdr10 ? "supported" : "unsupported" },
      { hdr: "hlg", support: hasHlg ? "supported" : "unsupported" },
      { hdr: "dv", support: hasDv ? "supported" : "unsupported" },
    ],
    audio_codecs,
    containers: [...caps.containers],
    ...(platform !== undefined
      ? { can_play_direct: canPlatformAutoDirectPlay(platform, caps) }
      : {}),
    ...(maxBitrateMbps !== undefined ? { max_bitrate_mbps: maxBitrateMbps } : {}),
  };
}

function normalizeSourceVideoCodec(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!value || value === "unknown") return "";
  if (value === "h265" || value === "x265" || value === "h.265") return "hevc";
  if (value === "avc" || value === "h264" || value === "x264" || value === "h.264") return "h264";
  return value;
}

function normalizeSourceAudioCodec(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (!value) return "";
  if (value === "dd" || value === "ac-3" || value === "ac3") return "ac3";
  if (value === "dd+" || value === "ddp" || value === "ec-3" || value === "eac-3" || value === "eac3") return "eac3";
  if (value === "mp4a" || value.startsWith("mp4a.") || value === "aac") return "aac";
  return value;
}

function sourcePlaybackHeight(
  source: Pick<Source, "quality_height" | "presentation">,
): number | undefined {
  const explicit = Number(source.quality_height);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const quality = source.presentation?.quality;
  if (typeof quality !== "string") return undefined;
  const match = /(\d{3,4})[pi]/i.exec(quality);
  if (match) {
    const height = Number(match[1]);
    if (Number.isFinite(height) && height > 0) return height;
  }
  if (/\b(?:4k|uhd)\b/i.test(quality)) return 2160;
  if (/\b(?:1080|fhd)\b/i.test(quality)) return 1080;
  if (/\b720\b/i.test(quality)) return 720;
  return undefined;
}

export function canAttemptAutoDirectPlay(
  platform: CapabilityPlatform,
  source: Pick<Source, "delivery" | "video_codec" | "audio_codecs" | "dynamic_range" | "presentation" | "quality_height" | "live">,
  caps: PlaybackClientCapabilities,
  selection: { audio_track?: number; subtitle_track?: number; subtitles_off?: boolean } = {},
  hdrMode: HdrPassthroughMode = "auto",
): boolean {
  if (!canPlatformAutoDirectPlay(platform, caps)) return false;
  if (source.live === true) return false;
  if (
    selection.audio_track !== undefined ||
    selection.subtitle_track !== undefined ||
    selection.subtitles_off === true
  ) {
    return false;
  }
  if (source.delivery?.toLowerCase() === "torrent") return false;

  const videoCodec = normalizeSourceVideoCodec(
    source.video_codec ?? source.presentation?.video_codec ?? "",
  );
  if (videoCodec) {
    const supportedVideo = new Set(caps.video_codecs.map((codec) => codec.toLowerCase()));
    if (!supportedVideo.has(videoCodec)) return false;
  }

  const sourceHeight = sourcePlaybackHeight(source);
  if (sourceHeight !== undefined && sourceHeight > caps.max_height) return false;

  const audioCodecs = source.audio_codecs ?? source.presentation?.audio_codecs ?? [];
  const normalizedAudio = audioCodecs.map(normalizeSourceAudioCodec).filter(Boolean);
  if (normalizedAudio.length > 0) {
    const supportedAudio = new Set(caps.audio_codecs.map((codec) => codec.toLowerCase()));
    // Source audio order is not guaranteed; every listed codec must be supported.
    if (!normalizedAudio.every((codec) => supportedAudio.has(codec))) return false;
  }

  const hdrTags = (source.dynamic_range ?? [])
    .map((tag) => tag.trim().toLowerCase().replace(/[\s-]+/g, "_"))
    .filter((tag) => tag.length > 0 && tag !== "sdr");
  if (hdrTags.length > 0) {
    if (hdrMode === "off") return false;
    const relevantFacts = videoCodec
      ? caps.video.filter((entry) => entry.codec === videoCodec)
      : caps.video;
    const supportedHdr = new Set<HdrFormat>();
    for (const fact of relevantFacts) {
      for (const format of fact.hdr) supportedHdr.add(format);
    }
    const hasDv = hdrTags.some((tag) => tag === "dv" || tag === "dolby_vision" || tag === "dovi");
    const hasHdr10 = hdrTags.some(
      (tag) => tag === "hdr10" || tag === "hdr" || tag === "hdr10+" || tag === "hdr10plus" || tag === "hdr10_plus",
    );
    const hasHlg = hdrTags.some((tag) => tag === "hlg");
    if (hasDv && !hasHdr10 && !hasHlg && !supportedHdr.has("dolby_vision")) return false;
    if (hasHdr10 && !supportedHdr.has("hdr10")) return false;
    if (hasHlg && !supportedHdr.has("hlg")) return false;
  }

  return true;
}
