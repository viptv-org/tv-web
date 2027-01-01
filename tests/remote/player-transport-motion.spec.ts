import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { focusPlayerTool } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";

async function openControls(page: Page, origin: string, reducedMotion: "reduce" | "no-preference", screenInset = 0) {
  await page.emulateMedia({ reducedMotion });
  const fixture = await installRemoteBackend(page, origin, { media: true, episodeFlow: true, captionTracks: true });
  fixture.bootstrap().preferences!.display!.screen_inset = screenInset;
  await page.route("**/api/playback/*/segments", route => route.fulfill({ json: { segments: [] } }));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  const state = page.locator("html");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-player-state", "playing", { timeout: 15000 });
  await page.keyboard.press("Space");
  await expect(state).toHaveAttribute("data-tv-player-state", "paused");
  const toolbar = page.getByRole("toolbar", { name: "Playback" });
  await expect(toolbar).toBeVisible();
  return toolbar;
}

test("screen insets keep the labels on the original surface", async ({ page, baseURL }) => {
  const toolbar = await openControls(page, baseURL!, "no-preference", 2);
  await expect(page.locator("#app")).toHaveCSS("transform", "matrix(0.96, 0, 0, 0.96, 0, 0)");
  await expect(toolbar.getByRole("button", { name: "Episodes" }).locator("span")).toHaveCSS("will-change", "auto");
  await focusPlayerTool(page, "episodes");
  await expect(toolbar.getByRole("button", { name: "Episodes" })).toHaveAttribute("aria-current", "true");
});

test("reduced motion keeps the playback labels still without extra layers", async ({ page, baseURL }) => {
  const toolbar = await openControls(page, baseURL!, "reduce");
  await expect(toolbar.getByRole("button", { name: "Episodes" }).locator("span")).toHaveCSS("will-change", "auto");
  await focusPlayerTool(page, "episodes");
  await page.keyboard.press("ArrowRight");
  await expect(toolbar.getByRole("button", { name: "Audio & subtitles" })).toHaveAttribute("aria-current", "true");
  expect(await toolbar.evaluate(row => row.getAnimations({ subtree: true }).length)).toBe(0);
});

test("player buttons slide and reveal their labels without triggering page layout", async ({ page, baseURL }) => {
  const toolbar = await openControls(page, baseURL!, "no-preference");
  // The label needs its own transform before the first directional press.
  const label = toolbar.getByRole("button", { name: "Episodes" }).locator("span");
  await expect(label).toHaveCSS("will-change", "transform");
  await expect(toolbar.getByRole("button", { name: "Next episode" }).locator("span")).toHaveCSS("will-change", "auto");
  await focusPlayerTool(page, "episodes");
  await toolbar.evaluate(async row => {
    await document.fonts.ready;
    await Promise.all(row.getAnimations({ subtree: true }).map(animation => animation.finished));
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const layouts = async () =>
    (await cdp.send("Performance.getMetrics")).metrics.find(metric => metric.name === "LayoutCount")!.value;
  const before = await layouts();
  const moves = await toolbar.evaluate(async row => {
    const results = [];
    const video = document.querySelector("video")!;
    const quality = video.getVideoPlaybackQuality();
    let drops = quality.droppedVideoFrames;
    Object.defineProperty(video, "getVideoPlaybackQuality", {
      configurable: true,
      value: () => ({ ...quality, droppedVideoFrames: drops }),
    });
    for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft"]) {
      for (const type of ["keydown", "keyup"])
        document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      const animations = row.getAnimations({ subtree: true });
      const effects = animations.map(animation => animation.effect as KeyframeEffect);
      const durations = effects.map(effect => effect.getTiming().duration);
      const transforms = effects.flatMap(effect => effect.getKeyframes().map(frame => frame.transform));
      await Promise.all(animations.map(animation => animation.finished));
      await new Promise(requestAnimationFrame);
      if (!results.length) drops++;
      results.push({
        transforms,
        label: row.querySelector('[aria-current="true"]')?.getAttribute("aria-label"),
        durations: [...new Set(durations)],
      });
    }
    Reflect.deleteProperty(video, "getVideoPlaybackQuality");
    return results;
  });
  const after = await layouts();
  expect(moves.map(move => move.label)).toEqual(["Audio & subtitles", "Source", "Audio & subtitles", "Episodes"]);
  for (const move of moves) {
    expect(move.durations).toEqual([135]);
    expect(move.transforms.join(" ")).not.toContain("%");
  }
  expect(after - before).toBe(0);

  // Keep the original raster on smaller screens and when the row starts on a half pixel.
  for (const [width, height] of [[1280, 720], [1921, 1080]]) {
    await page.setViewportSize({ width, height });
    await expect(label).toHaveCSS("will-change", "auto");
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(label).toHaveCSS("will-change", "transform");
});

test("live TV player buttons slide and reveal their labels without triggering page layout", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, best: true, captionTracks: true });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  const state = page.locator("html");
  await expectTvReady(page);
  await page.keyboard.press("ArrowUp");
  const ids = (await state.getAttribute("data-tv-navigation"))!.split(",");
  const target = ids.indexOf("live");
  const current = Number((await state.getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let i = current; i < target; i++) await page.keyboard.press("ArrowRight");
  for (let i = target; i < current; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-screen", "live");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.filter(r => r.path === "/api/playback").length).toBe(1);
  await expect(state).toHaveAttribute("data-tv-player-live", "true");
  const toolbar = page.getByRole("toolbar", { name: "Playback" });
  await expect(toolbar).toBeVisible();
  const sourceLabel = toolbar.getByRole("button", { name: "Source" }).locator("span");
  await expect(sourceLabel).toHaveCSS("will-change", "transform");
  await toolbar.evaluate(async row => {
    await document.fonts.ready;
    await Promise.all(row.getAnimations({ subtree: true }).map(animation => animation.finished));
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const layouts = async () =>
    (await cdp.send("Performance.getMetrics")).metrics.find(metric => metric.name === "LayoutCount")!.value;
  const before = await layouts();
  const moves = await toolbar.evaluate(async row => {
    const results = [];
    for (const key of ["ArrowRight", "ArrowLeft"]) {
      for (const type of ["keydown", "keyup"])
        document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      const animations = row.getAnimations({ subtree: true });
      const effects = animations.map(animation => animation.effect as KeyframeEffect);
      const durations = effects.map(effect => effect.getTiming().duration);
      const transforms = effects.flatMap(effect => effect.getKeyframes().map(frame => frame.transform));
      await Promise.all(animations.map(animation => animation.finished));
      await new Promise(requestAnimationFrame);
      results.push({
        transforms,
        label: row.querySelector('[aria-current="true"]')?.getAttribute("aria-label"),
        durations: [...new Set(durations)],
      });
    }
    return results;
  });
  const after = await layouts();
  expect(moves.map(move => move.label)).toEqual(["Source", "Audio & subtitles"]);
  for (const move of moves) {
    expect(move.durations).toEqual([135]);
    expect(move.transforms.join(" ")).not.toContain("%");
  }
  expect(after - before).toBe(0);
});
