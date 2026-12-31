import { createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { createSourcePublisher } from "../../src/tv-solid/remote/source-picker/publisher";
import { startSourceCandidate } from "../../src/tv-solid/remote/source-picker/start-candidate";
import type { SourcePage } from "../../src/tv-solid/remote/types";

const sourcePage = (id: string): SourcePage => ({streams: [{id, name: id}], quality_filters: [], total: 1});
it("a rank reply must still own both the source operation and filter generation", async () => {
  let current = new AbortController(), generation = 0;
  const [page, setPage] = createSignal<SourcePage>();
  const [filtering, setFiltering] = createSignal(false);
  const pending: ((page: SourcePage) => void)[] = [];
  const reconcile = vi.fn(), focusBest = vi.fn(), fail = vi.fn();
  const publish = createSourcePublisher({api: {rankSources: vi.fn(() => new Promise<SourcePage>(resolve => pending.push(resolve)))},
    owns: operation => current === operation, generation: {next: () => ++generation, current: () => generation}, height: () => 1080,
    ids: createSignal<string[]>([])[1], page: setPage, filtering: setFiltering, reconcile, focusBest, fail});
  publish(current, [], sourcePage("old"), ["old"], 2160);
  current = new AbortController();
  publish(current, [], sourcePage("new"), ["new"], 2160);
  pending[0](sourcePage("late"));
  await Promise.resolve();
  expect(page()?.streams[0].id).toBe("new");
  expect(filtering()).toBe(true);
  expect(reconcile).not.toHaveBeenCalled();
  pending[1](sourcePage("ranked"));
  await Promise.resolve();
  expect(page()?.streams[0].id).toBe("ranked");
  expect(filtering()).toBe(false);
  expect(focusBest).toHaveBeenCalledOnce();
  expect(fail).not.toHaveBeenCalled();
});

it("cancelled direct startup never stops or retries through the gateway", async () => {
  const cancelled = new DOMException("Cancelled", "AbortError");
  const player = {start: vi.fn(async () => {throw cancelled;}), stop: vi.fn(), replaceSource: vi.fn(), hasPlaybackProgress: false, leaseId: undefined};
  const notify = vi.fn();
  await expect(startSourceCandidate({player, source: {id: "fixture"}, action: {
    card: {identity: {kind: "movie", id: "fixture", ids: []}, provider_id: "fixture", title: "Fixture", badges: []}, resume: false, label: "Play", source_selection: "ask",
  }, direct: true, manual: true, replacing: false, position: () => 12, current: () => true, notify})).rejects.toBe(cancelled);
  expect(player.start).toHaveBeenCalledOnce();
  expect(player.stop).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

it("accepts usable playback progress without promoting it to video evidence", async () => {
  const player={start:vi.fn(async()=>{}),stop:vi.fn(),replaceSource:vi.fn(),hasPlaybackProgress:true,hasPresentedFrame:false,leaseId:"fixture"};
  await expect(startSourceCandidate({player,source:{id:"fixture"},action:{
    card:{identity:{kind:"movie",id:"fixture",ids:[]},provider_id:"fixture",title:"Fixture",badges:[]},resume:false,label:"Play",source_selection:"ask",
  },direct:false,manual:false,replacing:false,position:()=>0,current:()=>true,notify:vi.fn()})).resolves.toBeUndefined();
  expect(player.hasPresentedFrame).toBe(false);
});

it.each([false, true])('an authoritative zero position never asks the backend to restore an older bookmark (direct=%s)', async direct => {
  const effective: number[] = [];
  let attempts = 0;
  const player = {start: vi.fn(async (_card, _source, resume: boolean, position: number) => {
    attempts++;
    if (direct && attempts === 1) throw new Error('direct unavailable');
    effective.push(resume && position === 0 ? 87 : position);
  }), stop: vi.fn(async () => {}), replaceSource: vi.fn(), hasPlaybackProgress: true, leaseId: 'fixture'};
  const options = {player, source: {id: 'fixture'}, action: {
    card: {identity: {kind: 'movie', id: 'fixture', ids: []}, provider_id: 'fixture', title: 'Fixture', badges: []}, resume: true, label: 'Resume at 1:27', source_selection: 'ask' as const,
  }, direct, manual: true, replacing: false, position: () => 0, positionIsAuthoritative: () => true, current: () => true, notify: vi.fn()};
  await startSourceCandidate(options);
  expect(effective).toEqual([0]);
  expect(player.start.mock.calls.every(call => call[2] === false && call[3] === 0)).toBe(true);
});

it.each(['start', 'cleanup'])('an obsolete direct fallback cannot stop or start a newer intent after %s', async cancelledAt => {
  let owned = true;
  const player = {start: vi.fn(async () => { if (cancelledAt === 'start') owned = false; throw new Error('direct unavailable'); }),
    stop: vi.fn(async () => { owned = false; }), replaceSource: vi.fn(), hasPlaybackProgress: false, leaseId: undefined};
  const notify = vi.fn();
  await expect(startSourceCandidate({player, source: {id: 'fixture'}, action: {
    card: {identity: {kind: 'movie', id: 'fixture', ids: []}, provider_id: 'fixture', title: 'Fixture', badges: []}, resume: false, label: 'Play', source_selection: 'ask',
  }, direct: true, manual: true, replacing: false, position: () => 0, current: () => owned, notify})).rejects.toMatchObject({name: 'AbortError'});
  expect(player.start).toHaveBeenCalledOnce(); expect(notify).not.toHaveBeenCalled();
  expect(player.stop).toHaveBeenCalledTimes(cancelledAt === 'start' ? 0 : 1);
});

it("passes direct=true to replaceSource and falls back to gateway when direct replacement fails", async () => {
  const player = {
    start: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    replaceSource: vi.fn(async () => {
      throw new Error("Roku could not decode this stream's audio.");
    }),
    hasPlaybackProgress: true,
    leaseId: "gw-2",
  };
  const notify = vi.fn();
  await startSourceCandidate({
    player,
    source: { id: "mkv-stream" },
    action: {
      card: { identity: { kind: "movie", id: "tt0099785", ids: [] }, provider_id: "fixture", title: "Home Alone", badges: [] },
      resume: false,
      label: "Play",
      source_selection: "ask",
    },
    direct: true,
    manual: true,
    replacing: true,
    position: () => 42,
    current: () => true,
    notify,
  });
  expect(player.replaceSource).toHaveBeenCalledWith({ id: "mkv-stream" }, false, true);
  expect(notify).toHaveBeenCalledWith("Direct play didn't start; trying the gateway.");
  expect(player.start).toHaveBeenCalledWith(
    expect.objectContaining({ title: "Home Alone" }),
    { id: "mkv-stream" },
    true,
    42,
    {},
    undefined,
    false,
    false,
    false,
    false,
    true,
    true,
  );
});

it("a direct-to-gateway retry preserves viewer intent while the replacement opens", async () => {
  const calls: unknown[][] = [];
  const player = {
    start: vi.fn(async (...args: unknown[]) => {
      calls.push(args);
      if (calls.length === 1) throw new Error("direct unavailable");
    }),
    stop: vi.fn(async () => {}),
    replaceSource: vi.fn(),
    hasPlaybackProgress: true,
    leaseId: "fixture",
  };
  await startSourceCandidate({
    player,
    source: { id: "fixture" },
    action: {
      card: { identity: { kind: "movie", id: "fixture", ids: [] }, provider_id: "fixture", title: "Fixture", badges: [] },
      resume: false,
      label: "Play",
      source_selection: "ask",
    },
    direct: true,
    manual: true,
    replacing: false,
    preserveIntent: false,
    position: () => 0,
    current: () => true,
    notify: vi.fn(),
  });
  expect(calls).toHaveLength(2);
  expect(calls[0][11]).toBe(false);
  expect(calls[1][11]).toBe(true);
});

it.each([true, false])("bounds an automatic retry and exits when its source is cancelled (cancel=%s)", async cancel => {
  vi.useFakeTimers();
  try {
    let current = true;
    const player = { start: vi.fn(async () => {}), stop: vi.fn(), replaceSource: vi.fn(),
      hasPlaybackProgress: false, isRetrying: true, leaseId: undefined };
    const result = startSourceCandidate({
      player, source: { id: "selected" }, action: {
        card: { identity: { kind: "movie", id: "fixture", ids: [] }, provider_id: "fixture", title: "Fixture", badges: [] },
        label: "Play", resume: false, source_selection: "best",
      },
      direct: false, manual: false, replacing: false, position: () => 0, current: () => current, notify: vi.fn(),
    }).catch(error => error);
    await vi.advanceTimersByTimeAsync(21_000);
    current = !cancel;
    await vi.advanceTimersByTimeAsync(cancel ? 25 : 89_000);
    expect(await result).toMatchObject(cancel ? { name: "AbortError" } : { message: "This source didn’t start playback." });
  } finally {
    vi.useRealTimers();
  }
});

it("keeps an automatically selected source while paused Roku recovery awaits native audio", async () => {
  vi.useFakeTimers();
  try {
    const player = {
      start: vi.fn(async () => {}), stop: vi.fn(), replaceSource: vi.fn(),
      hasPlaybackProgress: false, awaitingSoundConfirmation: true, leaseId: "paused",
    };
    const result = startSourceCandidate({
      player, source: { id: "same-source" }, action: {
        card: { identity: { kind: "movie", id: "fixture", ids: [] }, provider_id: "fixture", title: "Fixture", badges: [] },
        label: "Play", resume: false, source_selection: "ask",
      },
      direct: false, manual: false, replacing: false, position: () => 70, current: () => true, notify: vi.fn(),
    }).catch(error => error);
    await vi.advanceTimersByTimeAsync(20_100);
    expect(await result).toBeUndefined();
    expect(player.start).toHaveBeenCalledOnce();
    expect(player.stop).not.toHaveBeenCalled();
    expect(player.hasPlaybackProgress).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
