import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { enterGridFromCollection, openNavigation } from './navigation-helpers';

const state = (page: Page) => page.locator('html');
async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}
const posters = (page: Page) => page.evaluate(() => {
  const result: { src: string; x: number; y: number }[] = [];
  function walk(node: any) {
    if (node.isRenderable && node.props.w === 232 && node.props.h === 324 && node.texture?.props?.src?.includes('/fixture/'))
      result.push({ src: node.texture.props.src, x: node.absX, y: node.absY });
    node.children?.forEach(walk);
  }
  walk((window as any).__viptvRenderer.stage.root);
  return result.sort((a, b) => a.y - b.y || a.x - b.x);
});

for (const route of ['movie', 'series', 'anime', 'library']) test(`${route}: header navigation keeps the deep grid stationary and restores selection`, async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const cards = Array.from({ length: 28 }, (_, index) => ({ ...fixture.cards[index % fixture.cards.length], identity: { kind: 'movie', id: `focus-${index}`, ids: [] }, title: `Focus ${index}` }));
  await page.route(route === 'library' ? '**/api/profiles/*/library?**' : '**/api/discover?**', handler => handler.fulfill({ json: { cards, complete: true } }));
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await openNavigation(page, route);
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await press(page, 'ArrowDown');
  if (route !== 'anime') await enterGridFromCollection(page);
  await press(page, 'ArrowDown', 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:14:/);
  const top = route === 'library' ? 208 : 212;
  await expect.poll(() => posters(page)).toEqual(cards.slice(7, 21).map((card, i) => ({
    src: card.poster, x: 96 + (i % 7) * 248, y: top + Math.floor(i / 7) * (route === 'library' ? 418 : 424),
  })));
  const before = await posters(page);
  await press(page, 'Escape');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^nav:/);
  expect(await posters(page)).toEqual(before);
  await press(page, 'ArrowLeft', 'ArrowRight');
  expect(await posters(page)).toEqual(before);
  await press(page, 'ArrowDown');
  if (route === 'library') {
    await expect(state(page)).toHaveAttribute('data-tv-focus', /^library-controls:/);
    await press(page, 'ArrowDown');
    await enterGridFromCollection(page, 14);
  }
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:14:/);
  await expect.poll(() => posters(page)).toEqual(before);
});

test('a catalog refresh under the header restores the remembered card identity after reordering', async ({ page, baseURL }) => {
  await page.clock.install();
  const fixture = await installRemoteBackend(page, baseURL!);
  const all = Array.from({ length: 28 }, (_, index) => ({ ...fixture.cards[index % fixture.cards.length], identity: { kind: 'movie', id: `focus-${index}`, ids: [] }, title: `Focus ${index}` }));
  let cards = all;
  await page.route('**/api/discover?**', route => route.fulfill({ json: { cards, complete: true } }));
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await openNavigation(page, 'movie');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await press(page, 'ArrowDown');
  await enterGridFromCollection(page);
  await press(page, 'ArrowDown', 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:14:/);
  await press(page, 'Escape');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^nav:2:/);
  cards = [all[14], ...all.filter((_, index) => index !== 14)];
  fixture.reviseCatalog([0]);
  const before = fixture.requests.filter(request => request.path === '/api/discover').length;
  let fetched = false;
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/discover') fetched = true; });
  await page.clock.fastForward(16000);
  await expect.poll(() => fetched || fixture.requests.filter(request => request.path === '/api/discover').length > before).toBe(true);
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^nav:2:/);
  await press(page, 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:0:/);
  await press(page, 'Enter');
  await expect.poll(() => fixture.requests.filter(request => request.path.startsWith('/api/meta/')).at(-1)?.path).toBe('/api/meta/movie/focus-14');
});

test('duplicate discover cards do not shift grid activation off by one (#444)', async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const make = (id: string, title: string, posterIndex: number) => ({
    ...fixture.cards[posterIndex % fixture.cards.length],
    identity: { kind: 'movie', id, ids: [{ namespace: 'imdb', value: id }] },
    title,
  });
  // Raw backend response contains a duplicate card before Fatherland and Dune.
  const cards = [
    make('tt-alpha', 'Alpha', 0),
    make('tt-alpha', 'Alpha', 0),
    make('tt-fatherland', 'Fatherland', 1),
    make('tt-dune', 'Dune', 2),
  ];
  await page.route('**/api/discover?**', route => route.fulfill({ json: { cards, complete: true } }));
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await openNavigation(page, 'movie');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await press(page, 'ArrowDown');
  await enterGridFromCollection(page);
  // Deduplicated grid indices: 0=Alpha, 1=Fatherland, 2=Dune.
  await press(page, 'ArrowRight', 'ArrowRight');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:2:/);
  await press(page, 'Enter');
  await expect.poll(() => fixture.requests.filter(request => request.path.startsWith('/api/meta/')).at(-1)?.path).toBe('/api/meta/movie/tt-dune');
});

for (const route of ['movie', 'series'] as const) test(`${route}: hero navigation moves 1-down to grid, 1-up to filters, and clamps left/right to buttons (#445)`, async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const cards = Array.from({ length: 14 }, (_, index) => ({
    ...fixture.cards[index % fixture.cards.length],
    identity: { kind: route, id: `${route}-${index}`, ids: [] },
    title: `Hero ${index}`,
  }));
  await page.route('**/api/discover?**', handler => handler.fulfill({ json: { cards, complete: true } }));
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await openNavigation(page, route);
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');

  // Entering collection from nav/filters lands on Play (collection:0:).
  await press(page, 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:0:/);

  // Left from Play clamps on Play (never cycles slides or moves elsewhere).
  await press(page, 'ArrowLeft');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:0:/);

  // ONE Down from Play goes straight to the grid (never sideways to My List).
  await press(page, 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:0:/);

  // Up from top grid row returns to hero Play.
  await press(page, 'ArrowUp');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:0:/);

  // Right moves Play -> My List -> Details, clamping at Details (never enters hero list).
  await press(page, 'ArrowRight');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:1:/);
  await press(page, 'ArrowRight');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:2:/);
  await press(page, 'ArrowRight');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:2:/);

  // ONE Down from Details goes straight to the grid.
  await press(page, 'ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:0:/);

  // Up -> Right to My List -> ONE Up goes straight to filters (never sideways to Play).
  await press(page, 'ArrowUp', 'ArrowRight');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^collection:1:/);
  await press(page, 'ArrowUp');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^filters:/);
});
