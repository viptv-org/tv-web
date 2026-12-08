import { afterEach, expect, it, vi } from "vitest";
import { createRoot } from "solid-js";

// Keep Solid's own reactivity; only the graphics boundary is mocked. The pure
// helpers are tested here; the rendered motion lives in the Playwright suite.
vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  return {
    ...solid,
    memo: solid.createMemo,
    effect: solid.createRenderEffect,
    Config: { animationsEnabled: true },
  };
});
const mockNodes: any[] = [];
vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: (props: any) => {
    const node: any = { x: props.x ?? 0, y: props.y ?? 0, alpha: props.alpha ?? 1, animate: vi.fn() };
    mockNodes.push(node);
    props.nodeRef?.(node);
    return typeof props.children === "function" ? props.children() : props.children ?? null;
  },
}));
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  palette: { accent: "#F5C542" },
  Label: () => null,
  Logo: () => null,
}));

import { IdleScreenSaver, nextBounceLeg, screensaverCards } from "../../src/tv-solid/remote/IdleScreenSaver";
import { createIdleScreenSaver } from "../../src/tv-solid/remote/idle-screen-saver";
import type { Card, Row } from "../../src/tv-solid/remote/types";

const disposals: (() => void)[] = [];
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  mockNodes.splice(0);
  delete (globalThis as any).__SolidTVRokuRenderer;
  vi.useRealTimers();
});

function root<T>(work: () => T): T {
  let value!: T;
  createRoot(dispose => {
    disposals.push(dispose);
    value = work();
  });
  return value;
}

function card(id: string, overrides: Partial<Card> = {}): Card {
  return {
    identity: { kind: "movie", id, ids: [] },
    provider_id: "fixture",
    title: `Title ${id}`,
    badges: [],
    ...overrides,
  };
}

it("computes the next wall bounce and reflects only the hit axis", () => {
  const bounds = { minX: 64, maxX: 1376, minY: 64, maxY: 796 };
  const leg = nextBounceLeg({ x: 100, y: 100 }, { vx: 73, vy: 47 }, bounds);
  expect(leg.y).toBe(796);
  expect(leg.x).toBeCloseTo(1181, 0);
  expect(leg.vx).toBe(73);
  expect(leg.vy).toBe(-47);
  expect(leg.durationMs).toBeGreaterThan(0);
  expect(Math.round(leg.durationMs / 1000)).toBe(15);
});

it("keeps a long non-harmonic diagonal inside the panel and visits every quadrant", () => {
  const bounds = { minX: 64, maxX: 1376, minY: 64, maxY: 796 };
  let pos = { x: 64, y: 64 };
  let vel = { vx: 73, vy: 47 };
  const xs: number[] = [];
  const ys: number[] = [];
  for (let index = 0; index < 40; index++) {
    const leg = nextBounceLeg(pos, vel, bounds);
    expect(leg.durationMs).toBeGreaterThan(0);
    expect(leg.x).toBeGreaterThanOrEqual(bounds.minX);
    expect(leg.x).toBeLessThanOrEqual(bounds.maxX);
    expect(leg.y).toBeGreaterThanOrEqual(bounds.minY);
    expect(leg.y).toBeLessThanOrEqual(bounds.maxY);
    xs.push(leg.x);
    ys.push(leg.y);
    pos = { x: leg.x, y: leg.y };
    vel = { vx: leg.vx, vy: leg.vy };
  }
  expect(Math.min(...xs)).toBeLessThan(200);
  expect(Math.max(...xs)).toBeGreaterThan(1300);
  expect(Math.min(...ys)).toBeLessThan(200);
  expect(Math.max(...ys)).toBeGreaterThan(700);
});

it("still returns a positive leg for a stationary box", () => {
  const leg = nextBounceLeg({ x: 400, y: 300 }, { vx: 0, vy: 0 }, {
    minX: 64, maxX: 1376, minY: 64, maxY: 796,
  });
  expect(leg).toMatchObject({ x: 400, y: 300, durationMs: 1000, vx: 0, vy: 0 });
});

it("keeps featured cards first, then shelves, without duplicates", () => {
  const featured = card("featured");
  const shelf = card("shelf");
  const extra = card("extra");
  const empty = card("empty", { title: "", logo: null });
  const rows = [
    { cards: [featured, shelf] },
    { cards: [extra, empty] },
  ] as Row[];
  expect(screensaverCards([featured, featured], rows).map(value => value.identity.id))
    .toEqual(["featured", "shelf", "extra"]);
});

it("releases its idle timer when its owning screen is disposed", () => {
  vi.useFakeTimers();
  const wake = vi.fn();
  const saver = root(() => createIdleScreenSaver({ minutes: () => 2, playing: () => false, onWake: wake }));
  vi.advanceTimersByTime(120000);
  expect(saver.active()).toBe(true);
  expect(saver.dismiss()).toBe(true);
  expect(wake).toHaveBeenCalledTimes(1);
  disposals.splice(0).forEach(dispose => dispose());
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(120000);
  expect(saver.active()).toBe(false);
});

it("touch() restarts the idle window", () => {
  vi.useFakeTimers();
  const saver = root(() => createIdleScreenSaver({ minutes: () => 1, playing: () => false, onWake: () => {} }));
  vi.advanceTimersByTime(59_000);
  expect(saver.active()).toBe(false);
  saver.touch();
  vi.advanceTimersByTime(59_000);
  expect(saver.active()).toBe(false);
  vi.advanceTimersByTime(2_000);
  expect(saver.active()).toBe(true);
});

it("activates after a player pause instead of while playback is running", () => {
  vi.useFakeTimers();
  let playing = true;
  const saver = root(() => createIdleScreenSaver({
    minutes: () => 1,
    playing: () => playing,
    onWake: () => {},
  }));
  vi.advanceTimersByTime(180000);
  expect(saver.active()).toBe(false);
  playing = false;
  saver.touch();
  vi.advanceTimersByTime(61000);
  expect(saver.active()).toBe(true);
});

it("drives live stepped coordinates on Roku without jumping to the wall or stalling across bounces and card swaps", () => {
  vi.useFakeTimers();
  (globalThis as any).__SolidTVRokuRenderer = {};
  const featured = [card("a", { logo: "https://img.example/a.png" }), card("b", { logo: "https://img.example/b.png" })];
  root(() => IdleScreenSaver({ active: true, featured }));
  const box = mockNodes[1];
  expect(box).toBeDefined();
  // Immediately after starting, box stays at START instead of jumping to the destination corner.
  expect(box.x).toBe(64);
  expect(box.y).toBe(64);

  // Mid-way through the first leg, coordinates are intermediate (not stuck at 64 or jumped to 796).
  vi.advanceTimersByTime(5_000);
  const midX = box.x;
  const midY = box.y;
  expect(midX).toBeGreaterThan(200);
  expect(midX).toBeLessThan(1300);
  expect(midY).toBeGreaterThan(200);
  expect(midY).toBeLessThan(796);

  // Advance past card swap (8s) and first wall bounce (~15.6s) into the second leg.
  vi.advanceTimersByTime(14_000);
  const afterBounceY = box.y;
  expect(afterBounceY).toBeLessThan(796);
  expect(box.x).toBeGreaterThan(midX);

  // Disposing clears all timers.
  disposals.splice(0).forEach(dispose => dispose());
  expect(vi.getTimerCount()).toBe(0);
});
