import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend, referenceRoot } from "../preview/remote-backend";
import { openNavigation } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";

const grid = (page: Page) => page.evaluate(() => {
  const posters: { id: number; src: string; x: number; y: number }[] = [];
  const captions: string[] = [];
  function visit(node: any) {
    const src = node.texture?.props?.src;
    const poster = (node.props.w === 232 && node.props.h === 324) || (node.props.w === 212 && node.props.h === 318);
    if (node.isRenderable && poster && src?.includes("/fixture/"))
      posters.push({ id: node.id, src, x: node.absX, y: node.absY });
    if (node.isRenderable && node.viptvText) captions.push(node.viptvText);
    node.children?.forEach(visit);
  }
  visit((window as any).__viptvRenderer.stage.root);
  posters.sort((a, b) => a.y - b.y || a.x - b.x);
  return { ids: posters.map(p => p.id).sort((a, b) => a - b), sources: posters.map(p => p.src), captions };
});

async function catalog(page: Page, origin: string) {
  const fixture = await installRemoteBackend(page, origin);
  const cards = Array.from({ length: 31 }, (_, index) => ({
    ...fixture.cards[index % fixture.cards.length],
    identity: { kind: "movie", id: `poster-${index}`, ids: [] },
    title: `Title ${index}`, subtitle: `About ${index}`,
  }));
  await page.route("**/api/discover?**", route => route.fulfill({ json: { cards, complete: true } }));
  return { cards, fixture };
}

async function openGrid(page: Page) {
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expectTvReady(page);
  await openNavigation(page, "movie");
  await expectTvReady(page);
  const state = page.locator("html");
  for (let i = 0; i < 4 && !(await state.getAttribute("data-tv-focus"))?.startsWith("content:"); i++)
    await page.keyboard.press("ArrowDown");
  await expect(state).toHaveAttribute("data-tv-focus", /^content:0:/);
}

test("catalog navigation reuses the poster window and updates every visible card", async ({ page, baseURL }) => {
  const { cards, fixture } = await catalog(page, baseURL!);
  await openGrid(page);
  const state = page.locator("html");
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

test("a recycled poster ignores late artwork and clears the previous fallback", async ({ page, baseURL }) => {
  const { cards } = await catalog(page, baseURL!);
  cards[14].poster = `${baseURL}/fixture/late-grid.jpg`;
  cards[15].poster = `${baseURL}/fixture/broken-grid.jpg`;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/fixture/broken-grid.jpg", route => route.fulfill({ status: 404 }));
  await page.route("**/fixture/late-grid.jpg", async route => {
    await pending;
    await route.fulfill({ path: referenceRoot + "/assets/3da010bb588e70c5323088b2c66658fe.jpg", contentType: "image/jpeg" }).catch(() => {});
  });
  await openGrid(page);
  const request = page.waitForRequest("**/fixture/late-grid.jpg");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await request;
  await expect.poll(async () => (await grid(page)).sources.slice(7, 9)).toEqual([cards[14].poster, cards[15].landscape]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const end = cards.slice(21).map(card => card.poster);
  await expect.poll(async () => (await grid(page)).sources).toEqual(end);
  const received = page.waitForResponse("**/fixture/late-grid.jpg");
  release();
  await received;
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await grid(page)).sources).toEqual(end);
  expect((await grid(page)).captions).toContain("Title 28");
});

test("replacing a deep grid with fewer cards keeps the surviving title bound to its action", async ({ page, baseURL }) => {
  await page.clock.install();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const { cards, fixture } = await catalog(page, baseURL!);
  await openGrid(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^content:21:/);
  cards.splice(0, cards.length, cards[21], cards[0]);
  fixture.reviseCatalog([0, 1]);
  await page.clock.fastForward(16000);
  await expect.poll(async () => (await grid(page)).sources).toEqual(cards.map(card => card.poster));
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^content:0:/);
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.find(request => request.path.startsWith("/api/meta/"))?.path)
    .toBe("/api/meta/movie/poster-21");
  expect(errors).toEqual([]);
});

test("Search recycles a single poster at a time and keeps the selected caption and action", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const cards = fixture.cards.slice(1);
  await page.route("**/api/search?**", route => route.fulfill({ json: {
    rows: [{ id: "results", title: "Movies", provider_id: "stremio", addon_id: 1, state: "Ready", cards }], complete: true,
  } }));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expectTvReady(page);
  await openNavigation(page, "search");
  await expectTvReady(page);
  await page.keyboard.press("a");
  await expect.poll(async () => (await grid(page)).sources).toEqual(cards.slice(0, 5).map(card => card.poster));
  const initial = await grid(page);
  const state = page.locator("html");
  for (let i = 0; i < 7 && !(await state.getAttribute("data-tv-focus"))?.startsWith("content:"); i++)
    await page.keyboard.press("ArrowRight");
  await expect(state).toHaveAttribute("data-tv-focus", /^content:0:/);
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(state).toHaveAttribute("data-tv-focus", /^content:7:/);
  const visible = cards.slice(3, 8);
  await expect.poll(async () => (await grid(page)).sources).toEqual(visible.map(card => card.poster));
  const current = await grid(page);
  expect(current.ids).toEqual(initial.ids);
  expect(current.captions).toEqual(expect.arrayContaining(visible.map(card => card.title)));
  await page.keyboard.press("Enter");
  await expect.poll(() => fixture.requests.find(request => request.path.startsWith("/api/meta/"))?.path)
    .toBe(`/api/meta/movie/${cards[7].identity.id}`);
});
