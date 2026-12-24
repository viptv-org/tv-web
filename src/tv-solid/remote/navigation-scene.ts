import { batch, type Accessor, type Setter } from "solid-js";
import type { RemoteTvApi } from "./api";
import { stremioHome } from "./stremio-home";
import { openingList, selections } from "./discovery-types";
import { initialSeasonIndex, seasonEpisodes } from "./seasons";
import { keepRecommendations } from "./known-recommendations";
import { lookupSelector } from "./api";
import { titleCard } from "./presentation-card";
import { calendarMonthKey } from "./calendar-model";
import type { CalendarSnapshot, Card, Catalog, Controls, Detail, Home, Management, Page, Row, TitleAction } from "./types";
import { isCatalogScreen, type Screen } from "./app-types";
import { catalogList, stopIndex, type CatalogList } from "./home-see-all";
import { SETTINGS_TABS } from "./settings/groups";
import type { Arrival, LandingScene } from "./landing-scene";


export interface HistoryEntry {
  screen: Screen;
  zone: string;
  column: number;
  row: number;
  selected?: Card;
  title?: Card;
  detail?: Detail;
  detailAction?: TitleAction;
  seasonIndex: number;
  page?: Page;
  focusKey?: string;
  rowId?: string;
  stale?: boolean;
}

/** How the app gets from one screen to another, and how it comes back.
 *
 * The history stack is the only record of where the viewer was. Every entry
 * carries the *facts* needed to rebuild that screen — the row and focus key, the
 * selected card, the season — and a `stale` flag that says the data behind it
 * must be re-requested. Restoring is therefore a rebuild, never a cache hit, so
 * a returning screen cannot show a list that has since changed.
 */
export function createNavigationScene(options: {
  api: RemoteTvApi;
  platform: string;
  screen: Accessor<Screen>;
  setScreen: Setter<Screen>;
  zone: Accessor<string>;
  setZone: Setter<string>;
  column: Accessor<number>;
  setColumn: Setter<number>;
  row: Accessor<number>;
  setRow: Setter<number>;
  setHeroAction: Setter<number>;
  loading: Accessor<boolean>;
  setLoading: Setter<boolean>;
  home: Accessor<Home | undefined>;
  setHome: Setter<Home | undefined>;
  page: Accessor<Page>;
  setPage: Setter<Page>;
  detail: Accessor<Detail | undefined>;
  setDetail: Setter<Detail | undefined>;
  selected: Accessor<Card | undefined>;
  setSelected: Setter<Card | undefined>;
  title: Accessor<Card | undefined>;
  setTitle: Setter<Card | undefined>;
  /** Cards on the current page that may be the series an episode belongs to. */
  nearby: () => readonly (Card | undefined)[];
  /** Playback or a dialog holds the screen, so a title may not take it back. */
  covered: Accessor<boolean>;
  setDetailAction: Setter<TitleAction | undefined>;
  setSeasonIndex: Setter<number>;
  setControls: Setter<Controls | undefined>;
  adoptDiscoveryControls?: (controls: Controls, replace?: boolean) => void;
  setCatalog: Setter<Catalog | undefined>;
  setFilters: Setter<Record<string, string[]>>;
  setManagement: Setter<Management | undefined>;
  setCalendarDay: Setter<number>;
  setCalendarEntry: Setter<number>;
  setCalendar: Setter<CalendarSnapshot | undefined>;
  calendarMonth?: Accessor<string>;
  setCalendarMonth?: Setter<string>;
  adoptCalendar?: (
    snapshot: CalendarSnapshot | undefined,
    month: string,
    options?: { preserveFocus?: boolean; headerSlot?: number },
  ) => void;
  calendarHeader: { index: Accessor<number>; set: Setter<number> };
  landing: Pick<LandingScene, "begin" | "waiting">;
  navs: Accessor<readonly { id: string }[]>;
  resetScope: () => AbortSignal;
  /** Rebuild Home's remembered row and column. */
  remember: () => void;
  rememberHomeRow: () => void;
  contentFocus: { clear: () => void };
  focusIndex: (cards: readonly Card[], key: string | undefined, fallback: number) => number;
  browseQuery: () => Record<string, unknown>;
  /** The whole first library load, including its default sort. */
  loadLibraryFirst: () => Promise<Page>;
  libraryControlCount: () => number;
  search: Accessor<string>;
  updateSearch: (value: string, immediate?: boolean) => void;
  searchMediaPending: Accessor<boolean>;
  searchChannelsPending: Accessor<boolean>;
  liveScene: { loadFirstPage: (signal: AbortSignal) => Promise<void> };
  setPrograms: Setter<Record<string, unknown>>;
  setGuideInfo: Setter<Record<string, unknown>>;
  adoptChannelWindow: (pages: never[], searching?: boolean, replace?: boolean) => void;
  loadSettings: (tab: number, signal: AbortSignal) => Promise<void>;
  player: { stop: () => Promise<void> };
  signal: () => AbortSignal;
  fail: (error: unknown) => void;
  retry: (work: () => void) => void;
}) {
  const history: HistoryEntry[] = [];
  let opening: AbortSignal | undefined;

  function settleTitle(signal: AbortSignal): void {
    if (opening !== signal) return;
    opening = undefined;
    options.setLoading(false);
  }

  /** Playback takes over the loading state while the title goes on loading behind it. */
  function releaseTitle(): boolean {
    const held = !!opening && !opening.aborted;
    opening = undefined;
    return held;
  }

  /** Finishes a title whose load failed or was dropped while something covered it. */
  function resumeTitle(): void {
    if (options.screen() !== "detail" || options.detail() || !options.selected() || options.landing.waiting()) return;
    void restore({
      screen: "detail", zone: options.zone(), column: options.column(), row: options.row(),
      selected: options.selected(), title: options.title(), seasonIndex: 0, stale: true,
    });
  }

  function invalidate() {
    for (const entry of history) {
      entry.stale = true;
      entry.page = undefined;
      entry.detail = undefined;
      entry.detailAction = undefined;
      if (entry.selected) entry.selected = lookupSelector(entry.selected);
    }
  }

  async function restore(previous: HistoryEntry): Promise<void> {
    // Navigation out of the player is an exit from playback.
    if (options.screen() === "player") void options.player.stop();
    if ((isCatalogScreen(previous.screen) || ["search", "live", "calendar", "library"].includes(previous.screen)) &&
      !options.navs().some(item => item.id === previous.screen)) {
      history.length = 0;
      await navigate("home");
      return;
    }
    const signal = options.resetScope();
    batch(() => {
      options.setScreen(previous.screen);
      options.setZone(previous.zone);
      options.setColumn(previous.column);
      options.setRow(previous.row);
      options.setSelected(previous.selected);
      options.setTitle(previous.title);
      options.setDetail(previous.detail);
      options.setDetailAction(previous.detailAction);
      options.setSeasonIndex(previous.seasonIndex);
      options.setPage(previous.page ?? { cards: [], complete: true });
      options.setLoading(!!previous.stale);
    });
    if (previous.screen === "search") {
      if (previous.stale || options.searchMediaPending() || options.searchChannelsPending())
        options.updateSearch(options.search(), true);
      return;
    }
    if (!previous.stale) return;
    options.retry(() => void restore(previous));
    const arrival = options.landing.begin(signal);
    let superseded = false;
    try {
      if (previous.screen === "home") {
        const rows = options.home()?.rows ?? [];
        const nextRow = Math.max(0, rows.findIndex(row => row.id === previous.rowId));
        options.setRow(nextRow);
        if (previous.zone === "rows")
          options.setColumn(stopIndex(rows[nextRow], previous.focusKey, previous.column));
      } else if (previous.screen === "detail" && previous.selected) {
        let [value, intent] = await Promise.all([
          options.api.detail(previous.selected, "0", signal),
          options.api.titleAction(previous.selected, false, signal),
        ]);
        const index = previous.seasonIndex < value.seasons.length
          ? previous.seasonIndex
          : initialSeasonIndex(value, previous.selected, intent);
        const season = value.seasons[index];
        if (season && season.offset !== 0 &&
          !value.episodes.some(card => card.identity.episode?.season === season.season))
          value = keepRecommendations(value, await options.api.detail(previous.selected, String(season.offset), signal));
        if (signal.aborted) return;
        batch(() => {
          options.setDetail(value);
          options.setDetailAction(intent);
          options.setSeasonIndex(index);
          arrival.land(() => {
            if (previous.zone !== "episodes" && previous.zone !== "recommendations") return;
            const cards = previous.zone === "recommendations" || !(value.seasons.length || value.episodes.length)
              ? value.recommendations
              : seasonEpisodes(value, index);
            if (!cards.length) options.setZone("hero");
            options.setColumn(cards.length ? options.focusIndex(cards, previous.focusKey, previous.column) : 0);
          });
        });
      } else if (previous.screen === "live") {
        await options.liveScene.loadFirstPage(signal);
      } else if (previous.screen === "calendar") {
        const targetMonth = options.calendarMonth?.() ?? calendarMonthKey();
        const value = await options.api.calendar({ month: targetMonth }, signal);
        if (signal.aborted) return;
        if (options.adoptCalendar) {
          options.adoptCalendar(value, targetMonth, { preserveFocus: true });
        } else {
          options.setCalendar(value);
        }
        arrival.land();
      } else if (isCatalogScreen(previous.screen) || previous.screen === "library") {
        const value = previous.screen === "library"
          ? await options.loadLibraryFirst()
          : await options.api.discover(options.browseQuery() as never, signal);
        batch(() => {
          options.setPage(value);
          arrival.land(() => {
            if (previous.zone === "content")
              options.setColumn(options.focusIndex(value.cards, previous.focusKey, previous.column));
          });
        });
      }
    } catch (error) {
      superseded = error instanceof DOMException && error.name === "AbortError";
      options.fail(error);
    } finally {
      arrival.end();
      if (!signal.aborted && !superseded) options.setLoading(false);
    }
  }

  async function openCatalog(row: Row): Promise<void> {
    const list = catalogList(row);
    if (!list) return;
    options.remember();
    await navigate(list.type, { ...list, name: row.title });
  }

  async function navigate(target: Screen, list?: CatalogList & { name: string }): Promise<void> {
    if (options.zone() === "nav") history.length = 0;
    // Navigation out of the player is an exit from playback.
    if (options.screen() === "player") void options.player.stop();
    options.contentFocus.clear();
    const signal = options.resetScope();
    if (target === "settings") {
      batch(() => {
        options.setScreen(target);
        options.setZone("settings-nav");
        options.setColumn(0);
        options.setRow(0);
      });
      try {
        await options.loadSettings(SETTINGS_TABS.indexOf("Playback"), signal);
      } catch (e) {
        options.fail(e);
      }
      return;
    }
    const arrival = batch(() => {
      options.setScreen(target);
      if (isCatalogScreen(target) || ["calendar", "library", "search", "live"].includes(target))
        options.setPage({ cards: [], complete: true });
      if (isCatalogScreen(target)) {
        options.setControls(undefined);
        options.setCatalog(undefined);
        options.setFilters({});
      }
      if (target === "live") {
        options.adoptChannelWindow([]);
        options.setPrograms({});
        options.setGuideInfo({});
      }
      options.setColumn(0);
      options.setRow(0);
      options.setZone(target === "home" ? "hero"
        : target === "profiles" ? "profiles"
          : target === "library" && options.libraryControlCount() ? "library-controls"
            : target === "calendar" ? "calendar-days"
              : isCatalogScreen(target) ? "filters" : "content");
      options.setHeroAction(0);
      if (target === "calendar") {
        options.calendarHeader.set(1);
        options.setCalendarMonth?.(calendarMonthKey());
        options.setCalendar(undefined);
      }
      return options.landing.begin(signal);
    });
    options.retry(() => void navigate(target, list));
    try {
      if (target === "home") {
        if (options.home() && options.api.v4Supported) {
          // Home is already loaded and revision polling keeps it fresh; avoid redundant full reload.
        } else {
          if (!options.home()) options.setLoading(true);
          options.setHome(stremioHome(await options.api.home(signal)));
          arrival.land();
        }
      } else if (target === "profiles") {
        options.setManagement(await options.api.profiles(signal));
      } else if (isCatalogScreen(target)) {
        options.setLoading(true);
        options.setPage({ cards: [], complete: true });
        if (options.api.v4Supported) {
          const { controls: result, page: browsePage } = await options.api.browseV4(target,
            list ? { catalog: list.catalog, addon_id: list.addon_id, values: list.values.length ? list.values : undefined } : {}, signal);
          if (signal.aborted) return;
          if (result) {
            options.setControls(result);
            options.adoptDiscoveryControls?.(result, false);
            const { catalog, filters: initialFilters } = openingList(result, target, list);
            options.setCatalog(catalog);
            options.setFilters(initialFilters);
          }
          options.setPage(browsePage);
        } else {
          const result = await options.api.controls(target, signal);
          options.setControls(result);
          options.adoptDiscoveryControls?.(result, false);
          const { catalog, filters: initialFilters } = openingList(result, target, list);
          options.setCatalog(catalog);
          options.setFilters(initialFilters);
          options.setPage(await options.api.discover({
            type: target,
            ...(catalog ? { catalog: catalog.id, addon_id: catalog.addon_id } : {}),
            ...(selections(initialFilters).length ? { values: selections(initialFilters) } : {}),
          } as never, signal));
        }
        arrival.land(() => { options.setZone("filters");options.setColumn(0); });
      } else if (target === "library") {
        options.setLoading(true);
        options.setPage(await options.loadLibraryFirst());
        arrival.land(() => { options.setZone(options.libraryControlCount() ? "library-controls" : "content");options.setColumn(0); });
      } else if (target === "calendar") {
        const currentMonth = calendarMonthKey();
        options.setLoading(true);
        options.setCalendarDay(0);
        options.setCalendarEntry(0);
        try {
          const value = await options.api.calendar({ month: currentMonth }, signal);
          if (signal.aborted) return;
          landCalendar(arrival, value, currentMonth);
        } finally {
          if (!signal.aborted) options.setLoading(false);
        }
      } else if (target === "search") {
        options.setPage({ cards: [], complete: true });
        options.setZone("keyboard");
        if (options.search()) {
          options.updateSearch(options.search());
          return;
        }
      } else if (target === "live") {
        await options.liveScene.loadFirstPage(signal);
      }
      options.setLoading(false);
    } catch (e) {
      options.fail(e);
    } finally {
      arrival.end();
    }
  }

  function landCalendar(
    arrival: Arrival, value: CalendarSnapshot, month: string, adoption?: { preserveFocus?: boolean; headerSlot?: number },
  ): void {
    batch(() => {
      if (options.adoptCalendar) {
        const chosen = arrival.moved() && options.zone() === "calendar-days";
        options.adoptCalendar(value, month, chosen ? { ...adoption, headerSlot: options.calendarHeader.index() } : adoption);
      } else {
        options.setCalendar(value);
      }
      arrival.land();
    });
  }

  async function openDetail(card: Card): Promise<boolean> {
    // Opening a title from the player is an exit from playback.
    if (options.screen() === "player") void options.player.stop();
    options.remember();
    const signal = options.resetScope();
    opening = signal;
    let arrival = batch(() => {
      options.setTitle(titleCard(card, options.nearby()));
      options.setSelected(card);
      options.setScreen("detail");
      options.setZone("hero");
      options.setHeroAction(0);
      options.setLoading(true);
      options.setDetail(undefined);
      options.setDetailAction(undefined);
      options.setSeasonIndex(0);
      return options.landing.begin(signal);
    });
    options.retry(() => void openDetail(card));
    try {
      let value: Detail;
      let intent: TitleAction;
      let loadRecsAsync = false;
      if (options.api.v4Supported) {
        const res = await options.api.detailV4(card, "0", signal);
        if (signal.aborted) return false;
        value = res.detail;
        intent = res.viewingAction ?? (await options.api.titleAction(card, false, signal));
        loadRecsAsync = res.recommendationsDeferred;
      } else {
        [value, intent] = await Promise.all([
          options.api.detail(card, "0", signal),
          options.api.titleAction(card, false, signal),
        ]);
      }
      if (signal.aborted) return false;
      const index = initialSeasonIndex(value, card, intent);
      const season = value.seasons[index];
      if (season && season.offset !== 0 &&
        !value.episodes.some(episode => episode.identity.episode?.season === season.season))
        value = keepRecommendations(value, options.api.v4Supported
          ? (await options.api.detailV4(card, String(season.offset), signal)).detail
          : await options.api.detail(card, String(season.offset), signal));
      if (signal.aborted) return false;
      batch(() => {
        options.setDetail(value);
        options.setDetailAction(intent);
        options.setSeasonIndex(index);
        settleTitle(signal);
        if (!loadRecsAsync || value.episodes.length || value.recommendations.length) arrival.land();
      });
      if (loadRecsAsync) {
        if (value.episodes.length || value.recommendations.length) arrival = options.landing.begin(signal);
        void options.api.detailRecommendationsV4(card, signal).then(
          (recs) => {
            if (!signal.aborted && recs.length > 0) {
              options.setDetail(current => current && { ...current, recommendations: recs });
              arrival.land();
            }
          },
          () => {},
        ).finally(() => arrival.end());
      }
      return true;
    } catch (e) {
      arrival.end();
      if (signal.aborted) return false;
      settleTitle(signal);
      if (options.covered()) return false;
      const previous = history.pop();
      if (previous) await restore(previous);
      options.retry(() => void openDetail(card));
      options.fail(e);
      return false;
    }
  }

  async function loadCalendarMonth(
    targetMonth: string,
    loadOptions?: { preserveFocus?: boolean; headerSlot?: number },
  ): Promise<void> {
    const signal = options.resetScope();
    options.setLoading(true);
    options.setCalendarMonth?.(targetMonth);
    if (!loadOptions?.preserveFocus) {
      options.setCalendar(undefined);
      options.setCalendarDay(0);
      options.setCalendarEntry(0);
    }
    options.retry(() => void loadCalendarMonth(targetMonth, loadOptions));
    const arrival = options.landing.begin(signal);
    try {
      const value = await options.api.calendar({ month: targetMonth }, signal);
      if (signal.aborted) return;
      landCalendar(arrival, value, targetMonth, loadOptions);
      options.setLoading(false);
    } catch (e) {
      options.fail(e);
    } finally {
      arrival.end();
    }
  }

  return { history, invalidate, restore, navigate, openCatalog, openDetail, releaseTitle, resumeTitle, loadCalendarMonth };
}

export type NavigationScene = ReturnType<typeof createNavigationScene>;
