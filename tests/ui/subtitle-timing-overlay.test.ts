import { afterEach, expect, it, vi } from "vitest";
import { createTimingOverlay, timingSelection } from "../../src/tv-solid/remote/player/timing-overlay";
import type { SubtitleSyncUiState } from "../../src/tv-solid/remote/player/subtitle-timing";

const timing: SubtitleSyncUiState = {
  status: "idle", label: "Original timing", effectiveDelaySeconds: 0, autoAvailable: true, experimental: true, canUndo: false,
};

afterEach(() => vi.useRealTimers());

it("nudges immediately, repeats on the fixed schedule, accelerates, and stops on release", async () => {
  vi.useFakeTimers();
  const run = vi.fn();
  const panel = createTimingOverlay({ state: () => timing, run, close: vi.fn() });
  const release = panel.press(0);
  expect(run.mock.calls).toEqual([["begin"], ["earlier", 0.1]]);
  await vi.advanceTimersByTimeAsync(399);
  expect(run).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(run).toHaveBeenLastCalledWith("earlier", 0.1);
  await vi.advanceTimersByTimeAsync(1100);
  expect(run).toHaveBeenLastCalledWith("earlier", 0.5);
  release?.();
  expect(run).toHaveBeenLastCalledWith("end");
  const count = run.mock.calls.length;
  await vi.advanceTimersByTimeAsync(400);
  expect(run).toHaveBeenCalledTimes(count);
});

it("moves between control rows and keeps an unsupported Auto from taking focus or dispatching", () => {
  const unavailable = { ...timing, autoAvailable: false };
  const run = vi.fn(), close = vi.fn();
  const panel = createTimingOverlay({ state: () => unavailable, run, close });
  expect(timingSelection(0, 0, 1, unavailable)).toBe(3);
  expect(timingSelection(1, 0, -1, unavailable)).toBe(5);
  expect(timingSelection(5, 0, 1, unavailable)).toBe(0);
  panel.press(2);
  panel.press(4);
  expect(run).not.toHaveBeenCalled();
  panel.press(5);
  expect(close).toHaveBeenCalledTimes(1);
});
