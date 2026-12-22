import { test, expect, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { remoteTvEntry } from "../preview/platform-entry";

const state = (page: Page) => page.locator("html");

async function navigateToLive(page: Page) {
  await page.keyboard.press("ArrowUp");
  const ids = (await state(page).getAttribute("data-tv-navigation"))!.split(",");
  const target = ids.indexOf("live");
  expect(target).toBeGreaterThanOrEqual(0);
  const current = Number((await state(page).getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let i = current; i < target; i++) await page.keyboard.press("ArrowRight");
  for (let i = target; i < current; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "live");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
}

async function scene(page: Page) {
  return page.evaluate(() => {
    const rows: { text?: string; x: number; y: number; w?: number; h?: number; parent?: { x: number; y: number; w?: number; h?: number } }[] = [];
    const visit = (node: any) => {
      if (node.isRenderable) rows.push({
        text: node.viptvText, x: node.absX, y: node.absY, w: node.props.w, h: node.props.h,
        parent: node.parent
          ? { x: node.parent.absX, y: node.parent.absY, w: node.parent.props.w, h: node.parent.props.h }
          : undefined,
      });
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return rows;
  });
}

async function startLive(page: Page, fixture: Awaited<ReturnType<typeof installRemoteBackend>>) {
  const engine = page.waitForResponse(
    response => /\/assets\/hls-engine-[^/]+\.js$/.test(new URL(response.url()).pathname),
    { timeout: 20000 },
  ).catch(() => undefined);
  await page.goto(remoteTvEntry("vizio", true));
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await engine;
  await navigateToLive(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length).toBe(1);
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await expect.poll(() => page.locator("video").evaluate((v) => (v as HTMLVideoElement).currentTime)).toBeGreaterThan(0.2);
  await expect(state(page)).toHaveAttribute("data-tv-player-live", "true");
  const admitted = fixture.requests.find((r) => r.path === "/api/playback");
  expect(admitted?.body.force_gateway).toBe(true);
}

test.fixme("a live player with tracks waits for the deferred engine before rendering its chrome (#307)", async ({ page, baseURL }) => {
  await page.route("**/assets/hls-engine-*.js", async route => {
    await new Promise(resolve => setTimeout(resolve, 5000));
    await route.continue();
  });
  await installRemoteBackend(page, baseURL!, { media: true, best: true, captionTracks: true });
  await page.goto(remoteTvEntry("vizio", true));
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await navigateToLive(page);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
});

test("Live TV uses the KMP preview panel and 150-minute eight-row guide geometry", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { liveChannels: 10, liveGroups: 2, liveSourceCount: 2, media: true });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await navigateToLive(page);

  const nodes = await scene(page);
  // Filters row sits at the top of the content column.
  const group = nodes.find((node) => node.text === "Group:")?.parent;
  expect(group).toMatchObject({ x: 96, y: 160, h: 56 });
  // Compact preview: 320x180 16:9 tile on the inset with metadata/actions right.
  expect(nodes.some((node) => node.x === 96 && node.y === 240 && node.w === 320 && node.h === 180)).toBe(true);
  expect(nodes.some((node) => node.text === "Watch")).toBe(true);
  expect(nodes.some((node) => node.text === "Sources (2)")).toBe(true);

  // Header: Channel + five half-hour ticks across the 150-minute span.
  const header = nodes.filter((node) => node.y === 450 && node.text);
  expect(header.some((node) => node.text === "Channel")).toBe(true);
  const ticks = header.filter((node) => /^\d{1,2}:\d{2}/.test(node.text!));
  expect(ticks).toHaveLength(5);

  // Eight fixed guide rows, 60px tall with a 6px gap, channel column 276px.
  const channelCells = nodes.filter((node) => node.x === 96 && node.w === 276 && node.h === 60);
  const ys = [...new Set(channelCells.map((node) => node.y))].sort((a, b) => a - b);
  expect(ys.slice(0, 8)).toEqual([478, 544, 610, 676, 742, 808, 874, 940]);
  // Programme window starts after the channel column and its 8px gap.
  const programColumns = nodes.filter((node) => node.x === 380 && node.y === 478 && node.w === 1444 && node.h === 60);
  expect(programColumns.length).toBeGreaterThan(0);

  expect(fixture.requests.some((r) => r.path.endsWith("/live/channels"))).toBe(true);
});

test("Live player follows KMP chrome: Audio & subtitles first, Source second, no Pause or seekbar", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, best: true, captionTracks: true });
  await startLive(page, fixture);

  await expect(state(page)).toHaveAttribute("data-tv-player-tools", "tracks,sources");
  await expect(state(page)).toHaveAttribute("data-tv-player-timeline-focus", "false");
  const before = await scene(page);
  expect(before.filter((node) => node.w === 1728 && node.h === 8 && node.y === 936)).toHaveLength(0);
  expect(before.some((node) => node.text === "Pause" || node.text === "Play")).toBe(false);
  expect(before.some((node) => node.text === "Audio & subtitles")).toBe(true);
  expect(before.some((node) => node.text === "Source")).toBe(true);

  // First focus stop opens Audio & subtitles.
  await expect(state(page)).toHaveAttribute("data-tv-source-choice", "0");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");

  // Down never lands on a hidden seekbar.
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-player-timeline-focus", "false");
  // Right moves to Source and Enter opens the live channel's source sheet.
  await page.keyboard.press("ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-source-choice", "1");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "2");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");

  // Back hides the chrome first, then leaves the player for Live TV.
  await expect(state(page)).toHaveAttribute("data-tv-player-controls", "true");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-player-controls", "false");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "live");
});

test("Long hold on a Live channel offers Sources and starts the chosen stream", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { liveChannels: 3, liveSourceCount: 2, media: true });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await navigateToLive(page);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:0:/);

  await page.keyboard.down("Enter");
  await page.waitForTimeout(900);
  await page.keyboard.up("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  const menu = await scene(page);
  expect(menu.some((node) => node.text === "Sources (2)")).toBe(true);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "2");
  // Choosing a stream in the sheet starts playback of that live source.
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length).toBe(1);
  const started = fixture.requests.find((r) => r.path === "/api/playback")!;
  expect(String(started.body.stream_id)).toMatch(/^live-stream-/);
});

test("Long hold on the live player opens its source sheet and selects a replacement stream", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, best: true });
  await startLive(page, fixture);

  await page.keyboard.down("Enter");
  await page.waitForTimeout(900);
  await page.keyboard.up("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "2");
  await expect(state(page)).toHaveAttribute("data-tv-player-controls", "true");

  // The sheet opens on the focused source row; move to the other stream and pick it.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length).toBe(2);
  const replacement = fixture.requests.filter((r) => r.path === "/api/playback")[1];
  expect(replacement.body.stream_id).toBe("live-stream-0");
  expect(replacement.body.replace_source?.playback_id).toBe("fixture-playback");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
});

test("Long hold opens the live source sheet while the stream is still opening", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { liveChannels: 3, liveSourceCount: 2, media: true, best: true });
  await page.goto(remoteTvEntry("vizio", true));
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await navigateToLive(page);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:0:/);
  const release = fixture.holdNextAdmission();
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await expect.poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length).toBe(1);
  await page.keyboard.down("Enter");
  await page.waitForTimeout(900);
  await page.keyboard.up("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "2");
  release();
});

test("Live buffering after the first frame uses a compact spinner instead of the full-screen busy surface", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { this.loop = true; return play.call(this); };
  });
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, best: true, captionTracks: true });
  await startLive(page, fixture);
  await page.locator("video").evaluate((video) => {
    video.addEventListener("pause", () => video.dispatchEvent(new Event("waiting")), { once: true });
    (video as HTMLVideoElement).pause();
  });
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "buffering");
  const drawn = await page.evaluate(() => {
    let spinner = false, busy = false;
    const texts: string[] = [];
    const visit = (node: any) => {
      if (node.isRenderable) {
        if (node.viptvText) texts.push(node.viptvText);
        if (node.width === 48 && node.height === 48) spinner = true;
        if (node.width === 320 && node.height === 132) busy = true;
      }
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return { spinner, busy, texts };
  });
  expect(drawn.spinner).toBe(true);
  expect(drawn.busy).toBe(false);
  expect(drawn.texts).not.toContain("Buffering…");
  expect(drawn.texts).toContain("LIVE");
  expect(drawn.texts).toContain("Audio & subtitles");
  expect(drawn.texts).toContain("Source");
});
