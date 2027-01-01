import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, createSignal } from "solid-js";
import { createCatalogCarousel, createCatalogCollection } from "../../src/tv-solid/remote/catalog-carousel";
import { createContentNavigation } from "../../src/tv-solid/remote/navigation/content";
import { createCatalogPager } from "../../src/tv-solid/remote/paging/catalog";
import { createTvState } from "../../src/tv-solid/remote/state";
import { uniqueCards } from "../../src/tv-solid/remote/card-collection";
import { HERO_SLIDE_MS } from "../../src/tv-solid/remote/heroCycle";
import type { Card } from "../../src/tv-solid/remote/types";

function card(id: string, title: string): Card {
  return {
    identity: { kind: "movie", id, ids: [{ namespace: "imdb", value: id }] },
    provider_id: "cinemeta",
    title,
    badges: [],
    landscape: `https://example.invalid/${id}-backdrop.jpg`,
    poster: `https://example.invalid/${id}-poster.jpg`,
  };
}

describe("catalog card deduplication (#444)", () => {
  it("deduplicates initial page cards so activation index matches rendered grid order", () => {
    createRoot((dispose) => {
      const state = createTvState({ initialLoading: false });
      const raw = [
        card("tt001", "Alpha"),
        card("tt001", "Alpha duplicate"),
        card("tt002", "Fatherland"),
        card("tt003", "Dune"),
      ];
      state.setPage({ cards: raw, complete: true });

      const rendered = uniqueCards(state.page().cards);
      expect(state.page().cards.map((c) => c.title)).toEqual(["Alpha", "Fatherland", "Dune"]);
      expect(rendered.map((c) => c.title)).toEqual(["Alpha", "Fatherland", "Dune"]);
      // Index 2 is Dune in both the rendered grid and state.page().cards.
      expect(state.page().cards[2]?.title).toBe("Dune");
      expect(rendered[2]?.title).toBe("Dune");
      dispose();
    });
  });

  it("deduplicates overlapping cards across paginated catalog responses", async () => {
    await new Promise<void>((resolve, reject) => {
      createRoot((dispose) => {
        const state = createTvState({ initialLoading: false });
        state.setPage({
          cards: [card("tt001", "Alpha"), card("tt002", "Fatherland")],
          next_cursor: "p2",
          complete: false,
        });

        let busy = false;
        const loadMore = createCatalogPager({
          owner: {
            generation: () => 1,
            busy: () => busy,
            setBusy: (v) => { busy = v; },
            signal: () => new AbortController().signal,
            cancelFocus: () => {},
            settleFocus: () => {},
            fail: (err) => {
              dispose();
              reject(err);
            },
          },
          current: state.page,
          adopt: state.setPage,
          library: () => false,
          discover: async () => ({
            cards: [card("tt002", "Fatherland"), card("tt003", "Dune")],
            next_cursor: null,
            complete: true,
          }),
          readLibrary: async () => ({ cards: [], complete: true }),
        });

        loadMore().then(() => {
          expect(state.page().cards.map((c) => c.title)).toEqual(["Alpha", "Fatherland", "Dune"]);
          expect(state.page().cards[2]?.title).toBe("Dune");
          dispose();
          resolve();
        }).catch((err: unknown) => {
          dispose();
          reject(err);
        });
      });
    });
  });
});

describe("catalog hero spatial navigation & timer rotation (#445)", () => {
  const stops: (() => void)[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  });

  afterEach(() => {
    stops.splice(0).forEach((stop) => stop());
    vi.useRealTimers();
  });

  const sampleCards = [
    card("tt1", "One"),
    card("tt2", "Two"),
    card("tt3", "Three"),
    card("tt4", "Four"),
    card("tt5", "Five"),
    card("tt6", "Six"),
  ];

  function setupCollection(initialScreen: "movies" | "series" | "library" = "movies") {
    let result!: {
      screen: () => "movies" | "series" | "library";
      zone: () => string;
      column: () => number;
      setZone: (z: string) => void;
      setCovered: (v: boolean) => void;
      collection: ReturnType<typeof createCatalogCollection>;
      navigate: (dx: number, dy: number) => void;
      activated: Array<{ id: string; action: string }>;
    };
    createRoot((dispose) => {
      stops.push(dispose);
      const [screen] = createSignal<"movies" | "series" | "library">(initialScreen);
      const [zone, setZone] = createSignal("collection");
      const [column, setColumn] = createSignal(0);
      const [covered, setCovered] = createSignal(false);
      const activated: Array<{ id: string; action: string }> = [];

      const collection = createCatalogCollection({
        screen,
        home: () => undefined,
        scope: () => "profile:1",
        covered,
        fetchArt: async () => undefined,
        cards: () => sampleCards,
        zone,
        column,
        setZone,
        setColumn,
        saved: () => false,
        activate: (c, action) => activated.push({ id: c.identity.id, action }),
      });

      const navigate = createContentNavigation({
        screen,
        focus: { zone, column, setZone, setColumn },
        navIndex: () => 2,
        collection,
        libraryControls: () => 2,
        catalogControls: () => 3,
        content: {
          count: () => sampleCards.length,
          columns: () => 6,
          cursor: () => null,
          remembered: () => 0,
        },
        search: { needsRetry: () => false, remember: () => {} },
        paging: { move: () => {}, more: () => {} },
        loadGuide: () => {},
      });

      result = { screen, zone, column, setZone, setCovered, collection, navigate, activated };
    });
    return result;
  }

  it("moves straight to grid on ONE ArrowDown from Play, My List, or Details (never sideways)", () => {
    for (const screen of ["movies", "series", "library"] as const) {
      const ctx = setupCollection(screen);
      expect(ctx.collection.enter()).toBe(true);
      expect(ctx.zone()).toBe("collection");
      expect(ctx.collection.row.focusedAction()).toBe("play");
      expect(ctx.column()).toBe(0);

      // ONE Down from Play -> straight to content grid (never My List!)
      ctx.navigate(0, 1);
      expect(ctx.zone()).toBe("content");
      expect(ctx.column()).toBe(0);

      // Up from top row of grid returns to collection Play
      ctx.navigate(0, -1);
      expect(ctx.zone()).toBe("collection");
      expect(ctx.collection.row.focusedAction()).toBe("play");

      // Right -> My List, then ONE Down -> straight to content grid
      ctx.navigate(1, 0);
      expect(ctx.collection.row.focusedAction()).toBe("save");
      expect(ctx.column()).toBe(1);
      ctx.navigate(0, 1);
      expect(ctx.zone()).toBe("content");

      // Return to collection -> Right x2 -> Details -> ONE Down -> straight to content grid
      ctx.navigate(0, -1);
      ctx.navigate(1, 0);
      ctx.navigate(1, 0);
      expect(ctx.collection.row.focusedAction()).toBe("details");
      expect(ctx.column()).toBe(2);
      ctx.navigate(0, 1);
      expect(ctx.zone()).toBe("content");
    }
  });

  it("moves straight up to filters/library-controls on ONE ArrowUp from any hero button", () => {
    const movies = setupCollection("movies");
    movies.collection.enter();
    movies.navigate(1, 0); // My List
    expect(movies.collection.row.focusedAction()).toBe("save");
    movies.navigate(0, -1); // ONE Up -> filters (NOT back to Play)
    expect(movies.zone()).toBe("filters");

    const series = setupCollection("series");
    series.collection.enter();
    series.navigate(1, 0);
    series.navigate(1, 0); // Details
    series.navigate(0, -1); // ONE Up -> filters
    expect(series.zone()).toBe("filters");

    const library = setupCollection("library");
    library.collection.enter();
    library.navigate(1, 0); // My List
    library.navigate(0, -1); // ONE Up -> library-controls
    expect(library.zone()).toBe("library-controls");
  });

  it("clamps Left/Right strictly to action buttons and never cycles slides via D-pad", () => {
    const ctx = setupCollection("series");
    ctx.collection.enter();
    expect(ctx.collection.row.index()).toBe(0);
    expect(ctx.collection.row.focusedAction()).toBe("play");

    // Left at Play clamps on Play and does NOT change hero slide
    ctx.navigate(-1, 0);
    expect(ctx.collection.row.focusedAction()).toBe("play");
    expect(ctx.collection.row.index()).toBe(0);

    // Right moves Play -> My List -> Details, then clamps at Details (never enters right-side list)
    ctx.navigate(1, 0);
    expect(ctx.collection.row.focusedAction()).toBe("save");
    expect(ctx.collection.row.index()).toBe(0);

    ctx.navigate(1, 0);
    expect(ctx.collection.row.focusedAction()).toBe("details");
    expect(ctx.collection.row.index()).toBe(0);

    ctx.navigate(1, 0);
    expect(ctx.collection.row.focusedAction()).toBe("details");
    expect(ctx.collection.row.index()).toBe(0);
  });

  it("rotates the hero list strictly on a timer and pauses when scrolled into grid or covered", () => {
    const ctx = setupCollection("series");
    ctx.collection.enter();
    expect(ctx.collection.row.index()).toBe(0);
    expect(ctx.collection.row.cards().length).toBe(5);

    vi.advanceTimersByTime(HERO_SLIDE_MS - 1);
    expect(ctx.collection.row.index()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(ctx.collection.row.index()).toBe(1);

    // Pause while covered by an overlay
    ctx.setCovered(true);
    vi.advanceTimersByTime(HERO_SLIDE_MS * 3);
    expect(ctx.collection.row.index()).toBe(1);

    // Resume when uncovered
    ctx.setCovered(false);
    vi.advanceTimersByTime(HERO_SLIDE_MS);
    expect(ctx.collection.row.index()).toBe(2);

    // Pause while user is down in the grid
    ctx.navigate(0, 1);
    expect(ctx.zone()).toBe("content");
    vi.advanceTimersByTime(HERO_SLIDE_MS * 3);
    expect(ctx.collection.row.index()).toBe(2);

    // Wrap around back to 0 across the 5 featured cards
    ctx.navigate(0, -1);
    vi.advanceTimersByTime(HERO_SLIDE_MS);
    expect(ctx.collection.row.index()).toBe(3);
    vi.advanceTimersByTime(HERO_SLIDE_MS);
    expect(ctx.collection.row.index()).toBe(4);
    vi.advanceTimersByTime(HERO_SLIDE_MS);
    expect(ctx.collection.row.index()).toBe(0);
  });

  it("unit-tests createCatalogCarousel move directly", () => {
    createRoot((dispose) => {
      stops.push(dispose);
      const row = createCatalogCarousel({
        cards: () => sampleCards.slice(0, 5),
        selected: () => 0,
        focused: () => true,
        isSaved: () => false,
        onSelect: () => {},
        onActivate: () => {},
      });
      expect(row.focusedAction()).toBe("play");
      expect(row.move(0, 1)).toBe(false);
      expect(row.focusedAction()).toBe("play");
      expect(row.move(0, -1)).toBe(false);
      expect(row.move(1, 0)).toBe(true);
      expect(row.focusedAction()).toBe("save");
      expect(row.move(0, -1)).toBe(false);
      expect(row.focusedAction()).toBe("save");
    });
  });
});
