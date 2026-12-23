import { createRoot, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@solidtv/solid/primitives", () => ({ suppressKeyUntilRelease: vi.fn() }));
import { suppressKeyUntilRelease } from "@solidtv/solid/primitives";
import { createCalendarScene } from "../../src/tv-solid/remote/calendar-scene";
import { CALENDAR_HEADER_CONTROLS } from "../../src/tv-solid/remote/calendar-model";
import { createLandingScene } from "../../src/tv-solid/remote/landing-scene";
import { createNavigationScene } from "../../src/tv-solid/remote/navigation-scene";
import { createCalendarNavigation } from "../../src/tv-solid/remote/navigation/calendar";
import { createDetailNavigation } from "../../src/tv-solid/remote/navigation/detail";
import { createHeroNavigation } from "../../src/tv-solid/remote/navigation/hero";
import { createHomeRowsNavigation } from "../../src/tv-solid/remote/navigation/home";
import { createSearchNavigation } from "../../src/tv-solid/remote/navigation/search";
import { createSessionScene } from "../../src/tv-solid/remote/session-scene";
import type { CalendarSnapshot, Card, Detail, Home, Row } from "../../src/tv-solid/remote/types";
import { stubs } from "./landing-fixture";

const DOWN = [0, 1] as const, UP = [0, -1] as const, LEFT = [-1, 0] as const, RIGHT = [1, 0] as const;

let dispose = () => {};
beforeEach(() => { vi.mocked(suppressKeyUntilRelease).mockClear(); });
afterEach(() => { dispose(); });
const rooted = <T>(build: () => T) => createRoot(stop => { dispose = stop; return build(); });

function remote(options: {
  screen: string; zone: string; control: string;
  count: (zone: string) => number;
  position?: () => unknown[];
  route: (focus: ReturnType<typeof focusOf>) => (dx: number, dy: number) => void;
}) {
  const focus = focusOf(options.screen, options.zone);
  const { screen, zone, setZone, column, setColumn, row } = focus;
  const page = { covered: false, paging: false, drawn: true };
  const landing = createLandingScene({
    screen, zone, setZone, column, setColumn,
    position: () => [screen(), zone(), column(), row(), ...(options.position?.() ?? [])].join(),
    count: options.count,
    drawn: control => control === "nav" || page.drawn,
    pageControl: () => (page.drawn ? { zone: options.control, column: 0 } : { zone: "nav", column: 1 }),
    paging: () => page.paging,
    covered: () => page.covered,
    route: options.route(focus),
  });
  const press = ([dx, dy]: readonly [number, number], event?: KeyboardEvent) => {
    landing.drop();
    landing.press(dx, dy, event);
  };
  const load = (replaces = false, signal = new AbortController().signal) => landing.begin(signal, replaces);
  return { ...focus, page, landing, load, press, at: () => `${zone()}:${column()}` };
}

function focusOf(startScreen: string, startZone: string) {
  const [screen, setScreen] = createSignal(startScreen);
  const [zone, setZone] = createSignal(startZone);
  const [column, setColumn] = createSignal(0);
  const [row, setRow] = createSignal(0);
  return { screen, setScreen, zone, setZone, column, setColumn, row, setRow };
}

function live(zone = "live-groups", rows = 0) {
  const list = { rows };
  const order = ["nav", "live-groups", "content"];
  const page = remote({
    screen: "live", zone, control: "live-groups",
    count: region => (region === "content" ? list.rows : 0),
    route: ({ zone, setZone, column, setColumn }) => (dx, dy) => {
      if (zone() === "content" && (dy > 0 || column())) {
        setColumn(Math.max(0, Math.min(list.rows - 1, column() + dy)));
        return;
      }
      if (dx) setColumn(Math.max(0, Math.min(3, column() + dx)));
      const next = order[order.indexOf(zone()) + dy];
      if (dy && next) { setZone(next); setColumn(0); }
    },
  });
  return { ...page, list };
}

describe("a press while content loads", () => {
  it("reaches the page as it is when nothing loads", () => {
    const page = rooted(() => live("live-groups", 3));
    page.press(DOWN);
    expect(page.at()).toBe("content:0");
  });

  it("is kept towards missing content and answered once on arrival", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.press(DOWN);
    expect(page.at()).toBe("live-groups:0");
    page.list.rows = 3;
    arrival.land();
    expect(page.at()).toBe("content:0");
    arrival.land();
    page.press(DOWN);
    expect(page.at()).toBe("content:1");
  });

  it("still moves between the controls and only the last one counts", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.press(DOWN);
    page.press(RIGHT);
    expect(page.at()).toBe("live-groups:1");
    page.list.rows = 3;
    arrival.land(() => { page.setColumn(0); });
    expect(page.at()).toBe("live-groups:1");
  });

  it("is forgotten when another key drops it", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.press(DOWN);
    page.landing.drop();
    page.list.rows = 3;
    arrival.land();
    expect(page.at()).toBe("live-groups:0");
  });

  it("enters rows that stay, but not rows that are being replaced", () => {
    const page = rooted(() => live("live-groups", 3));
    page.load();
    page.press(DOWN);
    expect(page.at()).toBe("content:0");
    page.press(UP);
    const arrival = page.load(true);
    page.press(DOWN);
    expect(page.at()).toBe("live-groups:0");
    arrival.land();
    expect(page.at()).toBe("content:0");
  });

  it("goes from the navigation to the page's own control first", () => {
    const page = rooted(() => live("nav"));
    page.load();
    page.press(DOWN);
    expect(page.at()).toBe("live-groups:0");
  });

  it("leaves content that is missing for the page's control", () => {
    const page = rooted(() => live("content"));
    const arrival = page.load();
    page.press(UP);
    expect(page.at()).toBe("live-groups:0");
    page.press(UP);
    page.list.rows = 3;
    arrival.land(() => { page.setZone("content"); });
    expect(page.at()).toBe("nav:0");
  });

  it("waits out controls that the answer brings along", () => {
    const load = (presses: readonly (readonly [number, number])[], zone?: string) => {
      const page = rooted(() => live(zone));
      page.page.drawn = false;
      const arrival = page.load();
      for (const press of presses) page.press(press);
      const before = page.at();
      page.page.drawn = true;
      page.list.rows = 3;
      arrival.land(() => { page.setZone("live-groups"); page.setColumn(0); });
      const after = page.at();
      dispose();
      return [before, after];
    };
    expect(load([DOWN])).toEqual(["live-groups:0", "content:0"]);
    expect(load([RIGHT])).toEqual(["live-groups:0", "live-groups:0"]);
    expect(load([RIGHT, DOWN], "nav")).toEqual(["nav:1", "content:0"]);
    expect(load([UP])).toEqual(["nav:1", "nav:1"]);
  });

  it("does nothing when the answer is empty", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.press(DOWN);
    arrival.land();
    expect(page.at()).toBe("live-groups:0");
  });

  it("is not answered after the load fails", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.press(DOWN);
    arrival.end();
    page.list.rows = 3;
    arrival.land();
    expect(page.at()).toBe("live-groups:0");
  });

  it("is routed as usual once the load is aborted", () => {
    const page = rooted(() => live());
    const request = new AbortController();
    const arrival = page.load(true, request.signal);
    page.press(DOWN);
    request.abort();
    page.list.rows = 3;
    arrival.land(() => { page.setColumn(3); });
    expect(page.at()).toBe("live-groups:0");
    page.press(DOWN);
    expect(page.at()).toBe("content:0");
  });

  it("is not answered on another page, under a dialog or by an older load", () => {
    const page = rooted(() => live());
    let arrival = page.load();
    page.press(DOWN);
    page.list.rows = 3;
    page.setScreen("movie");
    arrival.land();
    expect(page.at()).toBe("live-groups:0");

    page.setScreen("live");
    page.list.rows = 0;
    arrival = page.load();
    page.press(DOWN);
    page.list.rows = 3;
    page.page.covered = true;
    arrival.land();
    expect(page.at()).toBe("live-groups:0");

    page.page.covered = false;
    page.list.rows = 0;
    const older = page.load();
    const newer = page.load();
    page.press(DOWN);
    page.list.rows = 3;
    older.land();
    expect(page.at()).toBe("live-groups:0");
    newer.land();
    expect(page.at()).toBe("content:0");
  });

  it("is not kept while the page fetches its own next items", () => {
    const page = rooted(() => live());
    const arrival = page.load();
    page.page.paging = true;
    page.press(DOWN);
    page.page.paging = false;
    page.list.rows = 3;
    arrival.land();
    expect(page.at()).toBe("live-groups:0");
  });
});

describe("the page is waiting", () => {
  it("from the request until its answer, its failure or its end", () => {
    const page = rooted(() => live()), scope = new AbortController();
    const seen = [page.landing.waiting()];
    const first = page.load();
    seen.push(page.landing.waiting());
    first.land();
    seen.push(page.landing.waiting());
    const failed = page.load();
    failed.end();
    seen.push(page.landing.waiting());
    page.load(false, scope.signal);
    seen.push(page.landing.waiting());
    scope.abort();
    seen.push(page.landing.waiting());
    expect(seen).toEqual([false, true, false, false, true, false]);
  });

  it("for the newest request only", () => {
    const page = rooted(() => live()), older = page.load(), newer = page.load();
    older.land();
    older.end();
    expect(page.landing.waiting()).toBe(true);
    newer.end();
    expect(page.landing.waiting()).toBe(false);
  });
});

describe("an arrival", () => {
  it("places the focus unless the viewer moved it to a control that is still there", () => {
    const page = rooted(() => live("live-groups"));
    page.load().land(() => { page.setColumn(2); });
    expect(page.at()).toBe("live-groups:2");

    let arrival = page.load();
    page.press(UP);
    arrival.land(() => { page.setZone("live-groups"); });
    expect(page.at()).toBe("nav:0");

    page.setZone("live-groups");
    arrival = page.load();
    page.press(RIGHT);
    page.page.drawn = false;
    arrival.land(() => { page.setZone("content"); page.setColumn(0); });
    expect(page.at()).toBe("content:0");
  });

  it("stops a held key only where it would run on", () => {
    const page = rooted(() => live());
    const held = { key: "ArrowDown" } as KeyboardEvent;
    let arrival = page.load();
    page.press(DOWN, held);
    page.list.rows = 3;
    arrival.land();
    expect(suppressKeyUntilRelease).toHaveBeenCalledExactlyOnceWith(held);

    page.setZone("nav");
    arrival = page.load();
    page.press(RIGHT, { key: "ArrowRight" } as KeyboardEvent);
    arrival.land();
    expect(suppressKeyUntilRelease).toHaveBeenCalledTimes(1);
  });
});

const card = (id: string) => ({ identity: { kind: "series", id, ids: [] }, provider_id: "addon:1", title: id, badges: [] }) as Card;
const shelf = (id: string) => ({ id, title: id, cards: [card(id)] }) as unknown as Row;

describe("Home rows that arrive after the first ones", () => {
  async function boot(rows: Row[], presses: readonly (readonly [number, number])[], meanwhile: (home: Home) => Home | undefined = home => home) {
    let answer!: (value: { rows: Row[]; complete: boolean }) => void;
    const [home, setHome] = createSignal<Home>();
    const page = rooted(() => remote({
      screen: "home", zone: "hero", control: "hero",
      count: () => home()?.rows.length ?? 0,
      route: focus => {
        const hero = createHeroNavigation(stubs({
          focus, row: focus.setRow, homeNavIndex: () => 0,
          home: { rows: () => home()!.rows, resolve: () => 0, remember: () => {} },
        }));
        const shelves = createHomeRowsNavigation(stubs({
          focus, row: { index: focus.row, set: focus.setRow }, rows: () => home()!.rows, resolve: () => 0,
        }));
        return (dx, dy) => (focus.zone() === "hero" ? hero(dx, dy, "home") : shelves(dx, dy));
      },
    }));
    const session = createSessionScene(stubs({
      landing: page.landing, setHome, setScreen: page.setScreen, setZone: page.setZone,
      setColumn: page.setColumn, setRow: page.setRow,
      scopeSignal: () => new AbortController().signal,
      api: stubs({
        profile: "1", v4Supported: true, nextHomeRowOffset: rows.length, lastDiscoverySummary: undefined,
        controls: async () => ({}), homeRowsV4: () => new Promise(resolve => { answer = resolve; }),
      }),
    }));
    session.applyBootstrap(stubs({ home: { rows, featured: [], hero: null }, preferences: undefined, revisions: {} }));
    for (const press of presses) page.press(press);
    const before = `${page.zone()}:${page.row()}`;
    setHome(current => meanwhile(current!));
    answer({ rows: [shelf("late")], complete: true });
    await new Promise(resolve => { setTimeout(resolve); });
    return { before, after: `${page.zone()}:${page.row()}`, rows: home()?.rows };
  }

  it("answer Down from the hero", async () => {
    expect(await boot([], [DOWN])).toMatchObject({ before: "hero:0", after: "rows:0" });
  });

  it("answer Down from the last row", async () => {
    expect(await boot([shelf("first")], [DOWN, DOWN])).toMatchObject({ before: "rows:0", after: "rows:1" });
  });

  it("leave the focus alone without a kept press", async () => {
    expect(await boot([shelf("first")], [DOWN, DOWN, UP])).toMatchObject({ before: "hero:0", after: "hero:0" });
  });

  it("join Home as it is now", async () => {
    const watched = { ...shelf("continue"), cards: [card("watched-since")] } as Row;
    const longer = { ...shelf("first"), cards: [card("first"), card("next-page")] } as Row;
    const { rows } = await boot([shelf("continue"), shelf("first")], [], home => ({ ...home, rows: [watched, longer] }));
    expect(rows).toEqual([watched, longer, shelf("late")]);
  });

  it("aren't added twice, nor to a Home that is gone", async () => {
    const both = [shelf("first"), shelf("late")];
    expect((await boot([shelf("first")], [], home => ({ ...home, rows: both }))).rows).toEqual(both);
    expect((await boot([shelf("first")], [], () => undefined)).rows).toBeUndefined();
  });
});

describe("Details recommendations that arrive after the title", () => {
  async function open(presses: readonly (readonly [number, number])[], meanwhile: (title: Detail) => Detail = title => title) {
    let answer!: (value: Card[]) => void;
    const [detail, setDetail] = createSignal<Detail>();
    const recommendations = () => detail()?.recommendations.length ?? 0;
    const page = rooted(() => remote({
      screen: "home", zone: "rows", control: "hero",
      count: recommendations,
      route: focus => {
        const hero = createHeroNavigation(stubs({
          focus, row: focus.setRow, detail: { hasEpisodes: () => false, recommendations, seasons: () => 0 },
        }));
        const below = createDetailNavigation(stubs({
          focus, season: { index: () => 0, count: () => 0 }, recommendations,
          episodes: { enabled: () => false, count: () => 0, cursor: () => undefined },
        }));
        return (dx, dy) => { if (focus.zone() === "hero") hero(dx, dy, "detail"); else below(dx, dy); };
      },
    }));
    const navigation = createNavigationScene(stubs({
      landing: page.landing, screen: page.screen, setScreen: page.setScreen, zone: page.zone, setZone: page.setZone,
      setDetail, resetScope: () => new AbortController().signal,
      api: stubs({
        v4Supported: true, titleAction: async () => ({ card: card("title"), label: "Watch", resume: false, source_selection: "best" }),
        detailV4: async () => ({ detail: { item: card("title"), seasons: [], episodes: [], recommendations: [] }, recommendationsDeferred: true }),
        detailRecommendationsV4: () => new Promise(resolve => { answer = resolve; }),
      }),
    }));
    await navigation.openDetail(card("title"));
    for (const press of presses) page.press(press);
    expect(page.at()).toBe("hero:0");
    setDetail(current => meanwhile(current!));
    answer([card("next")]);
    await vi.waitFor(() => expect(recommendations()).toBe(1));
    return { at: page.at(), detail: detail()! };
  }

  it("answer Down from the actions", async () => { expect((await open([DOWN])).at).toBe("episodes:0"); });
  it("leave the focus alone after a later press", async () => { expect((await open([DOWN, LEFT])).at).toBe("hero:0"); });

  it("join the season the viewer chose meanwhile", async () => {
    const chosen = { episodes: [card("s2e1"), card("s2e2")], next_cursor: "more" };
    const { detail } = await open([], title => ({ ...title, ...chosen }));
    expect(detail).toMatchObject({ ...chosen, recommendations: [card("next")] });
  });
});

describe("Search results that arrive in two halves", () => {
  function search() {
    const found = { titles: 0, channels: 0 };
    const region = (count: () => number) => ({ count, error: () => "", remembered: () => 0, remember: () => {}, move: () => {} });
    const page = rooted(() => remote({
      screen: "search", zone: "keyboard", control: "keyboard",
      count: zone => (zone === "content" ? found.titles : zone === "search-channels" ? found.channels : 0),
      route: focus => createSearchNavigation({
        focus, keyboard: { index: () => 7, set: () => 7 }, navIndex: () => 0,
        media: { ...region(() => found.titles), needsRetry: () => false, available: () => true, moveRow: () => false },
        channels: region(() => found.channels),
      }),
    }));
    return { ...page, found };
  }

  it("answer Right with whichever half is first", () => {
    for (const [half, zone] of [["titles", "content"], ["channels", "search-channels"]] as const) {
      const page = search();
      const arrival = page.load();
      page.press(RIGHT);
      expect(page.zone()).toBe("keyboard");
      page.found[half] = 2;
      arrival.land();
      expect(page.at()).toBe(`${zone}:0`);
      dispose();
    }
  });

  it("let Right reach the channels while the titles still load", () => {
    const page = search();
    page.found.channels = 2;
    page.load();
    page.press(RIGHT);
    expect(page.at()).toBe("search-channels:0");
  });
});

describe("the calendar header while a month loads", () => {
  const entries = ["2026-12-11", "2026-12-20"].map(date => ({ id: date, date: `${date}T12:00:00Z`, card: card(date) }));

  async function openMonth(presses: readonly (readonly [number, number])[]) {
    let answer!: (value: CalendarSnapshot) => void;
    const { page, calendar, navigation } = rooted(() => {
      const calendar = createCalendarScene();
      const page = remote({
        screen: "home", zone: "nav", control: "calendar-days",
        count: () => calendar.entries().length,
        position: () => [calendar.headerFocus(), calendar.day(), calendar.entry()],
        route: focus => createCalendarNavigation({
          focus, navIndex: () => 0,
          header: { index: calendar.headerFocus, set: calendar.setHeaderFocus, count: () => CALENDAR_HEADER_CONTROLS + calendar.days().length },
          days: { index: calendar.day, set: calendar.setDay, count: () => calendar.days().length },
          entries: { index: calendar.entry, set: calendar.setEntry, count: () => calendar.entries().length },
        }),
      });
      const navigation = createNavigationScene(stubs({
        landing: page.landing, screen: page.screen, setScreen: page.setScreen, zone: page.zone, setZone: page.setZone,
        setColumn: page.setColumn, setRow: page.setRow,
        resetScope: () => new AbortController().signal,
        setCalendar: calendar.setSnapshot, setCalendarDay: calendar.setDay, setCalendarEntry: calendar.setEntry,
        calendarMonth: calendar.month, setCalendarMonth: calendar.setMonth, adoptCalendar: calendar.adopt,
        calendarHeader: { index: calendar.headerFocus, set: calendar.setHeaderFocus },
        api: stubs({ calendar: () => new Promise(resolve => { answer = resolve; }) }),
      }));
      return { page, calendar, navigation };
    });
    const opened = navigation.navigate("calendar");
    for (const press of presses) page.press(press);
    answer({ entries, complete: true } as unknown as CalendarSnapshot);
    await opened;
    return { zone: page.zone(), header: calendar.headerFocus() };
  }

  it("keeps the arrow the viewer moved to", async () => {
    expect(await openMonth([LEFT])).toEqual({ zone: "calendar-days", header: 0 });
  });

  it("starts on a day of the month when nothing was pressed", async () => {
    const { zone, header } = await openMonth([]);
    expect(zone).toBe("calendar-days");
    expect(header).toBeGreaterThanOrEqual(CALENDAR_HEADER_CONTROLS);
  });

  it("answers Down with the day's first episode", async () => {
    expect((await openMonth([DOWN])).zone).toBe("calendar-list");
  });
});
