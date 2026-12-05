import { test, expect, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';

type RenderedNode = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  color: number;
  src?: string;
  rail: boolean;
};

const scene = (page: Page) => page.evaluate(() => {
  const result: RenderedNode[] = [];
  function visit(node: any) {
    const width = node.props?.w ?? node.width;
    const height = node.props?.h ?? node.height;
    if (width > 0 && height > 0) {
      let rail = false;
      for (let parent = node.parent; parent; parent = parent.parent) {
        const pw = parent.props?.w ?? parent.width;
        const ph = parent.props?.h ?? parent.height;
        if (pw === 1440 && ph === 292 && Math.abs(parent.absX - 240) < 1) {
          rail = true;
          break;
        }
      }
      result.push({
        id: node.id,
        x: node.absX,
        y: node.absY,
        w: width,
        h: height,
        text: node.viptvText,
        color: node.props?.color,
        src: node.texture?.props?.src ?? node.props?.src,
        rail,
      });
    }
    node.children?.forEach(visit);
  }
  visit((window as any).__viptvRenderer.stage.root);
  return result;
});

const texts = async (page: Page) =>
  (await scene(page)).map(node => node.text).filter((text): text is string => !!text);

/** Unique left edges of the 200px avatars in the clipped rail. */
const railTiles = async (page: Page) => {
  const nodes = (await scene(page)).filter(node =>
    node.rail && node.w === 200 && node.h === 200 && node.y === 380);
  return [...new Set(nodes.map(node => Math.round(node.x)))].sort((a, b) => a - b);
};

const railIcons = async (page: Page) => {
  const names: string[] = [];
  for (const node of await scene(page)) {
    if (!(node.w === 28 && node.h === 28 && Math.abs(node.y - 466) < 1) || !node.src) continue;
    try {
      const name = /data-icon="([^"]+)"/.exec(decodeURIComponent(node.src))?.[1];
      if (name) names.push(name);
    } catch {
      // A non-icon texture at the cue position is not a chevron.
    }
  }
  return names;
};

const dots = async (page: Page) =>
  (await scene(page))
    .filter(node => Math.abs(node.y - 664) < 1 && node.h === 8 && (node.w === 8 || node.w === 24))
    .sort((a, b) => a.x - b.x);

for (const canvas of [false, true]) {
  test(`profiles rail reveals overflow and keeps focus while scrolling (${canvas ? 'Canvas' : 'WebGL'})`, async ({ page, baseURL }, testInfo) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (canvas) await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
        return type.includes('webgl') ? null : original.apply(this, [type, ...args] as any);
      } as typeof original;
    });
    const fixture = await installRemoteBackend(page, baseURL!, {
      session: false,
      pairingApproved: true,
      pairingProfile: false,
    });
    const management = fixture.bootstrap().profile_management!;
    management.profiles = Array.from({ length: 7 }, (_, i) => ({
      ...management.profiles[0],
      id: String(i + 1),
      name: `Profile ${i + 1}`,
      can_delete: i > 0,
    }));

    const state = page.locator('html');
    await page.goto('/tv/?platform=vizio&focusdebug=1');
    await expect(state).toHaveAttribute('data-tv-ready', 'true');
    await page.keyboard.press('Enter');
    await expect(state).toHaveAttribute('data-tv-screen', 'signed-in');
    await page.keyboard.press('Enter');
    await expect(state).toHaveAttribute('data-tv-screen', 'profiles');
    if (canvas) await expect(state).toHaveAttribute('data-renderer-backend', 'canvas');

    // Seven profiles plus Add: eight tiles, the sixth visibly clipped by the rail.
    const initial = await railTiles(page);
    expect(initial).toHaveLength(8);
    expect(initial[0]).toBe(280);
    expect(initial[5]).toBe(1560);
    expect(240 + 1440 - initial[5]).toBe(120);
    expect(initial[5] + 200).toBeGreaterThan(240 + 1440);
    expect(initial[4] + 200).toBeLessThanOrEqual(240 + 1440);
    expect(await texts(page)).toContain('1 / 8');
    expect(await railIcons(page)).not.toContain('back');
    expect(await railIcons(page)).toContain('chevron');
    const initialDots = await dots(page);
    expect(initialDots).toHaveLength(8);
    expect(initialDots.findIndex(dot => dot.w === 24)).toBe(0);

    // Cross the old five-tile boundary without remounting or wiping the screen.
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await expect(state).toHaveAttribute('data-tv-focus', /^profiles:5:/);
    await expect.poll(async () => (await texts(page)).includes('6 / 8')).toBe(true);
    expect(await texts(page)).toContain('Who’s watching?');
    expect(await railTiles(page)).toHaveLength(8);
    expect(await railIcons(page)).toContain('back');
    expect(await railIcons(page)).not.toContain('chevron');
    const middleDots = await dots(page);
    expect(middleDots.findIndex(dot => dot.w === 24)).toBe(5);
    expect(middleDots[5].x).toBeGreaterThan(initialDots[0].x);

    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
    await expect(state).toHaveAttribute('data-tv-focus', /^profiles:7:/);
    await expect.poll(async () => (await texts(page)).includes('8 / 8')).toBe(true);
    expect(await state.getAttribute('data-tv-screen')).toBe('profiles');
    expect(await railTiles(page)).toHaveLength(8);
    const endDots = await dots(page);
    expect(endDots.findIndex(dot => dot.w === 24)).toBe(7);
    expect(endDots[7].x).toBeGreaterThan(middleDots[5].x);
    await page.screenshot({ path: testInfo.outputPath(`profiles-rail-${canvas ? 'canvas' : 'webgl'}.png`) });

    // The seventh profile (index 6) is the last real profile, before Add.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await texts(page)).includes('7 / 8')).toBe(true);
    await page.keyboard.press('Enter');
    await expect(state).toHaveAttribute('data-tv-screen', 'home');
    expect(fixture.requests.filter(request => request.path === '/api/auth/profile').at(-1)?.body)
      .toEqual({ profile_id: '7' });
  });
}
