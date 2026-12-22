import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { openNavigation } from "./navigation-helpers";
import { SETTINGS_TABS } from "../../src/tv-solid/remote/settings/groups";
import { ACCOUNT_SESSION_REQUIRED } from "../../src/tv-solid/remote/refusals";

const state = (page: Page) => page.locator("html");
const scene = (page: Page) => page.evaluate(() => {
  const result: { text?: string; x: number; y: number; w: number; h: number; maxLines?: number; parent: { x: number; y: number; w: number; h: number } }[] = [];
  const walk = (node: any) => {
    if (node.isRenderable)
      result.push({
        text: node.viptvText,
        x: node.absX,
        y: node.absY,
        w: node.props.w,
        h: node.props.h,
        maxLines: node.props.maxLines,
        parent: { x: node.parent?.absX, y: node.parent?.absY, w: node.parent?.props?.w, h: node.parent?.props?.h },
      });
    node.children?.forEach(walk);
  };
  walk((window as any).__viptvRenderer.stage.root);
  return result;
});

test("a long settings refusal notice fits in full inside the settings safe area", async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, { addons: 1 });
  await page.route("**/api/auth/me", route => route.fulfill({ json: { role: "member", capabilities: { manage_account: false } } }));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await openNavigation(page, "profiles");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "settings");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  for (let i = SETTINGS_TABS.indexOf("Playback"); i < SETTINGS_TABS.indexOf("Add-ons"); i++) {
    await page.keyboard.press("ArrowDown");
    await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  }
  await page.keyboard.press("ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^settings-content:0:/);
  await page.keyboard.press("Enter");
  let notice: Awaited<ReturnType<typeof scene>>[number] | undefined;
  await expect.poll(async () => {
    notice = (await scene(page)).find(node => node.text === ACCOUNT_SESSION_REQUIRED);
    return notice && {
      maxLines: notice.maxLines,
      h: notice.h,
      parentH: notice.parent.h,
      left: notice.parent.x,
      right: notice.parent.x + notice.parent.w,
      bottom: notice.parent.y + notice.parent.h,
      center: notice.parent.x + notice.parent.w / 2,
    };
  }).toEqual({ maxLines: 0, h: 28, parentH: 56, left: 682, right: 1782, bottom: 1032, center: 1232 });
});
