import { expect, it } from "vitest";
import { bufferedFraction, createStartupProgress } from "../../src/tv-solid/remote/startup-progress";
import type { Source } from "../../src/tv-solid/remote/types";
import type { PlayerSnapshot } from "../../vendor/video/src/types";

const source = (id: string, provider = "Supplier A", quality = "4K"): Source => ({
  id,
  view: { title: provider, provider_label: provider, quality_label: quality, format_label: "HEVC" },
});

const snapshot = (
  state: PlayerSnapshot["state"],
  position = 0,
  bufferedEnd: number | null = null,
): PlayerSnapshot => ({
  sessionId: 1,
  state,
  kind: "vod",
  time: { positionSeconds: position, durationSeconds: 100, bufferedEndSeconds: bufferedEnd },
  tracks: { audio: [], text: [], selectedAudioId: null, selectedTextId: null },
  error: null,
});

it("reports discovery and the sources it has found", () => {
  const progress = createStartupProgress();
  expect(progress({ active: true, sourceLoading: true, sourcesCount: 0, hasPresentedFrame: false }))
    .toEqual({ stage: "discovery", fill: 0.14, status: "Finding sources…" });
  expect(progress({ active: true, sourceLoading: true, sourcesCount: 8, hasPresentedFrame: false }))
    .toEqual({ stage: "discovery", fill: 0.28, status: "Still checking sources…" });
});

it("names the source while it opens and holds the fill before a lease", () => {
  const progress = createStartupProgress();
  expect(progress({
    active: true, sourceLoading: false, sourcesCount: 8,
    openingSource: source("stream-0", "LordStreams", "4K"), hasPresentedFrame: false,
  })).toEqual({ stage: "opening", fill: 0.45, status: "Opening LordStreams 4K…" });
  expect(progress({
    active: true, sourceLoading: false, sourcesCount: 8,
    openingSource: { id: "stream-9" }, hasPresentedFrame: false,
  })).toEqual({ stage: "opening", fill: 0.45, status: "Opening stream…" });
});

it("fills the buffering third from the engine's buffered lead", () => {
  const progress = createStartupProgress();
  const withLease = (state: PlayerSnapshot["state"], position: number, bufferedEnd: number | null) =>
    progress({
      active: true, sourceLoading: false, sourcesCount: 8,
      openingSource: source("stream-0"), leaseId: "lease-1", snapshot: snapshot(state, position, bufferedEnd),
      hasPresentedFrame: false,
    });
  expect(withLease("opening", 0, null)).toMatchObject({ stage: "opening", fill: 0.66 });
  expect(withLease("buffering", 10, null)).toMatchObject({ stage: "buffering", fill: 0.66, status: "Buffering…" });
  expect(withLease("buffering", 10, 11.5)).toMatchObject({ stage: "buffering", fill: 0.82 });
  expect(createStartupProgress()({
    active: true, sourceLoading: false, sourcesCount: 8,
    openingSource: source("stream-0"), leaseId: "lease-1", snapshot: snapshot("buffering", 10, 11),
    hasPresentedFrame: false,
  })).toMatchObject({ stage: "buffering", fill: 0.76 });
  expect(withLease("buffering", 10, 20)).toMatchObject({ stage: "buffering", fill: 0.98 });
  expect(progress({
    active: true, sourceLoading: false, sourcesCount: 8,
    openingSource: source("stream-0"), leaseId: "lease-1", snapshot: snapshot("playing", 10, 12),
    hasPresentedFrame: true,
  })).toMatchObject({ stage: "buffering", fill: 1, status: "Buffering…" });
});

it("never moves backwards while an attempt is alive and resets for a new one", () => {
  const progress = createStartupProgress();
  const base = { active: true, sourceLoading: false, sourcesCount: 8, hasPresentedFrame: false };
  expect(progress({ ...base, leaseId: "lease-1", snapshot: snapshot("buffering", 10, 13) }).fill).toBe(0.98);
  // The buffer report can disappear between ticks; the drawn edge must not.
  expect(progress({ ...base, leaseId: "lease-1", snapshot: snapshot("buffering", 10, null) }).fill).toBe(0.98);
  expect(unbuffered(progress)).toBe(0.98);

  // A new lease starts a new attempt at the opening fill.
  expect(progress({ ...base, leaseId: "lease-2", snapshot: snapshot("opening", 0, null) }).fill).toBe(0.66);

  // No attempt owns the surface any more: the next discovery starts over.
  expect(progress({ ...base, active: false, sourcesCount: 8 }).fill).toBe(0.28);
  expect(progress({ ...base, sourcesCount: 0 }).fill).toBe(0.14);
  expect(progress({ ...base, sourcesCount: 8 }).fill).toBe(0.28);
});

it("keeps an active opening state with a compatibility status during safe-baseline fallback retry", () => {
  const progress = createStartupProgress();
  expect(progress({
    active: true, sourceLoading: false, sourcesCount: 8,
    retrying: true, hasPresentedFrame: false,
    snapshot: snapshot("idle", 0, null),
  })).toEqual({ stage: "opening", fill: 0.45, status: "Switching to compatible stream…" });

  expect(progress({
    active: true, sourceLoading: false, sourcesCount: 8,
    retrying: true, leaseId: "safe-2", hasPresentedFrame: false,
    snapshot: snapshot("buffering", 15, 16.5),
  })).toEqual({ stage: "buffering", fill: 0.82, status: "Buffering…" });
});

it("clamps the buffered lead to a fraction", () => {
  expect(bufferedFraction(snapshot("buffering", 10, null))).toBeUndefined();
  expect(bufferedFraction(snapshot("buffering", 10, 9))).toBe(0);
  expect(bufferedFraction(snapshot("buffering", 10, 11.5))).toBe(0.5);
  expect(bufferedFraction(snapshot("buffering", 10, 20))).toBe(1);
});

function unbuffered(progress: ReturnType<typeof createStartupProgress>) {
  return progress({
    active: true, sourceLoading: false, sourcesCount: 8, hasPresentedFrame: false,
    leaseId: "lease-1", snapshot: snapshot("buffering", 10, null),
  }).fill;
}
