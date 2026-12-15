import { createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { createSourceIntent } from "../../src/tv-solid/remote/source-picker/intent";
import type { SourceReuseContext } from "../../src/tv-solid/remote/device-playback";
import type { Card, SourcePage, TitleAction } from "../../src/tv-solid/remote/types";

it("a cancelled intent waiting for remembered choices cannot reopen the picker or discover", async () => {
  const card = {identity: {kind: "movie", id: "fixture", ids: []}, provider_id: "fixture", title: "Fixture", badges: []};
  let intent = 1;
  const operation = new AbortController();
  let resolve!: (value: SourceReuseContext) => void;
  const memory = new Promise<SourceReuseContext>(done => {resolve = done;});
  const presentation = {capture: vi.fn(), hide: vi.fn(), show: vi.fn()};
  const sources = vi.fn(async () => []);
  const action: TitleAction = {card, label: "Play", resume: false, source_selection: "ask"};
  const play = createSourceIntent({api: {titleAction: async () => action, sources, preferredSourceDiscoverySupported: false},
    begin: () => ({id: intent, epoch: 1, operation}),
    owner: {intent: () => intent, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted},
    position: () => 0, manual: () => false, playerScreen: () => false, memory: () => memory, presentation,
    resolve: vi.fn(), retry: vi.fn(), page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
    loading: createSignal(false)[1], discovering: createSignal(false)[1], failure: {current: () => "", set: createSignal("")[1]},
    rows: () => [], reconcile: vi.fn(), publish: vi.fn(), play: async () => false, notify: vi.fn(), fail: vi.fn()});
  const pending = play(card);
  intent++;
  operation.abort();
  resolve({});
  await pending;
  expect(sources).not.toHaveBeenCalled();
  expect(presentation.show).not.toHaveBeenCalled();
  expect(presentation.hide).not.toHaveBeenCalled();
});

it.each(['intent', 'profile'])('a late title action cannot publish an obsolete resume clock after %s changes', async changed => {
  const card = {identity: {kind: 'movie', id: 'fixture', ids: []}, provider_id: 'fixture', title: 'Fixture', badges: []};
  let intent = 1, epoch = 1;
  let finish!: (value: TitleAction) => void;
  const action = new Promise<TitleAction>(resolve => { finish = resolve; });
  const operation = new AbortController(), resolve = vi.fn(), sources = vi.fn(async () => []);
  const titleAction = vi.fn(() => action);
  const play = createSourceIntent({api: {titleAction, sources, preferredSourceDiscoverySupported: false},
    begin: () => ({id: intent, epoch, operation}),
    owner: {intent: () => intent, epoch: () => epoch, operation: () => operation, replace: vi.fn(), aborted: () => false},
    position: () => 0, manual: () => false, playerScreen: () => false, memory: async () => ({}),
    presentation: {capture: vi.fn(), hide: vi.fn(), show: vi.fn()}, resolve, retry: vi.fn(),
    page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1], loading: createSignal(false)[1], discovering: createSignal(false)[1],
    failure: {current: () => '', set: createSignal('')[1]}, rows: () => [], reconcile: vi.fn(), publish: vi.fn(), play: async () => false, notify: vi.fn(), fail: vi.fn()});
  const pending = play(card);
  await Promise.resolve(); expect(titleAction).toHaveBeenCalledOnce();
  if (changed === 'intent') intent++; else epoch++;
  finish({card, label: 'Resume at 0:30', resume: true, resume_position_millis: 30_000, source_selection: 'ask'});
  await pending;
  expect(resolve).not.toHaveBeenCalled(); expect(sources).not.toHaveBeenCalled();
});

it("does not flash the source picker drawer when source_selection is best and auto-start succeeds", async () => {
  const card = { identity: { kind: "movie", id: "best-movie", ids: [] }, provider_id: "fixture", title: "Best Movie", badges: [] };
  const operation = new AbortController();
  const presentation = { capture: vi.fn(), hide: vi.fn(), show: vi.fn() };
  const action: TitleAction = { card, label: "Play", resume: false, source_selection: "best" };
  const row = { id: "s1", delivery: "direct", title: "Cached 4K" };
  const page: SourcePage = { streams: [row], best_match_id: "s1", best_match_fully_matches: true, automatic_source_ids: ["s1"], quality_filters: [], total: 1 };
  const playSource = vi.fn(async () => true);
  const sources = vi.fn(async (_card, publish) => {
    publish([row], page, ["s1"], undefined);
    return [row];
  });
  const play = createSourceIntent({
    api: { titleAction: async () => action, sources, preferredSourceDiscoverySupported: false },
    begin: () => ({ id: 1, epoch: 1, operation }),
    owner: { intent: () => 1, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted },
    position: () => 0, manual: () => false, playerScreen: () => false, memory: async () => ({}),
    presentation, resolve: vi.fn(), retry: vi.fn(),
    page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
    loading: createSignal(false)[1], discovering: createSignal(false)[1],
    failure: { current: () => "", set: createSignal("")[1] },
    rows: () => [row], reconcile: vi.fn(), publish: vi.fn(), play: playSource, notify: vi.fn(), fail: vi.fn(),
  });
  await play(card);
  expect(playSource).toHaveBeenCalledWith(row, false, false);
  expect(presentation.show).not.toHaveBeenCalled();
  expect(presentation.hide).toHaveBeenCalledOnce();
});

it("waits up to 450ms for a cached HTTP/Debrid source when firstReady arrives with a torrent while discovery is still running", async () => {
  vi.useFakeTimers();
  try {
    const card = { identity: { kind: "movie", id: "settle-movie", ids: [] }, provider_id: "fixture", title: "Settle Movie", badges: [] };
    const operation = new AbortController();
    const action: TitleAction = { card, label: "Play", resume: false, source_selection: "best" };
    const torrentRow = { id: "t1", delivery: "torrent", title: "Raw Torrent" };
    const cachedRow = { id: "d1", delivery: "direct", title: "Cached Debrid" };
    const torrentPage: SourcePage = { streams: [torrentRow], best_match_id: "t1", best_match_fully_matches: true, automatic_source_ids: ["t1"], quality_filters: [], total: 1 };
    const cachedPage: SourcePage = { streams: [cachedRow, torrentRow], best_match_id: "d1", best_match_fully_matches: true, automatic_source_ids: ["d1", "t1"], quality_filters: [], total: 2 };
    const playSource = vi.fn(async () => true);
    let publishLater!: (rows: any[], page: SourcePage, ids: string[], height?: number) => void;
    let finishDiscovery!: (rows: any[]) => void;
    const sources = vi.fn((_card, publish) => {
      publishLater = publish;
      publish([torrentRow], torrentPage, ["t1"], undefined);
      return new Promise<any[]>(resolve => { finishDiscovery = resolve; });
    });
    const play = createSourceIntent({
      api: { titleAction: async () => action, sources, preferredSourceDiscoverySupported: false },
      begin: () => ({ id: 1, epoch: 1, operation }),
      owner: { intent: () => 1, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted },
      position: () => 0, manual: () => false, playerScreen: () => false, memory: async () => ({}),
      presentation: { capture: vi.fn(), hide: vi.fn(), show: vi.fn() }, resolve: vi.fn(), retry: vi.fn(),
      page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
      loading: createSignal(false)[1], discovering: createSignal(false)[1],
      failure: { current: () => "", set: createSignal("")[1] },
      rows: () => [cachedRow, torrentRow], reconcile: vi.fn(), publish: vi.fn(), play: playSource, notify: vi.fn(), fail: vi.fn(),
    });
    const pending = play(card);
    await vi.advanceTimersByTimeAsync(120);
    // Debrid source arrives within 450ms settle window and beats the raw torrent!
    publishLater([cachedRow, torrentRow], cachedPage, ["d1", "t1"], undefined);
    finishDiscovery([cachedRow, torrentRow]);
    await pending;
    expect(playSource).toHaveBeenCalledWith(cachedRow, false, false);
  } finally {
    vi.useRealTimers();
  }
});


it("bypasses the source picker for a direct-play IPTV movie even when source_selection is ask", async () => {
  const card: Card = {
    identity: { kind: "movie", id: "iptv:10:movie:1", ids: [] },
    provider_id: "iptv:10",
    title: "Direct movie",
    badges: [],
    metadata_origin: { provider_id: "iptv", connection_id: "iptv:10", incarnation: null },
    direct_play: true,
  };
  const operation = new AbortController();
  const action: TitleAction = { card, label: "Play", resume: false, source_selection: "ask", direct_play: true };
  const row = { id: "direct-movie", delivery: "direct", title: "Provider source" };
  const page: SourcePage = {
    streams: [row], best_match_id: "direct-movie", best_match_fully_matches: true,
    automatic_source_ids: ["direct-movie"], quality_filters: [], total: 1,
  };
  const playSource = vi.fn(async () => true);
  const memory = vi.fn(async () => ({}));
  const sources = vi.fn(async (_card: Card, publish: (rows: any[], page: SourcePage, ids: string[]) => void) => {
    publish([row], page, ["direct-movie"]);
    return [row];
  });
  const presentation = { capture: vi.fn(), hide: vi.fn(), show: vi.fn() };
  const play = createSourceIntent({
    api: { titleAction: async () => action, sources, preferredSourceDiscoverySupported: false },
    begin: () => ({ id: 1, epoch: 1, operation }),
    owner: { intent: () => 1, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted },
    position: () => 0, manual: () => false, playerScreen: () => false, memory,
    presentation, resolve: vi.fn(), retry: vi.fn(),
    page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
    loading: createSignal(false)[1], discovering: createSignal(false)[1],
    failure: { current: () => "", set: createSignal("")[1] },
    rows: () => [row], reconcile: vi.fn(), publish: vi.fn(), play: playSource, notify: vi.fn(), fail: vi.fn(),
  });
  await play(card);
  expect(sources).toHaveBeenCalledOnce();
  expect(memory).not.toHaveBeenCalled();
  expect(playSource).toHaveBeenCalledWith(row, false, false);
  expect(presentation.show).not.toHaveBeenCalled();
  expect(presentation.hide).toHaveBeenCalledOnce();
});

it("bypasses the source picker for a direct-play IPTV episode resolved by viewing action", async () => {
  const card: Card = {
    identity: {
      kind: "series",
      id: "iptv:10:series:77:1:2",
      ids: [{ namespace: "xtream_episode", value: "9002" }],
      episode: { order: "aired", season: 1, episode: 2 },
    },
    parent_identity: { kind: "series", id: "iptv:10:series:77", ids: [] },
    provider_id: "iptv:10",
    title: "Direct episode",
    badges: [],
    metadata_origin: { provider_id: "iptv", connection_id: "iptv:10", incarnation: null },
  };
  const operation = new AbortController();
  const action: TitleAction = { card, label: "Play S1 E2", resume: false, source_selection: "ask", direct_play: true };
  const row = { id: "direct-episode", delivery: "direct", title: "Provider source" };
  const page: SourcePage = {
    streams: [row], best_match_id: "direct-episode", best_match_fully_matches: true,
    automatic_source_ids: ["direct-episode"], quality_filters: [], total: 1,
  };
  const playSource = vi.fn(async () => true);
  const memory = vi.fn(async () => ({}));
  const sources = vi.fn(async (_card: Card, publish: (rows: any[], page: SourcePage, ids: string[]) => void) => {
    publish([row], page, ["direct-episode"]);
    return [row];
  });
  const presentation = { capture: vi.fn(), hide: vi.fn(), show: vi.fn() };
  const play = createSourceIntent({
    api: { titleAction: async () => action, sources, preferredSourceDiscoverySupported: false },
    begin: () => ({ id: 1, epoch: 1, operation }),
    owner: { intent: () => 1, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted },
    position: () => 0, manual: () => false, playerScreen: () => false, memory,
    presentation, resolve: vi.fn(), retry: vi.fn(),
    page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
    loading: createSignal(false)[1], discovering: createSignal(false)[1],
    failure: { current: () => "", set: createSignal("")[1] },
    rows: () => [row], reconcile: vi.fn(), publish: vi.fn(), play: playSource, notify: vi.fn(), fail: vi.fn(),
  });
  await play(card);
  expect(playSource).toHaveBeenCalledWith(row, false, false);
  expect(presentation.show).not.toHaveBeenCalled();
  expect(presentation.hide).toHaveBeenCalledOnce();
});

it("keeps normal source discovery and the picker for Stremio titles when source_selection is ask", async () => {
  const card: Card = {
    identity: { kind: "movie", id: "tt1234567", ids: [] },
    provider_id: "stremio",
    title: "Stremio movie",
    badges: [],
  };
  const operation = new AbortController();
  const action: TitleAction = { card, label: "Play", resume: false, source_selection: "ask" };
  const row = { id: "stremio-source", delivery: "direct", title: "Add-on source" };
  const page: SourcePage = {
    streams: [row], best_match_id: "stremio-source", best_match_fully_matches: true,
    automatic_source_ids: ["stremio-source"], quality_filters: [], total: 1,
  };
  const playSource = vi.fn(async () => true);
  const sources = vi.fn(async (_card: Card, publish: (rows: any[], page: SourcePage, ids: string[]) => void) => {
    publish([row], page, ["stremio-source"]);
    return [row];
  });
  const presentation = { capture: vi.fn(), hide: vi.fn(), show: vi.fn() };
  const play = createSourceIntent({
    api: { titleAction: async () => action, sources, preferredSourceDiscoverySupported: false },
    begin: () => ({ id: 1, epoch: 1, operation }),
    owner: { intent: () => 1, epoch: () => 1, operation: () => operation, replace: vi.fn(), aborted: () => operation.signal.aborted },
    position: () => 0, manual: () => false, playerScreen: () => false, memory: async () => ({}),
    presentation, resolve: vi.fn(), retry: vi.fn(),
    page: createSignal<SourcePage>()[1], ids: createSignal<string[]>([])[1],
    loading: createSignal(false)[1], discovering: createSignal(false)[1],
    failure: { current: () => "", set: createSignal("")[1] },
    rows: () => [row], reconcile: vi.fn(), publish: vi.fn(), play: playSource, notify: vi.fn(), fail: vi.fn(),
  });
  await play(card);
  expect(sources).toHaveBeenCalledOnce();
  expect(presentation.show).toHaveBeenCalledOnce();
  expect(presentation.hide).not.toHaveBeenCalled();
  expect(playSource).not.toHaveBeenCalled();
});
