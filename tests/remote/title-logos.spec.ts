import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { installRemoteBackend } from '../preview/remote-backend';
import { expectTvReady } from './startup-ready';
import type { Card } from '../../src/tv-solid/remote/types';

const { PNG } = createRequire(import.meta.url)('pngjs');
const logo = new PNG({ width: 640, height: 190 });
for (let i = 0; i < logo.data.length; i += 4) {
  logo.data[i] = 255; logo.data[i + 1] = 0; logo.data[i + 2] = 255; logo.data[i + 3] = 255;
}
const logoBytes = PNG.sync.write(logo);

const scene = (page: Page) => page.evaluate(() => {
  const texts: { text: string; x: number; y: number; w: number; h: number; alpha: number }[] = [];
  const images: { src: string; x: number; y: number; w: number; h: number; alpha: number }[] = [];
  function walk(node: any) {
    if (node.isRenderable) {
      if (node.viptvText)
        texts.push({ text: node.viptvText, x: node.absX, y: node.absY, w: node.props.w, h: node.props.h, alpha: node.worldAlpha });
      const src = node.texture?.props?.src;
      if (typeof src === 'string')
        images.push({ src, x: node.absX, y: node.absY, w: node.props.w, h: node.props.h, alpha: node.worldAlpha });
    }
    node.children?.forEach(walk);
  }
  walk((window as any).__viptvRenderer.stage.root);
  return { texts, images };
});

const titleVisible = async (page: Page, title: string) =>
  (await scene(page)).texts.some(text => text.text === title && text.y < 600 && text.alpha > 0.99);
const logoVisible = async (page: Page, fragment: string) =>
  (await scene(page)).images.some(image => image.src.includes(fragment) && image.alpha > 0.99);
const settled = async (page: Page, predicate: () => Promise<boolean>) => {
  await expect.poll(predicate, { timeout: 15000 }).toBe(true);
};
async function canvasRenderer(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
      return type.includes('webgl') ? null : original.apply(this, [type, ...args] as any);
    } as typeof original;
  });
}

const title = (baseURL: string, id: string, name: string, logoUrl: string): Card => ({
  identity: { kind: 'movie', id, ids: [] },
  provider_id: 'fixture',
  title: name,
  description: `${name} has a made-up synopsis.`,
  poster: `${baseURL}/fixture/a5729872fdf6d97950dabed6371ef4d6.jpg`,
  landscape: `${baseURL}/fixture/3da010bb588e70c5323088b2c66658fe.jpg`,
  logo: logoUrl,
  badges: [],
  view: {
    saved: false,
    metadata_parts: ['Movie', '2026'],
    hero_metadata_parts: ['2026'],
    compact_metadata_parts: ['2026'],
    hero_badges: [],
    badges: [],
    tile_badge: null,
    progress: null,
    preview: { background: null, caption: '', progress: null, action: 'details' },
  },
  metadata: { year: 2026, genres: ['Drama'], certification: 'PG' },
});

async function setup(page: Page, baseURL: string, items: Card[], options: { rows?: boolean } = {}) {
  const fixture = await installRemoteBackend(page, baseURL);
  const home = fixture.bootstrap().home!;
  home.hero = items[0];
  home.featured = items;
  home.rows = options.rows === false
    ? []
    : [{ ...home.rows[0], id: 'continue', title: 'Continue Watching', cards: items }];
  await page.route('**/api/bootstrap', route =>
    route.fulfill({ json: { ...fixture.bootstrap(), clearlogo_image_supported: true } }));
  await page.route('**/api/meta/**', route => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!);
    const item = items.find(card => card.identity.id === id) ?? items[0];
    return route.fulfill({ json: { item, episodes: [], recommendations: [], seasons: [], next_cursor: null } });
  });
  return fixture;
}

for (const canvas of [false, true]) {
  test(`a title route 404 draws the text title on Home and Details and never asks again (${canvas ? 'Canvas' : 'WebGL'})`, async ({ page, baseURL }) => {
    if (canvas) await canvasRenderer(page);
    const name = 'The Lighthouse Ledger';
    const item = title(baseURL!, 'tt901001', name, 'https://art.example/provider-logo.png');
    await setup(page, baseURL!, [item]);
    const logoRequests: string[] = [], rawRequests: string[] = [];
    await page.route('**/api/images/clearlogo/v1/tt901001.png', route => {
      logoRequests.push(route.request().url());
      return route.fulfill({ status: 404, body: 'text title' });
    });
    await page.route('**/art.example/provider-logo.png', route => {
      rawRequests.push(route.request().url());
      return route.fulfill({ contentType: 'image/png', body: logoBytes });
    });
    await page.goto('/tv/?focusdebug=1');
    await expectTvReady(page);
    await settled(page, () => titleVisible(page, name));
    expect(logoRequests).toHaveLength(1);
    expect(rawRequests).toEqual([]);
    expect((await scene(page)).images.some(image => image.src.includes('/api/images/clearlogo/v1/tt901001'))).toBe(false);

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'detail');
    await expectTvReady(page);
    await settled(page, () => titleVisible(page, name));
    expect(logoRequests).toHaveLength(1);

    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'home');
    await expectTvReady(page);
    await settled(page, () => titleVisible(page, name));
    expect(logoRequests).toHaveLength(1);

    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'detail');
    await expectTvReady(page);
    await settled(page, () => titleVisible(page, name));
    expect(logoRequests).toHaveLength(1);
  });

  test(`a readable title logo is drawn once from the route for a provider logo URL (${canvas ? 'Canvas' : 'WebGL'})`, async ({ page, baseURL }) => {
    if (canvas) await canvasRenderer(page);
    const name = 'The Quiet Invention';
    const item = title(baseURL!, 'tt901002', name, 'https://art.example/provider-logo.png');
    await setup(page, baseURL!, [item]);
    const logoRequests: string[] = [], rawRequests: string[] = [];
    await page.route('**/api/images/clearlogo/v1/tt901002.png', route => {
      logoRequests.push(route.request().url());
      return route.fulfill({ contentType: 'image/png', body: logoBytes });
    });
    await page.route('**/art.example/provider-logo.png', route => {
      rawRequests.push(route.request().url());
      return route.fulfill({ contentType: 'image/png', body: logoBytes });
    });
    await page.goto('/tv/?focusdebug=1');
    await expectTvReady(page);
    await settled(page, () => logoVisible(page, '/api/images/clearlogo/v1/tt901002'));
    expect(rawRequests).toEqual([]);
    expect(logoRequests.length).toBeGreaterThanOrEqual(1);
    expect(await titleVisible(page, name)).toBe(false);

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'detail');
    await expectTvReady(page);
    await settled(page, () => logoVisible(page, '/api/images/clearlogo/v1/tt901002'));
    expect(await titleVisible(page, name)).toBe(false);
  });
}

test('a slow 404 after focus moved on leaves the next title alone and is not requested again when focus returns', async ({ page, baseURL }) => {
  const firstName = 'A Harbour of Small Things';
  const secondName = 'The Long Afternoon';
  const first = title(baseURL!, 'tt901010', firstName, 'https://art.example/first-logo.png');
  const second = title(baseURL!, 'tt901011', secondName, 'https://art.example/second-logo.png');
  const featured = title(baseURL!, 'tt901012', 'A Featured Place', 'https://art.example/featured-logo.png');
  const fixture = await installRemoteBackend(page, baseURL!);
  const home = fixture.bootstrap().home!;
  home.hero = featured;
  home.featured = [{ ...featured, logo: null }];
  home.rows = [{ ...home.rows[1], id: 'popular', title: 'A Made-up Shelf', cards: [first, second] }];
  await page.route('**/api/bootstrap', route =>
    route.fulfill({ json: { ...fixture.bootstrap(), clearlogo_image_supported: true } }));
  const firstRequests: string[] = [], secondRequests: string[] = [];
  let releaseFirst!: () => void;
  const held = new Promise<void>(resolve => { releaseFirst = resolve; });
  await page.route('**/api/images/clearlogo/v1/tt901010.png', async route => {
    firstRequests.push(route.request().url());
    await held;
    await route.fulfill({ status: 404, body: 'text title' }).catch(() => {});
  });
  await page.route('**/api/images/clearlogo/v1/tt901011.png', route => {
    secondRequests.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: logoBytes });
  });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-tv-focus', /^rows:0:/);
  await settled(page, async () => firstRequests.length === 1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('data-tv-focus', /^rows:1:/);
  await settled(page, () => logoVisible(page, '/api/images/clearlogo/v1/tt901011'));
  releaseFirst();
  await page.waitForTimeout(200);
  expect(await logoVisible(page, '/api/images/clearlogo/v1/tt901011')).toBe(true);
  expect(await titleVisible(page, firstName)).toBe(false);
  expect(secondRequests.length).toBeGreaterThanOrEqual(1);

  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('html')).toHaveAttribute('data-tv-focus', /^rows:0:/);
  await settled(page, () => titleVisible(page, firstName));
  expect(firstRequests).toHaveLength(1);
});

test('a network failure falls back to the text title without a retry loop', async ({ page, baseURL }) => {
  const name = 'A Map of Quiet Rooms';
  const item = title(baseURL!, 'tt901020', name, 'https://art.example/network-logo.png');
  await setup(page, baseURL!, [item]);
  const logoRequests: string[] = [];
  await page.route('**/api/images/clearlogo/v1/tt901020.png', route => {
    logoRequests.push(route.request().url());
    return route.abort('failed');
  });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await settled(page, () => titleVisible(page, name));
  await page.waitForTimeout(200);
  expect(logoRequests).toHaveLength(1);
  expect((await scene(page)).images.some(image => image.src.includes('/api/images/clearlogo/v1/tt901020'))).toBe(false);
});

test('a route-capable server draws the text title when the logo has no IMDb id', async ({ page, baseURL }) => {
  const name = 'An Unnumbered Fable';
  const item = title(baseURL!, 'provider-only-id', name, 'https://art.example/unnumbered-logo.png');
  await setup(page, baseURL!, [item], { rows: false });
  const rawRequests: string[] = [];
  await page.route('**/art.example/unnumbered-logo.png', route => {
    rawRequests.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: logoBytes });
  });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await settled(page, () => titleVisible(page, name));
  expect(rawRequests).toEqual([]);
  expect((await scene(page)).images.some(image => image.src.includes('/art.example/unnumbered-logo.png'))).toBe(false);
});

test('source preparation keeps the brand mark when the logo route answers 404', async ({ page, baseURL }) => {
  const name = 'The Paper Observatory';
  const item = title(baseURL!, 'tt901030', name, 'https://images.metahub.space/logo/medium/tt901030/img');
  const fixture = await installRemoteBackend(page, baseURL!, { media: true });
  fixture.card.identity = item.identity;
  fixture.card.title = name;
  fixture.card.description = item.description ?? '';
  fixture.card.logo = item.logo;
  fixture.card.landscape = item.landscape ?? null;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/playback', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    await held;
    await route.fallback().catch(() => {});
  });
  await page.route('**/api/bootstrap', route =>
    route.fulfill({ json: { ...fixture.bootstrap(), clearlogo_image_supported: true } }));
  const logoRequests: string[] = [];
  await page.route('**/api/images/clearlogo/v1/tt901030.png', route => {
    logoRequests.push(route.request().url());
    return route.fulfill({ status: 404, body: 'text title' });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-tv-sources', '8');
  await expectTvReady(page);
  await page.keyboard.press('Enter');
  await settled(page, async () => logoRequests.length === 1);
  await settled(page, async () => {
    const value = await scene(page);
    return value.images.some(image => image.src.endsWith('/assets/viptv-mark.png') &&
        image.x === 862 && image.y === 336 && image.w === 195 && image.h === 167 && image.alpha > 0) &&
      !value.texts.some(text => text.text === name && text.y >= 250 && text.y <= 580) &&
      !value.images.some(image => image.src.includes('/api/images/clearlogo/v1/tt901030'));
  });
  await page.waitForTimeout(200);
  expect(logoRequests).toHaveLength(1);
  expect((await scene(page)).images.some(image => image.src.includes('/api/images/clearlogo/v1/tt901030'))).toBe(false);
  await page.keyboard.press('Escape');
  release();
  await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'home');
});
