import { expect, test, type Page } from '@playwright/test';
import { boot, chooseHeldGroup, chooseHeldSeason, focused, hold, nextFrame, openLive, press, pressInOneFrame, ready, state } from './held-answers';
import { enterGridFromCollection, openNavigation } from './navigation-helpers';

const shows = (page: Page, screen: string) => expect(state(page)).toHaveAttribute('data-tv-screen', screen);
const dialog = (page: Page, kind: string) => expect(state(page)).toHaveAttribute('data-tv-overlay', kind);
const chosen = (page: Page, index: number) => expect(state(page)).toHaveAttribute('data-tv-focus', new RegExp(`:${index}$`));
const texts = (page: Page) => page.evaluate(() => {
  const found: string[] = [];
  const visit = (node: any) => { if (node.isRenderable && node.viptvText) found.push(node.viptvText); node.children?.forEach(visit); };
  visit((window as any).__viptvRenderer.stage.root);
  return found;
});

async function chooseHeldGenre(page: Page) {
  await openNavigation(page, 'movie');
  await ready(page);
  await focused(page, 'filters:0');
  await press(page, 'ArrowRight', 'ArrowRight');
  const titles = await hold(page, '**/api/discover?**', { matches: url => url.search.includes('action') });
  await press(page, 'Enter');
  await dialog(page, 'choices');
  await press(page, 'ArrowDown', 'Enter');
  await titles.asked();
  return titles;
}

async function chooseHeldType(page: Page) {
  await openNavigation(page, 'library');
  await ready(page);
  await focused(page, 'library-controls:0');
  const titles = await hold(page, '**/library?**', { matches: url => url.searchParams.get('type') === 'movie' && url.searchParams.get('sort') !== 'name_asc' });
  await press(page, 'Enter');
  await dialog(page, 'choices');
  await press(page, 'ArrowDown', 'Enter');
  await titles.asked();
  return titles;
}

test.describe('the navigation opens another page while', () => {
  async function leaves(page: Page, held: { release: () => void }, from: string, to: string) {
    await openNavigation(page, to);
    await shows(page, to);
    await ready(page);
    const focus = (await state(page).getAttribute('data-tv-focus'))!;
    held.release();
    await openNavigation(page, from);
    await shows(page, from);
    await ready(page);
    expect(focus).not.toMatch(/^nav:/);
    expect(await texts(page)).not.toContain('Try again');
  }

  test('a Live group loads', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    await leaves(page, await chooseHeldGroup(page, 'group-1'), 'live', 'movie');
    await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'today');
  });

  test('a genre loads', async ({ page, baseURL }) => {
    await boot(page, baseURL!);
    await leaves(page, await chooseHeldGenre(page), 'movie', 'series');
  });

  test('a My List choice loads', async ({ page, baseURL }) => {
    await boot(page, baseURL!);
    await leaves(page, await chooseHeldType(page), 'library', 'movie');
  });
});

test('the profile menu opens and leads on while a Live group loads', async ({ page, baseURL }) => {
  await openLive(page, baseURL!);
  await chooseHeldGroup(page, 'group-1');
  await openNavigation(page, 'profiles');
  await dialog(page, 'choices');
  await press(page, 'Enter');
  await shows(page, 'profiles');
  await ready(page);
});

test('the profile menu leads on while a page first loads', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const titles = await hold(page, '**/api/discover?**');
  await openNavigation(page, 'movie');
  await titles.asked();
  await openNavigation(page, 'profiles');
  await dialog(page, 'choices');
  await press(page, 'ArrowDown', 'Enter');
  await shows(page, 'settings');
  await ready(page);
  await focused(page, 'settings-nav:0');
});

test.describe('the control that asked', () => {
  test('names the new group at once and takes another one', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    expect(await texts(page)).not.toContain('Group 1');
    const channels = await chooseHeldGroup(page, 'group-1');
    await dialog(page, '');
    await expect.poll(() => texts(page)).toContain('Group 1');
    await press(page, 'Enter');
    await dialog(page, 'choices');
    await chosen(page, 2);
    await press(page, 'ArrowUp', 'ArrowUp', 'Enter');
    await ready(page);
    await dialog(page, '');
    channels.release();
    await expect.poll(() => texts(page)).not.toContain('Group 1');
    await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'today');
    await press(page, 'ArrowDown');
    await focused(page, 'content:0');
  });

  test('takes another genre', async ({ page, baseURL }) => {
    await boot(page, baseURL!);
    const titles = await chooseHeldGenre(page);
    await focused(page, 'filters:2');
    await press(page, 'Enter');
    await dialog(page, 'choices');
    await press(page, 'ArrowUp', 'Enter');
    await ready(page);
    await dialog(page, '');
    titles.release();
    await press(page, 'ArrowDown');
    await enterGridFromCollection(page);
  });

  test('names the new season at once and goes back to the old one', async ({ page, baseURL }) => {
    const next = await chooseHeldSeason(page, baseURL!);
    await dialog(page, '');
    await expect.poll(() => texts(page)).toContain('Season 2');
    await focused(page, 'seasons:0');
    await press(page, 'Enter');
    await dialog(page, 'choices');
    await chosen(page, 1);
    await press(page, 'ArrowUp', 'Enter');
    await ready(page);
    await focused(page, 'episodes:0');
    next.release();
    await expect.poll(() => texts(page)).toContain('Season 1');
    expect(await texts(page)).toContain('Season 1 episode 1');
  });

  test('closes the My List menu at once and adds the next choice', async ({ page, baseURL }) => {
    const fixture = await boot(page, baseURL!);
    const titles = await chooseHeldType(page);
    await dialog(page, '');
    await expect.poll(() => texts(page)).toContain('Movies');
    await press(page, 'ArrowRight', 'Enter');
    await dialog(page, 'choices');
    await press(page, 'ArrowDown', 'ArrowDown', 'Enter');
    await expect.poll(() => fixture.libraryQueries.at(-1)).toMatchObject({ type: 'movie', sort: 'name_asc' });
    titles.release();
    await ready(page);
    await focused(page, 'library-controls:1');
  });
});

test('Watch starts from Details while a season loads', async ({ page, baseURL }) => {
  const next = await chooseHeldSeason(page, baseURL!);
  await press(page, 'ArrowUp');
  await focused(page, 'hero:0');
  await press(page, 'Enter');
  await dialog(page, 'sources');
  next.release();
  await expect(state(page)).toHaveAttribute('data-tv-sources', '8');
  await dialog(page, 'sources');
});

test.describe('while a menu still slides away', () => {
  const openGroups = async (page: Page, baseURL: string) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openLive(page, baseURL);
    await press(page, 'Enter');
    await dialog(page, 'choices');
    await nextFrame(page);
  };

  test('arrows and Select count', async ({ page, baseURL }) => {
    await openGroups(page, baseURL!);
    expect(await pressInOneFrame(page, 'Escape', 'ArrowUp', 'ArrowRight', 'Enter')).toBe('choices');
    await shows(page, 'library');
    await ready(page);
    await dialog(page, '');
  });

  test('Back goes on to the navigation', async ({ page, baseURL }) => {
    await openGroups(page, baseURL!);
    expect(await pressInOneFrame(page, 'Escape', 'Escape')).toBe('choices');
    await expect(state(page)).toHaveAttribute('data-tv-focus', /^nav:/);
    await dialog(page, '');
  });

  test('a second Select on the choice doesn\'t open it again', async ({ page, baseURL }) => {
    await openGroups(page, baseURL!);
    expect(await pressInOneFrame(page, 'ArrowDown', 'ArrowDown', 'Enter', 'Enter')).toBe('choices');
    await dialog(page, '');
    await focused(page, 'live-groups:2');
  });
});

test('Back before a menu\'s first frame closes it', async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openLive(page, baseURL!);
  expect(await pressInOneFrame(page, 'Enter', 'Escape')).toBe('choices');
  await dialog(page, '');
  await focused(page, 'live-groups:0');
  await press(page, 'Enter');
  await dialog(page, 'choices');
});
