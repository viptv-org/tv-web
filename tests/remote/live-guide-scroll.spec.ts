import { test, expect, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { openNavigation } from "./navigation-helpers";

const state = (page: Page) => page.locator("html");

async function openLive(page: Page, baseURL: string | undefined, options: Parameters<typeof installRemoteBackend>[2] = {}) {
  const fixture = await installRemoteBackend(page, baseURL!, options);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await openNavigation(page, "live");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-0");
  return fixture;
}

test("fast guide scrolling keeps one stable row per slot and never stacks text", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await openLive(page, baseURL, { liveChannels: 80, liveGuideWindows: true, liveGroups: 4 });
  for (let i = 0; i < 35; i++) await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-35");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:35:/);
  await expect.poll(() => page.evaluate(() => {
    let count = 0;
    const visit = (node: any) => {
      if (node.isRenderable && node.viptvText && node.parent?.width === 276) count++;
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return count;
  })).toBeGreaterThanOrEqual(4);
  const labels = await page.evaluate(() => {
    const rows: { text: string; x: number; y: number }[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.viptvText && node.parent?.width === 276)
        rows.push({ text: node.viptvText, x: node.absX, y: node.absY });
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return rows;
  });
  const ys = labels.map((row) => Math.round(row.y)).sort((a, b) => a - b);
  expect(new Set(ys).size, JSON.stringify(labels)).toBeGreaterThanOrEqual(4);
  expect(ys.every((y) => y >= 478 && y <= 1000), JSON.stringify(labels)).toBe(true);
  // Every visible label stays inside the guide's channel column.
  expect(labels.every((row) => row.x >= 96 && row.x < 400), JSON.stringify(labels)).toBe(true);
});

test("Back opens category chips without losing the guide position and chips stay usable", async ({ page, baseURL }) => {
  await openLive(page, baseURL, { liveChannels: 20, liveGuideWindows: true, liveGroups: 4 });
  const groupRequests: (string | null)[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/live/channels")) groupRequests.push(url.searchParams.get("group_id"));
  });
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-7");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:0:/);
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:7:/);
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-7");

  // Open the chip again, choose Group 1 from its choice list, and remain on
  // the chip so another category can be chosen immediately; reselecting the
  // current group does not flash/reload.
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:0:/);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:2:/);
  await expect.poll(() => groupRequests.includes("group-1")).toBe(true);
  const channelRequests = groupRequests.length;
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(page).getAttribute("data-tv-overlay")).toBe("");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:2:/);
  await page.waitForTimeout(80);
  expect(groupRequests.length).toBe(channelRequests);
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:0:/);
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-0");
});

test("fast scrolling coalesces guide requests into one batched window", async ({ page, baseURL }) => {
  const fixture = await openLive(page, baseURL, { liveChannels: 80, liveGuideWindows: true });
  const batches = () => fixture.requests.filter((r) => r.path.endsWith("/live/guides"));
  const before = batches().length;
  for (let i = 0; i < 24; i++) await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-24");
  await page.waitForTimeout(500);
  const added = batches().slice(before);
  expect(added.length).toBeGreaterThanOrEqual(1);
  expect(added.length).toBeLessThanOrEqual(2);
  expect(added.every((r) => typeof r.body.from === "number" && typeof r.body.to === "number" && r.body.to > r.body.from)).toBe(true);
  expect(fixture.requests.filter((r) => /\/live\/[^/]+\/guide$/.test(r.path))).toHaveLength(0);
});

for (const [start, retained] of [[2, 5], [6, 8]]) test(`scrolling keeps channel ${retained} with its artwork and programme cells`, async ({ page, baseURL }) => {
  await openLive(page, baseURL, {
    liveChannels: 12, liveGuideWindows: true,
    liveTitles: Array.from({ length: 12 }, (_, index) => `Channel ${index}`),
  });
  const channel = () => page.evaluate(id => {
    const visible: any[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.absY >= 478) visible.push(node);
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    const name = visible.find(node => node.viptvText === `Channel ${id}`);
    const cell = visible.find(node => node.viptvText === `channel-${id} now`);
    const emblem = visible.find(node => node.props.w === 44 && node.props.h === 32 &&
      node.texture?.props?.src && Math.abs(node.absY - name?.absY) < 20);
    if (!name || !cell || !emblem) return null;
    return {
      ids: [name.id, cell.id, emblem.id], artwork: emblem.texture.props.src,
      y: [name.absY, cell.absY, emblem.absY],
    };
  }, retained);

  for (let i = 0; i < start; i++) await page.keyboard.press("ArrowDown");
  await expect.poll(channel).not.toBeNull();
  const before = (await channel())!;
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", `channel-${start + 1}`);
  await expect.poll(channel).toEqual({ ...before, y: before.y.map(y => y - 66) });
  await page.keyboard.press("ArrowUp");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", `channel-${start}`);
  await expect.poll(channel).toEqual(before);
});

test("WebGL batches guide times without dropping titles or changing the selected programme", async ({ page, baseURL }) => {
  await openLive(page, baseURL, { liveChannels: 8, liveGuideWindows: true });
  await expect(state(page)).toHaveAttribute("data-renderer-backend", "webgl");
  const measure = () => page.evaluate(() => {
    const renderer = (window as any).__viptvRenderer;
    const { ops, clips, backend } = renderer.rawRenderer;
    let textDraws = 0;
    for (let i = 0; i < ops.length; i++) {
      if (backend.programs[ops.program[i]].name === "Sdf" && clips.sh[ops.clip[i]] === 60) textDraws++;
    }
    let titles = 0, times = 0, selected = "";
    const visit = (node: any) => {
      if (node.isRenderable && node.absY >= 478 && node.viptvText) {
        if (/^channel-\d+ (now|next)$/.test(node.viptvText)) {
          titles++;
          if (node.props.color === 0x111113ff) selected = node.viptvText;
        } else if (/^\d{1,2}:\d{2}$/.test(node.viptvText)) times++;
      }
      node.children?.forEach(visit);
    };
    visit(renderer.stage.root);
    return { titles, times, selected, textDraws };
  });
  await expect.poll(measure).toMatchObject({ titles: 16, times: 16, selected: "channel-0 now" });
  await page.keyboard.press("ArrowRight");
  await expect.poll(measure).toMatchObject({ titles: 16, times: 16, selected: "channel-0 next" });
  const { textDraws } = await measure();
  expect(textDraws).toBeGreaterThan(0);
  expect(textDraws).toBeLessThanOrEqual(18);
});

test("a late emblem cannot replace the channel now using its slot", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { liveChannels: 18, liveGuideWindows: true });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  const url = `${baseURL}/delayed-channel.jpg`;
  fixture.cards[1].landscape = url;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async route => {
    await pending;
    await route.fulfill({ status: 404 }).catch(() => {});
  });
  const request = page.waitForRequest(url);
  await openNavigation(page, "live");
  await request;
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-0");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-4");
  const lastEmblem = () => page.evaluate(() => {
    const emblems: { y: number; src: string }[] = [];
    const visit = (node: any) => {
      const src = node.texture?.props?.src;
      if (node.isRenderable && node.props.w === 44 && node.props.h === 32 && src)
        emblems.push({ y: node.absY, src });
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return emblems.sort((a, b) => b.y - a.y)[0]?.src;
  });
  await expect.poll(lastEmblem).toBe(fixture.cards[9].landscape);
  const response = page.waitForResponse(url);
  release();
  await response;
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-4");
  expect(await lastEmblem()).toBe(fixture.cards[9].landscape);
});

test("overlapping and clipped programmes keep each time with its own tile", async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, { liveChannels: 2 });
  await page.route("**/api/profiles/*/live/guides", route => {
    const start = Math.floor(Date.now() / 1_800_000) * 1_800_000;
    const guides = [[[0, 35], [10, 40]], [[-10, 1], [1, 40]]].map((times, row) => ({
      channel_id: `channel-${row}`,
      view: { current_program_id: "first", now_millis: start, window_start_millis: start, window_end_millis: start + 7_200_000 },
      programs: times.map(([from, to], i) => ({
        id: i ? "second" : "first", title: i ? "Second" : "First",
        start_millis: start + from * 60_000, end_millis: start + to * 60_000,
      })),
    }));
    return route.fulfill({ json: { guides } });
  });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await openNavigation(page, "live");
  const paintOrder = () => page.evaluate(() => {
    const labels: string[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.absX >= 380 && node.absY >= 478 && node.viptvText)
        labels.push(node.props.fontSize === 14 ? "time" : node.viptvText);
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return labels;
  });
  await expect.poll(paintOrder).toEqual(["First", "time", "Second", "time", "First", "time", "Second", "time"]);
});
