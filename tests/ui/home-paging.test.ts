import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";
import { createPagingScene } from "../../src/tv-solid/remote/paging-scene";
import { createHomePager } from "../../src/tv-solid/remote/paging/home";
import { endsInSeeAll, rowStops } from "../../src/tv-solid/remote/home-see-all";
import { stremioHome } from "../../src/tv-solid/remote/stremio-home";
import type { Card, Home, Page, Row } from "../../src/tv-solid/remote/types";

let dispose = () => {};
afterEach(() => { dispose(); });

const card = (id: string) =>
  ({ identity: { kind: "movie", id, ids: [] }, provider_id: "addon:1", title: id, badges: [] }) as Card;
const titles = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => `t${from + index}`);
const shelf = (ids: string[], next_cursor: string | null, target = "Discover") =>
  ({ id: "popular", title: "Popular", state: "Ready", cards: ids.map(card), next_cursor, browse: { target, query: [{ id: "type", values: ["movie"] }, { id: "catalog", values: ["popular"] }] } }) as Row;
const homeOf = (...rows: Row[]) => ({ featured: [], rows, complete: true, revision: 0 }) as Home;

type AddOn = (skip: number) => Page;

/** An add-on whose pages start at a multiple of its page size, whatever `skip` asks for. */
const roundsDown = (list: string[], size: number): AddOn => skip => {
  const start = Math.floor(skip / size) * size;
  const next = start + size;
  return { cards: list.slice(start, next).map(card), next_cursor: next < list.length ? String(next) : null, complete: next >= list.length };
};
const exact = (list: string[], size: number): AddOn => skip =>
  ({ cards: list.slice(skip, skip + size).map(card), next_cursor: skip + size < list.length ? String(skip + size) : null, complete: skip + size >= list.length });

function open(row: Row, addOn: AddOn, gate?: Promise<void>) {
  return createRoot(stop => {
    dispose = stop;
    const [home, setHome] = createSignal<Home | undefined>(stremioHome(homeOf(row)));
    const [column, setColumn] = createSignal(0);
    const asked: string[] = [];
    const failures: unknown[] = [];
    const rows = () => home()?.rows ?? [];
    const paging = createPagingScene({
      screen: () => "home", zone: () => "rows", row: () => 0, column, setColumn, parent: () => new AbortController(),
      length: () => rowStops(rows()[0]), next: () => rows()[0].next_cursor ?? undefined, shelf: () => rows()[0],
      more: async () => {}, loadHomePage: () => load(), rememberHomeRow: () => {}, loadGuides: () => {},
    });
    const load = createHomePager({
      owner: { generation: paging.generation, busy: paging.busy, setBusy: paging.setBusy, signal: paging.pageSignal,
        cancelFocus: paging.cancelFocus, settleFocus: paging.settle, fail: error => { failures.push(error); } },
      rows, row: () => 0, column, adopt: setHome,
      request: async values => { asked.push(String(values.skip)); await gate; return addOn(Number(values.skip)); },
    });
    return {
      asked, failures, column, setColumn, load,
      cards: () => rows()[0].cards,
      shown: () => rows()[0].cards.map(item => item.title),
      cursor: () => rows()[0].next_cursor ?? null,
      right: () => { paging.moveToItem(column() + 1, rowStops(rows()[0]), rows()[0].next_cursor); return load(); },
      seeAll: () => endsInSeeAll(rows()[0]),
    };
  });
}

describe("a Home row that loads more titles", () => {
  it("shows each title once when the add-on rounds the position down to a page", async () => {
    const list = titles(0, 60);
    const row = open(shelf(list.slice(0, 12), "12"), roundsDown(list, 20));
    const loaded = row.cards();
    row.setColumn(9);
    await row.load();
    expect(row.shown()).toEqual(titles(0, 20));
    expect(row.cards().slice(0, 12).every((item, index) => item === loaded[index])).toBe(true);
    expect(row.column()).toBe(9);
    for (const column of [18, 38]) { row.setColumn(column); await row.load(); }
    expect(row.shown()).toEqual(list);
    expect([row.asked, row.cursor(), row.failures]).toEqual([["12", "20", "40"], null, []]);
  });

  it("ends when a page only repeats what the row already has", async () => {
    const list = titles(0, 40);
    const row = open(shelf(list.slice(0, 12), "12"), () => ({ cards: list.slice(0, 12).map(card), next_cursor: "24", complete: false }));
    row.setColumn(11);
    await row.right();
    expect([row.shown(), row.cursor(), row.seeAll(), row.column()]).toEqual([titles(0, 12), null, true, 12]);
    await row.right();
    expect([row.asked, row.column()]).toEqual([["12"], 12]);
  });

  it("moves to the first new title when Right waits for a page that partly repeats", async () => {
    const list = titles(0, 40);
    const row = open(shelf(list.slice(0, 12), "12"), roundsDown(list, 20));
    row.setColumn(11);
    await row.right();
    expect([row.column(), row.shown()[row.column()]]).toEqual([12, "t12"]);
  });

  it("shows a title the add-on lists twice only once, in the first answer and in a later page", async () => {
    const list = ["a", "b", "a", "c", "d", "b", "e", "e", "f"];
    const row = open(shelf(list.slice(0, 4), "4"), exact(list, 4));
    expect(row.shown()).toEqual(["a", "b", "c"]);
    row.setColumn(2);
    await row.load();
    expect([row.shown(), row.column()]).toEqual([["a", "b", "c", "d", "e"], 2]);
    await row.load();
    expect([row.shown(), row.cursor()]).toEqual([["a", "b", "c", "d", "e", "f"], null]);
  });
});

describe("the end of a catalog row", () => {
  it("stops at sixty titles and then offers the rest", async () => {
    const list = titles(0, 200);
    const row = open(shelf(list.slice(0, 12), "12"), exact(list, 20));
    while (row.cursor()) { expect(row.seeAll()).toBe(false); row.setColumn(row.cards().length - 1); await row.load(); }
    expect([row.shown(), row.asked, row.seeAll()]).toEqual([titles(0, 60), ["12", "32", "52"], true]);
    row.setColumn(59);
    await row.right();
    expect(row.column()).toBe(60);
    await row.right();
    expect([row.column(), row.asked.length]).toEqual([60, 3]);
  });

  it("has nothing more to offer once the row holds the whole list", async () => {
    const list = titles(0, 17);
    const row = open(shelf(list.slice(0, 12), "12"), exact(list, 12));
    row.setColumn(11);
    await row.load();
    row.setColumn(16);
    await row.right();
    expect([row.shown(), row.seeAll(), row.column()]).toEqual([list, false, 16]);
  });

  it("offers the full list when a list of exactly sixty was cut short by the limit only", async () => {
    const sixty = open(shelf(titles(0, 12), "12"), exact(titles(0, 60), 48));
    sixty.setColumn(11);
    await sixty.load();
    expect([sixty.cards().length, sixty.seeAll()]).toEqual([60, false]);
    dispose();
    const more = open(shelf(titles(0, 12), "12"), exact(titles(0, 61), 49));
    more.setColumn(11);
    await more.load();
    expect([more.cards().length, more.seeAll()]).toEqual([60, true]);
  });

  it("holds the focus on the last title while a page loads, then moves it once", async () => {
    const list = titles(0, 12);
    let answer!: () => void;
    const row = open(shelf(list, "12"), () => ({ cards: list.map(card), next_cursor: "24", complete: false }), new Promise(done => { answer = done; }));
    row.setColumn(11);
    const landed = row.right();
    void row.right();
    expect([row.column(), row.seeAll()]).toEqual([11, false]);
    answer();
    await landed;
    expect([row.column(), row.seeAll()]).toEqual([12, true]);
  });

  it("leaves the focus where the viewer went when the page lands later", async () => {
    let answer!: () => void;
    const row = open(shelf(titles(0, 12), "12"), exact(titles(0, 40), 12), new Promise(done => { answer = done; }));
    row.setColumn(11);
    const landed = row.right();
    row.setColumn(8);
    answer();
    await landed;
    expect([row.column(), row.cards().length]).toEqual([8, 24]);
  });
});

it("keeps every entry of a personal row", () => {
  const personal = shelf(["a", "b", "a"], null, "Continue");
  expect(stremioHome(homeOf(personal))!.rows[0].cards).toBe(personal.cards);
});
