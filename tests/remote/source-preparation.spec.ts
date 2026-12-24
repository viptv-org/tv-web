import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend, referenceRoot } from '../preview/remote-backend';

type PrepNode = {
  x: number; y: number; w: number; h: number; alpha: number;
  text?: string; image: boolean; clip?: { x: number; y: number; w: number; h: number };
};

const preparation = (page: Page) => page.evaluate(() => {
  const nodes: {
    x: number; y: number; w: number; h: number; alpha: number;
    text?: string; image: boolean; clip?: { x: number; y: number; w: number; h: number };
  }[] = [];
  function walk(node: any) {
    if (node.isRenderable) {
      const w = node.props.w, h = node.props.h;
      let clip: { x: number; y: number; w: number; h: number } | undefined;
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (parent.props?.w !== undefined && parent.props.w < w - 0.5) {
          clip = { x: parent.absX, y: parent.absY, w: parent.props.w, h: parent.props.h };
          break;
        }
      }
      nodes.push({
        x: node.absX, y: node.absY, w, h, alpha: node.worldAlpha,
        text: node.viptvText, image: !!node.texture && !node.viptvText, clip,
      });
    }
    node.children?.forEach(walk);
  }
  walk((window as any).__viptvRenderer.stage.root);
  return {
    nodes,
    texts: nodes.map(node => node.text).filter((text): text is string => typeof text === 'string'),
    boxes: nodes.map(({ x, y, w, h }) => ({ x, y, w, h })),
  };
});

const inArt = (node: PrepNode) =>
  node.x >= 550 && node.x + node.w <= 1370 && node.y >= 250 && node.y + node.h <= 580;

const opacityPair = (nodes: PrepNode[], full: (node: PrepNode) => boolean, muted: (node: PrepNode) => boolean) => {
  const solid = nodes.filter(node => full(node) && node.alpha > 0.9);
  const faded = nodes.filter(node => muted(node) && Math.abs(node.alpha - 0.25) < 0.01);
  return { solid, faded };
};

const clippedProgress = (nodes: PrepNode[]) => {
  const { solid, faded } = opacityPair(
    nodes.filter(inArt),
    node => node.image,
    node => node.image,
  );
  expect(solid.length).toBeGreaterThan(0);
  expect(faded.length).toBeGreaterThan(0);
  const left = solid[0], right = faded[0];
  expect(left.w).toBe(right.w);
  expect(left.h).toBe(right.h);
  expect(left.clip).toBeTruthy();
  expect(right.clip).toBeTruthy();
  expect(left.clip!.x).toBe(left.x);
  expect(right.clip!.x).toBe(left.clip!.x + left.clip!.w);
  expect(Math.abs(left.clip!.w + right.clip!.w - left.w)).toBeLessThan(1);
  expect(left.clip!.w).toBeGreaterThan(0);
  expect(right.clip!.w).toBeGreaterThan(0);
  expect(left.clip!.y).toBe(right.clip!.y);
  expect(left.clip!.h).toBe(right.clip!.h);
  return { left, right };
};

for (const canvas of [false, true]) for (const logo of ['available', 'absent', 'failed'] as const)
  for (const reduced of logo === 'absent' ? [true] : [true, false])
  test(`source preparation prefers ${logo} clearlogo (${canvas ? 'Canvas' : 'WebGL'}, ${reduced ? 'reduced' : 'normal'} motion)`, async ({ page, baseURL }, testInfo) => {
    if (canvas) await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: any[]) {
        return type.includes('webgl') ? null : original.apply(this, [type, ...args] as any);
      } as typeof original;
    });
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const fixture = await installRemoteBackend(page, baseURL!, { media: true });
    if (logo === 'absent') fixture.card.logo = null;
    if (logo === 'failed') {
      fixture.card.logo = `${baseURL}/failed-preparation-logo.png`;
      await page.route('**/failed-preparation-logo.png', route => route.fulfill({ status: 503, body: 'Unavailable' }));
    }
    let release!: () => void;
    const held = new Promise<void>(resolve => release = resolve);
    await page.route('**/api/playback', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      await held; await route.fallback().catch(() => {});
    });
    const state = page.locator('html');
    await page.goto('/tv/?focusdebug=1'); await expect(state).toHaveAttribute('data-tv-ready', 'true');
    await page.keyboard.press('Enter'); await expect(state).toHaveAttribute('data-tv-sources', '8');
    await expect(state).toHaveAttribute('data-tv-ready', 'true'); await page.keyboard.press('Enter');

    const view = () => preparation(page);
    // The old cropped top-right still and the spinner are gone.
    await expect.poll(async () => (await view()).nodes.length).toBeGreaterThan(0);
    expect((await view()).boxes.some(box => box.x === 480 && box.w === 1440 && box.h === 810)).toBe(false);
    expect((await view()).nodes.some(node => node.x === 932 && node.y === 476 && node.w === 56 && node.h === 56)).toBe(false);
    await expect.poll(async () => (await view()).texts).toContain('Press Back to cancel');

    if (logo === 'available') {
      await expect.poll(async () => {
        const { solid, faded } = opacityPair((await view()).nodes.filter(inArt), node => node.image, node => node.image);
        return solid.length > 0 && faded.length > 0;
      }).toBe(true);
      const { left } = clippedProgress((await view()).nodes);
      const image = left;
      expect(image.w).toBeLessThanOrEqual(800);
      expect(image.h).toBeLessThanOrEqual(220);
      expect(image.w / image.h).toBeCloseTo(182 / 135, 1);
      expect((await view()).texts).not.toContain(fixture.card.title);
      expect(Math.abs(image.x + image.w / 2 - 960)).toBeLessThan(1);
    } else {
      let settled: PrepNode[] = [];
      await expect.poll(async () => {
        settled = (await view()).nodes.filter(node => node.text === fixture.card.title);
        const { solid, faded } = opacityPair(settled, () => true, () => true);
        const titles = settled.filter(node => node.alpha > 0.2);
        return titles.length === 2 && solid.length === 1 && faded.length === 1 &&
          !!solid[0].clip && !!faded[0].clip && solid[0].w === faded[0].w;
      }).toBe(true);
      const titleNodes = settled.filter(node => node.alpha > 0.2);
      expect(titleNodes).toHaveLength(2);
      const solid = titleNodes.find(node => node.alpha > 0.9)!;
      const faded = titleNodes.find(node => Math.abs(node.alpha - 0.25) < 0.01)!;
      expect(solid.w).toBe(faded.w);
      expect(solid.clip).toBeTruthy();
      expect(faded.clip).toBeTruthy();
      expect(solid.clip!.x + solid.clip!.w).toBe(faded.clip!.x);
      expect(Math.abs(solid.clip!.w + faded.clip!.w - solid.w)).toBeLessThan(1);
      expect((await view()).nodes.filter(node => inArt(node) && node.image)).toHaveLength(0);
    }

    const current = await view();
    expect(current.texts).toContain('Press Back to cancel');
    expect(current.texts.some(text => text.startsWith('Opening ') || text === 'Buffering…' ||
      text === 'Finding sources…' || text === 'Still checking sources…')).toBe(true);
    expect(current.texts).not.toContain('Opening stream…');
    expect(current.texts).not.toContain('Choose a source');
    await page.screenshot({ path: testInfo.outputPath(`source-${logo}.png`) });

    await page.keyboard.press('Escape'); release();
    await expect(state).toHaveAttribute('data-tv-screen', 'home');
    expect(fixture.requests.some(request => request.path.endsWith('/first-frame'))).toBe(false);
  });

test('slow clearlogo never holds first-frame presentation', async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true });
  let release!: () => void;
  const held = new Promise<void>(resolve => release = resolve);
  await page.route('**/fixture/274e704ffc2eeb3e73918396e294edb0.png', async route => {
    await held; await route.fulfill({ path: `${referenceRoot}/assets/274e704ffc2eeb3e73918396e294edb0.png`, contentType: 'image/png' }).catch(() => {});
  });
  const state = page.locator('html');
  await page.goto('/tv/?focusdebug=1'); await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter'); await expect(state).toHaveAttribute('data-tv-sources', '8');
  await expect(state).toHaveAttribute('data-tv-ready', 'true'); await page.keyboard.press('Enter');
  // Playback reaches its first frame while the wordmark request is still held.
  await expect.poll(() => fixture.requests.some(request => request.path.endsWith('/first-frame'))).toBe(true);
  await expect(state).toHaveAttribute('data-tv-overlay', '');
  release(); await expect(state).toHaveAttribute('data-tv-screen', 'player');
  expect((await preparation(page)).texts).not.toContain('Press Back to cancel');
});
