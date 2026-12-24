import { createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { openingList, selections } from "../../src/tv-solid/remote/discovery-types";
import { catalogList, endsInSeeAll, keepPagedRows, rowStops, shelfPreview, stopIndex, stopKey, withPage } from "../../src/tv-solid/remote/home-see-all";
import { createNavigationScene } from "../../src/tv-solid/remote/navigation-scene";
import type { Card, Catalog, Controls, Home, Row } from "../../src/tv-solid/remote/types";
import { landingFixture, stubs } from "./landing-fixture";

const card = (id: string, saved = false) =>
  ({ identity: { kind: "movie", id, ids: [] }, provider_id: "addon:7", title: id, badges: [], view: { saved } }) as unknown as Card;
const titles = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => `t${from + index}`);
const field = (id: string, value: string) => ({ id, values: [value] });
const popular = [field("type", "movie"), field("catalog", "popular"), field("addon_id", "7")];
const row = (ids: string[], extra: Partial<Row> = {}): Row =>
  ({ id: "popular", title: "Popular", state: "Ready", cards: ids.map(id => card(id)), next_cursor: null, browse: { target: "Discover", query: popular }, ...extra });
const homeOf = (...rows: Row[]) => ({ featured: [], rows, complete: true, revision: 0 }) as Home;
const shown = (value: Row | undefined) => value?.cards.map(item => item.title);
const none = { partial: false, saved: () => false };

describe("which rows end in the See all card", () => {
  it("adds one stop to a catalog row that isn't known to hold its whole list", () => {
    expect([endsInSeeAll(row(["a", "b"])), rowStops(row(["a", "b"]))]).toEqual([true, 3]);
  });

  it.each([
    ["another page is coming", row(["a"], { next_cursor: "12" })],
    ["the row holds the whole list", row(["a"], { paged: "whole" })],
    ["the row failed", row(["a"], { state: "Failed" })],
    ["there is no title", row([], { state: "Empty" })],
    ["Continue Watching", row(["a"], { browse: { target: "Continue", query: [] } })],
    ["My List", row(["a"], { browse: { target: "Library", query: [] } })],
    ["the server names no list", row(["a"], { browse: null })],
    ["the type has a page of its own", row(["a"], { browse: { target: "Discover", query: [field("type", "live"), field("catalog", "news")] } })],
  ])("leaves it out when %s", (_, value) => {
    expect([endsInSeeAll(value), rowStops(value)]).toEqual([false, value.cards.length]);
  });

  it("keeps the last title in the preview while the card has the focus", () => {
    expect([shelfPreview(row(["a", "b"]), 1)?.title, shelfPreview(row(["a", "b"]), 2)?.title]).toEqual(["b", "b"]);
    expect(shelfPreview(row(["a", "b"], { next_cursor: "12" }), 2)).toBeUndefined();
  });
});

describe("a Home refresh after the viewer paged a row", () => {
  const paged = () => withPage(withPage(row(titles(0, 12), { next_cursor: "12" }), { cards: titles(12, 40).map(id => card(id)), next_cursor: "40" }),
    { cards: titles(40, 80).map(id => card(id)), next_cursor: "80" });

  it("keeps the loaded titles and the card", () => {
    const [kept] = keepPagedRows(homeOf(paged()), homeOf(row(titles(0, 12), { next_cursor: "12" })), none)!.rows;
    expect([shown(kept), kept.next_cursor, endsInSeeAll(kept)]).toEqual([titles(0, 60), null, true]);
    expect(stopIndex(kept, stopKey(paged(), 60), 60)).toBe(60);
  });

  it("takes the server's order first and stays within the limit", () => {
    const fresh = row(["new", ...titles(0, 11)], { next_cursor: "12" });
    const [kept] = keepPagedRows(homeOf(paged()), homeOf(fresh), none)!.rows;
    expect(shown(kept)).toEqual(["new", ...titles(0, 59)]);
  });

  it("goes on from where the row was", () => {
    const old = withPage(row(titles(0, 12), { next_cursor: "12" }), { cards: titles(12, 24).map(id => card(id)), next_cursor: "24" });
    const [kept] = keepPagedRows(homeOf(old), homeOf(row(titles(0, 12), { next_cursor: "12" })), none)!.rows;
    expect([kept.cards.length, kept.next_cursor]).toEqual([24, "24"]);
  });

  it("drops them when the row now stands for another list", () => {
    const other = row(titles(0, 12), { next_cursor: "12", browse: { target: "Discover", query: [...popular, field("genre", "Drama")] } });
    expect(keepPagedRows(homeOf(paged()), homeOf(other), none)!.rows[0]).toBe(other);
  });

  it("puts the focus on the last title when the card is gone", () => {
    expect(stopIndex(row(titles(0, 12), { next_cursor: "12" }), stopKey(paged(), 60), 60)).toBe(11);
  });

  it("marks the kept titles with what My List holds now", () => {
    const [kept] = keepPagedRows(homeOf(paged()), homeOf(row(titles(0, 12), { next_cursor: "12" })),
      { partial: false, saved: value => value.title === "t20" })!.rows;
    expect(kept.cards.filter(value => value.view?.saved).map(value => value.title)).toEqual(["t20"]);
  });

  it("keeps catalog rows a partial answer left out, and only those", () => {
    const below = row(["x"], { id: "below" }), personal = row(["y"], { id: "continue", browse: { target: "Continue", query: [] } });
    const before = homeOf(personal, row(["a"]), below), fresh = homeOf(row(["a"]));
    const ids = (partial: boolean) => keepPagedRows(before, fresh, { partial, saved: () => false })!.rows.map(value => value.id);
    expect([ids(true), ids(false)]).toEqual([["popular", "below"], ["popular"]]);
  });
});

describe("the list the card opens", () => {
  const genre = { id: "genre", label: "Genre", kind: "SingleChoice", required: true, choices: ["Action", "Drama"].map(value => ({ value, label: value })) };
  const catalog = (id: string, addon_id: number, extra: Partial<Catalog> = {}): Catalog => ({ id, name: `${id} ${addon_id}`, type: "movie", addon_id, controls: [], ...extra });
  const controls = (...catalogs: Catalog[]) => ({ controls: [], catalogs }) as unknown as Controls;
  const opened = (value: Controls, ...query: ReturnType<typeof field>[]) =>
    openingList(value, "movie", { ...catalogList(row(["a"], { browse: { target: "Discover", query } }))!, name: "Popular" });

  it("tells two add-ons with the same list name apart", () => {
    expect(opened(controls(catalog("popular", 3), catalog("popular", 7)), ...popular).catalog?.name).toBe("popular 7");
  });

  it("starts with the row's filters, over the list's own default", () => {
    const value = controls(catalog("popular", 7, { controls: [genre] as never }));
    expect(opened(value, ...popular).filters).toEqual({ genre: ["Action"] });
    const { filters } = opened(value, ...popular, field("genre", "Drama"), field("year", "2020"));
    expect(selections(filters)).toEqual([field("genre", "Drama"), field("year", "2020")]);
  });

  it("still names the row's list when the page doesn't offer it", () => {
    expect(opened(controls(catalog("other", 7)), ...popular).catalog).toMatchObject({ id: "popular", addon_id: 7, name: "Popular" });
  });

  it("starts on the first list when nothing was asked for", () => {
    expect(openingList(controls(catalog("first", 1), catalog("popular", 7)), "movie").catalog?.id).toBe("first");
  });

  it("is the one a v4 server is asked for, and Home is remembered first", async () => {
    const [screen, setScreen] = createSignal("home"), [zone, setZone] = createSignal("rows");
    const [current, setCatalog] = createSignal<Catalog>(), [filters, setFilters] = createSignal<Record<string, string[]>>({});
    const remember = vi.fn(() => screen());
    const browseV4 = vi.fn(async () => ({
      controls: controls(catalog("newest", 7), catalog("popular", 7, { controls: [genre] as never })),
      page: { cards: [card("a")], complete: true },
    }));
    const navigation = createNavigationScene(stubs({
      landing: landingFixture, screen, setScreen, zone, setZone, setCatalog, setFilters, remember,
      resetScope: () => new AbortController().signal, api: stubs({ v4Supported: true, browseV4 }),
    }));
    await navigation.openCatalog(row(["a"], { browse: { target: "Discover", query: [...popular, field("genre", "Drama")] } }));
    expect(remember).toHaveReturnedWith("home");
    expect(browseV4).toHaveBeenCalledWith("movie", { catalog: "popular", addon_id: 7, values: [field("genre", "Drama")] }, expect.anything());
    expect([screen(), zone(), current()?.id, filters()]).toEqual(["movie", "filters", "popular", { genre: ["Drama"] }]);
  });
});
