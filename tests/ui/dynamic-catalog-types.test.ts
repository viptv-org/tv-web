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
import { isCatalogScreen, type Overlay, type Screen } from "../../src/tv-solid/remote/app-types";
import { createAppModel } from "../../src/tv-solid/remote/app/model";
import { createCatalogControls } from "../../src/tv-solid/remote/catalog-controls";
import {
  catalogIdentityKey,
  discoveryCatalogs,
  discoverToolbarItems,
  extractDiscoveryTypes,
  genreControlForCatalog,
  hasDiscoveryType,
  mergeDiscoveryTypes,
} from "../../src/tv-solid/remote/discovery-types";
import { availableNavigation } from "../../src/tv-solid/remote/navigation-model";
import { createNavigationScene } from "../../src/tv-solid/remote/navigation-scene";
import { createContentNavigation } from "../../src/tv-solid/remote/navigation/content";
import { createRevisionApply } from "../../src/tv-solid/remote/revision-apply";
import { createSessionScene } from "../../src/tv-solid/remote/session-scene";
import type { Bootstrap, Catalog, Controls, Page } from "../../src/tv-solid/remote/types";

const available = { availability: "Available" };
const unavailable = { availability: "NeedsConfiguration", message: "Configure an addon" };

describe("dynamic addon catalog types and Anime page", () => {
  it("derives available types dynamically from discovery-controls media_types, type choices, and catalogs by id and type", () => {
    const controls: Controls = {
      provider_id: "stremio",
      media_types: ["movie", "series"],
      controls: [
        {
          id: "type",
          label: "Type",
          kind: "SingleChoice",
          required: false,
          choices: [
            { value: "movie", label: "Movies" },
            { value: "series", label: "TV Shows" },
          ],
        },
        { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
      ],
      catalogs: [
        { id: "top", name: "Popular", type: "movie", addon_id: 1, controls: [] },
        { id: "mal-top", name: "Top Anime", type: "anime", addon_id: 2, connection_name: "AIOMetadata", controls: [] },
        { id: "doc-picks", name: "Docs", type: "k-drama", addon_id: 3, controls: [] },
        { id: "", name: "Invalid empty id", type: "broken", addon_id: 4, controls: [] },
      ],
      discovery: available,
      search: available,
    };

    const types = extractDiscoveryTypes(controls);
    expect(types).toEqual([
      { value: "movie", label: "Movies" },
      { value: "series", label: "TV Shows" },
      { value: "anime", label: "Anime" },
      { value: "k-drama", label: "K Drama" },
    ]);
    expect(hasDiscoveryType(types, "anime")).toBe(true);
    expect(hasDiscoveryType(types, "broken")).toBe(false);
  });

  it("returns empty discovery types when discovery is unavailable and undefined for legacy responses without type metadata", () => {
    expect(
      extractDiscoveryTypes({
        media_types: ["movie", "series"],
        controls: [],
        catalogs: [],
        discovery: unavailable,
        search: unavailable,
      }),
    ).toEqual([]);

    expect(
      extractDiscoveryTypes({
        controls: [],
        catalogs: [{ id: "popular", name: "Popular", type: "", controls: [] }],
        discovery: available,
        search: available,
      }),
    ).toBeUndefined();
  });

  it("exposes Anime in navigation only when an installed addon provides the anime type and hides it otherwise", () => {
    const baseNav: Bootstrap["navigation"] = [
      { id: "search", label: "Search", media_search: true },
      { id: "home", label: "Home" },
      { id: "movie", label: "Movies" },
      { id: "series", label: "Series" },
      { id: "library", label: "My List" },
      { id: "profiles", label: "Profile" },
    ];

    const withoutAnime = availableNavigation(baseNav, [
      { value: "movie", label: "Movies" },
      { value: "series", label: "TV Shows" },
    ]);
    expect(withoutAnime.map((item) => item.id)).toEqual([
      "search",
      "home",
      "movie",
      "series",
      "library",
      "profiles",
    ]);
    expect(withoutAnime.find((item) => item.id === "series")?.label).toBe("Series");

    const withAnimeAndCustom = availableNavigation(baseNav, [
      { value: "movie", label: "Movies" },
      { value: "series", label: "TV Shows" },
      { value: "anime", label: "Anime" },
      { value: "documentary", label: "Documentary" },
    ]);
    expect(withAnimeAndCustom.map((item) => ({ id: item.id, label: item.label }))).toEqual([
      { id: "search", label: "Search" },
      { id: "home", label: "Home" },
      { id: "movie", label: "Movies" },
      { id: "series", label: "Series" },
      { id: "anime", label: "Anime" },
      { id: "documentary", label: "Documentary" },
      { id: "library", label: "My List" },
      { id: "profiles", label: "Profile" },
    ]);

    // Legacy bootstrap without navigation never force-injects Anime.
    expect(availableNavigation(undefined).map((item) => item.id)).toEqual(["home", "profiles"]);

    // Unsupported server routes are omitted once discovery types are known.
    const filtered = availableNavigation(
      [
        { id: "home", label: "Home" },
        { id: "future-route", label: "Future" },
        { id: "movie", label: "Movies" },
        { id: "profiles", label: "Profile" },
      ],
      [{ value: "movie", label: "Movies" }],
    );
    expect(filtered.map((item) => item.id)).toEqual(["home", "movie", "profiles"]);

    // Profile selection navigation (no Home) never leaks catalog tabs.
    const profileOnly = availableNavigation(
      [{ id: "profiles", label: "Profile" }],
      [{ value: "anime", label: "Anime" }],
    );
    expect(profileOnly.map((item) => item.id)).toEqual(["profiles"]);
  });

  it("recognizes any non-fixed screen as a catalog screen", () => {
    expect(isCatalogScreen("movie")).toBe(true);
    expect(isCatalogScreen("series")).toBe(true);
    expect(isCatalogScreen("anime")).toBe(true);
    expect(isCatalogScreen("documentary")).toBe(true);
    expect(isCatalogScreen("home")).toBe(false);
    expect(isCatalogScreen("search")).toBe(false);
    expect(isCatalogScreen("library")).toBe(false);
    expect(isCatalogScreen("player")).toBe(false);
  });

  it("exposes only Type, Catalog, and Genre in Discover and excludes Search or non-genre filters", () => {
    const catalog: Catalog = {
      id: "top",
      name: "Top Anime",
      type: "anime",
      addon_id: 2,
      controls: [
        { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
        { id: "year", label: "Year", kind: "SingleChoice", required: false, choices: [{ value: "2026", label: "2026" }] },
        {
          id: "genre",
          label: "Genres",
          kind: "SingleChoice",
          required: false,
          choices: [
            { value: "action", label: "Action" },
            { value: "fantasy", label: "Fantasy" },
          ],
        },
      ],
    };
    const controls: Controls = {
      media_types: ["movie", "anime"],
      controls: [
        { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
        { id: "timeframe", label: "Timeframe", kind: "SingleChoice", required: false, choices: [{ value: "week", label: "Week" }] },
      ],
      catalogs: [catalog],
      discovery: available,
      search: available,
    };

    const genre = genreControlForCatalog(catalog, controls);
    expect(genre?.id).toBe("genre");

    const withGenre = discoverToolbarItems({
      typeLabel: "Anime",
      catalogName: "Top Anime",
      genreControl: genre,
      selectedGenres: ["action"],
    });
    expect(withGenre.map((item) => item.id)).toEqual(["type", "catalog", "genre"]);
    expect(withGenre.map((item) => item.label)).toEqual([
      "Type: Anime",
      "Catalog: Top Anime",
      "Genre: Action",
    ]);

    // Without genres (or with only text/search controls), Discover still shows Type and Catalog, never Search.
    const searchOnlyCatalog: Catalog = {
      id: "trending",
      name: "Trending",
      type: "movie",
      addon_id: 1,
      controls: [
        { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
        { id: "genre", label: "Genre", kind: "Text", required: false, choices: [] },
      ],
    };
    expect(genreControlForCatalog(searchOnlyCatalog, controls)).toBeUndefined();
    const withoutGenre = discoverToolbarItems({
      typeLabel: "Movies",
      catalogName: "Trending",
      genreControl: genreControlForCatalog(searchOnlyCatalog, controls),
    });
    expect(withoutGenre.map((item) => item.id)).toEqual(["type", "catalog"]);
  });

  it("handles Type, Catalog, and Genre overlays in createCatalogControls without text prompts or fake anime rewriting", async () => {
    await createRoot(async (dispose) => {
      try {
        const [screen, setScreen] = createSignal<Screen>("anime");
        const animeCatalog1: Catalog = {
          id: "top",
          name: "Top Anime",
          type: "anime",
          addon_id: 1,
          connection_name: "AIOMetadata",
          controls: [
            { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
            {
              id: "genre",
              label: "Genre",
              kind: "SingleChoice",
              required: false,
              choices: [
                { value: "shonen", label: "Shonen" },
                { value: "mecha", label: "Mecha" },
              ],
            },
          ],
        };
        const animeCatalog2: Catalog = {
          id: "top",
          name: "Seasonal Anime",
          type: "anime",
          addon_id: 2,
          connection_name: "Kitsu",
          controls: [],
        };
        const movieCatalog: Catalog = {
          id: "top",
          name: "Popular Movies",
          type: "movie",
          addon_id: 1,
          controls: [],
        };
        const [catalog, setCatalog] = createSignal<Catalog | undefined>(animeCatalog1);
        const [controls] = createSignal<Controls | undefined>({
          media_types: ["movie", "anime", "documentary"],
          controls: [
            { id: "search", label: "Search", kind: "Text", required: false, choices: [] },
          ],
          catalogs: [animeCatalog1, animeCatalog2, movieCatalog],
          discovery: available,
          search: available,
        });
        const [filters, setFilters] = createSignal<Record<string, string[]>>({});
        const [, setPage] = createSignal<Page>({ cards: [], complete: true });
        const [, setLoading] = createSignal(false);
        const [, setColumn] = createSignal(0);

        const overlays: Overlay[] = [];
        const close = vi.fn();
        const discover = vi.fn(async () => ({ cards: [], complete: true }));
        const selectType = vi.fn(async (next: string) => {
          setScreen(next);
        });

        const ctrl = createCatalogControls({
          screen,
          catalog,
          controls,
          discoveryTypes: () => extractDiscoveryTypes(controls()),
          selectType,
          selectCatalog: setCatalog,
          filters: { current: filters, set: setFilters },
          page: setPage,
          loading: setLoading,
          column: setColumn,
          restart: () => new AbortController().signal,
          discover: discover as never,
          dialogs: { open: (overlay) => overlays.push(overlay), close },
        });

        // Query uses real anime type directly (never rewritten to series + Animation).
        expect(ctrl.query()).toEqual({
          type: "anime",
          catalog: "top",
          addon_id: 1,
          skip: "0",
          values: [],
        });
        expect(ctrl.toolbarItems().map((item) => item.id)).toEqual(["type", "catalog", "genre"]);
        expect(ctrl.controlCount()).toBe(3);

        // Column 0 opens Type choices with all dynamic types.
        ctrl.activate(0);
        const typeOverlay = overlays.at(-1);
        expect(typeOverlay?.kind).toBe("choices");
        if (typeOverlay?.kind === "choices") {
          expect(typeOverlay.title).toBe("Type");
          expect(typeOverlay.items.map((i) => i.id)).toEqual(["movie", "anime", "documentary"]);
          await typeOverlay.items[2].run();
          expect(selectType).toHaveBeenCalledWith("documentary");
        }
        setScreen("anime");

        // Column 1 opens Catalog choices scoped to current type with unique addon+id keys.
        ctrl.activate(1);
        const catalogOverlay = overlays.at(-1);
        expect(catalogOverlay?.kind).toBe("choices");
        if (catalogOverlay?.kind === "choices") {
          expect(catalogOverlay.items.map((i) => i.label)).toEqual(["Top Anime", "Seasonal Anime"]);
          expect(new Set(catalogOverlay.items.map((i) => i.id)).size).toBe(2);
          expect(catalogOverlay.items[0].id).toBe(catalogIdentityKey(animeCatalog1));
          expect(catalogOverlay.items[1].id).toBe(catalogIdentityKey(animeCatalog2));
        }

        // Column 2 opens Genre choices directly (never Search or text prompt).
        ctrl.activate(2);
        const genreOverlay = overlays.at(-1);
        expect(genreOverlay?.kind).toBe("choices");
        if (genreOverlay?.kind === "choices") {
          expect(genreOverlay.items.map((i) => i.label)).toEqual(["All", "Shonen", "Mecha"]);
          await genreOverlay.items[1].run();
        }
        expect(discover).toHaveBeenCalledWith(
          {
            type: "anime",
            catalog: "top",
            addon_id: 1,
            skip: "0",
            values: [{ id: "genre", values: ["shonen"] }],
          },
          expect.any(AbortSignal),
        );
      } finally {
        dispose();
      }
    });
  });

  it("navigates directly to dynamic anime and custom catalog types without rewriting anime to series", async () => {
    await createRoot(async (dispose) => {
      try {
        const model = createAppModel();
        model.setNavigation([
          { id: "home", label: "Home" },
          { id: "movie", label: "Movies" },
          { id: "profiles", label: "Profile" },
        ]);
        const [screen, setScreen] = createSignal<Screen>("home");
        const [zone, setZone] = createSignal("hero");
        const [column, setColumn] = createSignal(0);
        const [row, setRow] = createSignal(0);
        const [loading, setLoading] = createSignal(false);
        const [page, setPage] = createSignal<Page>({ cards: [], complete: true });
        const [controls, setControls] = createSignal<Controls | undefined>();
        const [catalog, setCatalog] = createSignal<Catalog | undefined>();
        const [filters, setFilters] = createSignal<Record<string, string[]>>({});

        const controlsApi = vi.fn(async (type?: string): Promise<Controls> => ({
          media_types: ["movie", "anime", "documentary"],
          controls: [],
          catalogs: [
            {
              id: `${type}-top`,
              name: `Top ${type}`,
              type: type ?? "movie",
              addon_id: 7,
              controls: [],
            },
          ],
          discovery: available,
          search: available,
        }));
        const discoverApi = vi.fn(async () => ({ cards: [], complete: true }));

        const nav = createNavigationScene({
          api: { controls: controlsApi, discover: discoverApi } as never,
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
          home: model.home,
          setHome: model.setHome,
          page,
          setPage,
          setDetail: vi.fn() as never,
          setSelected: vi.fn() as never,
          setDetailAction: vi.fn() as never,
          setSeasonIndex: vi.fn() as never,
          setControls,
          adoptDiscoveryControls: model.adoptDiscoveryControls,
          setCatalog,
          setFilters,
          setManagement: model.setManagement,
          setCalendarDay: vi.fn() as never,
          setCalendarEntry: vi.fn() as never,
          setCalendar: vi.fn() as never,
          navs: model.navs,
          resetScope: () => new AbortController().signal,
          remember: vi.fn(),
          rememberHomeRow: vi.fn(),
          contentFocus: { clear: vi.fn() },
          focusIndex: () => 0,
          browseQuery: () => ({ type: screen() }),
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
          fail: vi.fn(),
          retry: vi.fn(),
        });

        await nav.navigate("anime");
        expect(controlsApi).toHaveBeenCalledWith("anime", expect.any(AbortSignal));
        expect(discoverApi).toHaveBeenCalledWith(
          { type: "anime", catalog: "anime-top", addon_id: 7 },
          expect.any(AbortSignal),
        );
        expect(filters()).toEqual({});
        expect(catalog()?.type).toBe("anime");
        expect(controls()?.media_types).toEqual(["movie", "anime", "documentary"]);
        expect(model.navs().map((n) => n.id)).toEqual([
          "home",
          "movie",
          "anime",
          "documentary",
          "profiles",
        ]);
        expect(zone()).toBe("filters");
      } finally {
        dispose();
      }
    });
  });

  it("dynamically adds and removes the Anime page on bootstrap and addon revisions", async () => {
    await createRoot(async (dispose) => {
      try {
        const model = createAppModel();
        const [screen, setScreen] = createSignal<Screen>("home");
        const [zone, setZone] = createSignal("hero");
        const [column, setColumn] = createSignal(0);
        const [, setRow] = createSignal(0);
        const [loading, setLoading] = createSignal(false);
        const [error, setError] = createSignal("");

        let serverTypes = ["movie", "series", "anime"];
        const controlsApi = vi.fn(async (): Promise<Controls> => ({
          media_types: serverTypes,
          controls: [],
          catalogs: serverTypes.map((type, idx) => ({
            id: `top-${type}`,
            name: `Top ${type}`,
            type,
            addon_id: idx + 1,
            controls: [],
          })),
          discovery: available,
          search: available,
        }));
        const discoverApi = vi.fn(async () => ({ cards: [], complete: true }));
        const api = { profile: "1", controls: controlsApi, discover: discoverApi };

        const session = createSessionScene({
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
            { id: "movie", label: "Movies" },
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
          expect(model.navs().map((item) => item.id)).toContain("anime");
        });
        expect(model.navs().map((item) => item.id)).toEqual([
          "home",
          "movie",
          "series",
          "anime",
          "profiles",
        ]);

        // Viewer opens the dynamic Anime page, then disables the anime addon.
        setScreen("anime");
        setZone("content");
        serverTypes = ["movie", "series"];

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
          browseQuery: () => ({ type: screen() }),
          loadLibrary: async () => ({ cards: [], complete: true }),
          loadSettings: async () => {},
          settingsTab: () => 0,
          refreshDetail: async () => {},
          refreshLive: async () => {},
          fail: vi.fn(),
        });

        await revision.applyRevision(
          bootstrap,
          new AbortController().signal,
          "1",
          vi.fn(),
        );
        await vi.waitFor(() => {
          expect(model.navs().map((item) => item.id)).not.toContain("anime");
        });
        expect(screen()).toBe("home");
      } finally {
        dispose();
      }
    });
  });

  it("navigates across Type, Catalog, and Genre pills in filters zone for any dynamic catalog screen", () => {
    let screen: Screen = "documentary";
    let zone = "content";
    let column = 0;
    let controlCount = 3;

    const move = createContentNavigation({
      screen: () => screen,
      focus: {
        zone: () => zone,
        setZone: (v: any) => {
          zone = typeof v === "function" ? v(zone) : v;
        },
        column: () => column,
        setColumn: (v: any) => {
          column = typeof v === "function" ? v(column) : v;
        },
      },
      navIndex: () => 3,
      libraryControls: () => 0,
      catalogControls: () => controlCount,
      content: {
        count: () => 14,
        columns: () => 7,
        cursor: () => null,
        remembered: () => 0,
      },
      search: { needsRetry: () => false, remember: vi.fn() },
      paging: { move: vi.fn(), more: vi.fn() },
      loadGuide: vi.fn(),
    });

    // Up from top row of dynamic catalog screen enters Discover filters bar at column 0 (Type).
    move(0, -1);
    expect(zone).toBe("filters");
    expect(column).toBe(0);

    // Right moves through Type (0) -> Catalog (1) -> Genre (2) and clamps at 2.
    move(1, 0);
    expect(column).toBe(1);
    move(1, 0);
    expect(column).toBe(2);
    move(1, 0);
    expect(column).toBe(2);

    // When catalog has no genres (controlCount = 2), Right clamps at Catalog (1).
    controlCount = 2;
    column = 0;
    move(1, 0);
    expect(column).toBe(1);
    move(1, 0);
    expect(column).toBe(1);
  });

  it("merges discovery types without dropping previously discovered types and deduplicates catalogs by identity", () => {
    const merged = mergeDiscoveryTypes(
      [
        { value: "movie", label: "Movies" },
        { value: "anime", label: "Anime" },
      ],
      [
        { value: "anime", label: "Anime" },
        { value: "tv", label: "TV" },
      ],
    );
    expect(merged).toEqual([
      { value: "movie", label: "Movies" },
      { value: "anime", label: "Anime" },
      { value: "tv", label: "TV" },
    ]);

    const catalogs = discoveryCatalogs(
      [
        { id: "top", name: "Top A", type: "anime", addon_id: 1, controls: [] },
        { id: "top", name: "Top A dup", type: "anime", addon_id: 1, controls: [] },
        { id: "top", name: "Top B", type: "anime", addon_id: 2, controls: [] },
        { id: "top", name: "Top Movie", type: "movie", addon_id: 1, controls: [] },
      ],
      "anime",
    );
    expect(catalogs.map((c) => `${c.addon_id}:${c.id}:${c.type}`)).toEqual([
      "1:top:anime",
      "2:top:anime",
    ]);
  });
});
