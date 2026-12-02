import { afterEach, expect, it, vi } from "vitest";
vi.mock("solid-js", () => import("solid-js/dist/" + "solid.js"));
import { createRoot, createSignal } from "solid-js";
import { mountWindow } from "../../src/tv-solid/remote/search/mount-window";
afterEach(() => vi.useRealTimers());
it("yields between cards and cancels a retired query window", () => {
  vi.useFakeTimers();
  let read!: () => string[], change!: (value: string[]) => void, dispose!: () => void;
  createRoot(stop => {
    dispose = stop;
    const [items, setItems] = createSignal(["old1", "old2", "old3"]);
    change = setItems; read = mountWindow(items, true);
  });
  expect(read()).toEqual([]);
  vi.advanceTimersByTime(0); expect(read()).toEqual(["old1"]);
  change(["new1", "new2"]); expect(read()).toEqual([]);
  vi.advanceTimersByTime(0); expect(read()).toEqual(["new1"]);
  vi.advanceTimersByTime(16); expect(read()).toEqual(["new1", "new2"]);
  dispose(); expect(vi.getTimerCount()).toBe(0);
});
