import { createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { createSourceIntent } from "../../src/tv-solid/remote/source-picker/intent";
import type { SourceReuseContext } from "../../src/tv-solid/remote/device-playback";
import type { SourcePage, TitleAction } from "../../src/tv-solid/remote/types";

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
