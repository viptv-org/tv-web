import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { openNavigation } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";

const grid = (page: Page) => page.evaluate(() => {
  const posters: { id: number; src: string; x: number; y: number }[] = [];
  const captions: string[] = [];
  function visit(node: any) {
    const src = node.texture?.props?.src;
    if (node.isRenderable && node.props.w === 232 && node.props.h === 324 && src?.includes("/fixture/"))
      posters.push({ id: node.id, src, x: node.absX, y: node.absY });
    if (node.isRenderable && node.viptvText) captions.push(node.viptvText);
    node.children?.forEach(visit);
  }
  visit((window as any).__viptvRenderer.stage.root);
  posters.sort((a, b) => a.y - b.y || a.x - b.x);
  return { ids: posters.map(p => p.id).sort((a, b) => a - b), sources: posters.map(p => p.src), captions };
});

test("catalog navigation reuses the poster window and updates every visible card", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const cards = Array.from({ length: 31 }, (_, index) => ({
    ...fixture.cards[index % fixture.cards.length],
    identity: { kind: "movie", id: `poster-${index}`, ids: [] },
    title: `Title ${index}`, subtitle: `About ${index}`,
  }));
  await page.route("**/api/discover?**", route => route.fulfill({ json: { cards, complete: true } }));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expectTvReady(page);
  await openNavigation(page, "movie");
  await expectTvReady(page);
  const state = page.locator("html");
  for (let i = 0; i < 4 && !(await state.getAttribute("data-tv-focus"))?.startsWith("content:"); i++)
    await page.keyboard.press("ArrowDown");
  await expect(state).toHaveAttribute("data-tv-focus", /^content:0:/);
  const checkWindow = async (index: number, start: number) => {
    await expect(state).toHaveAttribute("data-tv-focus", new RegExp(`^content:${index}:`));
    await expect.poll(async () => (await grid(page)).sources).toEqual(cards.slice(start, start + 14).map(card => card.poster));
    const snapshot = await grid(page);
    expect(snapshot.captions).toContain(`Title ${index}`);
    expect(snapshot.captions).toContain(`About ${index}`);
    return snapshot.ids;
  };
  const initial = await checkWindow(0, 0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  expect(await checkWindow(14, 7)).toEqual(initial);
  await page.keyboard.press("ArrowDown");
  expect(await checkWindow(21, 14)).toEqual(initial);
  await page.keyboard.press("ArrowDown");
  await checkWindow(28, 21);
  await page.keyboard.press("ArrowUp");
  await checkWindow(21, 14);
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.find(request => request.path.startsWith("/api/meta/"))?.path)
    .toBe("/api/meta/movie/poster-21");
});
