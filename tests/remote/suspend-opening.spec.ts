import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';

const labels = (page: Page) => page.evaluate(() => {
  const result: string[] = [];
  const visit = (node: any) => { if (node.isRenderable && node.viptvText) result.push(node.viptvText); node.children?.forEach(visit); };
  visit((window as any).__viptvRenderer.stage.root); return result;
});

async function holdEngine(page: Page) {
  let arrive!: () => void;
  const arrived = new Promise<void>(resolve => { arrive = resolve; });
  let requested = false;
  await page.route('**/assets/hls-engine-*.js', async route => {
    requested = true;
    await arrived;
    await route.continue();
  });
  return { arrive, requested: () => requested };
}

test('hiding the page while a title resumes at 15:00 restores the second admission at 900', async ({ page, baseURL }) => {
  const engine = await holdEngine(page);
  const backend = await installRemoteBackend(page, baseURL!, { media: true, mediaDurationSeconds: 1800 });
  const card = { ...backend.card, subtitle: null, progress: 0.5 };
  const home = backend.bootstrap().home!;
  home.hero = card;
  home.featured = [card];
  home.rows = [{ ...home.rows[0], id: 'continue', cards: [{ ...card, view: { ...card.view!,
    preview: { background: card.landscape ?? null, caption: 'Resume at 15:00', action: 'play', progress: 0.5, resume_position_millis: 900000 } } }] }];
  await page.route('**/viewing-action', route => route.fulfill({ json: { card, label: 'Resume at 15:00', resume: true,
    source_selection: 'ask', progress: 0.5, resume_position_millis: 900000, remaining_label: '15m left' } }));
  await page.goto('/tv/?focusdebug=1');
  const state = page.locator('html');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(state).toHaveAttribute('data-tv-screen', 'detail');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await expect.poll(() => labels(page)).toContain('Resume at 15:00');
  await page.keyboard.press('Enter');
  await expect(state).toHaveAttribute('data-tv-sources', '8');
  await expect(state).toHaveAttribute('data-tv-ready', 'true');
  await page.keyboard.press('Enter');
  const admissions = () => backend.requests.filter(request => request.path === '/api/playback' && request.method === 'POST');
  await expect.poll(() => admissions().length).toBe(1);
  expect(admissions()[0].body.position).toBe(900);
  await expect.poll(engine.requested).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect.poll(() => backend.requests.some(request => request.method === 'DELETE' && request.path === '/api/playback/fixture-playback')).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect.poll(() => admissions().length).toBe(2);
  expect(admissions()[1].body.position).toBe(900);
  engine.arrive();
});
