import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";
import { createDetailPresentation } from "../../src/tv-solid/remote/detail-presentation";
import { createNavigationScene, type HistoryEntry } from "../../src/tv-solid/remote/navigation-scene";
import { titleCard } from "../../src/tv-solid/remote/presentation-card";
import type { Card, Detail, Home, TitleAction } from "../../src/tv-solid/remote/types";
import { stubs } from "./landing-fixture";

let dispose = () => {};
afterEach(() => { dispose(); });

const card = (kind: string, id: string, fields: object = {}) =>
  ({ identity: { kind, id, ids: [] }, provider_id: "addon:1", title: id, badges: [], ...fields }) as unknown as Card;
const movie = card("movie", "film", { description: "About a film" });
const series = card("series", "show", { logo: "show-logo", description: "About the show" });
const episode = card("series", "show:1:2", {
  title: "The second one", description: "About one episode", logo: "show-logo", landscape: "still", poster: "show-poster",
  parent_identity: series.identity, view: { saved: true, progress: 0.4 },
});
episode.identity.episode = { season: 1, episode: 2 } as never;

describe("what a card tells of its title", () => {
  it("is the card itself for a movie and a series", () => {
    expect([titleCard(movie), titleCard(series, [movie])]).toEqual([movie, series]);
  });

  it("is the series card the page already has, for an episode", () => {
    expect(titleCard(episode, [undefined, movie, series])).toBe(series);
  });

  it("is the series without the episode's own words when no series card is known", () => {
    const title = titleCard(episode, [movie, card("series", "other")]);
    expect(title).toMatchObject({ identity: series.identity, parent_identity: null, logo: "show-logo", landscape: "still", poster: "show-poster", view: { saved: true } });
    expect([title.identity.episode, title.description, title.view]).toEqual([undefined, undefined, { saved: true }]);
  });
});

describe("the buttons of a title that still loads", () => {
  function shown(selected: Card, title = titleCard(selected), home?: Home) {
    return createRoot(stop => {
      dispose = stop;
      return createDetailPresentation({
        home: () => home, detail: () => undefined, action: () => undefined, selected: () => selected, title: () => title, season: () => 0,
      });
    });
  }

  it("play the movie", () => {
    const page = shown(movie);
    expect([page.target()?.card, page.label(), page.showsEpisodes()]).toEqual([movie, "Play", false]);
  });

  it("play the episode the viewer chose", () => {
    const page = shown(episode);
    expect(page.target()?.card).toBe(episode);
    expect(page.label()).toContain("S1");
    expect(page.showsEpisodes()).toBe(true);
  });

  it("play the series", () => {
    const page = shown(series);
    expect([page.target()?.card, page.label(), page.showsEpisodes()]).toEqual([series, "Play", true]);
  });

  it("resume where Continue Watching says the viewer was", () => {
    const saved = { ...episode, progress: 0.4, position_ms: 600_000, duration_ms: 1_500_000 } as unknown as Card;
    const page = shown(series, series, { rows: [{ id: "continue", title: "Continue", cards: [saved] }] } as unknown as Home);
    expect([page.target()?.card, page.progress()]).toEqual([saved, 0.4]);
  });
});

describe("a title while something covers it", () => {
  const loaded = { item: movie, seasons: [], episodes: [], recommendations: [], next_cursor: null } as unknown as Detail;
  const action = { card: movie, label: "Play", resume: false, source_selection: "best" } as unknown as TitleAction;

  function opened() {
    const answers: { resolve: (value: Detail) => void; reject: (error: Error) => void }[] = [], failures: unknown[] = [];
    const page = createRoot(stop => {
      dispose = stop;
      const [screen, setScreen] = createSignal("home"), [detail, setDetail] = createSignal<Detail>(), [selected, setSelected] = createSignal<Card>();
      const [title, setTitle] = createSignal<Card>(), [loading, setLoading] = createSignal(false), [covered, setCovered] = createSignal(false);
      const [zone, setZone] = createSignal("rows"), [column, setColumn] = createSignal(0), [row, setRow] = createSignal(0), [waiting, setWaiting] = createSignal(false);
      let scope = new AbortController();
      const scene = createNavigationScene(stubs({
        screen, setScreen, detail, setDetail, selected, setSelected, title, setTitle, loading, setLoading, covered,
        zone, setZone, column, setColumn, row, setRow, nearby: () => [], remember: () => { scene.history.push({ screen: "home", zone: "rows", column: 0, row: 0, seasonIndex: 0 } as HistoryEntry); },
        resetScope: () => { scope.abort(); scope = new AbortController(); return scope.signal; },
        landing: { waiting, begin: () => { setWaiting(true); return { moved: () => false, land: (place = () => {}) => { setWaiting(false); place(); }, end: () => { setWaiting(false); } }; } },
        fail: (error: unknown) => { failures.push(error); },
        api: stubs({
          v4Supported: false, titleAction: async () => action,
          detail: () => new Promise<Detail>((resolve, reject) => { answers.push({ resolve, reject }); }),
        }),
      }));
      return { scene, screen, detail, title, loading, setLoading, setCovered };
    });
    return { ...page, answers, failures };
  }

  it("shows its card before anything has answered", () => {
    const page = opened();
    void page.scene.openDetail(movie);
    expect([page.screen(), page.title(), page.detail(), page.loading()]).toEqual(["detail", movie, undefined, true]);
  });

  it("leaves the loading state to the playback that took over", async () => {
    const page = opened(), opening = page.scene.openDetail(movie);
    expect(page.scene.releaseTitle()).toBe(true);
    expect(page.scene.releaseTitle()).toBe(false);
    page.setLoading(true);
    page.answers[0].resolve(loaded);
    expect(await opening).toBe(true);
    expect([page.detail(), page.loading()]).toEqual([loaded, true]);
  });

  it("stays when it fails, and loads again once nothing covers it", async () => {
    const page = opened(), opening = page.scene.openDetail(movie);
    page.setCovered(true);
    page.answers[0].reject(new Error("offline"));
    await opening;
    expect([page.screen(), page.title(), page.failures.length, page.scene.history.length]).toEqual(["detail", movie, 0, 1]);

    page.setCovered(false);
    page.scene.resumeTitle();
    page.scene.resumeTitle();
    expect(page.answers.length).toBe(2);
    page.answers[1].resolve(loaded);
    await expect.poll(() => page.detail()).toBe(loaded);
    expect(page.loading()).toBe(false);
  });

  it("goes back to where the viewer was when it fails in view", async () => {
    const page = opened(), opening = page.scene.openDetail(movie);
    page.answers[0].reject(new Error("offline"));
    await opening;
    expect([page.screen(), page.failures.length]).toEqual(["home", 1]);
  });
});
