import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';

const state = (page: Page) => page.locator('html');
const focus = (page: Page, value: RegExp) => expect(state(page)).toHaveAttribute('data-tv-focus', value);
async function press(page: Page, key: string, times = 1) { for (let i = 0; i < times; i++) await page.keyboard.press(key); }
const drawn = (page: Page, text: string) => page.evaluate(wanted => {
  let found = false;
  (function walk(node: any) {
    if (node.isRenderable && node.worldAlpha > 0 && (node.viptvText ?? node.props?.text) === wanted) found = true;
    node.children?.forEach(walk);
  })((window as any).__viptvRenderer.stage.root);
  return found;
}, text);

async function fixture(page: Page, baseURL: string, length: number, answered: Promise<void> = Promise.resolve()) {
  const backend = await installRemoteBackend(page, baseURL, { navigation: ['home', 'movie', 'library', 'profiles'] });
  const list = Array.from({ length }, (_, i) => {
    const art = backend.cards[i % backend.cards.length];
    return { ...art, identity: { ...art.identity, id: `listed-${i}` }, title: `Listed ${i}`, logo: null };
  });
  const home = backend.bootstrap().home!;
  const query = [{ id: 'type', values: ['movie'] }, { id: 'catalog', values: ['popular'] }, { id: 'addon_id', values: ['7'] }, { id: 'genre', values: ['action'] }];
  const genre = { id: 'genre', label: 'Genres', kind: 'SingleChoice', choices: [{ value: 'action', label: 'Action' }, { value: 'drama', label: 'Drama' }], required: false };
  await page.route('**/api/discovery-controls**', route => route.fulfill({ json: {
    media_types: ['movie'], controls: [], discovery: { availability: 'Available' }, search: { availability: 'Available' },
    catalogs: [{ id: 'newest', name: 'Newest', type: 'movie', addon_id: 7, controls: [genre] }, { id: 'popular', name: 'Popular', type: 'movie', addon_id: 7, controls: [genre] }],
  } }));
  home.rows = [
    { ...home.rows[0], id: 'favorites', title: 'My List', cards: backend.cards.slice(0, 2), browse: { target: 'Library', query: [] } },
    { ...home.rows[0], id: 'popular', title: 'Popular action', cards: list.slice(0, 12), next_cursor: length > 12 ? '12' : null, browse: { target: 'Discover', query } },
  ];
  const asked: { skip: string | null; catalog: string | null; values: unknown }[] = [];
  await page.route('**/api/discover?**', async route => {
    const params = new URL(route.request().url()).searchParams, skip = Number(params.get('skip'));
    asked.push({ skip: params.get('skip'), catalog: params.get('catalog'), values: JSON.parse(params.get('values') ?? '[]') });
    await answered;
    const next = skip + 24;
    await route.fulfill({ json: { cards: list.slice(skip, next), next_cursor: next < length ? String(next) : null, complete: next >= length } });
  });
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await press(page, 'ArrowDown', 2);
  await focus(page, /^rows:0:1:/);
  return { backend, asked };
}
async function toTheCard(page: Page) {
  for (let column = 1; column <= 60; column++) { await press(page, 'ArrowRight'); await focus(page, new RegExp(`^rows:${column}:1:`)); }
}

test('a catalog row stops at sixty titles, then a card opens its list with its filters and Back returns to it', async ({ page, baseURL }) => {
  const { asked } = await fixture(page, baseURL!, 200);
  await toTheCard(page);
  await press(page, 'ArrowRight', 2);
  await focus(page, /^rows:60:1:/);
  for (const text of ['See all', 'Browse and filter']) expect(await drawn(page, text)).toBe(true);
  expect(asked.map(request => request.skip)).toEqual(['12', '36']);
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'movie');
  await focus(page, /^filters:0:/);
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await expect.poll(() => drawn(page, 'See all')).toBe(false);
  await expect.poll(() => drawn(page, 'Listed 0')).toBe(true);
  await expect.poll(() => asked.at(-1)).toEqual({ skip: asked.at(-1)!.skip, catalog: 'popular', values: [{ id: 'genre', values: ['action'] }] });
  for (const chosen of ['Catalog: Popular', 'Genre: Action']) await expect.poll(() => drawn(page, chosen)).toBe(true);
  await press(page, 'Escape');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
  await focus(page, /^rows:60:1:/);
  expect(await drawn(page, 'See all')).toBe(true);
  await press(page, 'ArrowUp');
  await focus(page, /^rows:0:0:/);
  await press(page, 'ArrowDown');
  await focus(page, /^rows:60:1:/);
});

test('Back returns to the card after the library changed while Browse was open', async ({ page, baseURL }) => {
  await page.clock.install();
  const { backend } = await fixture(page, baseURL!, 200);
  await toTheCard(page);
  await press(page, 'Enter');
  await focus(page, /^filters:0:/);
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  const before = backend.requests.length;
  backend.reviseCatalog([0]);
  await page.clock.fastForward(16_000);
  await expect.poll(() => backend.requests.slice(before)
    .map(request => request.path).filter(path => path.endsWith('/revisions') || path === '/api/bootstrap'))
    .toEqual([expect.stringMatching(/\/revisions$/), '/api/bootstrap']);
  await press(page, 'Escape');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
  await focus(page, /^rows:60:1:/);
});

test('Right on the last title waits for the page and then reaches what it brought', async ({ page, baseURL }) => {
  let answer!: () => void;
  const { asked } = await fixture(page, baseURL!, 14, new Promise(done => { answer = done; }));
  await press(page, 'ArrowRight', 11);
  await focus(page, /^rows:11:1:/);
  await press(page, 'ArrowRight', 2);
  await focus(page, /^rows:11:1:/);
  expect(await drawn(page, 'See all')).toBe(false);
  answer();
  await focus(page, /^rows:12:1:/);
  await press(page, 'ArrowRight', 3);
  await focus(page, /^rows:13:1:/);
  expect(asked.map(request => request.skip)).toEqual(['12']);
  expect(await drawn(page, 'See all')).toBe(false);
});

test('a list without more pages ends in the card, and leaving Browse from the bar forgets it', async ({ page, baseURL }) => {
  await fixture(page, baseURL!, 9);
  await press(page, 'ArrowRight', 9);
  await focus(page, /^rows:9:1:/);
  await press(page, 'Enter');
  await focus(page, /^filters:0:/);
  await press(page, 'ArrowUp');
  await focus(page, /^nav:/);
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'library');
  await press(page, 'Escape');
  await focus(page, /^nav:/);
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'library');
});
