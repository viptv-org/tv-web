import { expect, test, type Page } from '@playwright/test';
import { pauseClock } from '../preview/pause-clock';
import { installRemoteBackend } from '../preview/remote-backend';
import { boot, CHANNELS, focused, hold, openLive, press, pressInOneFrame, ready, state } from './held-answers';
import { focusNavigation, openNavigation } from './navigation-helpers';
import { SETTINGS_TABS } from '../../src/tv-solid/remote/settings/groups';

type Held = Awaited<ReturnType<typeof hold>>;
interface Load {
  screen: string;
  /** Leaves the viewer one Select before the load, whose answer is held. */
  arrange: (page: Page, baseURL: string) => Promise<Held>;
  /** What the page can already say about the content that is on its way. */
  known?: string[];
  /** Nothing is on its way: the page shows what it has while it asks again. */
  current?: boolean;
  key?: string;
}

const SKELETON = { shapes: [0x17171aff, 0x1e1e21ff], panel: 0x161618ff };
const TALL = 90;
const CONTENT = /^(Catalog \d+|Updated channel \d+|Fixture channel \d+|The End of Oak Street|Monster|One Piece|Obsession|Naruto|Five Nights at Freddy’s|The Last of Us|Arcane|Severance|Andor|The Bear|Shogun|Fallout|Season \d episode \d)$/;
const PLACEHOLDER_COPY = /^(Loading|Searching|Preparing|Please wait)/;

const drawn = (page: Page) => page.evaluate(({ shapes, panel, TALL }) => {
  const texts: string[] = [], images: string[] = [], skeleton: string[] = [], panels: string[] = [], boxes: string[] = [], opaque: string[] = [], shapeIds: number[] = [];
  let opacity = 0;
  const visit = (node: any) => {
    if (node.worldAlpha <= 0) return;
    const box = [node.absX, node.absY, node.width, node.height].map(Math.round).join();
    if (node.viptvText) texts.push(node.viptvText);
    else if (node.isRenderable && node.texture?.props?.src) images.push(`${node.texture.props.src} at ${box}`);
    else if (node.isRenderable && shapes.includes(node.props.color)) {
      skeleton.push(box);
      if (node.height >= TALL) shapeIds.push(node.id);
      opacity = Math.max(opacity, node.worldAlpha);
    }
    else if (node.isRenderable && node.props.color === panel) panels.push(box);
    if (node.isRenderable) boxes.push(box);
    if (node.isRenderable && node.worldAlpha === 1) opaque.push(box);
    node.children.forEach(visit);
  };
  visit((window as any).__viptvRenderer.stage.root);
  return { texts: texts.filter(text => !/^\d{1,2}:\d{2}/.test(text)), images, skeleton, opacity, panels, boxes, opaque, shapeIds };
}, { ...SKELETON, TALL });
const shapeOf = ({ skeleton, panels }: { skeleton: string[]; panels: string[] }) =>
  [...skeleton, ...panels].find(box => Number(box.split(',')[3]) >= TALL);
const firstFrame = (page: Page) => page.evaluate(() => new Promise<void>(done => {
  requestAnimationFrame(() => requestAnimationFrame(() => done()));
}));

const NAVIGATION = ['home', 'movie', 'series', 'live', 'calendar', 'search', 'library', 'profiles'];
const start = (page: Page, baseURL: string, options: Parameters<typeof boot>[2] = {}) =>
  boot(page, baseURL, { liveChannels: 6, liveGroups: 2, addons: 2, navigation: NAVIGATION, ...options });
const from = (screen: string, url: string): Load => ({
  screen,
  arrange: async (page, baseURL) => {
    await start(page, baseURL);
    const held = await hold(page, url);
    await focusNavigation(page, screen);
    return held;
  },
});

async function myList(page: Page, baseURL: string) {
  const fixture = await start(page, baseURL);
  const control = (id: string, label: string, choices: [string, string][]) => ({
    id, label, kind: 'SingleChoice', required: false, choices: choices.map(([value, label]) => ({ value, label })),
  });
  await page.route('**/library?**', route => route.fulfill({ json: {
    cards: fixture.cards, complete: true,
    controls: [control('type', 'Type', [['all', 'All'], ['movie', 'Movies']]), control('sort', 'Sort by', [['date_added', 'Date added']])],
  } }));
}

const movie = (cards: unknown[]) => ({ json: { item: cards[1], seasons: [], episodes: [], recommendations: cards.slice(2), next_cursor: null } });

async function calendar(page: Page, baseURL: string) {
  const fixture = await installRemoteBackend(page, baseURL, { navigation: NAVIGATION });
  await page.route('**/api/calendar*', route => {
    const month = new URL(route.request().url()).searchParams.get('month');
    return route.fulfill({ json: { complete: true, entries: [11, 12, 20].map(day => ({
      id: `episode-${day}`, date: `${month}-${day}T12:00:00Z`, season: 1, episode: 1, source: 'library', watched: false, card: fixture.cards[0],
    })) } });
  });
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await ready(page);
}

async function series(page: Page, baseURL: string) {
  const fixture = await installRemoteBackend(page, baseURL);
  const show = fixture.cards[0];
  const seasons = [{ season: 1, episode_count: 3, offset: 0 }, { season: 2, episode_count: 3, offset: 3 }];
  await page.route('**/api/meta/**', route => {
    const season = new URL(route.request().url()).searchParams.get('offset') === '3' ? 2 : 1;
    const episodes = [1, 2, 3].map(index => ({
      ...show, parent_identity: show.identity, title: `Season ${season} episode ${index}`,
      identity: { ...show.identity, id: `s${season}e${index}`, episode: { season, episode: index, order: `s${season}e${index}` } },
    }));
    return route.fulfill({ json: { item: show, seasons, episodes, recommendations: [], next_cursor: null } });
  });
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await ready(page);
}

async function choose(page: Page, down: number) {
  await press(page, 'Enter');
  await expect(state(page)).toHaveAttribute('data-tv-overlay', 'choices');
  await press(page, ...Array(down).fill('ArrowDown'));
}

const LOADS: Record<string, Load> = {
  'Movies': from('movie', '**/api/discover?**'),
  'Series': from('series', '**/api/discover?**'),
  'Movies before its filters are known': from('movie', '**/api/discovery-controls**'),
  'My List': { screen: 'library', arrange: async (page, baseURL) => {
    await myList(page, baseURL);
    const held = await hold(page, '**/library?**');
    await focusNavigation(page, 'library');
    return held;
  } },
  'Live': from('live', CHANNELS),
  'Calendar': { screen: 'calendar', arrange: async (page, baseURL) => {
    await calendar(page, baseURL);
    const held = await hold(page, '**/api/calendar*');
    await focusNavigation(page, 'calendar');
    return held;
  } },
  'Search': { screen: 'search', arrange: async (page, baseURL) => {
    await start(page, baseURL);
    const held = await hold(page, '**/api/search?**');
    await openNavigation(page, 'search');
    await focused(page, 'keyboard');
    return held;
  } },
  'Settings': { screen: 'settings', current: true, arrange: async (page, baseURL) => {
    await start(page, baseURL);
    const held = await hold(page, '**/preferences');
    await openNavigation(page, 'profiles');
    await press(page, 'ArrowDown');
    return held;
  } },
  'a section of Settings': { screen: 'settings', known: ['Settings', 'Add-ons'], key: 'ArrowDown', arrange: async (page, baseURL) => {
    await start(page, baseURL);
    await openNavigation(page, 'profiles');
    await press(page, 'ArrowDown', 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'settings');
    const held = await hold(page, '**/api/addons?**');
    for (let tab = SETTINGS_TABS.indexOf('Playback'); tab < SETTINGS_TABS.indexOf('Add-ons') - 1; tab++) {
      await ready(page);
      await press(page, 'ArrowDown');
    }
    await ready(page);
    return held;
  } },
  'Profiles': { screen: 'profiles', current: true, arrange: async (page, baseURL) => {
    await start(page, baseURL);
    const held = await hold(page, '**/api/profiles');
    await openNavigation(page, 'profiles');
    return held;
  } },
  'Home of a chosen profile': { screen: 'home', arrange: async (page, baseURL) => {
    await start(page, baseURL);
    const held = await hold(page, '**/api/bootstrap**');
    await openNavigation(page, 'profiles');
    await press(page, 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'profiles');
    await ready(page);
    return held;
  } },
  'Details of a movie': { screen: 'detail', known: ['One Piece', 'Play'], arrange: async (page, baseURL) => {
    const fixture = await start(page, baseURL);
    await press(page, 'ArrowDown', 'ArrowRight');
    await focused(page, 'rows:1');
    return hold(page, '**/api/meta/**', { answer: movie(fixture.cards) });
  } },
  'Details of a series': { screen: 'detail', known: ['Action, Adventure', 'Play'], arrange: async (page, baseURL) => {
    await series(page, baseURL);
    const held = await hold(page, '**/api/meta/**');
    await press(page, 'ArrowDown');
    return held;
  } },
  'Details of a recommendation': { screen: 'detail', known: ['One Piece'], arrange: async (page, baseURL) => {
    const fixture = await start(page, baseURL);
    await press(page, 'ArrowDown', 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'detail');
    await ready(page);
    await press(page, 'ArrowDown', 'ArrowRight');
    await focused(page, 'episodes:1');
    return hold(page, '**/api/meta/**', { answer: movie(fixture.cards) });
  } },
  'another Live group': { screen: 'live', arrange: async (page, baseURL) => {
    await openLive(page, baseURL);
    const held = await hold(page, CHANNELS, { matches: url => url.searchParams.get('group_id') === 'group-1' });
    await choose(page, 2);
    return held;
  } },
  'another genre': { screen: 'movie', known: ['Catalog: Popular'], arrange: async (page, baseURL) => {
    await start(page, baseURL);
    await openNavigation(page, 'movie');
    await ready(page);
    await press(page, 'ArrowRight', 'ArrowRight');
    const held = await hold(page, '**/api/discover?**', { matches: url => url.search.includes('action') });
    await choose(page, 1);
    return held;
  } },
  'another kind in My List': { screen: 'library', known: ['Type:', 'Movies', 'Clear'], arrange: async (page, baseURL) => {
    await myList(page, baseURL);
    await openNavigation(page, 'library');
    await ready(page);
    await focused(page, 'library-controls:0');
    const held = await hold(page, '**/library?**', { matches: url => url.searchParams.get('type') === 'movie' });
    await choose(page, 1);
    return held;
  } },
  'another season': { screen: 'detail', known: ['Episodes', 'Season 2'], arrange: async (page, baseURL) => {
    await series(page, baseURL);
    await press(page, 'ArrowDown', 'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-screen', 'detail');
    await ready(page);
    await press(page, 'ArrowDown', 'ArrowUp');
    await focused(page, 'seasons:0');
    const held = await hold(page, '**/api/meta/**', { matches: url => url.searchParams.get('offset') === '3' });
    await choose(page, 1);
    return held;
  } },
  'another month': { screen: 'calendar', arrange: async (page, baseURL) => {
    await calendar(page, baseURL);
    await openNavigation(page, 'calendar');
    await ready(page);
    await press(page, ...Array(6).fill('ArrowLeft'));
    await focused(page, 'calendar-days:0');
    return hold(page, '**/api/calendar*');
  } },
};

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) test.describe(`at ${viewport.width}`, () => {
  test.use({ viewport });
  for (const [name, { screen, arrange, known = [], current = false, key = 'Enter' }] of Object.entries(LOADS)) test(`${name} ${current ? 'shows what it has' : 'takes shape'} on the press`, async ({ page, baseURL }) => {
    const held = await arrange(page, baseURL!);
    const before = await drawn(page);
    await pressInOneFrame(page, key);
    await firstFrame(page);
    const loading = await drawn(page);
    await expect(state(page)).toHaveAttribute('data-tv-screen', screen);
    await held.asked();
    const waiting = await drawn(page);
    held.release();
    await ready(page);
    await expect.poll(async () => (await drawn(page)).skeleton).toEqual([]);
    const loaded = await drawn(page);

    if (current) {
      expect(loading.skeleton).toEqual([]);
      expect(loading.texts).toEqual(loaded.texts);
      return;
    }
    expect(loading.skeleton.length, 'skeleton on the first frame').toBeGreaterThan(0);
    expect(loading.texts.filter(text => PLACEHOLDER_COPY.test(text)), 'words in place of a shape').toEqual([]);
    expect(loading.texts, 'what is known already').toEqual(expect.arrayContaining(known));
    expect(loading.texts.filter(text => CONTENT.test(text) && !known.includes(text)), 'content that has not arrived').toEqual([]);
    expect(before.texts.filter(text => loading.texts.includes(text) && !loaded.texts.includes(text)), 'left over from the previous page').toEqual([]);
    expect([waiting.texts, waiting.skeleton], 'the page while it waits').toEqual([loading.texts, loading.skeleton]);
    const arrived = [...loaded.texts, ...loaded.images].filter(item => !loading.texts.includes(item) && !loading.images.includes(item));
    expect(arrived.length, 'arrived').toBeGreaterThan(0);
    const shape = shapeOf(loading);
    if (screen === 'movie') expect(shape).toBe('96,212,1488,578');
    if (screen === 'series') expect(shape).toBe('60,212,1350,680');
    if (screen === 'library') expect(shape).toBe('96,208,1084,470');
    expect(loaded.boxes, 'content in the place its shape held').toContain(shape);
  });
});

const withoutWebGl = (page: Page) => page.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...rest: any[]) {
    return type.includes('webgl') ? null : original.apply(this, [type, ...rest] as any);
  } as typeof original;
});

for (const renderer of ['WebGL', 'Canvas']) for (const name of ['Movies', 'Details of a series']) for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`${renderer}: ${name} ${reducedMotion === 'reduce' ? 'replaces its skeleton at once with reduced motion' : 'fades in over its skeleton'}`, async ({ page, baseURL }) => {
    if (renderer === 'Canvas') await withoutWebGl(page);
    await page.emulateMedia({ reducedMotion });
    await page.clock.install();
    const held = await LOADS[name].arrange(page, baseURL!);
    await press(page, 'Enter');
    await held.asked();
    await expect.poll(async () => (await drawn(page)).shapeIds.length, 'skeleton on screen').toBeGreaterThan(0);
    const waiting = await drawn(page);
    await pauseClock(page);
    await page.clock.runFor(16);
    held.release();
    const frames: Awaited<ReturnType<typeof drawn>>[] = [];
    await expect.poll(async () => {
      await page.clock.runFor(16);
      return frames[frames.push(await drawn(page)) - 1].skeleton;
    }, { intervals: [10] }).toEqual([]);
    const fading = frames.map(frame => frame.opacity).filter(opacity => opacity > 0 && opacity < 1);
    if (reducedMotion === 'reduce') expect(fading).toEqual([]);
    else expect(fading.length).toBeGreaterThan(5);
    expect(fading).toEqual([...fading].sort((a, b) => b - a));
    for (const frame of frames.slice(0, -1)) expect(frame.shapeIds, 'the same shapes until they are gone').toEqual(waiting.shapeIds);
    await page.clock.runFor(16);
    expect((await drawn(page)).opaque, 'content fully there in the place its shape held').toContain(shapeOf(waiting));
  });
}
