import { test, expect } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { openNavigation } from "./navigation-helpers";

const state = (page: import("@playwright/test").Page) => page.locator("html");

test("Live favourites can be toggled from the channel menu and viewed in the Favourites group", async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, { liveChannels: 3, liveGroups: 1 });
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await openNavigation(page, "live");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:0:/);

  await page.keyboard.down("Enter");
  await page.waitForTimeout(900);
  await page.keyboard.up("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");

  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:/);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(page).getAttribute("data-tv-overlay")).toBe("");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^live-groups:1:/);
  await page.keyboard.press("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^content:0:/);
  await expect(state(page)).toHaveAttribute("data-tv-channel-id", "channel-0");
  const texts = await page.evaluate(() => {
    const found: string[] = [];
    const visit = (node: any) => { if (node.viptvText) found.push(node.viptvText); node.children?.forEach(visit); };
    visit((window as any).__viptvRenderer.stage.root);
    return found;
  });
  expect(texts.some((text) => text.includes("Favourite"))).toBe(true);
});
