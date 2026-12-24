import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: () => null,
  TvText: () => null,
  imageReady: () => true,
  isRokuUi: false,
  textScale: () => 1,
  setTextScale: () => {},
}));
import { createActivateScene } from "../../src/tv-solid/remote/activate-scene";
import { createAppModel } from "../../src/tv-solid/remote/app/model";
import type { Screen } from "../../src/tv-solid/remote/app-types";
import {
  CALENDAR_HEADER_CONTROLS,
  calendarDayWindow,
  calendarDays,
  calendarDetailCard,
  calendarEntriesForDay,
  calendarEpisodeCode,
  calendarMonthKey,
  calendarRemainingLabel,
  calendarSourceLabel,
  formatCalendarMonth,
  initialCalendarDayIndex,
  shiftCalendarMonth,
} from "../../src/tv-solid/remote/calendar-model";
import { createCalendarScene } from "../../src/tv-solid/remote/calendar-scene";
import { availableNavigation } from "../../src/tv-solid/remote/navigation-model";
import { createNavigationScene } from "../../src/tv-solid/remote/navigation-scene";
import { createCalendarNavigation } from "../../src/tv-solid/remote/navigation/calendar";
import { createRevisionApply } from "../../src/tv-solid/remote/revision-apply";
import { createSessionScene } from "../../src/tv-solid/remote/session-scene";
import type {
  Bootstrap,
  CalendarEntry,
  CalendarSnapshot,
  Card,
  Controls,
  Page,
} from "../../src/tv-solid/remote/types";
import { calendarHeaderFixture, landingFixture, titleFixture } from "./landing-fixture";

const available = { availability: "Available" };
const unavailable = { availability: "NeedsConfiguration", message: "Configure an addon" };

function makeCard(id: string, title: string, kind = "series", provider_id = "addon:1"): Card {
  return {
    identity: { kind, id, ids: [] },
    provider_id,
    title,
    badges: [],
  };
}

function makeEpisodeCard(
  seriesId: string,
  season: number | undefined,
  episode: number,
  title: string,
  kind = "series",
  provider_id = "addon:1",
): Card {
  return {
    identity: {
      kind,
      id: `${seriesId}:${season ?? 0}:${episode}`,
      ids: [],
      episode: { order: "aired", season, episode },
    },
    parent_identity: { kind, id: seriesId, ids: [] },
    provider_id,
    title,
    badges: [],
  };
}

function makeEntry(overrides: Partial<CalendarEntry> & { id: string; date: string }): CalendarEntry {
  const card = overrides.card ?? makeCard(overrides.item_id ?? overrides.id, overrides.title ?? "Show");
  return {
    season: 1,
    episode: 1,
    source: "library",
    watched: false,
    released: overrides.date,
    ...overrides,
    card,
  };
}

describe("calendar navigation visibility", () => {
  it("shows Calendar from bootstrap navigation or discovery-controls calendar.availability === Available and hides when unavailable", () => {
    const baseNav: Bootstrap["navigation"] = [
      { id: "home", label: "Home" },
      { id: "movie", label: "Movies" },
      { id: "live", label: "Live" },
      { id: "library", label: "My List" },
      { id: "profiles", label: "Profile" },
    ];

    expect(availableNavigation(baseNav, [{ value: "movie", label: "Movies" }]).map((n) => n.id)).not.toContain(
      "calendar",
    );

    const enabledFromControls = availableNavigation(
      baseNav,
      [{ value: "movie", label: "Movies" }],
      true,
    );
    expect(enabledFromControls.map((n) => n.id)).toEqual([
      "home",
      "movie",
      "live",
      "calendar",
      "library",
      "profiles",
    ]);
    expect(enabledFromControls.find((n) => n.id === "calendar")?.label).toBe("Calendar");

    const withBootstrapCalendar: Bootstrap["navigation"] = [
      ...baseNav.slice(0, 3),
      { id: "calendar", label: "Calendar" },
      ...baseNav.slice(3),
    ];
    expect(availableNavigation(withBootstrapCalendar, undefined, undefined).map((n) => n.id)).toContain(
      "calendar",
    );
    expect(availableNavigation(withBootstrapCalendar, undefined, false).map((n) => n.id)).not.toContain(
      "calendar",
    );

    expect(availableNavigation([{ id: "profiles", label: "Profile" }], [], true).map((n) => n.id)).toEqual([
      "profiles",
    ]);
  });

  it("adopts calendar availability from discovery-controls on bootstrap, updates on revisions, and clears on profile reset", async () => {
    await createRoot(async (dispose) => {
      try {
        const model = createAppModel();
        const [screen, setScreen] = createSignal<Screen>("home");
        const [zone, setZone] = createSignal("hero");
        const [column, setColumn] = createSignal(0);
        const [, setRow] = createSignal(0);
        const [loading, setLoading] = createSignal(false);
        const [error, setError] = createSignal("");

        let calendarCap = available;
        const controlsApi = vi.fn(
          async (): Promise<Controls> => ({
            media_types: ["movie", "series"],
            controls: [],
            catalogs: [],
            discovery: available,
            search: available,
            calendar: calendarCap,
          }),
        );
        const api = { profile: "1", controls: controlsApi };

        const session = createSessionScene({
          landing: landingFixture,
          api: api as never,
          initialLoading: false,
          screen,
          setScreen,
          zone,
          setZone,
          setColumn,
          setRow,
          loading,
          setLoading,
          error,
          pending: () => false,
          setError,
          picker: { reset: vi.fn() },
          search: { reset: vi.fn() },
          live: { reset: vi.fn() },
          hero: { reset: vi.fn() },
          detail: { reset: vi.fn() },
          calendar: { reset: vi.fn() },
          player: { reset: vi.fn(), player: { stop: async () => {} } },
          settings: { reset: vi.fn() },
          paging: { reset: vi.fn() },
          overlays: { retireAnimations: vi.fn(), hide: vi.fn() },
          cancelHold: vi.fn(),
          abortScope: vi.fn(),
          newScope: () => new AbortController().signal,
          clearFocus: vi.fn(),
          setCaptionOverride: vi.fn(),
          setPlaybackError: vi.fn(),
          setPage: vi.fn(),
          setFilters: vi.fn(),
          setCatalog: vi.fn(),
          setControls: vi.fn(),
          setSelected: vi.fn(),
          setActiveAction: vi.fn(),
          setActiveChannel: vi.fn(),
          setActiveSource: vi.fn(),
          setManagement: model.setManagement,
          setNavigation: model.setNavigation,
          setDiscoveryTypes: model.setDiscoveryTypes,
          setCalendarAvailable: model.setCalendarAvailable,
          adoptDiscoveryControls: model.adoptDiscoveryControls,
          scopeSignal: () => new AbortController().signal,
          setPreferences: model.setPreferences,
          setHome: model.setHome,
          setLibrary: model.setLibrary,
          setSaved: vi.fn(),
          setAccountEmail: vi.fn(),
          setHeroAction: vi.fn(),
          setPlaybackRevision: vi.fn(),
          setSignedIn: vi.fn() as never,
          signedIn: () => undefined,
          setCanManageAccount: vi.fn(),
          setPairing: vi.fn(),
          setPairingDeadline: vi.fn(),
          setPairingFocused: vi.fn(),
          qr: vi.fn(),
          revisions: { adopt: vi.fn() },
          scheduleRevisions: vi.fn(),
          fail: vi.fn(),
          retry: vi.fn(),
        });

        const bootstrap: Bootstrap = {
          contract_version: 3,
          navigation: [
            { id: "home", label: "Home" },
            { id: "series", label: "Series" },
            { id: "profiles", label: "Profile" },
          ],
          identity: { profile_id: "1" },
          profile_management: {
            profiles: [],
            avatar_ids: [],
            capabilities: {},
            parent: { pin_configured: false, unlocked: true, restricted: false },
          },
          integrations: [],
        };

        session.applyBootstrap(bootstrap);
        await vi.waitFor(() => {
          expect(model.navs().map((n) => n.id)).toContain("calendar");
        });

        setScreen("calendar");
        setZone("calendar-days");
        calendarCap = unavailable;

        const revision = createRevisionApply({
          api: api as never,
          screen,
          zone,
          column,
          setColumn,
          navs: model.navs,
          navIndex: model.navIndex,
          setNavigation: model.setNavigation,
          adoptDiscoveryControls: model.adoptDiscoveryControls,
          selected: () => undefined,
          search: () => "",
          updateSearch: vi.fn(),
          resetScope: () => new AbortController().signal,
          applyBootstrap: (fresh) => session.applyBootstrap(fresh),
          restartPaging: () => new AbortController().signal,
          invalidateHistory: vi.fn(),
          setManagement: model.setManagement,
          setPreferences: (v) => model.setPreferences(v ?? undefined),
          setSaved: vi.fn(),
          replaceHome: vi.fn(),
          replacePage: vi.fn(),
          browseQuery: () => ({}),
          loadLibrary: async () => ({ cards: [], complete: true }),
          loadSettings: async () => {},
          settingsTab: () => 0,
          refreshDetail: async () => {},
          refreshLive: async () => {},
          fail: vi.fn(),
        });

        await revision.applyRevision(bootstrap, new AbortController().signal, "1", vi.fn());
        await vi.waitFor(() => {
          expect(model.navs().map((n) => n.id)).not.toContain("calendar");
        });
        expect(screen()).toBe("home");

        session.clearProfileView();
        expect(model.calendarAvailable()).toBeUndefined();
      } finally {
        dispose();
      }
    });
  });
});

describe("calendar model, multi-day windowing, and metadata formatting", () => {
  it("shifts and formats months cleanly across year boundaries", () => {
    expect(calendarMonthKey(new Date(2026, 11, 7))).toBe("2026-12");
    expect(shiftCalendarMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
    expect(formatCalendarMonth("2026-12")).toBe("December 2026");
    expect(formatCalendarMonth("2027-01")).toBe("January 2027");
  });

  it("retains all release days in a month beyond 7 days, highlights Today, and windows the strip cleanly", () => {
    const now = new Date(2026, 11, 7, 14, 0, 0);
    const entries: CalendarEntry[] = [];
    for (let day = 1; day <= 15; day++) {
      const iso = new Date(2026, 11, day, 19, 0, 0).toISOString();
      entries.push(
        makeEntry({
          id: `ep-${day}`,
          date: iso,
          media_type: day % 2 === 0 ? "anime" : "series",
          title: day % 2 === 0 ? `Anime ${day}` : `Series ${day}`,
          card: makeCard(`item-${day}`, day % 2 === 0 ? `Anime ${day}` : `Series ${day}`, day % 2 === 0 ? "anime" : "series"),
        }),
      );
    }

    const days = calendarDays(entries, now);
    expect(days).toHaveLength(15);
    expect(days[5].label).toBe("Yesterday");
    expect(days[6].label).toBe("Today");
    expect(days[6].isToday).toBe(true);
    expect(days[7].label).toBe("Tomorrow");
    expect(initialCalendarDayIndex(days, "2026-12", now)).toBe(6);
    expect(initialCalendarDayIndex(days, "2027-01", now)).toBe(6);

    const startWin = calendarDayWindow(days, 0, () => 140, 548, 600, 10);
    expect(startWin.start).toBe(0);
    expect(startWin.hasPrevious).toBe(false);
    expect(startWin.hasNext).toBe(true);
    expect(startWin.items.map((slot) => slot.index)).toEqual([0, 1, 2, 3]);

    const midWin = calendarDayWindow(days, 7, () => 140, 548, 600, 10);
    expect(midWin.hasPrevious).toBe(true);
    expect(midWin.hasNext).toBe(true);
    expect(midWin.items.some((slot) => slot.index === 7)).toBe(true);
    const lastSlot = midWin.items.at(-1)!;
    expect(lastSlot.x + lastSlot.width).toBeLessThanOrEqual(548 + 600);

    const endWin = calendarDayWindow(days, 14, () => 140, 548, 600, 10);
    expect(endWin.end).toBe(15);
    expect(endWin.hasPrevious).toBe(true);
    expect(endWin.hasNext).toBe(false);
  });

  it("formats source attribution, episode codes, and remaining air times accurately", () => {
    const libraryEntry = makeEntry({
      id: "1",
      date: "2026-12-07T18:00:00Z",
      source: "library",
      card: makeCard("tt1", "Show", "series", "addon:1"),
    });
    const simklEntry = makeEntry({
      id: "2",
      date: "2026-12-07T18:00:00Z",
      source: "public",
      card: makeCard("tt2", "Show 2", "series", "simkl"),
    });
    const addonPublicEntry = makeEntry({
      id: "3",
      date: "2026-12-07T18:00:00Z",
      source: "public",
      card: makeCard("tt3", "Anime", "anime", "addon:3"),
    });

    expect(calendarSourceLabel(libraryEntry, ["library"])).toBe("Data from your library");
    expect(calendarSourceLabel(simklEntry, ["public", "simkl"])).toBe("Data from Simkl");
    expect(calendarSourceLabel(addonPublicEntry, ["public"])).toBe("Data from your add-ons");

    expect(calendarEpisodeCode({ season: 0, episode: 2 })).toBe("Special 2");
    expect(calendarEpisodeCode({ season: 2, episode: 5 })).toBe("S2 E5");
    expect(calendarEpisodeCode({ season: null, episode: 12 })).toBe("E12");
    expect(calendarEpisodeCode({ season: null, episode: null })).toBe("");

    const baseNow = Date.UTC(2026, 11, 7, 12, 0, 0);
    expect(calendarRemainingLabel(new Date(baseNow - 60_000), baseNow)).toBe("Aired");
    expect(calendarRemainingLabel(new Date(baseNow + 35 * 60_000), baseNow)).toBe("in 35m");
    expect(calendarRemainingLabel(new Date(baseNow + 150 * 60_000), baseNow)).toBe("in 2h 30m");
    expect(calendarRemainingLabel(new Date(baseNow + 50 * 3_600_000), baseNow)).toBe("in 2d 2h");
  });
});

describe("calendar month switching, focus navigation, and opening episode details", () => {
  it("loads current month, switches months via prev/next/reset controls, handles empty months, and opens episode_card details", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0));
    try {
      await createRoot(async (dispose) => {
        try {
          const [screen, setScreen] = createSignal<Screen>("home");
          const [zone, setZone] = createSignal("hero");
          const [column, setColumn] = createSignal(0);
          const [row, setRow] = createSignal(0);
          const [loading, setLoading] = createSignal(false);
          const [error, setError] = createSignal("");
          const [page, setPage] = createSignal<Page>({ cards: [], complete: true });

          const calendarScene = createCalendarScene();
          const seriesCard = makeCard("tt-series", "Severance", "series", "addon:1");
          const seriesEpCard = makeEpisodeCard("tt-series", 2, 4, "Woe's Hollow", "series", "addon:1");
          const animeCard = makeCard("kitsu:99", "Dandadan", "anime", "addon:2");
          const animeEpCard = makeEpisodeCard("kitsu:99", 1, 10, "Cattle Mutilation", "anime", "addon:2");

          const decSnapshot: CalendarSnapshot = {
            complete: true,
            sources: ["library"],
            entries: [
              makeEntry({
                id: "dec-series",
                date: new Date(2026, 11, 7, 19, 0, 0).toISOString(),
                season: 2,
                episode: 4,
                episode_title: "Woe's Hollow",
                media_type: "series",
                watched: true,
                card: seriesCard,
                episode_card: seriesEpCard,
              }),
              makeEntry({
                id: "dec-anime",
                date: new Date(2026, 11, 7, 21, 0, 0).toISOString(),
                season: 1,
                episode: 10,
                episode_title: "Cattle Mutilation",
                media_type: "anime",
                watched: false,
                card: animeCard,
                episode_card: animeEpCard,
              }),
              makeEntry({
                id: "dec-later",
                date: new Date(2026, 11, 15, 20, 0, 0).toISOString(),
                season: 1,
                episode: 11,
                media_type: "anime",
                card: animeCard,
              }),
            ],
          };
          const novSnapshot: CalendarSnapshot = {
            complete: true,
            sources: ["library"],
            entries: [],
          };
          const janSnapshot: CalendarSnapshot = {
            complete: true,
            sources: ["library"],
            entries: [
              makeEntry({
                id: "jan-ep",
                date: new Date(2027, 0, 5, 20, 0, 0).toISOString(),
                season: 2,
                episode: 5,
                media_type: "series",
                card: seriesCard,
              }),
            ],
          };

          const calendarCalls: string[] = [];
          const calendarApi = vi.fn(async (opts?: { month?: string }) => {
            const m = opts?.month ?? "";
            calendarCalls.push(m);
            if (m === "2026-11") return novSnapshot;
            if (m === "2027-01") return janSnapshot;
            return decSnapshot;
          });
          const openedDetails: Card[] = [];

          const nav = createNavigationScene({
            landing: landingFixture, calendarHeader: calendarHeaderFixture, ...titleFixture,
            api: { calendar: calendarApi } as never,
            platform: "web",
            screen,
            setScreen,
            zone,
            setZone,
            column,
            setColumn,
            row,
            setRow,
            setHeroAction: vi.fn() as never,
            loading,
            setLoading,
            home: () => undefined,
            setHome: vi.fn() as never,
            page,
            setPage,
            setDetail: vi.fn() as never,
            setSelected: vi.fn() as never,
            setDetailAction: vi.fn() as never,
            setSeasonIndex: vi.fn() as never,
            setControls: vi.fn() as never,
            setCatalog: vi.fn() as never,
            setFilters: vi.fn() as never,
            setManagement: vi.fn() as never,
            setCalendarDay: calendarScene.setDay,
            setCalendarEntry: calendarScene.setEntry,
            setCalendar: calendarScene.setSnapshot,
            calendarMonth: calendarScene.month,
            setCalendarMonth: calendarScene.setMonth,
            adoptCalendar: calendarScene.adopt,
            navs: () => [{ id: "home" }, { id: "calendar" }, { id: "profiles" }],
            resetScope: () => new AbortController().signal,
            remember: vi.fn(),
            rememberHomeRow: vi.fn(),
            contentFocus: { clear: vi.fn() },
            focusIndex: () => 0,
            browseQuery: () => ({}),
            loadLibraryFirst: async () => ({ cards: [], complete: true }),
            libraryControlCount: () => 0,
            search: () => "",
            updateSearch: vi.fn(),
            searchMediaPending: () => false,
            searchChannelsPending: () => false,
            liveScene: { loadFirstPage: async () => {} },
            setPrograms: vi.fn() as never,
            setGuideInfo: vi.fn() as never,
            adoptChannelWindow: vi.fn(),
            loadSettings: async () => {},
            player: { stop: async () => {} },
            signal: () => new AbortController().signal,
            fail: (e) => setError(String(e)),
            retry: vi.fn(),
          });

          const moveCalendar = createCalendarNavigation({
            focus: { zone, column, setZone, setColumn },
            header: {
              index: calendarScene.headerFocus,
              set: calendarScene.setHeaderFocus,
              count: () => CALENDAR_HEADER_CONTROLS + calendarScene.days().length,
            },
            days: {
              index: calendarScene.day,
              set: calendarScene.setDay,
              count: () => calendarScene.days().length,
            },
            entries: {
              index: calendarScene.entry,
              set: calendarScene.setEntry,
              count: () => calendarScene.entries().length,
            },
            navIndex: () => 1,
          });

          async function activateCalendarHeader() {
            const slot = calendarScene.headerFocus();
            if (slot === 0) {
              await nav.loadCalendarMonth(shiftCalendarMonth(calendarScene.month(), -1), {
                headerSlot: 0,
              });
            } else if (slot === 2) {
              await nav.loadCalendarMonth(shiftCalendarMonth(calendarScene.month(), 1), {
                headerSlot: 2,
              });
            } else if (slot === 1) {
              const current = calendarMonthKey();
              if (calendarScene.month() !== current) {
                await nav.loadCalendarMonth(current);
              }
            }
          }

          const { activate } = createActivateScene({
            api: {} as never,
            signal: () => new AbortController().signal,
            screen,
            zone,
            column,
            row,
            choice: () => 0,
            key: () => 0,
            heroAction: () => 0,
            overlay: () => undefined,
            overlayClosing: () => false,
            pending: () => false,
            loading,
            replacing: () => false,
            error,
            setError,
            notReady: () => false,
            activateNotReady: vi.fn(),
            setZone,
            setColumn,
            setChoice: vi.fn(),
            setHome: vi.fn(),
            home: () => undefined,
            page,
            detail: () => undefined,
            management: () => undefined,
            navs: () => [{ id: "home" }, { id: "calendar" }, { id: "profiles" }],
            groups: () => [],
            channels: () => [],
            searchChannels: () => [],
            search: () => "",
            searchChannelFocus: () => 0,
            settingsItems: () => [],
            libraryType: () => undefined,
            librarySort: () => undefined,
            calendarDayEntries: calendarScene.entries,
            calendarEntry: calendarScene.entry,
            activateCalendarHeader,
            detailTarget: () => undefined,
            heroIntentCard: () => undefined,
            detailHasEpisodes: () => false,
            detailEpisodes: () => [],
            trackColumn: () => 0,
            calibrationValue: () => 0,
            searchLetters: [],
            countdown: { cancel: vi.fn() },
            revealEndedControls: () => false,
            restartHeroCycling: vi.fn(),
            retry: vi.fn(),
            run: async (w) => {
              await w();
            },
            load: async (w) => {
              await w();
            },
            paging: {
              channelPending: { current: () => undefined, set: vi.fn() },
              channelRetry: { current: () => undefined, set: vi.fn() },
            } as never,
            liveScene: { activateLiveSpread: vi.fn(), loadGroup: vi.fn(), chosenGroup: () => undefined },
            closeOverlay: vi.fn(),
            openOverlay: vi.fn(),
            navigate: nav.navigate,
            openCatalog: nav.openCatalog,
            openDetail: async (card) => {
              openedDetails.push(card);
              return true;
            },
            beginPairing: vi.fn(),
            activateWelcome: vi.fn(),
            activateSetup: vi.fn(),
            activateAvatar: vi.fn(),
            finishSignIn: vi.fn(),
            manageProfile: vi.fn(),
            selectProfile: vi.fn(),
            chooseSeason: vi.fn(),
            advanceEpisode: vi.fn(),
            dismissNext: vi.fn(),
            activateSources: vi.fn(),
            activatePlayer: vi.fn(),
            playIntent: vi.fn(),
            toggleSaved: vi.fn(),
            updateSearch: vi.fn(),
            moreChannels: vi.fn(),
            chooseLibrary: vi.fn(),
            applyLibrary: vi.fn(),
            libraryDefaultQuery: () => ({}),
            activateCatalog: vi.fn(),
            keyboardActivate: vi.fn(),
            nativeTextTarget: () => undefined,
            nativeTextPort: () => undefined,
            nativeTextEditing: () => undefined,
            chrome: {} as never,
          });

          await nav.navigate("calendar");
          expect(screen()).toBe("calendar");
          expect(zone()).toBe("calendar-days");
          expect(calendarCalls).toEqual(["2026-12"]);
          expect(calendarScene.month()).toBe("2026-12");
          expect(calendarScene.day()).toBe(0);
          expect(calendarScene.headerFocus()).toBe(CALENDAR_HEADER_CONTROLS);
          expect(calendarScene.entries().map((e) => e.id)).toEqual(["dec-series", "dec-anime"]);
          expect(calendarScene.entries()[0].watched).toBe(true);
          expect(calendarScene.entries()[1].watched).toBe(false);

          moveCalendar(0, 1);
          expect(zone()).toBe("calendar-list");
          expect(calendarScene.entry()).toBe(0);
          await activate();
          expect(openedDetails[0]).toEqual(seriesEpCard);

          moveCalendar(0, 1);
          expect(calendarScene.entry()).toBe(1);
          moveCalendar(1, 0);
          expect(zone()).toBe("calendar-watch");
          await activate();
          expect(openedDetails[1]).toEqual(animeEpCard);

          moveCalendar(-1, 0);
          expect(zone()).toBe("calendar-list");
          moveCalendar(0, -1);
          moveCalendar(0, -1);
          expect(zone()).toBe("calendar-days");
          expect(calendarScene.headerFocus()).toBe(CALENDAR_HEADER_CONTROLS);

          moveCalendar(1, 0);
          expect(calendarScene.day()).toBe(1);
          moveCalendar(0, 1);
          await activate();
          expect(openedDetails[2]).toEqual(animeCard);
          expect(calendarDetailCard(decSnapshot.entries[2])).toEqual(animeCard);

          moveCalendar(0, -1);
          moveCalendar(-1, 0);
          moveCalendar(-1, 0);
          moveCalendar(-1, 0);
          moveCalendar(-1, 0);
          expect(calendarScene.headerFocus()).toBe(0);
          await activate();
          expect(calendarScene.month()).toBe("2026-11");
          expect(calendarScene.headerFocus()).toBe(0);
          expect(calendarScene.days()).toHaveLength(0);

          moveCalendar(0, 1);
          expect(zone()).toBe("calendar-days");

          moveCalendar(1, 0);
          expect(calendarScene.headerFocus()).toBe(1);
          await activate();
          expect(calendarScene.month()).toBe("2026-12");
          expect(calendarScene.headerFocus()).toBe(CALENDAR_HEADER_CONTROLS);

          moveCalendar(-1, 0);
          expect(calendarScene.headerFocus()).toBe(2);
          await activate();
          expect(calendarScene.month()).toBe("2027-01");
          expect(calendarScene.headerFocus()).toBe(2);
          expect(calendarScene.entries().map((e) => e.id)).toEqual(["jan-ep"]);
          expect(calendarCalls).toEqual(["2026-12", "2026-11", "2026-12", "2027-01"]);

          moveCalendar(0, -1);
          expect(zone()).toBe("nav");
          expect(column()).toBe(1);

          expect(calendarEntriesForDay(janSnapshot.entries, calendarScene.days()[0])).toHaveLength(1);
          await nav.restore({
            screen: "calendar",
            zone: "calendar-list",
            column: 0,
            row: 0,
            seasonIndex: 0,
            stale: true,
          });
          expect(calendarCalls.at(-1)).toBe("2027-01");
        } finally {
          dispose();
        }
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
