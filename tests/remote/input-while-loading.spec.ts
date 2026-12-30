import { expect, test } from '@playwright/test';
import { SETTINGS_TABS } from '../../src/tv-solid/remote/settings/groups';
import { installRemoteBackend } from '../preview/remote-backend';
import { boot, CHANNELS, chooseHeldGroup, chooseHeldSeason, focused, hold, nextFrame, openLive, press, pressInOneFrame, ready, state } from './held-answers';
import { enterGridFromCollection, openNavigation } from './navigation-helpers';

test.describe('a Live group', () => {
  test('Down pressed before its channels arrive lands on the first one', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    await press(page, 'ArrowDown');
    await focused(page, 'live-groups:0');
    channels.release();
    await ready(page);
    await focused(page, 'content:0');
    await expect(state(page)).toHaveAttribute('data-tv-channel-id', 'channel-0');
  });

  test('Down pressed while the chooser is still sliding away counts too', async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openLive(page, baseURL!);
    const channels = await hold(page, CHANNELS, { matches: url => url.searchParams.get('group_id') === 'group-1' });
    await press(page, 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
    await nextFrame(page);
    expect(await pressInOneFrame(page, 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowDown')).toBe('choices');
    await channels.asked();
    channels.release();
    await ready(page);
    await expect(state(page)).toHaveAttribute('data-tv-overlay', '');
    await focused(page, 'content:0');
  });

  test('Down after an empty group lands on the next group\'s first channel', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    (await chooseHeldGroup(page, 'group-2')).release();
    await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'filtered');
    await ready(page);
    const channels = await hold(page, CHANNELS, { matches: url => url.searchParams.get('group_id') === 'group-1' });
    await press(page, 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
    await press(page, 'ArrowUp', 'Enter');
    await channels.asked();
    await press(page, 'ArrowDown');
    channels.release();
    await ready(page);
    await focused(page, 'content:0');
  });

  test('a later press replaces the kept one and its focus stays', async ({ page, baseURL }) => {
    const { nav } = await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    await press(page, 'ArrowDown', 'ArrowUp');
    await focused(page, `nav:${nav}`);
    channels.release();
    await ready(page);
    await focused(page, `nav:${nav}`);
  });

  test('Back drops the kept press', async ({ page, baseURL }) => {
    const { nav } = await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    await press(page, 'ArrowDown', 'Escape');
    await focused(page, `nav:${nav}`);
    channels.release();
    await ready(page);
    await focused(page, `nav:${nav}`);
  });

  test('leaving Live drops the kept press', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    await press(page, 'ArrowDown', 'Escape', 'Escape');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
    const focus = (await state(page).getAttribute('data-tv-focus'))!;
    channels.release();
    await ready(page);
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
    await expect(state(page)).toHaveAttribute('data-tv-focus', focus);
  });

  test('Select is never kept', async ({ page, baseURL }) => {
    const { fixture } = await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1');
    await press(page, 'ArrowDown', 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
    channels.release();
    await ready(page);
    await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
    await press(page, 'Escape');
    await focused(page, 'live-groups:0');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'live');
    expect(fixture.requests.some(request => /\/sources$|\/api\/playback$/.test(request.path))).toBe(false);
  });

  test('an empty answer drops the kept press and keeps the chip', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-2');
    await press(page, 'ArrowDown');
    await focused(page, 'live-groups:0');
    channels.release();
    await ready(page);
    await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'filtered');
    await focused(page, 'live-groups:3');
  });

  test('a failed answer drops the kept press and keeps the chip', async ({ page, baseURL }) => {
    await openLive(page, baseURL!);
    const channels = await chooseHeldGroup(page, 'group-1', { status: 503, json: { error: 'Channels are unavailable.' } });
    await press(page, 'ArrowDown');
    channels.release();
    await ready(page);
    await press(page, 'Escape');
    await focused(page, 'live-groups:0');
  });

  test('a held Down stops on the first channel', async ({ page, baseURL }) => {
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

test('the navigation keeps the focus it was given while Live first loads', async ({ page, baseURL }) => {
  await boot(page, baseURL!, { liveChannels: 4 });
  const channels = await hold(page, CHANNELS);
  const nav = await openNavigation(page, 'live');
  await channels.asked();
  await press(page, 'ArrowUp');
  await focused(page, `nav:${nav}`);
  await press(page, 'ArrowLeft');
  await focused(page, `nav:${nav - 1}`);
  channels.release();
  await expect(state(page)).toHaveAttribute('data-tv-live-spread', 'today');
  await ready(page);
  await focused(page, `nav:${nav - 1}`);
});

test('Down from the navigation lands on the first channel once Live arrives', async ({ page, baseURL }) => {
  await boot(page, baseURL!, { liveChannels: 4 });
  const channels = await hold(page, CHANNELS);
  const nav = await openNavigation(page, 'live');
  await channels.asked();
  await press(page, 'ArrowUp', 'ArrowDown');
  await focused(page, `nav:${nav}`);
  channels.release();
  await ready(page);
  await focused(page, 'content:0');
});

test('Movies keeps its filters in reach while it loads and Down lands on the first title', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const titles = await hold(page, '**/api/discover?**');
  await openNavigation(page, 'movie');
  await titles.asked();
  await focused(page, 'filters:0');
  await press(page, 'ArrowRight');
  await focused(page, 'filters:1');
  await press(page, 'ArrowDown');
  await focused(page, 'filters:1');
  titles.release();
  await ready(page);
  await enterGridFromCollection(page);
});

test('a new genre opens on its first title', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  await openNavigation(page, 'movie');
  await ready(page);
  await focused(page, 'filters:0');
  await press(page, 'ArrowDown');
  await enterGridFromCollection(page);
  await press(page, 'ArrowRight', 'ArrowRight');
  await focused(page, 'content:2');
  await press(page, 'ArrowUp');
  await focused(page, 'collection:0');
  await press(page, 'ArrowUp', 'ArrowRight', 'ArrowRight');
  await focused(page, 'filters:2');
  const titles = await hold(page, '**/api/discover?**');
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await press(page, 'ArrowDown', 'Enter');
  await titles.asked();
  await press(page, 'ArrowDown');
  await focused(page, 'filters:2');
  titles.release();
  await ready(page);
  await enterGridFromCollection(page);
});

test('My List lands Down on the first title, and its filters stay in reach once they are known', async ({ page, baseURL }) => {
  const fixture = await boot(page, baseURL!);
  const choice = (id: string, value: string) => ({ id, label: id, kind: 'SingleChoice', required: false, choices: [{ value, label: value }] });
  const answer = { json: { cards: fixture.cards, complete: true, controls: [choice('type', 'all'), choice('sort', 'date_added')] } };
  let titles = await hold(page, '**/library?**', { answer });
  const nav = await openNavigation(page, 'library');
  await titles.asked();
  await press(page, 'ArrowUp');
  await focused(page, `nav:${nav}`);
  await press(page, 'ArrowDown');
  titles.release();
  await ready(page);
  await enterGridFromCollection(page);

  await openNavigation(page, 'home');
  await ready(page);
  titles = await hold(page, '**/library?**', { answer });
  await openNavigation(page, 'library');
  await titles.asked();
  await press(page, 'ArrowRight');
  await focused(page, 'library-controls:1');
  await press(page, 'ArrowDown');
  await focused(page, 'library-controls:1');
  titles.release();
  await ready(page);
  await enterGridFromCollection(page);
});

test('Calendar lands Down on the first episode on arrival and after a month change', async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { navigation: ['home', 'calendar', 'profiles'] });
  let gate = Promise.resolve(), asked = 0;
  await page.route('**/api/calendar*', async route => {
    const month = new URL(route.request().url()).searchParams.get('month');
    asked++;
    await gate;
    await route.fulfill({ json: {
      entries: [{ id: `episode-${month}`, date: `${month}-11T12:00:00Z`, season: 1, episode: 1, source: 'library', watched: false, card: fixture.cards[0] }],
      complete: true,
    } }).catch(() => {});
  });
  const holdMonth = () => { let release!: () => void; asked = 0; gate = new Promise<void>(resolve => { release = resolve; }); return release; };
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await ready(page);
  let release = holdMonth();
  await openNavigation(page, 'calendar');
  await expect.poll(() => asked).toBe(1);
  await focused(page, 'calendar-days:0');
  await press(page, 'ArrowDown');
  release();
  await ready(page);
  await focused(page, 'calendar-list:0');
  await press(page, 'ArrowUp', ...Array(4).fill('ArrowLeft'));
  release = holdMonth();
  await press(page, 'Enter');
  await expect.poll(() => asked).toBe(1);
  await press(page, 'ArrowDown');
  await focused(page, 'calendar-days:0');
  release();
  await ready(page);
  await focused(page, 'calendar-list:0');
});

test('Details lands Down on its first item', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const detail = await hold(page, '**/api/meta/**');
  await press(page, 'ArrowDown', 'Enter');
  await detail.asked();
  await focused(page, 'hero:0');
  await press(page, 'ArrowDown');
  await focused(page, 'hero:0');
  detail.release();
  await ready(page);
  await focused(page, 'episodes:0');
});

test('Back from a title that never answers leaves the arrows as they were', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const walk = async () => {
    const places: (string | null)[] = [];
    const past = Array(3).fill('ArrowDown'), top = Array(5).fill('ArrowUp');
    for (const key of ['ArrowRight', ...past, 'ArrowLeft', 'ArrowRight', ...top, 'ArrowDown', 'ArrowDown', 'ArrowLeft']) {
      await press(page, key);
      places.push(await state(page).getAttribute('data-tv-focus'));
    }
    return places;
  };
  await press(page, 'ArrowDown');
  await focused(page, 'rows:0');
  await walk();
  const usual = await walk();
  expect(new Set(usual).size).toBeGreaterThan(2);
  await focused(page, 'rows:0');
  const detail = await hold(page, '**/api/meta/**');
  await press(page, 'Enter');
  await detail.asked();
  await press(page, 'ArrowDown', 'Escape');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
  await focused(page, 'rows:0');
  expect(await walk()).toEqual(usual);
  detail.release();
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'home');
  await expect(state(page)).toHaveAttribute('data-tv-focus', usual.at(-1)!);
});

test.describe('a season', () => {
  test('its old episodes are out of reach and Down lands on its first one', async ({ page, baseURL }) => {
    const next = await chooseHeldSeason(page, baseURL!);
    await press(page, 'ArrowDown');
    await focused(page, 'seasons:0');
    next.release();
    await ready(page);
    await focused(page, 'episodes:0');
  });

  test('the actions keep the focus they were given', async ({ page, baseURL }) => {
    const next = await chooseHeldSeason(page, baseURL!);
    await press(page, 'ArrowUp');
    await focused(page, 'hero:0');
    next.release();
    await ready(page);
    await focused(page, 'hero:0');
  });
});

test('Right from the search keyboard lands on the first result', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const results = await hold(page, '**/api/search?**');
  await openNavigation(page, 'search');
  await focused(page, 'keyboard:0');
  await press(page, 'ArrowDown', 'Enter');
  await results.asked();
  await press(page, ...Array(6).fill('ArrowRight'));
  await focused(page, 'keyboard:0');
  results.release();
  await ready(page);
  await focused(page, 'content:0');
});

test('Settings keeps the focus on screen while a tab loads and Right lands on its first row', async ({ page, baseURL }) => {
  await boot(page, baseURL!, { addons: 2 });
  await openNavigation(page, 'profiles');
  await press(page, 'ArrowDown', 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'settings');
  await ready(page);
  const rows = await hold(page, '**/api/addons?**');
  for (let tab = SETTINGS_TABS.indexOf('Playback'); tab < SETTINGS_TABS.indexOf('Add-ons'); tab++) {
    await ready(page);
    await press(page, 'ArrowDown');
  }
  await rows.asked();
  await press(page, 'ArrowRight');
  await focused(page, 'settings-nav:0');
  rows.release();
  await ready(page);
  await focused(page, 'settings-content:0');
});

test('Settings opens on the press with the rows it knows, and Right goes to the first one', async ({ page, baseURL }) => {
  await boot(page, baseURL!);
  const preferences = await hold(page, '**/preferences');
  await openNavigation(page, 'profiles');
  await press(page, 'ArrowDown', 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-screen', 'settings');
  await focused(page, 'settings-nav:0');
  await press(page, 'ArrowRight');
  await focused(page, 'settings-content:0');
  await press(page, 'ArrowDown');
  preferences.release();
  await ready(page);
  await focused(page, 'settings-content:1');
});
