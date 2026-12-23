import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";
import { createSeasonPicker } from "../../src/tv-solid/remote/activation/seasons";
import { createDetailRefresh } from "../../src/tv-solid/remote/detail-refresh";
import { createNavigationScene, type HistoryEntry } from "../../src/tv-solid/remote/navigation-scene";
import { createDetailPager } from "../../src/tv-solid/remote/paging/detail";
import type { Card, Detail, TitleAction } from "../../src/tv-solid/remote/types";
import { landingFixture, stubs } from "./landing-fixture";

let dispose = () => {};
afterEach(() => { dispose(); });

const card = (id: string, season?: number) => ({
  identity: { kind: "series", id, ids: [], ...(season ? { episode: { season, episode: 1 } } : {}) }, provider_id: "addon:1", title: id, badges: [],
}) as unknown as Card;
const seasons = [{ season: 1, episode_count: 30, offset: 0 }, { season: 2, episode_count: 30, offset: 30 }];
const title = (season: number, recommendations: string[], next_cursor: string | null = null) => ({
  item: card("title"), seasons, episodes: [card(`s${season}`, season)], recommendations: recommendations.map(id => card(id)), next_cursor,
}) as Detail;
const action = { card: card("title"), label: "Play", resume: false, source_selection: "best" } as TitleAction;
const signal = new AbortController().signal;

function page(shown: Detail | undefined) {
  return createRoot(stop => {
    dispose = stop;
    const [detail, setDetail] = createSignal<Detail | undefined>(shown), [season, setSeason] = createSignal(0);
    return { detail, setDetail, season, setSeason, recommendations: () => detail()?.recommendations.map(item => item.title) };
  });
}

describe("recommendations stay when a later answer comes without them", () => {
  async function changeSeason(shown: Detail, answer: Detail, meanwhile?: Detail) {
    const { detail, setDetail, season, setSeason, recommendations } = page(shown);
    let dialog!: { items: { run: () => Promise<void> }[] }, finish!: (value: Detail) => void;
    createSeasonPicker(stubs({
      current: detail, adopt: setDetail, season: { current: season, set: setSeason, asked: { current: () => undefined, set: () => {} } },
      choice: () => {}, loading: () => {}, restart: () => signal, landing: landingFixture, focus: { setColumn: () => {}, setZone: () => {} },
      request: () => new Promise<Detail>(resolve => { finish = resolve; }), open: (value: typeof dialog) => { dialog = value; }, close: () => {},
    }))();
    const chosen = dialog.items[1].run();
    if (meanwhile) setDetail(meanwhile);
    finish(answer);
    await chosen;
    return { episodes: detail()!.episodes.map(item => item.title), recommendations: recommendations() };
  }

  it("on a season change", async () => {
    expect(await changeSeason(title(1, ["a", "b"]), title(2, []))).toEqual({ episodes: ["s2"], recommendations: ["a", "b"] });
  });

  it("on a season change, also when they arrived while it loaded", async () => {
    expect((await changeSeason(title(1, []), title(2, []), title(1, ["late"]))).recommendations).toEqual(["late"]);
  });

  it("unless the answer has its own", async () => {
    expect((await changeSeason(title(1, ["a", "b"]), title(2, ["new"]))).recommendations).toEqual(["new"]);
  });

  it("on the next page of episodes", async () => {
    const { detail, setDetail, season, recommendations } = page(title(1, ["a", "b"], "1"));
    await createDetailPager(stubs({
      owner: stubs({ generation: () => 1, busy: () => false, signal: () => signal }),
      current: detail, adopt: setDetail, selected: () => card("title"), season, episodeCount: () => 1, request: async () => title(1, [], "2"),
    }))();
    expect([detail()!.episodes.length, recommendations()]).toEqual([2, ["a", "b"]]);
  });

  it("on the refresh after playback, with the focus on them", async () => {
    const { detail, setDetail, season, setSeason, recommendations } = page(title(1, ["a", "b"]));
    const [column, setColumn] = createSignal(1);
    await createDetailRefresh({
      api: { detail: async () => title(1, []), titleAction: async () => action }, detail: { current: detail, set: setDetail, action: createSignal<TitleAction>()[1] },
      selected: () => card("title"), focused: () => card("b"), season: { current: season, set: setSeason }, generation: () => 1, current: () => true,
      focus: { zone: () => "recommendations", column, setColumn }, resolve: (cards, _key, fallback) => Math.min(fallback, Math.max(0, cards.length - 1)),
    })(signal, "profile", () => {});
    expect([recommendations(), column()]).toEqual([["a", "b"], 1]);
  });

  const answers = async (_card: Card, offset: string) => offset === "0" ? title(1, ["a", "b"]) : title(2, []);
  const navigation = (state: ReturnType<typeof page>, api: object, focus = {}) => createNavigationScene(stubs({
    screen: () => "home", setDetail: state.setDetail, setSeasonIndex: state.setSeason, resetScope: () => signal, landing: landingFixture,
    api: stubs({ v4Supported: false, detail: answers, titleAction: async () => action, ...api }), ...focus,
  }));

  it("on opening a title at a later season", async () => {
    for (const v4Supported of [false, true]) {
      const state = page(undefined);
      await navigation(state, {
        v4Supported,
        detailV4: async (item: Card, offset: string) => ({ detail: await answers(item, offset), viewingAction: action, recommendationsDeferred: false }),
      }).openDetail(card("title", 2));
      expect([state.season(), state.recommendations()]).toEqual([1, ["a", "b"]]);
    }
  });

  it("on Back to a later season that must load again", async () => {
    const state = page(undefined);
    await navigation(state, {}).restore({
      screen: "detail", zone: "seasons", column: 0, row: 0, selected: card("title"), seasonIndex: 1, stale: true,
    } as HistoryEntry);
    expect([state.season(), state.detail()!.episodes[0].title, state.recommendations()]).toEqual([1, "s2", ["a", "b"]]);
  });

  it("and Back to them moves to the title's buttons when the fresh title has none", async () => {
    for (const [cards, focus] of [[[], ["hero", 0]], [["a", "b"], ["recommendations", 1]]] as const) {
      const state = page(undefined), [zone, setZone] = createSignal<string>("hero"), [column, setColumn] = createSignal(0);
      await navigation(state, {
        detail: async () => title(1, [...cards]),
      }, { setZone, setColumn, focusIndex: (list: Card[], key: string) => list.findIndex(item => item.title === key) }).restore({
        screen: "detail", zone: "recommendations", column: 1, row: 0, selected: card("title"), seasonIndex: 0, focusKey: "b", stale: true,
      } as HistoryEntry);
      expect([zone(), column()]).toEqual(focus);
    }
  });
});
