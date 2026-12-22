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

type EntryMode = 'hang-first' | 'fail' | (() => boolean);

async function startupFixture(page: Page, baseURL: string, entry: EntryMode = 'hang-first') {
  await installRemoteBackend(page, baseURL);
  await page.clock.install();
  const documents: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'document') documents.push(request.url());
  });
  let probes = 0;
  let mode: ProbeMode = 'abort';
  const gates: ((ok: boolean) => void)[] = [];
  await page.route('**/assets/*.js', route => {
    if (entry === 'hang-first') return documents.length === 1 ? new Promise<void>(() => {}) : route.continue();
    if (entry === 'fail') return route.abort();
    return entry() ? route.continue() : route.abort();
  });
  await page.route('**/tv/**', async route => {
    if (!route.request().url().includes('viptv-probe=')) return route.fallback();
    probes++;
    if (mode === 'hold') {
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
    row: page.locator('#solid-startup-recovery-row'),
    label: page.locator('#solid-startup-recovery-label'),
    probes: () => probes,
    answer: (next: ProbeMode) => { mode = next; },
  };
}

async function stuckRecovery(page: Page, baseURL: string) {
  const fixture = await startupFixture(page, baseURL, 'hang-first');
  await page.goto('/tv/?focusdebug=1', { waitUntil: 'commit' });
  await expect(page.locator('#solid-startup')).toBeVisible();
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'loading');
  await page.clock.fastForward(30000);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  return fixture;
}

async function autoRecovery(page: Page, baseURL: string, entry: EntryMode) {
  const fixture = await startupFixture(page, baseURL, entry);
  fixture.answer('continue');
  await page.goto('/tv/?focusdebug=1', { waitUntil: 'commit' });
  await expect.poll(() => fixture.documents.length, { timeout: 10000 }).toBe(2);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 50)));
  return fixture;
}

const settle = (page: Page, ms = 150) => page.waitForTimeout(ms);

async function autoState(page: Page) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await page.evaluate(() => JSON.parse(sessionStorage.getItem('viptv-startup-auto') || 'null'));
    } catch (error) {
      if (attempt >= 5) throw error;
      await page.waitForTimeout(100);
    }
  }
}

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
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'ready');
  expect(fixture.documents).toHaveLength(2);
  expect(await page.evaluate(() => sessionStorage.getItem('viptv-startup-retry'))).toBeNull();
  expect(await autoState(page)).toBeNull();
});

test('unanswered quiet probes back off to once a minute without reloading', async ({ page, baseURL }) => {
  const fixture = await stuckRecovery(page, baseURL!);
  let probes = 0;
  for (const delay of [5000, 10000, 20000, 40000, 60000, 60000]) {
    await page.clock.runFor(delay - 500);
    await settle(page);
    expect(fixture.probes(), `no quiet probe before ${delay} ms`).toBe(probes);
    await page.clock.runFor(500);
    probes++;
    await expect.poll(() => fixture.probes(), { timeout: 10000 }).toBe(probes);
    await settle(page);
    expect(fixture.documents, `no reload while the document is unreachable at ${delay} ms`).toHaveLength(1);
    await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
    await expect(fixture.label).toHaveText('Try again');
    await expect(fixture.button).toBeFocused();
  }
});

test('an answering document with a failing entry reloads after 1, 2, 5 and then every 10 minutes', async ({ page, baseURL }) => {
  const fixture = await autoRecovery(page, baseURL!, 'fail');
  expect(await autoState(page)).toMatchObject({ count: 1 });
  const startAt = await page.evaluate(() => Date.now());
  while ((await page.evaluate(() => Date.now())) - startAt < 1800000) {
    await page.clock.runFor(60000);
    await settle(page, 200);
  }
  expect(fixture.documents, 'initial load plus six automatic reloads in 30 minutes').toHaveLength(7);
  expect(await autoState(page)).toMatchObject({ count: 6 });
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  await expect(fixture.label).toHaveText('Try again');
});

test('the app starts by itself when the entry answers again after three minutes', async ({ page, baseURL }) => {
  let entryBack = false;
  const fixture = await autoRecovery(page, baseURL!, () => entryBack);
  const now = () => page.evaluate(() => Date.now()).catch(async () => {
    await page.waitForTimeout(100);
    return page.evaluate(() => Date.now());
  });
  const startAt = await now();
  while ((await now()) - startAt < 180000) {
    await page.clock.runFor(10000);
    await settle(page, 80);
  }
  expect(fixture.documents.length).toBeLessThanOrEqual(4);
  entryBack = true;
  const loaded = fixture.documents.length;
  for (let step = 0; step < 60 && fixture.documents.length === loaded; step++) {
    await page.clock.runFor(10000);
    await settle(page, 80);
  }
  expect(fixture.documents.length).toBeGreaterThan(loaded);
  await page.clock.resume();
  await expectTvReady(page);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'ready');
  expect(await page.evaluate(() => sessionStorage.getItem('viptv-startup-retry'))).toBeNull();
  expect(await autoState(page)).toBeNull();
});

test('no automatic reload happens when sessionStorage throws', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = function () { throw new Error('storage blocked'); };
    Storage.prototype.setItem = function () { throw new Error('storage blocked'); };
    Storage.prototype.removeItem = function () { throw new Error('storage blocked'); };
  });
  const fixture = await startupFixture(page, baseURL!, 'fail');
  fixture.answer('continue');
  await page.goto('/tv/?focusdebug=1', { waitUntil: 'commit' });
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed', { timeout: 10000 });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 50)));
  for (let step = 0; step < 10; step++) {
    await page.clock.runFor(60000);
    await settle(page, 100);
  }
  expect(fixture.documents).toHaveLength(1);
  await expect(fixture.state).toHaveAttribute('data-tv-startup', 'failed');
  await expect(fixture.state).toHaveAttribute('data-tv-startup-reason', /^script /);
});

test('a clock that jumps back waits one pause, and a jump ahead reloads at once', async ({ page, baseURL }) => {
  const fixture = await autoRecovery(page, baseURL!, 'fail');
  const stored = await autoState(page);
  expect(stored.count).toBe(1);
  await page.clock.setSystemTime(new Date(stored.at - 600000));
  await page.clock.runFor(5000);
  await settle(page);
  expect(fixture.documents, 'a future timestamp counts as now, not an overdue reload').toHaveLength(2);
  const clamped = await autoState(page);
  expect(clamped.at).toBeGreaterThan(stored.at - 600000);
  let steps = 0;
  while (fixture.documents.length === 2 && steps++ < 10) {
    await page.clock.runFor(10000);
    await settle(page);
  }
  expect(fixture.documents, 'one full pause after the jump back').toHaveLength(3);
  const afterBack = await autoState(page);
  expect(afterBack.count).toBe(2);
  await page.clock.setSystemTime(new Date(afterBack.at + 600000));
  await page.clock.runFor(5000);
  await expect.poll(() => fixture.documents.length, { timeout: 10000 }).toBe(4);
  expect((await autoState(page)).count).toBe(3);
});

test('the online event probes at once but keeps the reload pauses', async ({ page, baseURL }) => {
  const fixture = await autoRecovery(page, baseURL!, 'fail');
  const before = fixture.probes();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => fixture.probes(), { timeout: 10000 }).toBe(before + 1);
  await settle(page);
  expect(fixture.documents, 'no reload before the one-minute pause').toHaveLength(2);
  await page.clock.runFor(60000);
  await settle(page, 300);
  expect(fixture.documents.length).toBeGreaterThan(2);
});

test('an automatic reload is not performed while Try again is checking', async ({ page, baseURL }) => {
  const fixture = await autoRecovery(page, baseURL!, 'fail');
  const stored = await autoState(page);
  await page.clock.setSystemTime(new Date(stored.at + 600000));
  fixture.answer('hold');
  await page.clock.runFor(5000);
  await expect.poll(() => fixture.probes(), { timeout: 10000 }).toBe(2);
  await page.keyboard.press('Enter');
  await expect.poll(() => fixture.probes(), { timeout: 10000 }).toBe(3);
  expect(await fixture.button.getAttribute('data-busy')).toBe('true');
  fixture.gates[0]!(true);
  await settle(page, 300);
  expect(fixture.documents, 'the answering quiet probe must not reload under a press').toHaveLength(2);
  expect(await fixture.button.getAttribute('data-busy')).toBe('true');
  fixture.gates[1]!(true);
  await expect.poll(() => fixture.documents.length, { timeout: 10000 }).toBe(3);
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
  test(`Try again keeps its width and centres the visible content at ${width}x${height}`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    const fixture = await stuckRecovery(page, baseURL!);
    const centre = (box: { x: number; width: number }) => box.x + box.width / 2;
    const measure = async () => ({
      button: (await fixture.button.boundingBox())!,
      content: (await fixture.row.boundingBox())!,
    });
    const idle = await measure();
    expect(Math.abs(centre(idle.content) - centre(idle.button))).toBeLessThanOrEqual(1);
    fixture.answer('hold');
    await page.keyboard.press('Enter');
    await expect(fixture.label).toHaveText('Checking…');
    const busy = await measure();
    expect(Math.abs(busy.button.width - idle.button.width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(busy.button.height - idle.button.height)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(busy.button.x - idle.button.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(centre(busy.content) - centre(busy.button))).toBeLessThanOrEqual(1);
    expect(busy.content.width).toBeGreaterThan(idle.content.width);
  });
}
