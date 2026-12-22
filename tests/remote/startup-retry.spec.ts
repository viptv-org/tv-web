import { test, expect } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { expectTvReady } from './startup-ready';

const transient = [
  { name: 'entry script', pattern: '**/assets/main-*.js' },
  { name: 'stylesheet', pattern: '**/assets/*.css' },
  { name: 'entry module', pattern: '**/assets/App-*.js' },
  { name: 'font atlas', pattern: '**/*.ssdf*.json' },
];

for (const { name, pattern } of transient) {
  test(`recovers from a transient ${name} failure by reloading once`, async ({ page, baseURL }) => {
    await installRemoteBackend(page, baseURL!);
    let documents = 0;
    page.on('request', request => {
      if (request.resourceType() === 'document') documents++;
    });
    let aborted = 0;
    await page.route(pattern, async route => {
      if (documents === 1) {
        aborted++;
        return route.abort();
      }
      await route.continue();
    });
    await page.goto('/tv/?focusdebug=1');
    await expectTvReady(page);
    expect(aborted).toBeGreaterThan(0);
    expect(documents).toBe(2);
  });
}

test('recovers from an unhandled startup rejection by reloading once', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  let documents = 0;
  page.on('request', request => {
    if (request.resourceType() === 'document') documents++;
  });
  await page.addInitScript(() => {
    try {
      if (sessionStorage.getItem('fixture-startup-rejection') === '1') return;
      sessionStorage.setItem('fixture-startup-rejection', '1');
    } catch (error) {
      return;
    }
    setTimeout(() => {
      Promise.reject(new Error('fixture startup rejection'));
    }, 0);
  });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  expect(documents).toBe(2);
});

test('an unreachable document after an asset failure keeps the recovery screen without navigating', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  await page.addInitScript(() => {
    const states: string[] = [];
    (window as any).__tvStartupStates = states;
    new MutationObserver(() => {
      const value = document.documentElement && document.documentElement.dataset.tvStartup || '';
      if (value && states[states.length - 1] !== value) states.push(value);
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-tv-startup'] });
  });
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  let probes = 0;
  await page.route('**/assets/*.js', route => route.abort());
  await page.route('**/tv/**', route => {
    if (!route.request().url().includes('viptv-probe=')) return route.fallback();
    probes++;
    return route.abort();
  });
  await page.goto('/tv/?focusdebug=1');
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'failed', { timeout: 10000 });
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup-reason', /^script https?:\/\/[^/]+\/tv\/assets\/main-/);
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
  expect(probes).toBe(3);
  expect(documents).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).__tvStartupStates)).toEqual(['loading', 'failed']);
  expect(await page.evaluate(() => sessionStorage.getItem('viptv-startup-retry'))).toBeNull();
});

test('reloads once when the document answers again within the probe window', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  let documents = 0;
  page.on('request', request => {
    if (request.resourceType() === 'document') documents++;
  });
  let probes = 0;
  await page.route('**/assets/*.js', async route => {
    if (documents === 1) return route.abort();
    await route.continue();
  });
  await page.route('**/tv/**', async route => {
    if (!route.request().url().includes('viptv-probe=')) return route.fallback();
    probes++;
    if (probes === 1) return route.abort();
    await route.continue();
  });
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  expect(probes).toBe(2);
  expect(documents).toBe(2);
});

test('Try again probes while offline, keeps the recovery screen, and reloads once the network is back', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  let probes = 0;
  let online = false;
  await page.route('**/assets/*.js', async route => {
    if (!online) return route.abort();
    await route.continue();
  });
  await page.route('**/tv/**', async route => {
    if (!route.request().url().includes('viptv-probe=')) return route.fallback();
    probes++;
    if (!online) return route.abort();
    await route.continue();
  });
  await page.goto('/tv/?focusdebug=1');
  const state = page.locator('html');
  const button = page.locator('#solid-startup-recovery button');
  await expect(state).toHaveAttribute('data-tv-startup', 'failed', { timeout: 10000 });
  await expect(button).toHaveText('Try again');
  expect(probes).toBe(3);
  expect(documents).toHaveLength(1);
  await page.keyboard.press('Enter');
  const busy = await button.evaluate((element) => ({
    busy: element.getAttribute('data-busy'),
    ariaBusy: element.getAttribute('aria-busy'),
    label: element.textContent,
  }));
  expect(busy).toEqual({ busy: 'true', ariaBusy: 'true', label: 'Checking…' });
  await expect(button).toHaveText('Try again', { timeout: 10000 });
  expect(await button.getAttribute('data-busy')).toBeNull();
  expect(await button.getAttribute('aria-busy')).toBeNull();
  expect(probes).toBe(6);
  expect(documents).toHaveLength(1);
  await expect(state).toHaveAttribute('data-tv-startup', 'failed');
  await expect(state).toHaveAttribute('data-tv-startup-reason', /^script /);
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
  online = true;
  await page.keyboard.press('Enter');
  await expectTvReady(page);
  expect(documents).toHaveLength(2);
});

test('a persistent startup failure shows recovery after one reload and names the failed asset', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  await page.route('**/assets/*.js', route => route.abort());
  await page.goto('/tv/?focusdebug=1');
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'failed');
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup-reason', /^script https?:\/\/[^/]+\/tv\/assets\/main-/);
  await expect(page.getByText('VIPTV could not start.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
  expect(documents).toHaveLength(2);
  const message = await expectTvReady(page).then(
    () => '',
    (error: Error) => error.message,
  );
  expect(message).toContain('/tv/assets/main-');
  expect(message).toContain('net::ERR_FAILED');
});

test('a stuck entry shows recovery at the startup timeout without reloading', async ({ page, baseURL }) => {
  await installRemoteBackend(page, baseURL!);
  await page.clock.install();
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  await page.route('**/assets/*.js', () => new Promise<void>(() => {}));
  await page.goto('/tv/?focusdebug=1', { waitUntil: 'commit' });
  await page.clock.fastForward(30000);
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup', 'failed');
  await expect(page.locator('html')).toHaveAttribute('data-tv-startup-reason', 'timeout');
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeFocused();
  expect(documents).toHaveLength(1);
});
