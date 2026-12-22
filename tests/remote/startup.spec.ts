import { test, expect } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { expectTvReady } from './startup-ready';

for (const entry of ['/tv/?platform=vizio', '/tv/?platform=tizen', '/tv/?platform=webos', '/tv/?layout=tv', '/tv/solid.html', '/tv/lightning.html']) {
  test(`startup loader stays up while the entry module is delayed: ${entry}`, async ({ page, baseURL }) => {
    await installRemoteBackend(page, baseURL!);
    let release!: () => void;
    const held = new Promise<void>(resolve => release = resolve);
    await page.route('**/assets/*.js', async route => {
      await held;
      await route.continue().catch(() => {});
    });
    await page.goto(entry + (entry.includes('?') ? '&' : '?') + 'focusdebug=1', { waitUntil: 'commit' });
    const startup = page.locator('#solid-startup');
    await expect(startup).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'loading');
    await expect(page.locator('#solid-startup-brand')).toBeVisible();
    await expect(page.locator('#solid-startup-spinner')).toBeVisible();
    release();
    await expectTvReady(page);
    await expect(startup).toHaveCount(0);
    await expect(page.locator('canvas').first()).toBeVisible();
  });
}

for (const resource of ['**/assets/*.css', '**/*.ssdf*.json', '**/api/bootstrap']) {
  test(`startup loader stays visible through delayed ${resource}`, async ({ page, baseURL }) => {
    await installRemoteBackend(page, baseURL!);
    let release!: () => void;
    let requested = false;
    const held = new Promise<void>(resolve => release = resolve);
    await page.route(resource, async route => {
      requested = true;
      await held;
      await route.fallback().catch(() => {});
    });
    await page.goto('/tv/solid.html?focusdebug=1', { waitUntil: 'commit' });
    await expect.poll(() => requested).toBe(true);
    await expect(page.locator('#solid-startup-brand')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'loading');
    await expect(page.locator('#solid-startup-recovery')).toBeHidden();
    release();
    await expect(page.locator('#solid-startup')).toHaveCount(0);
    await expectTvReady(page);
    expect(await page.evaluate(() => (window as any).__viptvRenderer.stage.renderer.getQuadCount())).toBeGreaterThan(1);
  });
}

for (const entry of ['/tv/', '/tv/?platform=vizio', '/tv/solid.html', '/tv/lightning.html']) {
  test(`every entry serves the SolidTV TV app: ${entry}`, async ({ page }) => {
    await page.goto(entry, { waitUntil: 'commit' });
    await expect(page.locator('#app')).toHaveCount(1);
    await expect(page.locator('#root')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-renderer', 'solid');
  });
}

for (const entry of ['/tv/?platform=vizio', '/tv/solid.html', '/tv/lightning.html']) {
  test(`browser Back preserves the document during delayed startup: ${entry}`, async ({ page }) => {
    await page.route('**/assets/*.js', () => new Promise(() => {}));
    await page.goto(entry, { waitUntil: 'commit' });
    await expect(page.locator('#solid-startup-brand')).toBeVisible();
    await page.evaluate(() => history.back());
    await page.waitForTimeout(100);
    await expect(page.locator('#solid-startup-brand')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'loading');
    await expect(page).toHaveURL(new RegExp(entry.replace(/[?]/g, '\\?') + '$'));
  });
}

for (const entry of ['/tv/solid.html?platform=vizio', '/tv/lightning.html?platform=vizio']) {
  test(`browser Back leaves real playback inside the TV document: ${entry}`, async ({ page, baseURL }) => {
    const fixture = await installRemoteBackend(page, baseURL!, { media: true });
    await page.goto(entry);
    await expect(page.locator('#solid-startup')).toHaveCount(0);
    const initialHistory = await page.evaluate(() => history.length);
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tv-sources', '8');
    await expectTvReady(page);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.locator('video').evaluate(video => (video as HTMLVideoElement).currentTime)).toBeGreaterThan(0.2);
    await page.evaluate(() => history.back()); // Hide controls.
    await page.evaluate(() => history.back()); // Leave playback.
    await expect(page.locator('html')).toHaveAttribute('data-tv-screen', 'home');
    await expect.poll(() => fixture.requests.some(request => request.path === '/api/playback/fixture-playback' && request.method === 'DELETE')).toBe(true);
    await expect(page.locator('canvas').first()).toBeVisible();
    await expect(page.locator('#solid-startup')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(entry.replace(/[?]/g, '\\?') + '$'));
    expect(await page.evaluate(() => history.length)).toBe(initialHistory);
    await page.evaluate(() => history.back());
    await expect(page.locator('html')).toHaveAttribute('data-tv-focus', /^nav:/);
    expect(await page.evaluate(() => history.length)).toBe(initialHistory);
  });
}
