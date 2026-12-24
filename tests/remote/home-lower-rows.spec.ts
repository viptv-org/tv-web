import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';

const state = (page: Page) => page.locator('html');
const focus = (page: Page, value: RegExp) => expect(state(page)).toHaveAttribute('data-tv-focus', value);
async function press(page: Page, key: string, times = 1) { for (let i = 0; i < times; i++) await page.keyboard.press(key); }
const drawnTitles = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  (function walk(node: any) {
    const text = node.viptvText ?? node.props?.text;
    if (node.isRenderable && node.worldAlpha > 0 && /^(Shelf|Title) /.test(text)) found.push(text);
    node.children?.forEach(walk);
  })((window as any).__viptvRenderer.stage.root);
  return found;
});
const previews = (page: Page, title: string) => expect.poll(() => drawnTitles(page)).toContain(`Title ${title}`);
const onlyKidsTitles = (page: Page) => expect.poll(async () => (await drawnTitles(page)).filter(text => text.includes(' any '))).toEqual([]);

const UPPER = 4, LAST = 5;

async function fixture(page: Page, baseURL: string) {
  await page.clock.install();
  const backend = await installRemoteBackend(page, baseURL, { navigation: ['home', 'movie', 'library', 'profiles'] });
  const { home, ...boot } = backend.bootstrap();
  const list = (shelf: number, names: string) => Array.from({ length: 24 }, (_, index) => {
    const art = backend.cards[(shelf + index) % backend.cards.length];
    return { ...art, identity: { ...art.identity, id: `${names}-${shelf}-${index}` }, title: `Title ${names} ${shelf}.${index}`, logo: null };
  });
  const row = (shelf: number, names: string) => ({
    ...home!.rows[0], id: `shelf-${shelf}`, title: `Shelf ${shelf}`, cards: list(shelf, names).slice(0, 12), next_cursor: '12',
    browse: { target: 'Discover', query: [{ id: 'type', values: ['movie'] }, { id: 'catalog', values: [`shelf-${shelf}`] }, { id: 'addon_id', values: ['7'] }] },
  });
  const server = {
    names: 'any', shelves: [0, 1, 2, 3, 4, 5], boots: 0, lowerReads: 0,
    revisions: { library: '1', configuration: '1', addons: '1', policy: '1', preferences: '1', home: '1' },
    rows: () => server.shelves.map(shelf => row(shelf, server.names)),
  };
  await page.route('**/api/profiles/*/revisions', route => route.fulfill({ json: server.revisions }));
  await page.route('**/api/v4/boot', route => {
    server.boots++;
    const rows = server.rows();
    return route.fulfill({ json: {
      ...boot, contract_version: 4, revisions: server.revisions, origins: [], saved_ids: [],
      discovery_summary: { media_types: ['movie'], calendar_available: false, discovery_available: true, search_available: true, home_genres: [] },
      home_shell: { revision: 1, complete: true, featured: home!.featured, rows: rows.slice(0, UPPER), next_row_offset: rows.length > UPPER ? UPPER : null },
    } });
  });
  await page.route('**/api/v4/profiles/*/home/rows?**', route => {
    server.lowerReads++;
    const offset = Number(new URL(route.request().url()).searchParams.get('offset')), rows = server.rows();
    return route.fulfill({ json: { rows: rows.slice(offset), origins: [], next_offset: null, total_rows: rows.length, complete: true } });
  });
  await page.route('**/api/discover?**', route => {
    const params = new URL(route.request().url()).searchParams, skip = Number(params.get('skip'));
    const shelf = Number((params.get('catalog') ?? 'shelf-0').split('-')[1]);
    return route.fulfill({ json: { cards: list(shelf, server.names).slice(skip), next_cursor: null, complete: true } });
  });
  await page.goto('/tv/?focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
  await expect.poll(() => server.lowerReads).toBe(1);
  for (let shelf = 0; shelf <= LAST; shelf++) { await press(page, 'ArrowDown'); await focus(page, new RegExp(`^rows:0:${shelf}:`)); }
  const change = async (what: Partial<typeof server.revisions>) => {
    const { boots } = server;
    server.revisions = { ...server.revisions, ...what };
    await page.clock.fastForward(16_000);
    await expect.poll(() => server.boots).toBe(boots + 1);
    await page.clock.runFor(1_000);
  };
  return { server, change };
}

for (const [name, what] of Object.entries({ 'a setting': { preferences: '2' }, 'an add-on': { addons: '2' }, 'the library': { library: '2' } }))
  test(`every row is still on Home after ${name} changed, and the focus stays on the last one`, async ({ page, baseURL }) => {
    const { change } = await fixture(page, baseURL!);
    await press(page, 'ArrowRight', 3);
    const place = new RegExp(`^rows:3:${LAST}:`);
    await focus(page, place);
    await change(what);
    await focus(page, place);
    await previews(page, `any ${LAST}.3`);
    expect(await drawnTitles(page)).toContain(`Shelf ${LAST}`);
    for (let shelf = LAST - 1; shelf >= 0; shelf--) { await press(page, 'ArrowUp'); await focus(page, new RegExp(`^rows:0:${shelf}:`)); }
  });

test('a kids limit starts every row again from the server, and the focus stays on its row', async ({ page, baseURL }) => {
  const { server, change } = await fixture(page, baseURL!);
  for (let column = 1; column <= 15; column++) { await press(page, 'ArrowRight'); await focus(page, new RegExp(`^rows:${column}:${LAST}:`)); }
  server.names = 'kids';
  await change({ policy: '2' });
  await focus(page, new RegExp(`^rows:11:${LAST}:`));
  await previews(page, `kids ${LAST}.11`);
  for (let shelf = LAST - 1; shelf >= 0; shelf--) {
    await press(page, 'ArrowUp');
    await focus(page, new RegExp(`^rows:0:${shelf}:`));
    await previews(page, `kids ${shelf}.0`);
    await onlyKidsTitles(page);
  }
});

test('a row the kids limit empties is gone', async ({ page, baseURL }) => {
  const { server, change } = await fixture(page, baseURL!);
  await press(page, 'ArrowUp');
  await focus(page, new RegExp(`^rows:0:${LAST - 1}:`));
  server.names = 'kids';
  server.shelves = [0, 1, 2, 3, 4];
  await change({ policy: '2' });
  await focus(page, new RegExp(`^rows:0:${LAST - 1}:`));
  await previews(page, `kids ${LAST - 1}.0`);
  await press(page, 'ArrowDown');
  await focus(page, new RegExp(`^rows:0:${LAST - 1}:`));
  await onlyKidsTitles(page);
});
