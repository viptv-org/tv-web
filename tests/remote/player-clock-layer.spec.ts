import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import type { OpenPlayerRequest, PlayerSnapshot } from "../../vendor/video/src/types";
import { installRemoteBackend } from "../preview/remote-backend";
import { focusPlayerTool } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";

const { PNG } = createRequire(import.meta.url)("pngjs");

async function open(page: Page, origin: string, canvas: boolean, size: "default" | "large" = "default") {
  await page.addInitScript(useCanvas => {
    if (useCanvas) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: any[]) {
        return type.includes("webgl") ? null : get.apply(this, [type, ...args] as any);
      } as typeof get;
    }
    let emit: (next: PlayerSnapshot) => void = () => {};
    let snapshot: PlayerSnapshot = {
      sessionId: 1, kind: "vod", state: "idle", error: null,
      time: { positionSeconds: 70, durationSeconds: 8000 },
      tracks: { audio: [], text: [], selectedAudioId: null, selectedTextId: null },
    };
    const publish = (change: Partial<PlayerSnapshot>) => {
      snapshot = { ...snapshot, ...change };
      emit(snapshot);
    };
    (window as any).present = (seconds: number) => publish({
      time: {
        positionSeconds: seconds, durationSeconds: 8000,
        bufferedRanges: [{ start: 0, end: seconds + 18 }, { start: seconds + 60, end: seconds + 85 }],
      },
    });
    (window as any).__viptvCreatePlayer = () => ({
      get snapshot() { return snapshot; },
      get decoderStarted() { return snapshot.diagnostics?.firstFrameMs !== undefined; },
      get audioConfirmed() { return snapshot.state === "playing" || snapshot.state === "paused"; },
      capabilities: { platform: "html5", engine: "native-html" },
      subscribe: (next: typeof emit) => { emit = next; return () => { emit = () => {}; }; },
      open: async (request: OpenPlayerRequest) => publish({ state: request.paused ? "paused" : "ready" }),
      play: async () => publish({ state: "playing", diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 50 } }),
      pause: async () => publish({ state: "paused" }),
      stop: async () => publish({ state: "stopped" }),
      dispose: async () => {},
    });
  }, canvas);
  const fixture = await installRemoteBackend(page, origin, {media: true, episodeFlow: true, mediaDurationSeconds: 8000});
  fixture.bootstrap().preferences!.display!.text_size = size;
  await page.route("**/api/playback/*/segments", route => route.fulfill({json: {segments: [
    {kind: "intro", start_ms: 50000, end_ms: 93000},
    {kind: "recap", start_ms: 180250, end_ms: 200800},
    {kind: "credits", start_ms: 2500000, end_ms: 2595000},
    {kind: "credits", start_ms: 7999000, end_ms: 8000000},
  ]}}));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  const state = page.locator("html");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-player-state", "playing");
  await focusPlayerTool(page, "episodes");
}

const painted = (page: Page) => page.evaluate(() => new Promise<void>(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

for (const canvas of [false, true]) {
  const backend = canvas ? "Canvas" : "WebGL";
  const compare = (width: number) => test(`${backend} playing clocks match the live timeline at ${width}`, async ({page, baseURL}) => {
    const scale = width / 1920;
    await page.setViewportSize({width, height: 1080 * scale});
    await open(page, baseURL!, canvas);
    const layer = page.locator("#tv-clock-layer");
    await expect(layer).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("data-renderer-backend", canvas ? "canvas" : "webgl");
    if (width === 960) expect(await page.locator("#app > canvas").evaluate((el: HTMLCanvasElement) => [el.width, el.height]))
      .toEqual([1920,1080]);
    const snapshot = async () => {
      await painted(page);
      return PNG.sync.read(await page.screenshot({clip: {
        x: 0, y: Math.floor(926 * scale), width, height: Math.ceil(90 * scale),
      }})).data;
    };
    for (const seconds of [70.25, 3599.99, 3600, 7901.5, 7999.9]) {
      if (seconds === 3599.99) await page.keyboard.press("ArrowDown");
      await page.evaluate(value => (window as any).present(value), seconds);
      await expect(layer).toHaveCount(1);
      const active = await snapshot();
      await page.keyboard.press("Space");
      await expect(page.locator("html")).toHaveAttribute("data-tv-player-state", "paused");
      await expect(layer).toHaveCount(0);
      const live = await snapshot();
      expect(live.length).toBe(active.length);
      let most = 0;
      for (let i = 0; i < live.length; i++) most = Math.max(most, Math.abs(active[i] - live[i]));
      expect(most, "clock ink and bar coverage").toBeLessThanOrEqual(3);
      await page.keyboard.press("Space");
      await expect(layer).toHaveCount(1);
    }
    await expect(page.locator("html")).toHaveAttribute("data-tv-player-timeline-focus", "true");
    await expect(layer).toHaveCount(1);
    await focusPlayerTool(page, "episodes");
    await expect(layer).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).not.toHaveAttribute("data-tv-overlay", "");
    await expect(layer).toHaveCount(0);
  });

  for (const width of [1920, 1280, 1152, 1536]) compare(width);
  test.describe(`${backend} 4K output with a 1080p backing canvas`, () => {
    test.use({deviceScaleFactor:4});
    compare(960);
  });

  test(`${backend} advancing time during tool navigation leaves the main surface alone`, async ({page, baseURL}) => {
    await open(page, baseURL!, canvas);
    await expect(page.locator("#tv-clock-layer")).toHaveCount(1);
    await page.evaluate(() => (window as any).present(102));
    await painted(page);
    const activity = await page.evaluate(async useCanvas => {
      const surface = document.querySelector<HTMLCanvasElement>("#app > canvas")!;
      const ctx = surface.getContext(useCanvas ? "2d" : "webgl") as any;
      const method = useCanvas ? "clearRect" : "drawElements";
      const original = ctx[method];
      let calls = 0;
      ctx[method] = function (...args: any[]) { calls++; return original.apply(ctx,args); };
      const samples = [], selected = [];
      for (let i = 0; i < 20; i++) {
        const key = i % 2 ? "ArrowLeft" : "ArrowRight";
        for (const type of ["keydown","keyup"]) document.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}));
        (window as any).present(103 + i);
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        selected.push(document.querySelector('.tv-tool[aria-current="true"]')?.getAttribute("aria-label"));
        const layer = document.querySelector<HTMLCanvasElement>("#tv-clock-layer > canvas")!;
        const bytes = layer.getContext("2d")!.getImageData(0,0,layer.width,layer.height).data;
        let ink = 0;
        for (let j = 3; j < bytes.length; j += 4) ink += bytes[j];
        samples.push(ink);
      }
      const thumb = [];
      for (const key of ["ArrowDown", "ArrowUp", "ArrowDown", "ArrowUp"]) {
        for (const type of ["keydown","keyup"]) document.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}));
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        thumb.push(document.documentElement.dataset.tvPlayerTimelineFocus);
      }
      ctx[method] = original;
      return {calls, selected, thumb, distinct: new Set(samples).size};
    }, canvas);
    expect(activity.calls).toBe(0);
    expect(activity.thumb).toEqual(["true", "false", "true", "false"]);
    expect(activity.selected).toEqual(Array.from({length: 20}, (_, i) => i % 2 ? "Episodes" : "Audio & subtitles"));
    expect(activity.distinct).toBeGreaterThan(10);
    await page.locator("#tv-clock-layer > canvas").first().dispatchEvent("contextlost");
    await expect(page.locator("#tv-clock-layer")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => {
      const labels: string[] = [];
      function visit(n: any) {
        if (n.isRenderable && n.absY === 970 && n.viptvText) labels.push(n.viptvText);
        n.children?.forEach(visit);
      }
      visit((window as any).__viptvRenderer.stage.root);
      return labels;
    })).toContain("2:02");
  });
}

test("large WebGL clocks share one bounded digit sheet across reveals", async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const read = proto.readPixels;
    (window as any).clockReads = [];
    proto.readPixels = function (...args: Parameters<typeof read>) {
      if (document.documentElement.dataset.tvScreen === "player") (window as any).clockReads.push([args[2],args[3]]);
      read.apply(this, args);
    };
  });
  await open(page, baseURL!, false, "large");
  const layer = page.locator("#tv-clock-layer");
  await expect(layer).toHaveCount(1);
  const first = () => page.evaluate(() => (window as any).clockReads as number[][]);
  const reads = await first();
  expect(reads).toHaveLength(1);
  expect(reads[0][0]).toBeLessThan(1920);
  expect(reads[0][1]).toBeGreaterThan(160);
  await page.keyboard.press("Space");
  await expect(layer).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(layer).toHaveCount(1);
  expect(await first()).toEqual(reads);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("html")).toHaveAttribute("data-tv-player-timeline-focus","true");
  await expect(layer).toHaveCount(0);
});

test("an opaque WebGL readback falls back to the original player clocks", async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const read = proto.readPixels;
    proto.readPixels = function (...args: Parameters<typeof read>) {
      if (document.documentElement.dataset.tvScreen !== "player") return read.apply(this, args);
      (args[6] as Uint8Array).fill(255);
      (window as any).opaqueClock = true;
    };
  });
  await open(page, baseURL!, false);
  await expect.poll(() => page.evaluate(() => (window as any).opaqueClock)).toBe(true);
  await expect(page.locator("#tv-clock-layer")).toHaveCount(0);
  await page.evaluate(() => (window as any).present(3601));
  await expect.poll(() => page.evaluate(() => {
    const labels: string[] = [];
    const walk = (node: any) => {
      if (node.isRenderable && node.absY === 970 && node.viptvText) labels.push(node.viptvText);
      node.children?.forEach(walk);
    };
    walk((window as any).__viptvRenderer.stage.root);
    return labels;
  })).toContain("1:00:01");
});
