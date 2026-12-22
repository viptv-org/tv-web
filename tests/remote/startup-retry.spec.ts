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
