import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pauseClock } from '../preview/pause-clock';
import { installRemoteBackend } from '../preview/remote-backend';
import { detailLogoBox, homeLogoBox } from '../../src/tv-solid/remote/hero-layout';
import { CAROUSEL_TOP } from '../../src/tv-solid/remote/hero-stage';
import type { Card } from '../../src/tv-solid/remote/types';
import { expectTvReady } from './startup-ready';

const { PNG } = createRequire(import.meta.url)('pngjs');
const flat = (rgb: number[], width: number, height: number) => {
  const image = new PNG({ width, height });
  for (let i = 0; i < image.data.length; i += 4) image.data.set([...rgb, 255], i);
  return PNG.sync.write(image) as Buffer;
};
const LOGO = flat([255, 0, 255], 640, 190), PICTURE = flat([20, 30, 50], 320, 180);
const NAME = 'The Lighthouse Ledger';
const FRAME = 16;

const DETAILS = detailLogoBox(false, false), FEATURED = homeLogoBox(), PREVIEW = homeLogoBox(CAROUSEL_TOP.continue);
const SCENES = {
  'Details': DETAILS,
  'Details whose answer names another origin': DETAILS,
  'the featured title on Home': FEATURED,
  'the featured title on Home before its picture is up': FEATURED,
  'the preview of a card on Home': PREVIEW,
};
type Scene = keyof typeof SCENES;

function gate() {
  let open!: () => void;
  const opened = new Promise<void>(resolve => { open = resolve; });
  return { open, opened };
}

async function arrange(page: Page, baseURL: string, scene: Scene, canvas: boolean) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  if (canvas) await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
      return type.includes('webgl') ? null : original.apply(this, [type, ...args] as any);
    } as typeof original;
  });
  const onDetails = SCENES[scene] === DETAILS, preview = SCENES[scene] === PREVIEW;
  const fixture = await installRemoteBackend(page, baseURL);
  const bare: Card = {
    ...fixture.card, identity: { kind: 'movie', id: 'tt344001', ids: [] }, title: NAME, logo: null, description: '',
    landscape: 'https://image.tmdb.org/t/p/original/until-logo.jpg',
    view: { ...fixture.card.view!, preview: { ...fixture.card.view!.preview!, action: 'details' } },
  };
  const named: Card = { ...bare, logo: 'https://art.example/provider-logo.png' };
  const answered = scene === 'Details whose answer names another origin'
    ? { ...named, metadata_origin: { provider_id: 'addon:7', connection_id: 7, incarnation: 1 } } : named;
  const featured = (item: Card) => preview ? { ...bare, identity: { ...bare.identity, id: 'tt344002' }, title: 'Another title' } : item;
  const home = (item: Card, complete: boolean) => {
    const value = fixture.bootstrap().home!;
    return { ...value, complete, hero: featured(item), featured: [featured(item)], rows: [{ ...value.rows[0], id: 'continue', cards: [item] }] };
  };
  const answer = gate(), logo = gate(), picture = gate(), asked = { answer: false, logo: false };
  await page.route('**/api/bootstrap', route => route.fulfill({ json: {
    ...fixture.bootstrap(), home: home(bare, onDetails), clearlogo_image_supported: true,
  } }));
  await page.route('**/home', async route => {
    asked.answer = true; await answer.opened;
    await route.fulfill({ json: home(named, true) }).catch(() => {});
  });
  await page.route('**/api/meta/**', async route => {
    asked.answer = true; await answer.opened;
    await route.fulfill({ json: { item: answered, episodes: [], recommendations: [], seasons: [], next_cursor: null } }).catch(() => {});
  });
  await page.route('https://wsrv.nl/**', async route => {
    await picture.opened;
    await route.fulfill({ body: PICTURE, contentType: 'image/png' }).catch(() => {});
  });
  await page.route('**/api/images/clearlogo/v1/tt344001.png', async route => {
    asked.logo = true; await logo.opened;
    await route.fulfill({ body: LOGO, contentType: 'image/png' }).catch(() => {});
  });
  const beforePicture = scene === 'the featured title on Home before its picture is up';
  if (!beforePicture) picture.open();
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await expect(page.locator('html')).toHaveAttribute('data-renderer-backend', canvas ? 'canvas' : 'webgl');
  if (onDetails || preview) await page.keyboard.press('ArrowDown');
  if (onDetails) {
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'detail');
  }
  await expect.poll(async () => { await page.clock.runFor(FRAME); return (await slot(page, scene)).title; }).toBeGreaterThan(0);
  await expect.poll(async () => { await page.clock.runFor(100); return asked.answer; }).toBe(true);
  await pauseClock(page, { settle: 400, exclude: beforePicture ? 'until-logo.jpg' : undefined });
  return { answer, logo, picture, asked };
}

/** What the viewer sees where the title or its logo belongs, in painted pixels. */
async function slot(page: Page, scene: Scene) {
  const { x, y, width, height } = SCENES[scene];
  const image = PNG.sync.read(await page.screenshot({ clip: { x, y, width, height } }));
  let title = 0, logo = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const [red, green, blue] = image.data.subarray(i, i + 3);
    if (red > 200 && green > 200 && blue > 200) title++;
    else if (red > 200 && green < 60 && blue > 200) logo++;
  }
  return { title, logo };
}

const wholeTitle = (title: number, before: number) => title > before * 0.99;

async function stepThrough(page: Page, info: TestInfo, scene: Scene) {
  const frames: { step: string; title: number; logo: number }[] = [];
  const step = async (label: string) => {
    await page.clock.runFor(FRAME);
    const seen = { step: label, ...await slot(page, scene) };
    frames.push(seen);
    return seen;
  };
  return {
    frames, step,
    many: async (label: string, count: number) => { for (let i = 0; i < count; i++) await step(label); },
    until: async (label: string, done: (seen: { title: number; logo: number }) => boolean) => {
      await expect.poll(async () => done(await step(label)), { timeout: 15000, intervals: [0] }).toBe(true);
    },
    save: () => writeFileSync(info.outputPath('frames.json'), JSON.stringify(frames, null, 1)),
  };
}

for (const canvas of [false, true]) for (const scene of Object.keys(SCENES) as Scene[]) {
  test(`the title stays until its logo takes its place: ${scene} (${canvas ? 'Canvas' : 'WebGL'})`, async ({ page, baseURL }, info) => {
    const held = await arrange(page, baseURL!, scene, canvas);
    const seen = await stepThrough(page, info, scene);
    const { title } = await seen.step('before the answer');
    held.answer.open();
    await seen.until('answer on its way', () => held.asked.logo);
    await seen.many('logo on its way', 12);
    held.picture.open();
    held.logo.open();
    await seen.until('logo arriving', frame => frame.logo > 0);
    await seen.many('logo there', 14);
    seen.save();

    const full = seen.frames.at(-1)!.logo;
    expect(full).toBeGreaterThan(10_000);
    expect(seen.frames.filter(frame => !wholeTitle(frame.title, title) && frame.logo < full)).toEqual([]);
    expect(seen.frames.filter(frame => frame.title > 0 && frame.logo > 0)).toEqual([]);
    expect(seen.frames.at(-1)!.title).toBe(0);
  });
}

for (const canvas of [false, true]) test(`the title never leaves when its logo fails (${canvas ? 'Canvas' : 'WebGL'})`, async ({ page, baseURL }, info) => {
  const held = await arrange(page, baseURL!, 'Details', canvas);
  await page.route('**/api/images/clearlogo/v1/tt344001.png', async route => {
    held.asked.logo = true; await held.logo.opened;
    await route.fulfill({ status: 404, body: 'text title' }).catch(() => {});
  });
  const seen = await stepThrough(page, info, 'Details');
  const { title } = await seen.step('before the answer');
  held.answer.open();
  await seen.until('answer on its way', () => held.asked.logo);
  const failed = page.waitForResponse('**/api/images/clearlogo/v1/tt344001.png');
  held.logo.open();
  await failed;
  await seen.many('logo failed', 30);
  seen.save();
  expect(seen.frames.filter(frame => !wholeTitle(frame.title, title) || frame.logo > 0)).toEqual([]);
});
