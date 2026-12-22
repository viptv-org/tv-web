import { afterEach, expect, it, vi } from "vitest";
import { createPlayerNavigation } from "../../src/tv-solid/remote/navigation/player";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

type Row = { ids: readonly string[]; bounds: readonly { x: number; width: number }[] };

const VOD_ROW: Row = {
  ids: ["timeline", "episodes", "tracks", "sources", "aspect", "next", "skip"],
  bounds: [
    { x: 96, width: 160 },
    { x: 268, width: 228 },
    { x: 508, width: 304 },
    { x: 824, width: 228 },
    { x: 1064, width: 148 },
    { x: 1224, width: 240 },
    { x: 1596, width: 228 },
  ],
};
const LIVE_ROW: Row = {
  ids: ["tracks", "sources"],
  bounds: [{ x: 96, width: 304 }, { x: 412, width: 228 }],
};

function fixture(initial: Row = VOD_ROW, selected = 0, position = 0, duration = 100) {
  let choice = selected;
  let timeline = false;
  let preview: number | undefined;
  let row = initial;
  let allowed = true;
  const navigation = createPlayerNavigation({
    selection: {
      index: () => choice,
      set: ((value: number | ((current: number) => number)) => { choice = typeof value === "function" ? value(choice) : value; }) as never,
      timeline: () => timeline,
      setTimeline: ((value: boolean) => { timeline = value; }) as never,
    },
    timeline: {
      seeking: () => false,
      allowed: () => allowed,
      duration: () => duration,
      position: () => position,
      preview: () => preview,
      setPreview: ((value: number | undefined | ((current: number | undefined) => number | undefined)) => { preview = typeof value === "function" ? value(preview) : value; }) as never,
    },
    controls: {
      count: () => row.ids.length,
      bounds: () => row.bounds,
      ids: () => row.ids,
      show: vi.fn(),
      activity: vi.fn(),
    },
    scope: () => "lease-one",
  });
  return {
    navigation,
    choice: () => choice,
    timeline: () => timeline,
    preview: () => preview,
    setRow: (value: Row) => { row = value; },
    setAllowed: (value: boolean) => { allowed = value; },
  };
}

it("returns to the remembered VOD control button and cancels the preview regardless of seek position", () => {
  const f = fixture(VOD_ROW, 3);
  f.navigation.move(0, 1);
  expect(f.timeline()).toBe(true);
  for (let step = 0; step < 6; step += 1) f.navigation.move(1, 0);
  expect(f.preview()).toBeGreaterThan(0);
  f.navigation.move(0, -1);
  expect(f.timeline()).toBe(false);
  expect(f.preview()).toBeUndefined();
  expect(f.choice()).toBe(3);
});

it("keeps the remembered control through a held seek preview", () => {
  vi.useFakeTimers();
  const f = fixture(VOD_ROW, 1);
  f.navigation.move(0, 1);
  const release = f.navigation.move(1, 0);
  vi.advanceTimersByTime(1500);
  expect(f.preview()).toBeGreaterThan(10);
  if (typeof release === "function") release();
  f.navigation.move(0, -1);
  expect(f.preview()).toBeUndefined();
  expect(f.choice()).toBe(1);
});

it("follows the same button when the row reorders around it", () => {
  const f = fixture(VOD_ROW, 3);
  f.navigation.move(0, 1);
  f.setRow({
    ids: ["timeline", "episodes", "sources", "aspect", "next", "skip"],
    bounds: [
      { x: 96, width: 160 },
      { x: 268, width: 228 },
      { x: 508, width: 228 },
      { x: 748, width: 148 },
      { x: 908, width: 240 },
      { x: 1596, width: 228 },
    ],
  });
  f.navigation.move(0, -1);
  expect(f.choice()).toBe(2);
});

it("picks the nearest remaining button when the remembered control disappeared", () => {
  const f = fixture(VOD_ROW, 4);
  f.navigation.move(0, 1);
  f.setRow({
    ids: ["timeline", "episodes", "tracks", "sources", "next", "skip"],
    bounds: [
      { x: 96, width: 160 },
      { x: 268, width: 228 },
      { x: 508, width: 304 },
      { x: 824, width: 228 },
      { x: 1224, width: 240 },
      { x: 1596, width: 228 },
    ],
  });
  f.navigation.move(0, -1);
  expect(f.choice()).toBe(3);
});

it("returns to the remembered live-row button without the VOD play offset", () => {
  const f = fixture(LIVE_ROW, 1);
  f.navigation.move(0, 1);
  expect(f.timeline()).toBe(true);
  f.navigation.move(1, 0);
  f.navigation.move(0, -1);
  expect(f.timeline()).toBe(false);
  expect(f.preview()).toBeUndefined();
  expect(f.choice()).toBe(1);
});

it("falls back to the nearest remaining live-row button when the selected one disappears", () => {
  const f = fixture(LIVE_ROW, 1);
  f.navigation.move(0, 1);
  f.setRow({ ids: ["tracks"], bounds: [{ x: 96, width: 304 }] });
  f.navigation.move(0, -1);
  expect(f.choice()).toBe(0);
  expect(f.preview()).toBeUndefined();
});
