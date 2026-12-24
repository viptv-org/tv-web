import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../../src/tv-solid/runtime", () => ({ TvView: () => null, TvText: () => null }));
import { createActivateScene } from "../../src/tv-solid/remote/activate-scene";
import { createSeasonPicker } from "../../src/tv-solid/remote/activation/seasons";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import { createCatalogControls } from "../../src/tv-solid/remote/catalog-controls";
import { createLibraryControls } from "../../src/tv-solid/remote/library/controls";
import { createLiveScene } from "../../src/tv-solid/remote/live-scene";
import { createCatalogPager } from "../../src/tv-solid/remote/paging/catalog";
import { createDetailPager } from "../../src/tv-solid/remote/paging/detail";
import { createHomePager } from "../../src/tv-solid/remote/paging/home";
import { createShell } from "../../src/tv-solid/remote/shell";
import { createTvState } from "../../src/tv-solid/remote/state";
import type { Card, Detail, Home, LibraryPage, LibraryQuery, LivePage, Page, Row } from "../../src/tv-solid/remote/types";
import { landingFixture, stubs } from "./landing-fixture";

let dispose = () => {};
afterEach(() => { dispose(); });
const rooted = <T>(build: () => T) => createRoot(stop => { dispose = stop; return build(); });
const card = (id: string) => ({ identity: { kind: "series", id, ids: [] }, provider_id: "addon:1", title: id, badges: [] }) as Card;
const settled = () => new Promise(resolve => { setTimeout(resolve); });

/** Requests that the test answers itself; an aborted one fails like fetch. */
function server<Asked, Answer>() {
  const requests: { asked: Asked; signal: AbortSignal; answer: (value: Answer) => void; fail: (error: unknown) => void }[] = [];
  const request = (asked: Asked, signal: AbortSignal) => new Promise<Answer>((answer, fail) => {
    signal.addEventListener("abort", () => { fail(new DOMException("Aborted", "AbortError")); });
    requests.push({ asked, signal, answer, fail });
  });
  return { requests, request };
}

/** The list requests' scope: a new choice retires the one before it. */
function paging() {
  let owner = new AbortController();
  return () => { owner.abort(); owner = new AbortController(); return owner.signal; };
}

describe("the shell's two kinds of work", () => {
  function shell() {
    return rooted(() => {
      const tv = createTvState({});
      let retry = () => {};
      const { run, load } = createShell(stubs({
        api: stubs({ profile: "1", scopeEpoch: 0, setHdrModeProvider: undefined }), tv,
        retry: (work: () => void) => { retry = work; }, overlay: () => undefined, overlayClosing: () => false,
      }));
      return { tv, run, load, retry: () => { retry(); } };
    });
  }

  it("holds Select for work that must finish and not for a load", async () => {
    const { tv, run, load } = shell();
    let finish!: () => void;
    const saving = run(() => new Promise<void>(resolve => { finish = resolve; }));
    expect([tv.pending(), tv.replacing(), tv.busy()]).toEqual([true, false, true]);
    finish(); await saving;
    const loading = load(() => new Promise<void>(resolve => { finish = resolve; }));
    expect([tv.pending(), tv.replacing(), tv.busy()]).toEqual([false, true, true]);
    finish(); await loading;
    expect(tv.busy()).toBe(false);
  });

  it("stays busy until the last of two overlapping loads", async () => {
    const { tv, load } = shell();
    const finish: (() => void)[] = [];
    const work = () => new Promise<void>(resolve => { finish.push(resolve); });
    const first = load(work), second = load(work);
    finish[0](); await first;
    expect(tv.replacing()).toBe(true);
    finish[1](); await second;
    expect(tv.replacing()).toBe(false);
  });

  it("shows a load's failure and retries it, but not one that was dropped", async () => {
    const { tv, load, retry } = shell();
    await load(async () => { throw new DOMException("Aborted", "AbortError"); });
    expect(tv.error()).toBe("");
    const work = vi.fn().mockRejectedValueOnce(new Error("No answer")).mockResolvedValue(undefined);
    await load(work);
    expect(tv.error()).toBe("No answer");
    retry(); await settled();
    expect(work).toHaveBeenCalledTimes(2);
    expect([tv.error(), tv.busy()]).toEqual(["", false]);
  });
});

describe("Select while the page loads", () => {
  type Place = { screen: string; zone: string; column?: number; overlay?: Partial<Overlay>; controls?: boolean };
  function answers(place: Place, load: { pending?: boolean; replacing?: boolean }) {
    return !createActivateScene(stubs({
      screen: () => place.screen, zone: () => place.zone, column: () => place.column ?? 0,
      overlay: () => place.overlay, libraryType: () => place.controls ? {} : undefined,
      loading: () => true, pending: () => !!load.pending, replacing: () => !!load.replacing,
    })).blocked();
  }

  it.each<[string, Place]>([
    ["the navigation", { screen: "live", zone: "nav" }],
    ["a dialog", { screen: "live", zone: "live-groups", overlay: { kind: "choices" } }],
    ["the search keyboard", { screen: "search", zone: "keyboard" }],
    ["the calendar header", { screen: "calendar", zone: "calendar-days" }],
    ["My List's controls once it has them", { screen: "library", zone: "library-controls", controls: true }],
    ["the Type filter", { screen: "movie", zone: "filters" }],
    ["the settings groups", { screen: "settings", zone: "settings-nav" }],
    ["a title's actions", { screen: "detail", zone: "hero" }],
  ])("always answers on %s", (_name, place) => {
    expect(answers(place, {})).toBe(true);
    expect(answers(place, { replacing: true })).toBe(true);
    expect(answers(place, { pending: true })).toBe(false);
  });

  it.each<[string, Place]>([
    ["the group", { screen: "live", zone: "live-groups" }],
    ["the season", { screen: "detail", zone: "seasons" }],
    ["the genre", { screen: "movie", zone: "filters", column: 2 }],
  ])("answers on %s once the page has been drawn", (_name, place) => {
    expect(answers(place, {})).toBe(false);
    expect(answers(place, { replacing: true })).toBe(true);
  });

  it.each<[string, Place]>([
    ["the list", { screen: "live", zone: "content" }],
    ["the episodes", { screen: "detail", zone: "episodes" }],
    ["Home's hero", { screen: "home", zone: "hero" }],
    ["the sources", { screen: "detail", zone: "hero", overlay: { kind: "sources" } }],
    ["a dialog over the player", { screen: "player", zone: "content", overlay: { kind: "choices" } }],
    ["My List's controls before it has them", { screen: "library", zone: "library-controls" }],
    ["the first pages", { screen: "pairing", zone: "nav" }],
  ])("waits on %s", (_name, place) => {
    expect(answers(place, { replacing: true })).toBe(false);
  });

  it("runs a choice that only loads as a load", async () => {
    const run = vi.fn(async () => {}), load = vi.fn(async () => {});
    const choose = (loads: boolean) => createActivateScene(stubs({
      screen: () => "live", zone: () => "live-groups", choice: () => 0, error: () => "", notReady: () => false,
      overlay: () => ({ kind: "choices", items: [{ id: "a", label: "A", loads, run: () => {} }] }),
      overlayClosing: () => false, loading: () => false, pending: () => false, revealEndedControls: () => false, run, load,
    })).activate();
    await choose(true);
    expect([run.mock.calls.length, load.mock.calls.length]).toEqual([0, 1]);
    await choose(false);
    expect([run.mock.calls.length, load.mock.calls.length]).toEqual([1, 1]);
  });

  it("opens another Type as a new page, whose Catalog and Genre aren't there yet", async () => {
    const { tv, load } = rooted(() => {
      const state = createTvState({});
      const api = stubs({ profile: "1", scopeEpoch: 0, setHdrModeProvider: undefined });
      return { tv: state, load: createShell(stubs({ api, tv: state, retry: () => {} })).load };
    });
    let dialog!: { items: { id: string; loads?: boolean; run: () => Promise<void> }[] };
    const selectType = vi.fn(() => new Promise<void>(() => {}));
    createCatalogControls(stubs({
      screen: () => "movie", catalog: () => undefined, controls: () => undefined, selectType,
      discoveryTypes: () => [{ value: "movie", label: "Movies" }, { value: "series", label: "Series" }],
      filters: stubs({ current: () => ({}) }), dialogs: { open: (value: unknown) => { dialog = value as typeof dialog; }, close: () => {} },
    })).activate(0);
    const series = dialog.items.find(item => item.id === "series")!;
    expect(series.loads).toBe(true);
    await load(async () => { await series.run(); });
    expect(selectType).toHaveBeenCalledWith("series");
    expect(tv.replacing()).toBe(false);
  });
});

describe("choosing again while the first choice loads", () => {
  it("adds to the My List query that was asked for", async () => {
    const list = server<LibraryQuery, LibraryPage>();
    const control = (id: string, ...values: string[]) => ({ id, label: id, choices: values.map(value => ({ value, label: value })) });
    const answer = (query: LibraryQuery) => ({ cards: [], complete: true, query, controls: [control("type", "all", "movie"), control("sort", "added", "name")] }) as unknown as LibraryPage;
    const [library, adopt] = createSignal<LibraryPage>(answer({ type: "all", sort: "added" }));
    const [loading, setLoading] = createSignal(false);
    let dialog: { items: { id: string; value?: string; run: () => unknown }[] } | undefined;
    const controls = rooted(() => createLibraryControls({
      current: library, adopt, read: list.request, restart: paging(), loading: setLoading, landing: landingFixture,
      dialogs: { open: value => { dialog = value as typeof dialog; }, close: () => { dialog = undefined; } },
      selection: { current: () => 0, set: (() => 0) as never },
    }));
    const pick = (value: string) => {
      const chosen = dialog!.items.find(item => item.id === value)!.run() as Promise<void>;
      return chosen.catch(() => {});
    };
    controls.choose(controls.type()!);
    const first = pick("movie");
    expect(dialog).toBeUndefined();
    expect(controls.query()).toMatchObject({ type: "movie", sort: "added" });
    controls.choose(controls.type()!);
    expect(dialog!.items.find(item => item.value)?.id).toBe("movie");
    controls.choose(controls.sort()!);
    const second = pick("name");
    await first;
    expect(list.requests[0].signal.aborted).toBe(true);
    expect(loading()).toBe(true);
    expect(list.requests[1].asked).toEqual({ type: "movie", sort: "name" });
    list.requests[1].answer(answer({ type: "movie", sort: "name" }));
    await second;
    expect([library().query, controls.query(), loading()]).toEqual([{ type: "movie", sort: "name" }, { type: "movie", sort: "name" }, false]);
  });

  it("goes back to the shown My List query when the choice fails", async () => {
    const list = server<LibraryQuery, LibraryPage>();
    const [loading, setLoading] = createSignal(false);
    const controls = rooted(() => createLibraryControls({
      current: () => ({ query: { type: "all" } }) as unknown as LibraryPage, adopt: () => {}, read: list.request, restart: paging(),
      loading: setLoading, landing: landingFixture, dialogs: stubs({}), selection: stubs({}),
    }));
    const applied = controls.apply({ type: "movie" });
    list.requests[0].fail(new Error("No answer"));
    await expect(applied).rejects.toThrow("No answer");
    expect([controls.query(), loading()]).toEqual([{ type: "all" }, false]);
  });

  function live() {
    const groups = server<string | undefined, LivePage>();
    const scene = rooted(() => createLiveScene(stubs({
      api: stubs({ live: (_cursor: string, group: string | undefined, signal: AbortSignal) => groups.request(group, signal) }),
      restartPaging: paging(), landing: landingFixture, screen: () => "live", zone: () => "live-groups", column: () => 0,
      loading: () => false, scope: (owner => () => owner)(new AbortController()),
    })));
    const choose = (id: string | undefined) => scene.loadGroup(id).catch(() => {});
    const page = { channels: [], groups: [{ id: "a", label: "A" }, { id: "b", label: "B" }], complete: true } as unknown as LivePage;
    return { ...groups, scene, choose, page };
  }

  it("returns to the group on the page", async () => {
    const { requests, scene, choose, page } = live();
    void choose("a");
    expect(scene.chosenGroup()).toBe("a");
    void choose("a");
    expect(requests).toHaveLength(1);
    const back = choose(undefined);
    expect(scene.chosenGroup()).toBeUndefined();
    expect([requests.length, requests[0].signal.aborted]).toEqual([2, true]);
    requests[1].answer(page);
    await back;
    expect([scene.group(), scene.chosenGroup()]).toEqual([undefined, undefined]);
  });

  it("keeps the last of three groups", async () => {
    const { requests, scene, choose, page } = live();
    void choose("a"); void choose("b");
    await settled();
    expect(scene.chosenGroup()).toBe("b");
    requests[1].answer(page);
    await settled();
    expect([scene.group(), scene.chosenGroup()]).toEqual(["b", "b"]);
  });

  it("returns to the season on the page", async () => {
    const episodes = server<string, Detail>();
    const seasons = [1, 2].map(season => ({ season, episode_count: 3, offset: season * 10 }));
    const title = (id: string) => ({ item: card("title"), seasons, episodes: [card(id)], recommendations: [] }) as unknown as Detail;
    const [detail, adopt] = createSignal<Detail | undefined>(title("s1"));
    const [season, setSeason] = createSignal(0), [asked, setAsked] = createSignal<number>();
    const [choice, setChoice] = createSignal(0), [zone, setZone] = createSignal("seasons");
    let dialog!: { items: { run: () => unknown }[] };
    const open = createSeasonPicker(stubs({
      current: detail, adopt, season: { current: season, set: setSeason, asked: { current: asked, set: setAsked } },
      choice: setChoice, loading: () => {}, rememberedEpisode: () => 2, restart: paging(), landing: landingFixture,
      request: (_card: Card, offset: string, signal: AbortSignal) => episodes.request(offset, signal),
      open: (value: typeof dialog) => { dialog = value; }, close: () => {}, focus: { setColumn: () => {}, setZone },
    }));
    const pick = (index: number) => (dialog.items[index].run() as Promise<void>).catch(() => {});
    open();
    void pick(1);
    open();
    expect([asked(), choice()]).toEqual([1, 1]);
    void pick(1);
    expect(episodes.requests).toHaveLength(1);
    const back = pick(0);
    await settled();
    expect([asked(), zone(), episodes.requests[1].asked]).toEqual([0, "seasons", "10"]);
    episodes.requests[1].answer(title("s1-again"));
    await back;
    expect([asked(), season(), detail()!.episodes[0].title]).toEqual([undefined, 0, "s1-again"]);
    void pick(0);
    expect([zone(), episodes.requests.length]).toEqual(["episodes", 2]);
  });
});

describe("a next page that arrives after its list was replaced", () => {
  const owner = stubs<Parameters<typeof createCatalogPager>[0]["owner"]>({ generation: () => 1, busy: () => false, signal: () => new AbortController().signal });
  const replaced = async <T,>(more: () => Promise<void>, answer: () => void, replace: () => T) => {
    const operation = more();
    const next = replace();
    answer();
    await operation;
    return next;
  };

  it("isn't added to the new catalog", async () => {
    const [page, adopt] = createSignal<Page>({ cards: [card("old")], complete: false, next_cursor: "1" });
    let answer!: (page: Page) => void;
    const more = createCatalogPager(stubs({ owner, current: page, adopt, library: () => false, discover: () => new Promise<Page>(done => { answer = done; }) }));
    const fresh = await replaced(more, () => { answer({ cards: [card("late")], complete: true }); },
      () => adopt({ cards: [card("new")], complete: false, next_cursor: "9" }));
    expect(page()).toBe(fresh);
  });

  it("isn't added to the new season", async () => {
    const title = (id: string, next_cursor: string) => ({ item: card("title"), seasons: [], episodes: [card(id)], recommendations: [], next_cursor }) as unknown as Detail;
    const [detail, adopt] = createSignal<Detail | undefined>(title("s1", "1"));
    let answer!: (page: Detail) => void;
    const more = createDetailPager(stubs({ owner, current: detail, adopt, selected: () => card("title"), season: () => 0, request: () => new Promise<Detail>(done => { answer = done; }) }));
    const fresh = await replaced(more, () => { answer(title("s1-late", "2")); }, () => adopt(title("s2", "9")));
    expect(detail()).toBe(fresh);
  });

  it("isn't added twice to a Home row", async () => {
    const shelf = (cursor: string, ...ids: string[]) => ({ id: "row", title: "Row", cards: ids.map(card), next_cursor: cursor, browse: { target: "Discover", query: [{ id: "type", values: ["movie"] }, { id: "catalog", values: ["popular"] }] } }) as unknown as Row;
    const [home, adopt] = createSignal<Home | undefined>({ rows: [shelf("1", "a")] } as unknown as Home);
    let answer!: (page: Page) => void;
    const more = createHomePager(stubs({ owner, adopt, rows: () => home()!.rows, row: () => 0, column: () => 0, request: () => new Promise<Page>(done => { answer = done; }) }));
    await replaced(more, () => { answer({ cards: [card("b")], complete: false, next_cursor: "2" }); },
      () => adopt({ rows: [shelf("2", "a", "b")] } as unknown as Home));
    expect(home()!.rows[0].cards.map(item => item.title)).toEqual(["a", "b"]);
  });
});
