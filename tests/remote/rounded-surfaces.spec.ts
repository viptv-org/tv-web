import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
const { PNG } = createRequire(import.meta.url)("pngjs");
import { installRemoteBackend } from "../preview/remote-backend";

for (const canvas of [false, true]) for (const width of [1920, 1280]) test(
  `search field, artwork and inset focus ring at ${width} on ${canvas ? "Canvas" : "WebGL"}`, async ({page, baseURL}) => {
  await page.setViewportSize({width, height: width * 9 / 16});
  if (canvas) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
      return type.includes("webgl") ? null : original.apply(this, [type, ...args] as any);
    } as typeof original;
  });
  const fixture = await installRemoteBackend(page, baseURL!);
  const image = new PNG({width: 16, height: 24});
  for (let i = 0; i < image.data.length; i += 4) image.data.set([45, 100, 180, 255], i);
  const poster = baseURL + "/rounding-poster.png";
  await page.route(poster, route => route.fulfill({contentType: "image/png", body: PNG.sync.write(image)}));
  await page.route("**/api/search?**", route => route.fulfill({json: {complete: true, rows: [{
    id: "movies", title: "Movies", provider_id: "stremio", state: "Ready", cards: Array.from({length: 6}, (_, i) => ({
      ...fixture.card, identity: {...fixture.card.identity, id: "rounded-" + i}, poster,
    })),
  }]}}));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(page.locator("html")).toHaveAttribute("data-tv-ready", "true");
  await expect(page.locator("html")).toHaveAttribute("data-renderer-backend", canvas ? "canvas" : "webgl");
  for (const key of ["ArrowUp", "ArrowLeft", "Enter", "a"]) await page.keyboard.press(key);
  async function pixels() {
    const shot = PNG.sync.read(await page.screenshot());
    return (x: number, y: number) => shot.data[4 * (Math.floor(y * shot.height / 1080) * shot.width + Math.floor(x * shot.width / 1920))];
  }
  await expect.poll(async () => {
    const at = await pixels();
    return at(701, 197) < 25 && Math.abs(at(805, 203) - 45) < 3 && at(97, 141) < at(356, 143) - 8;
  }).toBe(true);
  for (let i = 0; i < 6; i++) {
    if ((await page.locator("html").getAttribute("data-tv-focus"))?.startsWith("content:")) break;
    await page.keyboard.press("ArrowRight");
  }
  for (const column of [0, 5]) {
    if (column) for (let i = 0; i < column; i++) await page.keyboard.press("ArrowRight");
    await expect(page.locator("html")).toHaveAttribute("data-tv-focus", new RegExp("^content:" + column + ":"));
    await expect.poll(async () => {
      const at = await pixels(), x = column ? 1612 : 700;
      return at(x + 1, 197) < 50 && at(x + 106, 197) > 210 && at(x + 1, 352) > 210;
    }).toBe(true);
  }
});

test("the Live time line paints through the selected programme and adjacent rows", async ({page, baseURL}) => {
  const {openNavigation} = await import("./navigation-helpers");
  await installRemoteBackend(page, baseURL!, {liveChannels: 6, liveGuideWindows: true});
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(page.locator("html")).toHaveAttribute("data-tv-ready", "true");
  await openNavigation(page, "live");
  await expect.poll(async () => {
    const shot = PNG.sync.read(await page.screenshot());
    const red = (x: number, y: number) => {
      const i = 4 * (Math.floor(y * shot.height / 1080) * shot.width + Math.floor(x * shot.width / 1920));
      return shot.data[i] > 220 && shot.data[i+1] < 130 && shot.data[i+2] < 130;
    };
    for (let x = 424; x < 1824; x++) {
      if (red(x, 712) && red(x, 649) && red(x, 728)) return true;
    }
    return false;
  }).toBe(true);
});
