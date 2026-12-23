import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { openNavigation } from './navigation-helpers';
import { expectTvReady } from './startup-ready';

const channels = ['Alpine Ridge TV', 'Beacon Sports HD', 'Cobalt Kids', 'Delta News 24', 'Evergreen Nature', 'Fjord Cinema'];
const logo = '274e704ffc2eeb3e73918396e294edb0.png';
const landscape = 'a5729872fdf6d97950dabed6371ef4d6.jpg';

type Box = { x: number; y: number; w: number; h: number; alpha: number };
type Scene = {
  texts: (Box & { text: string })[];
  images: (Box & { src: string })[];
  boxes: (Box & { color: number })[];
};
const scene = (page: Page) => page.evaluate<Scene>(() => {
  const texts: Scene['texts'] = [], images: Scene['images'] = [], boxes: Scene['boxes'] = [];
  const walk = (node: any) => {
    if (node.isRenderable) {
      const box = { x: node.absX, y: node.absY, w: node.props.w, h: node.props.h, alpha: node.worldAlpha };
      if (node.viptvText) texts.push({ ...box, text: node.viptvText });
      const src = node.texture?.props?.src;
      if (typeof src === 'string' && src) images.push({ ...box, src });
      if (!node.viptvText && typeof node.props.color === 'number') boxes.push({ ...box, color: node.props.color });
    }
    node.children?.forEach(walk);
  };
  walk((window as any).__viptvRenderer.stage.root);
  return { texts, images, boxes };
});

const EMBLEM_FILL = 0x212124ff;
const state = (page: Page) => page.locator('html');
const emblemBoxes = (scene: Scene, w: number, h: number) =>
  scene.boxes.filter(box => box.w === w && box.h === h && box.color === EMBLEM_FILL);
const artworkIn = (scene: Scene, w: number, h: number, box: Box) =>
  scene.images.filter(image => image.w === w && image.h === h && image.alpha > 0.99 && Math.abs(image.y - box.y) < 4);
const artwork = (scene: Scene, w: number, h: number) =>
  scene.images.filter(image => image.w === w && image.h === h && image.alpha > 0.99);
const inBox = (scene: Scene, content: string, box: Box) =>
  scene.texts.filter(text => text.text === content && text.alpha > 0.99 && text.y >= box.y - 4 && text.y <= box.y + box.h);
const requestsTo = (page: Page, fragment: string) => {
  const seen: string[] = [];
  page.on('request', request => { if (request.url().includes(fragment)) seen.push(request.url()); });
  return seen;
};

const setupLive = (page: Page, baseURL: string | undefined, options: Parameters<typeof installRemoteBackend>[2] = {}) =>
  installRemoteBackend(page, baseURL!, { liveChannels: 6, liveTitles: channels, liveGuideWindows: true, ...options });

async function gotoLive(page: Page) {
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await expectTvReady(page);
  await openNavigation(page, 'live');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:0:/);
  await expect.poll(async () => emblemBoxes(await scene(page), 44, 32).length).toBeGreaterThan(1);
}

test('a channel emblem loads contained in its box and a channel without artwork draws a monogram in the same box', async ({ page, baseURL }) => {
  await setupLive(page, baseURL, { liveNoArtwork: [1] });
  await gotoLive(page);
  await expect.poll(async () => artwork(await scene(page), 44, 32).some(image => image.src.includes(logo))).toBe(true);
  const loaded = await scene(page);
  expect(artwork(loaded, 320, 180).some(image => image.src.includes(logo))).toBe(true);

  const boxes = emblemBoxes(loaded, 44, 32).sort((a, b) => a.y - b.y);
  expect(boxes.length).toBeGreaterThan(1);
  expect(inBox(loaded, 'BS', boxes[1]!)).toHaveLength(1);
  expect(artworkIn(loaded, 44, 32, boxes[1]!)).toHaveLength(0);
  expect(loaded.texts.some(text => text.text === 'Beacon Sports HD' && text.alpha > 0.99)).toBe(true);

  await page.keyboard.press('ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-1');
  await page.waitForTimeout(400);
  const second = await scene(page);
  expect(inBox(second, 'BS', boxes[1]!)).toHaveLength(1);
  expect(artwork(second, 320, 180)).toHaveLength(0);
  expect(second.boxes.some(box => box.w === 320 && box.h === 180 && box.color === EMBLEM_FILL)).toBe(true);
});

test('a 404 emblem draws its monogram in the same box and is not requested again', async ({ page, baseURL }) => {
  const requested = requestsTo(page, logo);
  const stills = requestsTo(page, landscape);
  await setupLive(page, baseURL);
  await page.route(`**/fixture/${logo}`, route => route.fulfill({ status: 404, body: 'missing emblem' }));
  await page.route(`**/fixture/${landscape}`, route => route.fulfill({ status: 404, body: 'missing still' }));
  await gotoLive(page);

  await expect.poll(async () => {
    const now = await scene(page);
    const box = emblemBoxes(now, 44, 32).sort((a, b) => a.y - b.y)[0]!;
    return inBox(now, 'AR', box).length;
  }).toBe(1);
  const failed = await scene(page);
  const box = emblemBoxes(failed, 44, 32).sort((a, b) => a.y - b.y)[0]!;
  const preview = emblemBoxes(failed, 320, 180)[0]!;
  expect(box.color).toBe(EMBLEM_FILL);
  expect(artworkIn(failed, 44, 32, box)).toHaveLength(0);
  expect(artworkIn(failed, 320, 180, preview)).toHaveLength(0);
  expect(inBox(failed, 'AR', preview)).toHaveLength(1);
  await expect.poll(() => requested.length + stills.length).toBeGreaterThan(0);
  await page.waitForTimeout(3000);
  const attempts = requested.length + stills.length;

  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-3');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-0');
  await page.waitForTimeout(2000);
  expect(requested.length + stills.length).toBe(attempts);
  expect(inBox(await scene(page), 'AR', box)).toHaveLength(1);
});

test('a network failure draws the monogram instead of an empty frame', async ({ page, baseURL }) => {
  test.setTimeout(90000);
  const requested = requestsTo(page, logo);
  const stills = requestsTo(page, landscape);
  await setupLive(page, baseURL);
  await page.route(`**/fixture/${logo}`, route => route.abort('failed'));
  await page.route(`**/fixture/${landscape}`, route => route.abort('failed'));
  await gotoLive(page);

  await expect.poll(async () => {
    const now = await scene(page);
    const box = emblemBoxes(now, 44, 32).sort((a, b) => a.y - b.y)[0]!;
    return inBox(now, 'AR', box).length;
  }).toBe(1);
  const failed = await scene(page);
  const box = emblemBoxes(failed, 44, 32).sort((a, b) => a.y - b.y)[0]!;
  expect(box.color).toBe(EMBLEM_FILL);
  expect(inBox(failed, 'AR', box)).toHaveLength(1);
  expect(artworkIn(failed, 44, 32, box)).toHaveLength(0);
  await page.waitForTimeout(3000);
  const attempts = requested.length + stills.length;
  await page.waitForTimeout(2000);
  expect(requested.length + stills.length).toBe(attempts);
});

test('a slow emblem failure after focus moved on marks only its own box', async ({ page, baseURL }) => {
  test.setTimeout(120000);
  const delayed = async (route: any) => {
    await new Promise(resolve => setTimeout(resolve, 600));
    await route.fulfill({ status: 404, body: 'slow missing emblem' }).catch(() => undefined);
  };
  const requested = requestsTo(page, logo);
  const stills = requestsTo(page, landscape);
  await setupLive(page, baseURL);
  await page.route(`**/fixture/${logo}`, delayed);
  await page.route(`**/fixture/${landscape}`, delayed);
  await gotoLive(page);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-2');
  await expect.poll(async () => {
    const now = await scene(page);
    const box = emblemBoxes(now, 44, 32).sort((a, b) => a.y - b.y)[0]!;
    return inBox(now, 'AR', box).length;
  }, { timeout: 60000 }).toBe(1);
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-2');
  const settled = await scene(page);
  const first = emblemBoxes(settled, 44, 32).sort((a, b) => a.y - b.y)[0]!;
  expect(artworkIn(settled, 44, 32, first).some(image => image.src.includes(logo))).toBe(false);
  expect(artwork(settled, 320, 180).length).toBeGreaterThan(0);
  await page.waitForTimeout(2000);
  const attempts = requested.length + stills.length;
  await page.waitForTimeout(2000);
  expect(requested.length + stills.length).toBe(attempts);
});

test('search channel cards draw the emblem or its monogram inside the card', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, {
    channelSearch: true, searchChannelCount: 4, liveChannels: 6, liveTitles: channels,
    liveKeepsArtwork: true, liveNoArtwork: [2], mediaSearch: false,
  });
  await page.route('**/fixture/22d40e71d7251ce37731f9c92046225e.jpg', route => route.fulfill({ status: 404, body: 'missing emblem' }));
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await expectTvReady(page);
  await openNavigation(page, 'search');
  await page.keyboard.press('a');
  await expectTvReady(page);

  await expect.poll(async () => artwork(await scene(page), 316, 160).length).toBeGreaterThan(0);
  await expect.poll(async () => emblemBoxes(await scene(page), 316, 160).length).toBe(3);
  await expect.poll(async () => inBox(await scene(page), 'BS', emblemBoxes(await scene(page), 316, 160).sort((a, b) => a.x - b.x)[1]!).length).toBe(1);
  const cards = await scene(page);
  const boxes = emblemBoxes(cards, 316, 160).sort((a, b) => a.x - b.x);
  expect(artworkIn(cards, 316, 160, boxes[0]!)).toHaveLength(1);
  expect(inBox(cards, 'BS', boxes[1]!)).toHaveLength(1);
  expect(inBox(cards, 'CK', boxes[2]!)).toHaveLength(1);
  expect(cards.texts.some(text => text.text === 'Alpine Ridge TV' && text.x > 700 && text.w === 316)).toBe(false);
});

test('the Favourites group keeps the emblem box and its monogram', async ({ page, baseURL }) => {
  await setupLive(page, baseURL, { liveGroups: 1, liveNoArtwork: [0] });
  await gotoLive(page);
  const rows = emblemBoxes(await scene(page), 44, 32).sort((a, b) => a.y - b.y);
  expect(inBox(await scene(page), 'AR', rows[0]!)).toHaveLength(1);

  await page.keyboard.down('Enter');
  await page.waitForTimeout(900);
  await page.keyboard.up('Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => state(page).getAttribute('data-tv-overlay')).toBe('');
  await page.keyboard.press('Escape');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^live-groups:/);
  await page.keyboard.press('Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => state(page).getAttribute('data-tv-overlay')).toBe('');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^live-groups:1:/);
  await page.keyboard.press('ArrowDown');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^content:0:/);
  await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-0');
  await expect.poll(async () => {
    const favourites = await scene(page);
    return inBox(favourites, 'AR', emblemBoxes(favourites, 44, 32)[0]!).length;
  }).toBe(1);
});
