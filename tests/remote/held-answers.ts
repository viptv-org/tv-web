import { expect, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { openNavigation } from './navigation-helpers';

export const CHANNELS = '**/live/channels?**';
export const state = (page: Page) => page.locator('html');
export const ready = (page: Page) => expect(state(page)).toHaveAttribute('data-tv-ready', 'true');
export const focused = (page: Page, focus: string) => expect(state(page)).toHaveAttribute('data-tv-focus', new RegExp(`^${focus}:`));

export async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}

const dispatch = (page: Page, keys: string[], oneFrame: boolean) => page.evaluate(async ({ keys, oneFrame }) => {
  let dialog: string | undefined;
  for (const key of keys) {
    dialog = document.documentElement.dataset.tvOverlay;
    for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
    if (!oneFrame) await new Promise(requestAnimationFrame);
  }
  return dialog;
}, { keys, oneFrame });

/** One press per frame, faster than a drawer slides. Returns the dialog on screen before the last press. */
export const pressQuickly = (page: Page, ...keys: string[]) => dispatch(page, keys, false);
/** Every press before the next frame. Returns the dialog on screen before the last press. */
export const pressInOneFrame = (page: Page, ...keys: string[]) => dispatch(page, keys, true);
export const nextFrame = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));

export async function hold(page: Page, url: string, options: {
  matches?: (url: URL) => boolean; answer?: { status?: number; json: unknown };
} = {}) {
  let release!: () => void, asked = 0;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async route => {
    if (options.matches && !options.matches(new URL(route.request().url()))) return route.fallback();
    asked++;
    await gate;
    await (options.answer ? route.fulfill(options.answer) : route.fallback()).catch(() => {});
  });
  return { release, asked: () => expect.poll(() => asked).toBeGreaterThan(0) };
}

export async function boot(page: Page, baseURL: string, options: Parameters<typeof installRemoteBackend>[2] = {}) {
  const fixture = await installRemoteBackend(page, baseURL, options);
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await ready(page);
  return fixture;
}

export async function openLive(page: Page, baseURL: string) {
  const fixture = await boot(page, baseURL, { liveChannels: 6, liveGroups: 2, liveEmptyGroups: ['group-2'] });
  const nav = await openNavigation(page, 'live');
  await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'today');
  await focused(page, 'content:0');
  await press(page, 'ArrowDown', 'ArrowDown');
  await focused(page, 'content:2');
  await press(page, 'Escape');
  await focused(page, 'live-groups:0');
  return { fixture, nav };
}

export async function chooseHeldGroup(page: Page, group: 'group-1' | 'group-2', answer?: { status?: number; json: unknown }) {
  const channels = await hold(page, CHANNELS, { matches: url => url.searchParams.get('group_id') === group, answer });
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await press(page, ...Array(group === 'group-1' ? 2 : 3).fill('ArrowDown'), 'Enter');
  await channels.asked();
  return channels;
}

export async function chooseHeldSeason(page: Page, baseURL: string) {
  const fixture = await installRemoteBackend(page, baseURL);
  const series = fixture.cards[0];
  const episode = (season: number, index: number) => ({
    ...series, parent_identity: series.identity, title: `Season ${season} episode ${index}`,
    identity: { ...series.identity, id: `s${season}e${index}`, episode: { season, episode: index, order: `s${season}e${index}` } },
  });
  const seasons = [{ season: 1, episode_count: 3, offset: 0 }, { season: 2, episode_count: 3, offset: 3 }];
  await page.route('**/api/meta/**', route => {
    const season = new URL(route.request().url()).searchParams.get('offset') === '3' ? 2 : 1;
    return route.fulfill({ json: { item: series, seasons, episodes: [1, 2, 3].map(index => episode(season, index)), recommendations: [], next_cursor: null } });
  });
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await ready(page);
  await press(page, 'ArrowDown', 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'detail');
  await ready(page);
  await press(page, 'ArrowDown', 'ArrowRight');
  await focused(page, 'episodes:1');
  await press(page, 'ArrowUp');
  await focused(page, 'seasons:0');
  const next = await hold(page, '**/api/meta/**', { matches: url => url.searchParams.get('offset') === '3' });
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await press(page, 'ArrowDown', 'Enter');
  await next.asked();
  return next;
}
