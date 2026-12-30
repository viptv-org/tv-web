import { expect, test } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { focusPlayerTool } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";

test("player buttons slide and reveal their labels without triggering page layout", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true, captionTracks: true });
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
  await focusPlayerTool(page, "episodes");
  const toolbar = page.getByRole("toolbar", { name: "Playback" });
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
    // Decoder counters can rise independently while moving focus. Even a
    // single dropped frame used to cancel all later transitions in a burst.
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
});
