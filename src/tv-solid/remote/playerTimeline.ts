import type { PlaybackSegment } from "./types";

export const CLOCK = { y: 970, size: 22, right: 1660, width: 164 } as const;
export const THUMB = { w: 12, h: 20, top: 930 } as const;
export const BAR = { height: 8, minimumMarker: 4, track: "rgba(255,255,255,.14)" } as const;

export type TimelineSegment = { left: number; width: number };
export type TimelineSkipMarker = { kind: PlaybackSegment["kind"]; left: number; width: number };

/** Engine-reported buffered ranges as timeline fractions.
 *
 * Ranges arrive in title-timeline seconds, so they are clamped to it and gaps
 * between them stay gaps. An engine that reports no buffer (Tizen AVPlay) draws
 * nothing: buffering is never inferred from the play clock.
 */
export function bufferedSegments(
  ranges: readonly { start: number; end: number }[] | null | undefined,
  duration: number | null | undefined,
): TimelineSegment[] {
  const total = duration ?? 0;
  if (!ranges || !(total > 0)) return [];
  const segments: TimelineSegment[] = [];
  for (const range of ranges) {
    const start = Math.max(0, Math.min(total, range.start));
    const end = Math.max(0, Math.min(total, range.end));
    if (end > start)
      segments.push({ left: start / total, width: (end - start) / total });
  }
  return segments;
}

/** Skip segments (intro, recap, credits) normalized as clamped timeline fractions. */
export function timelineSegments(
  segments: readonly PlaybackSegment[] | null | undefined,
  duration: number | null | undefined,
): TimelineSkipMarker[] {
  const totalMs = (duration ?? 0) * 1000;
  if (!segments?.length || !(totalMs > 0)) return [];
  const markers: TimelineSkipMarker[] = [];
  for (const segment of segments) {
    if (!Number.isFinite(segment.start_ms) || !Number.isFinite(segment.end_ms)) continue;
    const start = Math.max(0, Math.min(totalMs, segment.start_ms));
    const end = Math.max(0, Math.min(totalMs, segment.end_ms));
    if (end > start)
      markers.push({ kind: segment.kind, left: start / totalMs, width: (end - start) / totalMs });
  }
  return markers;
}
