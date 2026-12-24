import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RemotePlayback } from "../../src/tv-solid/remote/playback";
import { createBackScene } from "../../src/tv-solid/remote/back-scene";
import { createNavigationScene } from "../../src/tv-solid/remote/navigation-scene";
import { createSourcePlayScene } from "../../src/tv-solid/remote/source-play-scene";
import type { RemoteTvApi } from "../../src/tv-solid/remote/api";
import type { Card, Lease, Source, TitleAction } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, type Player } from "../../vendor/video/src/types";
import { calendarHeaderFixture, landingFixture } from "./landing-fixture";

const card: Card = {
  identity: { kind: "movie", id: "title", ids: [] },
  provider_id: "stremio", title: "Title", badges: [],
};
function lease(id: string): Lease {
  return {
    id, status: "ready", expires_at: Date.now() / 1000 + 3600,
    renew_after_seconds: 1200,
    actions: { pause: true, seek: true, restart: true, change_source: true,
      episodes: false, next_episode: false, tracks: true,
      subtitle_style: false, report_progress: false },
    delivery: { kind: "gateway", url: "https://media.example/video.m3u8", format: "hls" },
  };
}

const controllers: RemotePlayback[] = [];
afterEach(async () => {
  await Promise.all(controllers.splice(0).map(controller => controller.dispose()));
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function mediaElement() {
  const video = document.createElement("video");
  let paused = true;
  Object.defineProperty(video, "paused", { configurable: true, get: () => paused });
  const play = vi.fn(async () => { paused = false; });
  const pause = vi.fn(() => { paused = true; });
  video.play = play as never;
  video.pause = pause as never;
  return { video, play, pause, setPaused: (value: boolean) => { paused = value; } };
}

function setup() {
  const media = mediaElement();
  const failure = vi.fn();
  const player = {
    snapshot: { ...IDLE_SNAPSHOT }, capabilities: { platform: "html5" },
    subscribe: vi.fn((_listener: any) => () => {}),
    open: vi.fn(async () => {}),
    play: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "playing" }; }),
    pause: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "paused" }; }),
    selectTextTrack: vi.fn(async () => {}),
    stop: vi.fn(async () => {}), dispose: vi.fn(async () => {}),
  };
  vi.stubGlobal("__viptvCreatePlayer", () => player as unknown as Player);
  let nextId = 0;
  const api = {
    admit: vi.fn(async (..._args: unknown[]) => lease(String(++nextId))),
    release: vi.fn(async () => {}), call: vi.fn(async (..._args: any[]) => ({})), serverNow: Date.now(),
  };
  const publish = vi.fn();
  const controller = new RemotePlayback(api as unknown as RemoteTvApi,
    "web", media.video, publish, failure);
  controllers.push(controller);
  return { controller, player, api, failure, publish, ...media };
}

describe("transition pause", () => {
  it("pauses the outgoing decoder on the same turn, keeps its lease and resumes it", async () => {
    const { controller, player, api, video, pause, setPaused } = setup();
    await controller.start(card, { id: "source" }, false);
    expect(controller.leaseId).toBe("1");
    setPaused(false);
    player.snapshot = { ...player.snapshot, state: "playing" };
    pause.mockClear();
    player.pause.mockClear();
    player.play.mockClear();

    controller.pauseForTransition();

    expect(video.paused).toBe(true);
    expect(pause).toHaveBeenCalledOnce();
    expect(player.pause).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("1");
    expect(api.release).not.toHaveBeenCalled();

    await controller.resumeFromCancelledTransition();
    expect(player.play).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("1");
  });

  it("keeps a pause the viewer made before the transition", async () => {
    const { controller, player } = setup();
    await controller.start(card, { id: "source" }, false);
    await controller.setPlaying(false);
    player.play.mockClear();

    controller.pauseForTransition();
    await controller.resumeFromCancelledTransition();

    expect(player.play).not.toHaveBeenCalled();
  });

  it("repeated transitions remember only the original playing state", async () => {
    const { controller, player, setPaused } = setup();
    await controller.start(card, { id: "source" }, false);
    setPaused(false);
    player.snapshot = { ...player.snapshot, state: "playing" };
    player.play.mockClear();

    controller.pauseForTransition();
    // The decoder is already silent; the second call must not erase the fact
    // that the outgoing stream was playing.
    controller.pauseForTransition();
    await controller.resumeFromCancelledTransition();

    expect(player.play).toHaveBeenCalledOnce();
  });
});

describe("superseded admission", () => {
  it("stops an open that a newer intent superseded without cancelling the newer admission", async () => {
    const { controller, player, api } = setup();
    let finishOpen!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finishOpen = resolve; }));
    const first = controller.start(card, { id: "first" }, false).catch(error => error);
    await vi.waitFor(() => expect(finishOpen).toBeTypeOf("function"));

    let finishAdmit!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finishAdmit = resolve; }));
    const second = controller.start(card, { id: "second" }, false);
    finishOpen();

    expect(await first).toMatchObject({ name: "AbortError" });
    expect(player.stop).toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");

    finishAdmit(lease("2"));
    await second;
    expect(controller.leaseId).toBe("2");
    expect(controller.hasPlaybackProgress).toBe(false);
  });
});

describe("source start cleanup", () => {
  let leaseId: string | undefined = "old";
  const action: TitleAction = { card, label: "Play", resume: false, source_selection: "ask" };
  const source: Source = { id: "picked" };

  beforeEach(() => {
    leaseId = "old";
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="video-layer"></div>';
  });

  it("stops a replacement that admitted but never produced playback", async () => {
    const stop = vi.fn(async () => { leaseId = undefined; });
    const player = {
      get leaseId() { return leaseId; },
      canReplaceSource: true,
      replaceSource: vi.fn(async () => { leaseId = "new"; }),
      start: vi.fn(),
      stop,
      hasPlaybackProgress: false,
      pauseForTransition: vi.fn(),
      resumeFromCancelledTransition: vi.fn(async () => {}),
      setTransitionMute: vi.fn(),
    };
    const input = createSourcePlayScene({
      api: { scopeEpoch: 0 } as unknown as RemoteTvApi,
      picker: {
        action: () => action, replacing: () => true,
        startPosition: { begin: vi.fn(), adopt: vi.fn(), current: () => 0, authoritative: () => false },
        operation: { get: () => undefined }, beginSession: vi.fn(), manual: { get: () => false },
        setFailure: vi.fn(), setFailed: vi.fn(), setSourceLoading: vi.fn(),
        failure: () => "", rows: () => [], sourceRows: { reconcile: vi.fn() },
        publish: vi.fn(), setPage: vi.fn(), setIds: vi.fn(),
      },
      player,
      playerScene: { manual: { clear: vi.fn() }, automatic: { set: vi.fn(), get: () => false } },
      transport: { retire: vi.fn() },
      segments: { clear: vi.fn(), refresh: vi.fn(async () => {}) },
      screen: () => "player", setScreen: vi.fn(), zone: () => "content", setZone: vi.fn(),
      column: () => 0, setColumn: vi.fn(), row: () => 0, setRow: vi.fn(),
      setPlaybackError: vi.fn(), setError: vi.fn(), setLoading: vi.fn(),
      activeAction: () => undefined, setActiveAction: vi.fn(),
      activeChannel: () => undefined, setActiveChannel: vi.fn(),
      activeSource: () => undefined, setActiveSource: vi.fn(),
      openingSource: () => undefined, setOpeningSource: vi.fn(), setNotReady: vi.fn(),
      overlays: { captureOrigin: vi.fn(), hide: vi.fn(), origin: () => ({ zone: "hero", column: 0, row: 0 }) },
      overlay: () => undefined, notify: vi.fn(), fail: vi.fn(), retry: vi.fn(),
      searchRequests: {}, playerNavigation: { reset: vi.fn() },
      setTimelineFocused: vi.fn(), setShowControls: vi.fn(), setChoice: vi.fn(), hideControls: vi.fn(),
      chrome: {}, countdown: { cancel: vi.fn() }, snapshot: () => undefined,
      deviceScope: () => "scope", deviceTitleKey: () => "key",
      sourceChannel: () => undefined, signal: () => new AbortController().signal,
    } as unknown as Parameters<typeof createSourcePlayScene>[0]);

    const started = input.playSource(source, false, false);
    await vi.advanceTimersByTimeAsync(20_100);

    expect(await started).toBe(false);
    expect(player.pauseForTransition).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
    expect(player.resumeFromCancelledTransition).not.toHaveBeenCalled();
    expect(player.setTransitionMute).toHaveBeenNthCalledWith(1, true);
    expect(player.setTransitionMute).toHaveBeenLastCalledWith(false);
  });

  it("a same-card retry keeps viewer intent while a different episode starts playing", async () => {
    const sameCard = { ...card, identity: { ...card.identity, id: "retry-title" } };
    const nextCard = { ...card, identity: { ...card.identity, id: "next-title" } };
    let currentAction: TitleAction = { ...action, card: sameCard };
    let activeActionValue: TitleAction = currentAction;
    const player = {
      leaseId: "old",
      canReplaceSource: false,
      replaceSource: vi.fn(),
      start: vi.fn(async (..._args: unknown[]) => {}),
      stop: vi.fn(async () => {}),
      hasPlaybackProgress: true,
      pauseForTransition: vi.fn(),
      resumeFromCancelledTransition: vi.fn(async () => {}),
      setTransitionMute: vi.fn(),
    };
    const input = createSourcePlayScene({
      api: { scopeEpoch: 0 } as unknown as RemoteTvApi,
      picker: {
        action: () => currentAction, replacing: () => false,
        startPosition: { begin: vi.fn(), adopt: vi.fn(), current: () => 0, authoritative: () => false },
        operation: { get: () => undefined }, beginSession: vi.fn(), manual: { get: () => false },
        setFailure: vi.fn(), setFailed: vi.fn(), setSourceLoading: vi.fn(),
        failure: () => "", rows: () => [], sourceRows: { reconcile: vi.fn() },
        publish: vi.fn(), setPage: vi.fn(), setIds: vi.fn(),
      },
      player,
      playerScene: { manual: { clear: vi.fn(), set: vi.fn() }, automatic: { set: vi.fn(), get: () => false } },
      transport: { retire: vi.fn() },
      segments: { clear: vi.fn(), refresh: vi.fn(async () => {}) },
      screen: () => "player", setScreen: vi.fn(), zone: () => "content", setZone: vi.fn(),
      column: () => 0, setColumn: vi.fn(), row: () => 0, setRow: vi.fn(),
      setPlaybackError: vi.fn(), setError: vi.fn(), setLoading: vi.fn(),
      activeAction: () => activeActionValue, setActiveAction: vi.fn(),
      activeChannel: () => undefined, setActiveChannel: vi.fn(),
      activeSource: () => source, setActiveSource: vi.fn(),
      openingSource: () => undefined, setOpeningSource: vi.fn(), setNotReady: vi.fn(),
      overlays: { captureOrigin: vi.fn(), hide: vi.fn(), origin: () => ({ zone: "hero", column: 0, row: 0 }) },
      overlay: () => undefined, notify: vi.fn(), fail: vi.fn(), retry: vi.fn(),
      searchRequests: {}, playerNavigation: { reset: vi.fn() },
      setTimelineFocused: vi.fn(), setShowControls: vi.fn(), setChoice: vi.fn(), hideControls: vi.fn(),
      chrome: {}, countdown: { cancel: vi.fn() }, snapshot: () => undefined,
      deviceScope: () => "scope", deviceTitleKey: () => "key",
      sourceChannel: () => undefined, signal: () => new AbortController().signal,
    } as unknown as Parameters<typeof createSourcePlayScene>[0]);

    expect(await input.playSource(source, false, true)).toBe(true);
    activeActionValue = currentAction;
    currentAction = { ...action, card: nextCard };
    expect(await input.playSource(source, false, true)).toBe(true);
    expect(player.start).toHaveBeenCalledTimes(2);
    expect(player.start.mock.calls[0][11]).toBe(true);
    expect(player.start.mock.calls[1][11]).toBe(false);
  });
});

describe("player exits", () => {
  it("leavePlayer cancels a pending automatic retry before it can reopen the stream", async () => {
    const calls = {
      cancel: vi.fn(), bump: vi.fn(), stop: vi.fn(async () => {}), abort: vi.fn(),
      loading: vi.fn(), opening: vi.fn(), advancing: vi.fn(), countdown: vi.fn(),
    };
    const operation = new AbortController();
    const scene = createBackScene({
      transport: { retire: vi.fn() },
      resetScope: () => new AbortController().signal,
      setSeek: vi.fn(), setSeeking: vi.fn(), segments: { clear: vi.fn() }, setShowControls: vi.fn(),
      sourcePlay: {
        cancel: calls.cancel,
        returnTo: { screen: () => "home", focus: () => ({ zone: "hero", column: 0, row: 0 }) },
      },
      picker: { operation: { get: () => operation }, setSourceLoading: calls.loading },
      setOpeningSource: calls.opening, notReady: () => false, clearNotReady: vi.fn(),
      playerScene: { next: { bump: calls.bump } },
      setAdvancing: calls.advancing, countdown: { cancel: calls.countdown },
      player: { stop: calls.stop, flushProgress: () => Promise.resolve() },
      setPlaybackError: vi.fn(), setLoading: vi.fn(), setScreen: vi.fn(), setZone: vi.fn(),
      setColumn: vi.fn(), setRow: vi.fn(), setError: vi.fn(),
      progressRefresh: { afterPlayback: vi.fn() },
      search: () => "", searchMediaPending: () => false, searchChannelsPending: () => false,
      updateSearch: vi.fn(),
    } as unknown as Parameters<typeof createBackScene>[0]);

    await scene.leavePlayer();

    expect(calls.cancel).toHaveBeenCalledOnce();
    expect(operation.signal.aborted).toBe(true);
    expect(calls.loading).toHaveBeenCalledWith(false);
    expect(calls.opening).toHaveBeenCalledWith(undefined);
    expect(calls.bump).toHaveBeenCalledOnce();
    expect(calls.advancing).toHaveBeenCalledWith(false);
    expect(calls.countdown).toHaveBeenCalledOnce();
    expect(calls.stop).toHaveBeenCalledOnce();
  });

  it("navigating away from the player stops its decoder", async () => {
    const stop = vi.fn(async () => {});
    const scene = createNavigationScene({
      landing: landingFixture, calendarHeader: calendarHeaderFixture,
      api: { home: vi.fn(async () => ({ rows: [], featured: [] })) },
      fail: vi.fn(),
      screen: () => "player", zone: () => "player", setScreen: vi.fn(), setLoading: vi.fn(),
      setColumn: vi.fn(), setRow: vi.fn(), setZone: vi.fn(), setHeroAction: vi.fn(),
      contentFocus: { clear: vi.fn() }, resetScope: () => new AbortController().signal,
      retry: vi.fn(), navigate: vi.fn(),
      player: { stop }, home: () => undefined, setHome: vi.fn(), navs: () => [],
    } as unknown as Parameters<typeof createNavigationScene>[0]);

    await scene.navigate("home");

    expect(stop).toHaveBeenCalledOnce();
  });
});
