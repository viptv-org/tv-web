import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";

const visibleTexts = (page: Page) => page.evaluate(() => {
  const values: string[] = [];
  function walk(node: any) { if (node.isRenderable && node.viptvText) values.push(node.viptvText); node.children?.forEach(walk); }
  walk((window as any).__viptvRenderer.stage.root);
  return values;
});

test("a pending deploy does not reload the title page after Back from the player", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true });
  fixture.card.logo = null;
  let buildReads = 0;
  await page.route("**/tv/build.json", route => {
    buildReads++;
    return route.fulfill({ json: { id: "next-build-255" }, headers: { "cache-control": "no-cache" } });
  });
  let loads = 0;
  page.on("load", () => { loads++; });
  const state = page.locator("html");
  await page.goto("/tv/?focusdebug=1");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  await expect.poll(() => buildReads).toBeGreaterThan(0);
  await page.waitForTimeout(150);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-screen", "detail");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state).toHaveAttribute("data-tv-sources", "8");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(state).toHaveAttribute("data-tv-screen", "player");
  await expect(state).toHaveAttribute("data-tv-overlay", "");
  await expect(state).toHaveAttribute("data-tv-player-state", "playing", { timeout: 15000 });
  for (let attempt = 0; attempt < 2 && (await state.getAttribute("data-tv-screen")) === "player"; attempt++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
  }
  await expect(state).toHaveAttribute("data-tv-screen", "detail");
  await expect(state).toHaveAttribute("data-tv-ready", "true");
  await expect.poll(() => visibleTexts(page)).toContain(fixture.card.title);
  await page.waitForTimeout(500);
  expect(loads, "the page must not reload after Back from the player").toBe(1);
  await expect(state).toHaveAttribute("data-tv-screen", "detail");
});
