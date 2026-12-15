import { test, expect, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { SETTINGS_GROUPS, SETTINGS_RAIL, SETTINGS_TABS, settingsRailLayout } from "../../src/tv-solid/remote/settings/groups";

test("profile menu reaches Settings before any sources have been loaded", async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  const state = page.locator("html");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  await expect(state).toHaveAttribute("data-tv-sources", "0");
  await page.keyboard.press("ArrowUp");
  const ids = (await state.getAttribute("data-tv-navigation"))!.split(",");
  const current = Number((await state.getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let step = current; step < ids.indexOf("profiles"); step++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("ArrowDown");
  await expect(state).toHaveAttribute("data-tv-source-choice", "1");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-screen", "settings");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
});

const screen = (page: Page) => page.locator("html");
const nodes = (page: Page) =>
  page.evaluate(() => {
    const result: {
      x: number;
      y: number;
      w: number;
      h: number;
      text?: string;
      color: number;
      alpha: number;
    }[] = [];
    const visit = (n: any) => {
      if (n.isRenderable)
        result.push({
          x: n.absX,
          y: n.absY,
          w: n.props.w,
          h: n.props.h,
          text: n.viptvText,
          color: n.props.color,
          alpha: n.worldAlpha,
        });
      n.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return result;
  });

async function boot(
  page: Page,
  origin: string,
  options?: Parameters<typeof installRemoteBackend>[2],
) {
  const fixture = await installRemoteBackend(page, origin, options);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  return fixture;
}
async function openProfileMenu(page: Page) {
  await page.keyboard.press("ArrowUp");
  const ids = (await screen(page).getAttribute("data-tv-navigation"))!.split(",");
  const index = ids.indexOf("profiles");
  expect(index).toBeGreaterThanOrEqual(0);
  const current = Number((await screen(page).getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let i = current; i < index; i++) await page.keyboard.press("ArrowRight");
  for (let i = index; i < current; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
}
async function openSettingsTab(page: Page, label: string) {
  await openProfileMenu(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "settings");
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  for (let i = SETTINGS_TABS.indexOf("Playback"); i < SETTINGS_TABS.indexOf(label); i++) {
    await page.keyboard.press("ArrowDown");
    await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  }
  await page.keyboard.press("ArrowRight");
}

test("settings nav shows the five groups with their headings and icons in order", async ({
  page,
  baseURL,
}) => {
  await boot(page, baseURL!);
  await openProfileMenu(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "settings");
  const headings = SETTINGS_GROUPS.map((group) => group.label.toUpperCase());
  let labels: { text?: string; y: number }[] = [];
  let groups: { text?: string; y: number }[] = [];
  await expect
    .poll(async () => {
      const all = await nodes(page);
      labels = all.filter((n) => n.text && n.x === 142 && SETTINGS_TABS.includes(n.text));
      groups = all.filter((n) => n.text && n.x === 96 && headings.includes(n.text));
      return [labels.length, groups.length];
    })
    .toEqual([SETTINGS_TABS.length, headings.length]);
  expect(labels.map((n) => n.text)).toEqual([...SETTINGS_TABS]);
  expect(groups.map((n) => n.text)).toEqual(headings);
  const rail = settingsRailLayout(SETTINGS_TABS);
  let first = 0;
  SETTINGS_GROUPS.forEach((group, index) => {
    expect(groups[index].y).toBeLessThan(labels[first].y);
    if (first > 0) expect(groups[index].y).toBeGreaterThan(labels[first - 1].y);
    first += group.tabs.length;
  });
  expect(labels.at(-1)!.y).toBeLessThan(1040);
  let icons: number[] = [];
  await expect
    .poll(async () => {
      icons = (await nodes(page))
        .filter((n) => n.w === 28 && n.h === 28 && n.x === 96 && !n.text)
        .map((n) => n.y);
      return icons.length;
    })
    .toBe(SETTINGS_TABS.length);
  expect(icons).toEqual(rail.rows.map((y) => y + (SETTINGS_RAIL.rowHeight - 28) / 2));
});

test("display tab renders the board rows and adjusts the accent inline", async ({
  page,
  baseURL,
}) => {
  const fixture = await boot(page, baseURL!);
  await openSettingsTab(page, "Display");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-focus",
    /^settings-content:0:/,
  );
  await expect
    .poll(async () => {
      const texts = (await nodes(page))
        .map((n) => n.text)
        .filter((t): t is string => !!t);
      return [
        "Accent colour",
        "Progress bars, marks and toggles",
        "Show ratings on cards",
        "e.g. 7.8 under focused titles",
        "Text size",
        "Reduce motion",
        "Follow TV",
        "Screen saver",
        "After 5 minutes",
        "Fit to screen",
        "Use if the edges of the picture are cut off",
      ].every((label) => texts.includes(label));
    })
    .toBe(true);
  // Four accent swatches sit inside the focused first row.
  const swatches = (await nodes(page)).filter(
    (n) => n.w === 44 && n.h === 44 && n.y === 246,
  );
  expect(swatches.map((n) => n.x)).toEqual([1566, 1628, 1690, 1752]);
  // Amber #F5C542 is selected; Right cycles to Coral and confirms remotely.
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.accent_color === "#FF8B5C",
      ),
    )
    .toBe(true);
  // The accent immediately re-themes accent-driven surfaces (toggle pill).
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  await expect
    .poll(async () => {
      const pill = (await nodes(page)).find(
        (n) => n.w === 68 && n.h === 38 && n.x === 1728 && n.y === 357,
      );
      return pill?.color;
    })
    .toBe(0xff8b5cff);
});

test("the ratings toggle writes the server preference on OK", async ({
  page,
  baseURL,
}) => {
  const fixture = await boot(page, baseURL!);
  await openSettingsTab(page, "Display");
  await page.keyboard.press("ArrowDown");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-focus",
    /^settings-content:1:/,
  );
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.show_ratings === false,
      ),
    )
    .toBe(true);
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
});

test("choice controls use the server inventory and fit-to-screen calibrates live", async ({
  page,
  baseURL,
}) => {
  const fixture = await boot(page, baseURL!);
  await openSettingsTab(page, "Display");
  // Text size row: the choice overlay offers the producer's three choices.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "choices");
  // Freshly opened overlay labels rasterize over the next committed frames.
  await expect
    .poll(async () => {
      const texts = (await nodes(page))
        .map((n) => n.text)
        .filter((t): t is string => !!t);
      return ["Small", "Default", "Large"].every((c) => texts.includes(c));
    })
    .toBe(true);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.text_size === "large",
      ),
    )
    .toBe(true);
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
  // The 1.25 text scale rasterizes larger labels without layout changes.
  await expect
    .poll(async () => {
      const label = (await nodes(page)).find(
        (n) => n.text === "Display" && n.x === 640,
      );
      return label?.h ?? 0;
    })
    .toBeGreaterThan(46);

  // Fit to screen: calibration adjusts the stage inset live and Back cancels.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-focus",
    /^settings-content:4:/,
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "calibration");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getElementById("app")!.style.transform,
      ),
    )
    .toBe("scale(0.96)");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getElementById("app")!.style.transform,
      ),
    )
    .toBe("");
  // No write moved the inset away from the server-saved zero.
  expect(
    fixture.requests.some(
      (r) =>
        r.method === "PUT" &&
        r.path.endsWith("/preferences") &&
        (r.body?.display?.screen_inset ?? 0) > 0,
    ),
  ).toBe(false);
  // OK confirms instead.
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "calibration");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.screen_inset === 1,
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getElementById("app")!.style.transform,
      ),
    )
    .toBe("scale(0.98)");
});

test("the screen saver dims to slow art after the server-set idle minutes", async ({
  page,
  baseURL,
}) => {
  await page.clock.install();
  const fixture = await boot(page, baseURL!);
  await openSettingsTab(page, "Display");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "choices");
  // Choose "After 2 minutes": Off -> 2 -> 5 -> 10 order, index 1.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.screen_saver_minutes === 2,
      ),
    )
    .toBe(true);
  // The pick closes the overlay once its confirmed write lands: Back is then
  // a layer at a time, so wait for that committed close instead of assuming it.
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  // Idle past the server-set minutes dims to the saver; the wake key only
  // dismisses it and is not delivered to the app.
  const focus = await screen(page).getAttribute("data-tv-focus");
  await page.clock.fastForward(2 * 60 * 1000 + 20 * 1000);
  await expect(screen(page)).toHaveAttribute("data-tv-saver", "true");
  await page.keyboard.press("ArrowDown");
  await expect(screen(page)).toHaveAttribute("data-tv-saver", "false");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(screen(page)).toHaveAttribute("data-tv-focus", focus!);
});

test("a confirmed pick that lands after Back does not take focus back into the row", async ({
  page,
  baseURL,
}) => {
  const fixture = await boot(page, baseURL!, { holdPreference: true });
  await openSettingsTab(page, "Display");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.method === "PUT" &&
          r.path.endsWith("/preferences") &&
          r.body?.display?.text_size === "large",
      ),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-focus",
    /^settings-nav:/,
  );
  fixture.releasePreference();
  await expect(screen(page)).toHaveAttribute("data-tv-ready", "true");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-focus",
    /^settings-nav:/,
  );
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
});
