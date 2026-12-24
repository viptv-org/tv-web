import { expect, test, type Page } from "@playwright/test";
import { pauseClock } from "../preview/pause-clock";
import {
  installRemoteBackend,
  LONG_SPACED_NAME,
  LONG_UNBROKEN_NAME,
} from "../preview/remote-backend";

test.use({ reducedMotion: "no-preference" });

const screen = (page: Page) => page.locator("html");

const keys = async (page: Page, ...list: string[]) => {
  for (const key of list) await page.keyboard.press(key);
};

async function openSettings(page: Page, tab: string) {
  await keys(page, "ArrowUp");
  const state = screen(page);
  const ids = (await state.getAttribute("data-tv-navigation"))!.split(",");
  const current = Number((await state.getAttribute("data-tv-focus"))!.split(":")[1]);
  const target = ids.indexOf("profiles");
  for (let i = current; i < target; i++) await keys(page, "ArrowRight");
  for (let i = target; i < current; i++) await keys(page, "ArrowLeft");
  await keys(page, "Enter", "ArrowDown", "Enter");
  await expect(state).toHaveAttribute("data-tv-screen", "settings");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  const tabs = [
    "Profiles",
    "Parental controls",
    "Playback",
    "Subtitles & audio",
    "Account",
    "Add-ons",
    "Source integrations",
    "Display",
    "About",
  ];
  for (let i = tabs.indexOf("Playback"); i < tabs.indexOf(tab); i++) {
    await keys(page, "ArrowDown");
    await expect(state).toHaveAttribute("data-tv-ready", "true");
  }
}

async function watchFrames(page: Page) {
  await page.evaluate(() => {
    const renderer = (window as any).__viptvRenderer;
    const counter = { frames: 0 };
    renderer.on("frameTick", () => {
      counter.frames++;
    });
    (window as any).__nameScrollFrames = counter;
  });
}

const frames = (page: Page) => page.evaluate(() => (window as any).__nameScrollFrames.frames);
const resetFrames = (page: Page) => page.evaluate(() => ((window as any).__nameScrollFrames.frames = 0));

const nameNodes = (page: Page, text: string) =>
  page.evaluate(name => {
    const found: { absX: number; w: number }[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.viptvText === name)
        found.push({ absX: Math.round(node.absX), w: Math.round(node.props.w) });
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return found;
  }, text);

async function boot(
  page: Page,
  origin: string,
  options: Parameters<typeof installRemoteBackend>[2] = {},
) {
  const fixture = await installRemoteBackend(page, origin, {
    addons: 1,
    longNames: "spaced",
    ...options,
  });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.tvScreen === "home" &&
      document.documentElement.dataset.tvReady === "true",
    null,
    { timeout: 25000 },
  );
  await watchFrames(page);
  return fixture;
}

test("a name that does not fit scrolls only while focused and leaves the loop asleep otherwise", async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  await openSettings(page, "Source integrations");
  await page.waitForTimeout(500);
  await resetFrames(page);
  await page.waitForTimeout(600);
  expect(await frames(page), "idle on the settings rail").toBe(0);

  // The connection row is the first row: its name is far wider than the row.
  const plain = (await nameNodes(page, LONG_SPACED_NAME))[0];
  await keys(page, "ArrowRight");
  await expect(screen(page)).toHaveAttribute("data-tv-focus", /^settings-content:/);
  await page.waitForTimeout(400);
  await resetFrames(page);
  await page.waitForTimeout(400);
  expect(await frames(page), "dwell before the scroll").toBe(0);

  await expect
    .poll(async () => (await frames(page)) > 0, { timeout: 4000 })
    .toBe(true);
  const moving = (await nameNodes(page, LONG_SPACED_NAME)).find(node => node.w > 1000);
  expect(moving, "the clipped full-width label").toBeTruthy();
  const start = moving!.absX;
  await expect
    .poll(async () => {
      const node = (await nameNodes(page, LONG_SPACED_NAME)).find(value => value.w > 1000);
      return node ? start - node.absX : 0;
    }, { timeout: 6000 })
    .toBeGreaterThan(20);
  const scrolled = await frames(page);
  await page.waitForTimeout(300);
  expect(await frames(page), "frames while the name scrolls").toBeGreaterThan(scrolled);

  await keys(page, "ArrowLeft");
  await page.waitForTimeout(400);
  await resetFrames(page);
  await page.waitForTimeout(600);
  expect(await frames(page), "asleep after blur").toBe(0);
  const after = await nameNodes(page, LONG_SPACED_NAME);
  expect(after.some(node => node.w > 1000), "no scrolling label after blur").toBe(false);
  expect(after[0].w, "ellipsized label after blur").toBeLessThan(800);
  expect(after[0].w).toBe(plain.w);
});

const SCROLL_STEP = 200;

const scrollGeometry = (page: Page, text: string) =>
  page.evaluate(name => {
    let label: any;
    const visit = (node: any) => {
      if (node.viptvText === name && node.isRenderable) label = node;
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    if (!label?.parent?.parent) return undefined;
    const inner = label.parent, clip = inner.parent;
    return { x: label.absX, base: clip.absX, distance: inner.width - 2 - clip.width };
  }, text);

const virtualNow = (page: Page) => page.evaluate(() => performance.now());

for (const canvas of [false, true]) {
  test(`a long name's second and third pass take as long as the first (${canvas ? "Canvas" : "WebGL"})`, async ({ page, baseURL }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 640, height: 360 });
    if (canvas) await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
        return type.includes("webgl") ? null : original.apply(this, [type, ...args] as any);
      } as typeof original;
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    await boot(page, baseURL!, { longNames: "unbroken" });
    await keys(page, "ArrowUp");
    const ids = (await screen(page).getAttribute("data-tv-navigation"))!.split(",");
    const current = Number((await screen(page).getAttribute("data-tv-focus"))!.split(":")[1]);
    for (let i = current; i < ids.indexOf("profiles"); i++) await keys(page, "ArrowRight");
    await keys(page, "Enter");
    await expect(screen(page)).toHaveAttribute("data-tv-overlay", "choices");
    await pauseClock(page);
    await keys(page, "Enter");
    let geometry: Awaited<ReturnType<typeof scrollGeometry>>;
    for (let i = 0; i < 80; i++) {
      await page.clock.runFor(16);
      geometry = await scrollGeometry(page, LONG_UNBROKEN_NAME);
      if ((await screen(page).getAttribute("data-tv-screen")) === "profiles" && geometry) break;
    }
    expect(geometry, "the scrolling profile tile").toBeTruthy();
    expect(geometry!.distance).toBeGreaterThan(1000);
    const base = geometry!.base, end = base - geometry!.distance;
    const durations: number[] = [];
    let passStart: number | undefined;
    let rested = Math.abs(geometry!.x - base) <= 1;
    let idleSince = await virtualNow(page);
    for (let step = 0; step < 700 && durations.length < 3; step++) {
      await page.clock.runFor(SCROLL_STEP);
      const next = await scrollGeometry(page, LONG_UNBROKEN_NAME);
      if (!next) continue;
      const now = await virtualNow(page);
      if (passStart === undefined) {
        if (rested) {
          if (next.x < base - 1) {
            passStart = now;
            rested = false;
          }
        } else if (Math.abs(next.x - base) <= 1) {
          rested = true;
          idleSince = now;
        } else if (durations.length > 0 && now - idleSince > 5000) {
          break;
        }
      } else if (next.x <= end + 1) {
        durations.push(now - passStart);
        passStart = undefined;
        rested = false;
        idleSince = now;
      } else if (durations.length > 0 && now - passStart > durations[0] + 5000) {
        break;
      }
    }
    expect(durations, "completed passes").toHaveLength(3);
    for (const duration of durations.slice(1))
      expect(Math.abs(duration - durations[0]), `pass durations ${durations.join(", ")}`).toBeLessThanOrEqual(600);
  });
}

test("a profile tile and a source row scroll their long names while focused", async ({ page, baseURL }) => {
  await boot(page, baseURL!, { longNames: "unbroken" });
  await keys(page, "ArrowUp");
  const ids = (await screen(page).getAttribute("data-tv-navigation"))!.split(",");
  const current = Number((await screen(page).getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let i = current; i < ids.indexOf("profiles"); i++) await keys(page, "ArrowRight");
  await keys(page, "Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "choices");
  await keys(page, "Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "profiles");
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  await expect(screen(page)).toHaveAttribute("data-tv-focus", /^profiles:/);
  const tile = await nameNodes(page, LONG_UNBROKEN_NAME);
  expect(tile.some(node => node.w > 400), "profile tile scrolls in full").toBe(true);
  const tileStart = tile.find(node => node.w > 400)!.absX;
  await expect
    .poll(async () => {
      const node = (await nameNodes(page, LONG_UNBROKEN_NAME)).find(value => value.w > 400);
      return node ? tileStart - node.absX : 0;
    }, { timeout: 8000 })
    .toBeGreaterThan(10);

  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  await page.route("**/source-ranking", route =>
    route.fulfill({
      json: {
        streams: [
          {
            id: "stream-0",
            source_addon_id: "addon:fixture",
            audio_languages: ["en"],
            presentation: { source_id: "supplier-a", provider_name: LONG_UNBROKEN_NAME },
            name: LONG_UNBROKEN_NAME,
            detail: `[${LONG_UNBROKEN_NAME}] WEB-DL`,
            quality_height: 2160,
            view: { quality_label: "4K", format_label: "WEB-DL" },
          },
        ],
        best_match_id: "stream-0",
        best_match_fully_matches: true,
        automatic_source_ids: ["stream-0"],
        quality_filters: [],
        total: 1,
      },
    }),
  );
  await page.route("**/streams/job-1**", route =>
    route.fulfill({
      json: {
        done: true,
        events: [
          {
            streams: [
              {
                id: "stream-0",
                source_addon_id: "addon:fixture",
                audio_languages: ["en"],
                presentation: { source_id: "supplier-a", provider_name: LONG_UNBROKEN_NAME },
                name: LONG_UNBROKEN_NAME,
                detail: `[${LONG_UNBROKEN_NAME}] WEB-DL`,
                quality_height: 2160,
                view: { quality_label: "4K", format_label: "WEB-DL" },
              },
            ],
          },
        ],
      },
    }),
  );
  await watchFrames(page);
  await keys(page, "Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "sources", { timeout: 10000 });
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "1", { timeout: 10000 });
  const row = await nameNodes(page, LONG_UNBROKEN_NAME);
  expect(row.some(node => node.w > 500), "source row scrolls in full").toBe(true);
  const rowStart = row.find(node => node.w > 500)!.absX;
  await expect
    .poll(async () => {
      const node = (await nameNodes(page, LONG_UNBROKEN_NAME)).find(value => value.w > 500);
      return node ? rowStart - node.absX : 0;
    }, { timeout: 8000 })
    .toBeGreaterThan(10);
  await keys(page, "Escape");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
  await page.waitForTimeout(400);
  const closed = await nameNodes(page, LONG_UNBROKEN_NAME);
  expect(closed.every(node => node.w < 500), "no scrolling label after closing").toBe(true);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("keeps a cut name still in its ellipsized line and never wakes the loop", async ({ page, baseURL }) => {
    await boot(page, baseURL!);
    await openSettings(page, "Source integrations");
    await keys(page, "ArrowRight");
    await page.waitForTimeout(400);
    await resetFrames(page);
    await page.waitForTimeout(2200);
    expect(await frames(page), "reduced motion draws nothing").toBe(0);
    const nodes = await nameNodes(page, LONG_SPACED_NAME);
    expect(nodes.every(node => node.w < 800), "no scrolling label").toBe(true);
  });
});
