import { expect, test, type Page } from '@playwright/test';
import { pauseClock } from '../preview/pause-clock';
import { boot, chooseHeldGroup, focused, openLive, press, ready, state } from './held-answers';

const shows = (page: Page, screen: string) => expect(state(page)).toHaveAttribute('data-tv-screen', screen);

for (const reported of [true, false]) test.describe(`on a TV that ${reported ? 'reports' : 'does not report'} key repeat`, () => {
  test.beforeEach(async ({ page }) => {
    if (!reported) await page.addInitScript(() => {
      Object.defineProperty(KeyboardEvent.prototype, 'repeat', { configurable: true, get: () => false });
    });
  });

  test('a held OK opens the card\'s menu instead of the card', async ({ page, baseURL }) => {
    await page.clock.install();
    await boot(page, baseURL!);
    await press(page, 'ArrowDown', 'Enter');
    await shows(page, 'detail');
    await ready(page);
    await press(page, 'Escape');
    await shows(page, 'home');
    await focused(page, 'rows:0');
    await pauseClock(page);
    for (let i = 0; i < 9; i++) {
      await page.keyboard.down('Enter');
      await page.clock.runFor(100);
    }
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
    await page.keyboard.up('Enter');
    await shows(page, 'home');
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  });

  test('a held Back goes back once', async ({ page, baseURL }) => {
    await boot(page, baseURL!);
    await press(page, 'ArrowDown', 'Enter');
    await shows(page, 'detail');
    await ready(page);
    await press(page, 'ArrowDown');
    await focused(page, 'episodes:0');
    await press(page, 'Escape');
    await focused(page, 'hero:0');
    for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
    await shows(page, 'home');
    await focused(page, 'rows:0');
  });

  test('a held Down stops on the first channel that arrives', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    for (let i = 0; i < 3; i++) await page.keyboard.down('ArrowDown');
    channels.release();
    await ready(page);
    await focused(page, 'content:0');
    for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowDown');
    await page.keyboard.up('ArrowDown');
    await press(page, 'ArrowDown');
    await focused(page, 'content:1');
  });
});
