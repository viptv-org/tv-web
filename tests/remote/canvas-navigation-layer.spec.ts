import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { installRemoteBackend } from "../preview/remote-backend";
import { expectTvReady } from "./startup-ready";

const { PNG } = createRequire(import.meta.url)("pngjs");
const active = (page: Page, layer: string) => page.locator(layer).evaluate(panel =>
  [...panel.children].findIndex(child => getComputedStyle(child).opacity === "1"));

async function setup(page: Page, origin: string) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
      return type.includes("webgl") ? null : get.apply(this, [type, ...args] as any);
    } as typeof get;
  });
  await installRemoteBackend(page, origin, {
    navigation: ["search", "home", "movie", "series", "anime", "live", "library", "profiles"],
  });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expectTvReady(page);
  await expect(page.locator("html")).toHaveAttribute("data-renderer-backend", "canvas");
}

const compareFocus = (width: number) => test(`Canvas warm focus matches the live controls at ${width}`, async ({page, baseURL}) => {
  const scale = width / 1920;
  await page.setViewportSize({ width, height: 1080 * scale });
  await setup(page, baseURL!);
  const nav = "#tv-nav-layer", hero = "#tv-action-layer";
  await expect(page.locator(nav)).toHaveCount(1);
  await expect(page.locator(hero)).toHaveCount(1);
  await expect.poll(() => active(page, hero)).toBe(0);
  const frames = () => page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await frames();
  const snapshot = async (header: boolean) => {
    await frames();
    const clip = header
      ? { x: 0, y: 24 * scale, width, height: 84 * scale }
      : { x: 0, y: 645 * scale, width: 660 * scale, height: 111 * scale };
    return PNG.sync.read(await page.screenshot({ clip })).data as Uint8Array;
  };
  const clears = () => page.evaluate(() => (window as any).focusClears);
  await page.evaluate(() => {
    const context = document.querySelector<HTMLCanvasElement>("#app > canvas")!.getContext("2d")!;
    const clear = context.clearRect.bind(context);
    (window as any).focusClears = 0;
    context.clearRect = (...args) => { (window as any).focusClears++; clear(...args); };
  });
  await page.keyboard.press("ArrowRight");
  const focusedHero = await snapshot(false);
  expect(await active(page, hero)).toBe(1);
  await page.keyboard.press("ArrowUp");
  for (let index = 2; index < 7; index++) {
    await page.keyboard.press("ArrowRight");
    expect(await active(page, nav)).toBe(index);
  }
  const focusedNav = await snapshot(true);
  expect(await clears()).toBe(0);
  await page.locator("#app > canvas").dispatchEvent("contextlost");
  await expect(page.locator(nav + "," + hero)).toHaveCount(0);
  const compare = async (before: Uint8Array, header: boolean) => {
    const after = await snapshot(header);
    expect(after.length).toBe(before.length);
    let max = 0;
    for (let i = 0; i < before.length; i++) max = Math.max(max, Math.abs(before[i] - after[i]));
    expect(max).toBeLessThanOrEqual(2);
  };
  await compare(focusedNav, true);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^hero:0:0:1:/);
  await compare(focusedHero, false);
});

for (const width of [1920, 1280]) compareFocus(width);
test.describe("Canvas focus on a 4K output with a 1080p backing canvas", () => {
  test.use({ deviceScaleFactor: 4 });
  compareFocus(960);
});

test("Canvas readback failure keeps the live navigation ring and hero focus", async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const read = proto.getImageData;
    (window as any).failedFocusReads = 0;
    proto.getImageData = function(...args: Parameters<typeof read>) {
      if (!this.canvas.isConnected && args[2] > 500 && (args[3] === 56 || args[3] === 76)) {
        (window as any).failedFocusReads++;
        throw Error("No offscreen pixels");
      }
      return read.apply(this, args);
    };
  });
  await setup(page, baseURL!);
  await expect.poll(() => page.evaluate(() => (window as any).failedFocusReads)).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#tv-nav-layer, #tv-action-layer")).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^nav:2:/);
  await expect.poll(() => page.evaluate(() => (window as any).__viptvRenderer.stage.renderList.some(
    (node: any) => node.absY === 38 && node.props.h === 56 && node.textureLoaded &&
      node.worldAlpha === 1 && node.texture?.props?.src?.includes("data-radius"),
  ))).toBe(true);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^hero:0:0:1:/);
});

test.describe("2× control surfaces", () => {
  test.use({ viewport: {width:960, height:540}, deviceScaleFactor: 4 });

  for (const canvas of [false, true]) test(`${canvas ? "Canvas" : "WebGL"} restores the live row on a lost resting tile`, async ({page, baseURL}) => {
    if (canvas) await setup(page, baseURL!);
    else {
      await installRemoteBackend(page, baseURL!);
      await page.goto("/tv/?platform=vizio&focusdebug=1");
      await expectTvReady(page);
    }
    await expect(page.locator("html")).toHaveAttribute("data-renderer-backend", canvas ? "canvas" : "webgl");
    expect(await page.locator("#app > canvas").evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1920,1080]);
    const resting = page.locator("#tv-action-layer-resting");
    await expect(resting).toHaveCount(1);
    await expect.poll(() => active(page, "#tv-action-layer")).toBe(0);
    expect(await resting.locator("canvas").evaluateAll(nodes => nodes.map(node => getComputedStyle(node).opacity)))
      .toEqual(["0", "1", "1"]);
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => active(page, "#tv-action-layer")).toBe(-1);
    expect(await resting.locator("canvas").evaluateAll(nodes => nodes.map(node => getComputedStyle(node).opacity)))
      .toEqual(["1","1","1"]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => active(page, "#tv-action-layer")).toBe(1);
    const clip = {x: 0, y: 320, width: 340, height: 60};
    const pixels = async () => {
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      return PNG.sync.read(await page.screenshot({clip})).data as Uint8Array;
    };
    const before = await pixels();
    await resting.locator("canvas").first().dispatchEvent("contextlost");
    await expect(page.locator("#tv-action-layer,#tv-action-layer-resting")).toHaveCount(0);
    const after = await pixels();
    expect(after.length).toBe(before.length);
    let max = 0;
    for (let i = 0; i < before.length; i++) max = Math.max(max, Math.abs(before[i] - after[i]));
    expect(max).toBeLessThanOrEqual(3);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^hero:0:0:2:/);
  });
});

test.describe("fractional output scaling", () => {
  test.use({ viewport: {width:960, height:540}, deviceScaleFactor: 3 });
  test("1.5× WebGL keeps the normal unpaired path", async ({page, baseURL}) => {
    await installRemoteBackend(page, baseURL!);
    await page.goto("/tv/?platform=vizio&focusdebug=1");
    await expectTvReady(page);
    await expect(page.locator("#tv-action-layer")).toHaveCount(1);
    await expect(page.locator("#tv-action-layer-resting")).toHaveCount(0);
  });
});
