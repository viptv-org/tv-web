import { isUncachedDebridSource } from "./source-health";
import type { Source } from "./types";

export interface SourceBadge {
  label: string;
  tone: "good" | "neutral" | "warn";
}

/** The small slice of the Android TV source-row vocabulary this client can
 * derive from the server's SourceCandidate mirror. */
export const sourceProvider = (source: Source): string =>
  source.presentation?.provider_name?.trim() ||
  source.source_name?.trim() ||
  source.view?.provider_label?.trim() ||
  source.view?.addon_label?.trim() ||
  "Other";

export const sourceFailureName = (source: Source): string => {
  const provider = source.presentation?.provider_name?.trim() || source.source_name?.trim() ||
    source.name?.trim() || source.title?.trim() || source.source_addon_id || "";
  const quality = sourceQuality(source);
  return [provider, quality === "—" ? "" : quality].filter(Boolean).join(" ") || source.id;
};

export const sourceQuality = (source: Source): string =>
  source.quality_height
    ? source.quality_height === 2160
      ? "4K"
      : `${source.quality_height}p`
    : (source.view?.quality_label ??
      source.presentation?.quality ??
      "—");

const releaseTypes: Record<string, string> = {
  web_dl: "WEB-DL",
  webrip: "WEBRip",
  bluray: "BluRay",
  remux: "Remux",
  hdtv: "HDTV",
  dvd: "DVD",
  other_rip: "Rip",
  cam: "CAM",
};

export const sourceReleaseType = (source: Source): string | null =>
  releaseTypes[source.release_type ?? ""] ??
  source.view?.format_label?.trim() ??
  source.presentation?.container?.toUpperCase() ??
  null;

export const sourceFormat = (source: Source): string | null =>
  source.presentation?.container?.toUpperCase() ??
  (source.presentation?.delivery_format?.toLowerCase() === "hls"
    ? "HLS"
    : null) ??
  source.view?.format_label?.trim() ??
  null;

const LEADING_GROUP = /^\[\s*([^\[\]]+?)\s*]/;
const TRAILING_EXTENSION = /\.\w{2,5}$/;
const TRAILING_GROUP = /-([A-Za-z][A-Za-z0-9._-]*)$/;

export function sourceReleaseGroup(source: Source): string {
  const text = source.detail ?? source.filename ?? "";
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    const leading = LEADING_GROUP.exec(line);
    if (leading) return leading[1].trim();
  }
  const last = lines.at(-1);
  if (last) {
    const trailing = TRAILING_GROUP.exec(last.replace(TRAILING_EXTENSION, ""));
    if (trailing) return trailing[1].trim();
  }
  return sourceProvider(source);
}

const sizeLabel = (source: Source): string | null =>
  source.presentation?.size_label?.trim() ||
  (source.presentation?.size_bytes
    ? source.presentation.size_bytes >= 1_073_741_824
      ? `${(source.presentation.size_bytes / 1_073_741_824).toFixed(1)} GB`
      : `${Math.round(source.presentation.size_bytes / 1_048_576)} MB`
    : null);

const trackerLabel = (source: Source): string | null => {
  const line = source.detail
    ?.split("\n")
    .find((value) => value.includes("⚙"));
  if (!line) return null;
  const words = line.split(/[ |\t]/).filter(Boolean);
  return words.at(-1)?.replace("⚙", "") ?? null;
};

function formatHdrLabel(source: Source): string | null {
  const tags = (source.dynamic_range ?? [])
    .map((tag) => tag.trim().toLowerCase().replace(/[\s-]+/g, "_"))
    .filter((tag) => tag.length > 0 && tag !== "sdr");
  if (tags.length) {
    const hasDv = tags.some((tag) => tag === "dv" || tag === "dolby_vision" || tag === "dovi");
    const hasHdr10Plus = tags.some((tag) => tag === "hdr10+" || tag === "hdr10plus" || tag === "hdr10_plus");
    const hasHdr10 = tags.some((tag) => tag === "hdr10" || tag === "hdr");
    const hasHlg = tags.some((tag) => tag === "hlg");
    if (hasDv && (hasHdr10Plus || hasHdr10)) return "DV · HDR10";
    if (hasDv) return "DV";
    if (hasHdr10Plus) return "HDR10+";
    if (hasHdr10) return "HDR10";
    if (hasHlg) return "HLG";
  }
  const format = source.view?.format_label?.trim();
  if (format) {
    if (/\b(?:dv|dolby\s*vision)\b/i.test(format) && /\bhdr10\b/i.test(format)) return "DV · HDR10";
    if (/\bhdr10\+/i.test(format)) return "HDR10+";
    if (/\bhdr10\b/i.test(format)) return "HDR10";
    if (/\b(?:dv|dolby\s*vision)\b/i.test(format)) return "DV";
    if (/\bhlg\b/i.test(format)) return "HLG";
  }
  return null;
}

function formatPrimaryAudio(source: Source): string | null {
  const explicit = source.view?.audio_label?.trim();
  if (explicit) return explicit;
  const raw = (source.audio_codecs ?? source.presentation?.audio_codecs ?? [])[0]?.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "eac3" || lower === "ec-3" || lower === "eac-3" || lower === "dd+" || lower === "ddp") return "DD+";
  if (lower === "ac3" || lower === "ac-3" || lower === "dd") return "DD";
  if (lower === "truehd" || lower === "mlp") return "TrueHD";
  if (lower === "dts-hd" || lower === "dtshd" || lower === "dts_hd") return "DTS-HD";
  if (lower === "dts") return "DTS";
  return raw.toUpperCase();
}

function formatContainer(source: Source): string | null {
  const raw = source.view?.container_label?.trim() || source.presentation?.container?.trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  return ["MP4", "MKV", "MOV", "M4V", "WEBM", "HLS", "TS"].includes(upper) ? upper : null;
}

export function sourceDeliveryBadge(source: Source): SourceBadge | null {
  const tier = source.view?.predicted_tier?.trim().toLowerCase();
  if (tier === "direct") return { label: "Direct", tone: "good" };
  if (tier === "proxy" || tier === "remux") return { label: "Instant", tone: "good" };
  if (tier === "audio_transcode") return { label: "Audio convert", tone: "neutral" };
  if (tier === "video_transcode") return { label: "Transcode", tone: "warn" };
  if (tier === "torrent") return { label: "Torrent", tone: "warn" };

  if (source.delivery?.toLowerCase() === "torrent") {
    return { label: "Torrent", tone: "warn" };
  }
  const audio = (source.audio_codecs ?? source.presentation?.audio_codecs ?? [])
    .map((codec) => codec.trim().toLowerCase())
    .filter(Boolean);
  const hasTvNativeAudio = audio.some((codec) =>
    ["aac", "mp4a", "ac3", "ac-3", "dd", "eac3", "ec-3", "eac-3", "dd+", "ddp", "opus", "flac", "mp3"].includes(codec),
  );
  const onlyLosslessOrDts = audio.length > 0 && !hasTvNativeAudio && audio.some((codec) =>
    codec.includes("dts") || codec.includes("truehd") || codec === "mlp",
  );
  if (onlyLosslessOrDts) {
    return { label: "Audio convert", tone: "neutral" };
  }
  const container = (source.view?.container_label ?? source.presentation?.container ?? "").trim().toLowerCase();
  if (container === "mp4" || container === "m4v" || container === "mov") {
    return { label: "Direct", tone: "good" };
  }
  if (
    source.presentation?.delivery_format?.toLowerCase() === "hls" ||
    source.delivery?.toLowerCase() === "direct" ||
    source.delivery?.toLowerCase() === "http"
  ) {
    return { label: "Instant", tone: "good" };
  }
  return null;
}

export function sourceWarningBadge(source: Source): SourceBadge | null {
  const warnings = source.view?.warnings ?? [];
  for (const raw of warnings) {
    const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!normalized) continue;
    if (normalized === "uncached" || normalized === "debrid_uncached") return { label: "Uncached", tone: "warn" };
    if (normalized === "dv_transcode" || normalized === "dolby_vision_transcode" || normalized === "hdr_transcode") {
      return { label: "DV · Transcode", tone: "warn" };
    }
    if (normalized === "high_bitrate") return { label: "High bitrate", tone: "warn" };
    if (normalized === "low_seeds" || normalized === "low_seeders") return { label: "Low seeds", tone: "warn" };
    if (normalized === "cam") return { label: "CAM", tone: "warn" };
    return { label: raw.trim(), tone: "warn" };
  }
  if (isUncachedDebridSource(source)) return { label: "Uncached", tone: "warn" };
  if (source.release_type?.toLowerCase() === "cam") return { label: "CAM", tone: "warn" };
  if (
    source.delivery?.toLowerCase() === "torrent" &&
    typeof source.seeders === "number" &&
    source.seeders >= 0 &&
    source.seeders <= 4
  ) {
    return { label: "Low seeds", tone: "warn" };
  }
  return null;
}

export function sourceFacts(source: Source): string[] {
  const parts = [
    sizeLabel(source),
    formatHdrLabel(source),
    source.presentation?.video_codec?.toUpperCase() ?? source.video_codec?.toUpperCase(),
    formatPrimaryAudio(source),
    formatContainer(source),
    source.seeders ? `↑${source.seeders}` : null,
    trackerLabel(source),
    sourceProvider(source),
  ].filter((value): value is string => !!value?.trim());
  const seen = new Set<string>();
  return parts.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function sourceAudioSubs(source: Source): string {
  const audio = (source.audio_languages ?? [])
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  const subs = (source.subtitle_languages ?? [])
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  const audioText = audio.length
    ? `Audio ${audio.slice(0, 3).join("/")}`
    : "Audio not listed";
  const subsText = subs.length
    ? `Subs ${subs.slice(0, 3).join("/")}`
    : source.subbed
      ? "Subs"
      : "Subs not listed";
  return `${audioText} · ${subsText}`;
}
