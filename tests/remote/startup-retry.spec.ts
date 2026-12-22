import { test, expect, type Page } from '@playwright/test';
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
  const label = page.locator('#solid-startup-recovery-label');
  await expect(state).toHaveAttribute('data-tv-startup', 'failed', { timeout: 10000 });
  await expect(label).toHaveText('Try again');
  expect(probes).toBe(3);
  expect(documents).toHaveLength(1);
  await page.keyboard.press('Enter');
  const busy = await button.evaluate((element) => ({
    busy: element.getAttribute('data-busy'),
    ariaBusy: element.getAttribute('aria-busy'),
  }));
  expect(busy).toEqual({ busy: 'true', ariaBusy: 'true' });
  expect(await label.textContent()).toBe('Checking…');
  await expect(label).toHaveText('Try again', { timeout: 10000 });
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

type ProbeMode = 'abort' | 'continue' | 'hold';

async function stuckStartup(page: Page, baseURL: string) {
  await installRemoteBackend(page, baseURL);
  await page.clock.install();
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  let probes = 0;
  let mode: ProbeMode = 'abort';
  const gates: ((ok: boolean) => void)[] = [];
  await page.route('**/assets/*.js', route => (documents.length === 1 ? new Promise<void>(() => {}) : route.continue()));
  await page.route('**/tv/**', async route => {
    if (!route.request().url().includes('viptv-probe=')) return route.fallback();
    probes++;
    const hold = mode === 'hold';
    if (hold) {
      const ok = await new Promise<boolean>(resolve => gates.push(resolve));
      return ok ? route.continue() : route.abort();
    }
    if (mode === 'abort') return route.abort();
    await route.continue();
  });
  return {
    documents,
    gates,
    state: page.locator('html'),
    button: page.locator('#solid-startup-recovery button'),
    label: page.locator('#solid-startup-recovery-label'),
    probes: () => probes,
    answer: (next: ProbeMode) => { mode = next; },
  };
}

async function stuckRecovery(page: Page, baseURL: string) {
  const fixture = await stuckStartup(page, baseURL);
  await page.goto('/tv/?focusdebug=1', { waitUntil: 'commit' });
  await expect(page.locator('#solid-startup')).toBeVisible();
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'loading');
  await page.clock.fastForward(30000);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  return fixture;
}

const settle = (page: Page) => page.waitForTimeout(150);

test('the recovery screen probes quietly after five seconds and reloads when the document answers', async ({ page, baseURL }) => {
  const fixture = await stuckRecovery(page, baseURL!);
  expect(fixture.probes()).toBe(0);
  expect(fixture.documents).toHaveLength(1);
  await expect(fixture.button).toBeFocused();
  fixture.answer('hold');
  await page.clock.runFor(4000);
  await settle(page);
  expect(fixture.probes()).toBe(0);
  await page.clock.runFor(1000);
  await expect.poll(() => fixture.probes()).toBe(1);
  await settle(page);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  await expect(fixture.state).toHaveAttribute('data-tv-startup-reason', 'timeout');
  await expect(fixture.label).toHaveText('Try again');
  expect(await fixture.button.getAttribute('data-busy')).toBeNull();
  expect(await fixture.button.getAttribute('aria-busy')).toBeNull();
  expect(await page.evaluate(() => document.activeElement === document.querySelector('#solid-startup-recovery button'))).toBe(true);
  expect(fixture.documents).toHaveLength(1);
  await page.clock.resume();
  fixture.gates[0]!(true);
  await expectTvReady(page);
  expect(fixture.documents).toHaveLength(2);
});

test('a document that answers while the app fails again backs off to a minute without a reload loop', async ({ page, baseURL }) => {
  const fixture = await stuckRecovery(page, baseURL!);
  await page.route('**/assets/*.js', route => route.abort());
  fixture.answer('continue');
  await page.clock.runFor(4000);
  await settle(page);
  expect(fixture.probes()).toBe(0);
  await page.clock.runFor(1000);
  await expect.poll(() => fixture.probes()).toBe(1);
  await expect.poll(() => fixture.documents.length).toBe(2);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  await expect(fixture.state).toHaveAttribute('data-tv-startup-reason', /^script /);
  let probes = fixture.probes();
  for (const delay of [5000, 10000, 20000, 40000, 60000, 60000]) {
    await page.clock.runFor(delay - 500);
    await settle(page);
    expect(fixture.probes(), `no probe before ${delay} ms`).toBe(probes);
    await page.clock.runFor(500);
    await expect.poll(() => fixture.probes(), { timeout: 10000 }).toBe(probes + 1);
    probes++;
    await settle(page);
    expect(fixture.documents, `one reload per tab session at ${delay} ms`).toHaveLength(2);
    await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
    await expect(fixture.label).toHaveText('Try again');
    await expect(fixture.button).toBeFocused();
  }
});

test('a hidden recovery page does not probe until it is visible again', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
    (window as any).__setHidden = (value: boolean) => {
      hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  const fixture = await stuckRecovery(page, baseURL!);
  fixture.answer('continue');
  await page.evaluate(() => (window as any).__setHidden(true));
  await page.clock.runFor(5000);
  await settle(page);
  expect(fixture.probes()).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await settle(page);
  expect(fixture.probes()).toBe(0);
  await page.clock.runFor(60000);
  await settle(page);
  expect(fixture.probes()).toBe(0);
  expect(fixture.documents).toHaveLength(1);
  await page.evaluate(() => (window as any).__setHidden(false));
  await page.clock.runFor(5000);
  await expect.poll(() => fixture.probes()).toBe(1);
  await expect.poll(() => fixture.documents.length).toBe(2);
  await page.clock.resume();
  await expectTvReady(page);
});

test('the online event probes at once and reloads when the document answers', async ({ page, baseURL }) => {
  const fixture = await stuckRecovery(page, baseURL!);
  expect(fixture.probes()).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => fixture.probes()).toBe(1);
  await settle(page);
  expect(fixture.documents).toHaveLength(1);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  fixture.answer('continue');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => fixture.probes()).toBe(2);
  await expect.poll(() => fixture.documents.length).toBe(2);
  await page.clock.resume();
  await expectTvReady(page);
});

test('Try again works the same while a quiet probe is running', async ({ page, baseURL }) => {
  const fixture = await stuckRecovery(page, baseURL!);
  fixture.answer('hold');
  await page.clock.runFor(5000);
  await expect.poll(() => fixture.probes()).toBe(1);
  await page.keyboard.press('Enter');
  expect(await fixture.button.getAttribute('data-busy')).toBe('true');
  expect(await fixture.button.getAttribute('aria-busy')).toBe('true');
  expect(await fixture.label.textContent()).toBe('Checking…');
  await expect.poll(() => fixture.probes()).toBe(2);
  expect(await page.evaluate(() => document.activeElement === document.querySelector('#solid-startup-recovery button'))).toBe(true);
  fixture.gates[0]!(false);
  await settle(page);
  expect(fixture.documents).toHaveLength(1);
  expect(await fixture.button.getAttribute('data-busy')).toBe('true');
  await expect(fixture.label).toHaveText('Checking…');
  await page.clock.resume();
  fixture.gates[1]!(true);
  await expectTvReady(page);
  expect(fixture.documents).toHaveLength(2);
});

for (const [width, height] of [[1920, 1080], [1280, 720]]) {
  test(`Try again keeps its width when it changes to Checking at ${width}x${height}`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    const fixture = await stuckRecovery(page, baseURL!);
    const idle = await fixture.button.boundingBox();
    fixture.answer('hold');
    await page.keyboard.press('Enter');
    await expect(fixture.label).toHaveText('Checking…');
    const busy = await fixture.button.boundingBox();
    expect(idle).not.toBeNull();
    expect(busy).not.toBeNull();
    expect(Math.abs(busy!.width - idle!.width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(busy!.height - idle!.height)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(busy!.x - idle!.x)).toBeLessThanOrEqual(0.5);
  });
}
