import { test, expect, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';

/** Reach a control row button by name: the row's length changes as tools are
 * added, so counting presses would assert the row rather than the tool. */
async function focusTool(page: Page, id: string) {
  const state = page.locator('html');
  await page.keyboard.press('ArrowUp');
  const tools = (await state.getAttribute('data-tv-player-tools'))!.split(',');
  const index = tools.indexOf(id);
  expect(index).toBeGreaterThanOrEqual(0);
  for (let step = 0; step < index; step++) await page.keyboard.press('ArrowRight');
}

async function playFirst(page: Page) {
  await page.goto('/tv/?focusdebug=1');
  const state = page.locator('html');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter');
  await expect(state).toHaveAttribute('data-tv-overlay', 'sources');
  await expect(state).toHaveAttribute('data-tv-sources', '8');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter');
  await expect(state).toHaveAttribute('data-tv-player-state', 'playing');
  await expect(state).toHaveAttribute('data-tv-overlay', '');
  await expect.poll(() => page.locator('#tv-video').evaluate(video => (video as HTMLVideoElement).videoWidth)).toBe(160);
}

test('video layer keeps explicit geometry and stays hidden until the first frame', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, { media: true });
  let release!: () => void;
  const media = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/media/**', async route => { await media; await route.fallback().catch(() => {}); });
  await page.goto('/tv/?focusdebug=1');
  const state = page.locator('html');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter');
  await expect(state).toHaveAttribute('data-tv-sources', '8');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter');
  const video = page.locator('#tv-video');
  // The stream is admitted but its manifest is held: no metadata, no frame.
  await expect.poll(() => video.evaluate(element => element.style.visibility)).toBe('hidden');
  expect(await video.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBe(0);
  const geometry = await page.evaluate(() => {
    const layer = document.getElementById('video-layer')!;
    const element = document.getElementById('tv-video')!;
    const layerStyle = getComputedStyle(layer), videoStyle = getComputedStyle(element);
    const layerRect = layer.getBoundingClientRect(), videoRect = element.getBoundingClientRect();
    return {
      layerDisplay: layerStyle.display,
      layer: { position: layerStyle.position, top: layerStyle.top, left: layerStyle.left, width: layerStyle.width, height: layerStyle.height },
      video: { position: videoStyle.position, top: videoStyle.top, left: videoStyle.left, width: videoStyle.width, height: videoStyle.height },
      layerRect: { x: layerRect.x, y: layerRect.y, width: layerRect.width, height: layerRect.height },
      videoRect: { x: videoRect.x, y: videoRect.y, width: videoRect.width, height: videoRect.height },
    };
  });
  expect(geometry.layerDisplay).toBe('block');
  expect(geometry.layer).toEqual({ position: 'fixed', top: '0px', left: '0px', width: '1920px', height: '1080px' });
  expect(geometry.video).toEqual({ position: 'absolute', top: '0px', left: '0px', width: '1920px', height: '1080px' });
  expect(geometry.layerRect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  expect(geometry.videoRect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  expect(await video.evaluate(element => element.style.opacity)).toBe('0');

  release();
  await expect.poll(() => video.evaluate(element => element.style.visibility)).toBe('visible');
  const ready = await video.evaluate(element => {
    const media = element as HTMLVideoElement;
    const rect = media.getBoundingClientRect();
    return { readyState: media.readyState, width: media.videoWidth, height: media.videoHeight,
      opacity: media.style.opacity, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
  });
  expect(ready.readyState).toBeGreaterThanOrEqual(2);
  expect(ready.width).toBe(160);
  expect(ready.height).toBeGreaterThan(0);
  expect(ready.opacity).toBe('1');
  expect(ready.rect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
});

test('Next Episode pauses a playing episode during held admission and Back restores it', async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true });
  await playFirst(page);
  const state = page.locator('html');
  const video = page.locator('#tv-video');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(false);
  const release = fixture.holdNextAdmission();
  await focusTool(page, 'next');
  await page.keyboard.press('Enter');
  await expect.poll(() => fixture.requests.filter(request => request.path === '/api/playback' && request.method === 'POST').length).toBe(2);
  // The outgoing episode is silent on the same turn as the press, while the
  // incoming admission is still held.
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  await expect(state).toHaveAttribute('data-tv-player-episode', '2');
  await page.keyboard.press('Escape');
  await expect(state).toHaveAttribute('data-tv-player-episode', '1');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(false);
  await expect(state).toHaveAttribute('data-tv-player-state', 'playing');
  expect(fixture.requests.filter(request => request.path === '/api/playback/fixture-playback' && request.method === 'DELETE')).toHaveLength(0);
  release();
});

test('Back leaves the player with the decoder stopped', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true });
  await playFirst(page);
  const state = page.locator('html');
  const video = page.locator('#tv-video');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(false);
  for (let press = 0; press < 2 && await state.getAttribute('data-tv-screen') === 'player'; press++)
    await page.keyboard.press('Escape');
  await expect(state).not.toHaveAttribute('data-tv-screen', 'player');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  await expect.poll(() => video.evaluate(element => element.getAttribute('src') ?? '')).toBe('');
  // No ghost restart once the page that asked for the stream is back.
  await page.waitForTimeout(2600);
  expect(await video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  expect(await video.evaluate(element => element.getAttribute('src') ?? '')).toBe('');
});

test('Media Stop during a held next admission never leaves playback running', async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true });
  await playFirst(page);
  const state = page.locator('html');
  const video = page.locator('#tv-video');
  const release = fixture.holdNextAdmission();
  await focusTool(page, 'next');
  await page.keyboard.press('Enter');
  await expect.poll(() => fixture.requests.filter(request => request.path === '/api/playback' && request.method === 'POST').length).toBe(2);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'MediaStop', keyCode: 413, bubbles: true, cancelable: true })));
  await expect(state).not.toHaveAttribute('data-tv-screen', 'player');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  release();
  // The late admission has nobody left to start for: no third lease, no audio.
  await page.waitForTimeout(2600);
  expect(fixture.requests.filter(request => request.path === '/api/playback' && request.method === 'POST')).toHaveLength(2);
  expect(await video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  expect(await video.evaluate(element => element.getAttribute('src') ?? '')).toBe('');
});
