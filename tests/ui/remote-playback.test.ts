import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDeliveryBadge, RemotePlayback } from "../../src/tv-solid/remote/playback";
import { RemoteError, type RemoteTvApi } from "../../src/tv-solid/remote/api";
import { startSourceCandidate } from "../../src/tv-solid/remote/source-picker/start-candidate";
import type { Card, Delivery, Lease, Source } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, PlayerOperationError, type Player } from "../../vendor/video/src/types";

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
});
function setup(presented = vi.fn(), platform = "web", onSubtitleCue?: (text: string) => unknown) {
  let snapshotListener: ((snapshot: any) => void) | undefined;
  const failure = vi.fn();
  const player = {
    snapshot: { ...IDLE_SNAPSHOT }, capabilities: { platform: "html5", canSelectAudioTrack: true },
    decoderStarted: false, audioConfirmed: true, presentationSampling: true,
    subscribe: vi.fn((listener: any) => { snapshotListener = listener; return () => {}; }), open: vi.fn(async () => {}),
    play: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "playing" }; }),
    pause: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "paused" }; }),
    seek: vi.fn(async (positionSeconds: number) => {
      player.snapshot = { ...player.snapshot, time: { ...player.snapshot.time, positionSeconds } };
    }),
    selectTextTrack: vi.fn(async () => {}),
    selectAudioTrack: vi.fn(async (_id: string) => {}),
    stop: vi.fn(async () => {}), dispose: vi.fn(async () => {}),
  };
  vi.stubGlobal("__viptvCreatePlayer", () => player as unknown as Player);
  let nextId = 0;
  const api = {
    admit: vi.fn(async (..._args: unknown[]) => lease(String(++nextId))),
    release: vi.fn(async () => {}), call: vi.fn(async (..._args: any[]) => ({})), serverNow: Date.now(),
    sources: vi.fn(async (_card: Card, _publish: unknown, _signal: AbortSignal, _channel?: string, _quality?: () => number | undefined): Promise<Source[]> => []),
  };
  const publish = vi.fn();
  const video = document.createElement("video");
  const controller = new RemotePlayback(api as unknown as RemoteTvApi,
    platform, video, publish, failure, presented, undefined, undefined, onSubtitleCue);
  controllers.push(controller);
  return { controller, player, api, failure, presented, publish, video, emit: () => snapshotListener?.(player.snapshot) };
}

describe("remote playback lease transitions", () => {
  it("keeps the outgoing episode until the incoming renderer confirms a frame", async () => {
    const { controller, player, api, emit, publish } = setup();
    const signal = new AbortController();
    await controller.start(card, { id: "outgoing" }, false);
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 105, durationSeconds: 600 } };
    emit();
    const next = { ...card, identity: { ...card.identity, id: "episode-2" } };
    const switching = controller.startEpisode(next, { id: "incoming" }, { resume: false, direct: false, forceGateway: false, signal: signal.signal });
    await vi.waitFor(() => expect(player.open).toHaveBeenCalledTimes(2));
    expect(api.release).not.toHaveBeenCalledWith("/api/playback/1");
    expect(publish.mock.lastCall?.[0].time.positionSeconds).toBe(105);
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 1, durationSeconds: 600 } };
    emit();
    await switching;
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    expect(controller.leaseId).toBe("2");
    expect(publish.mock.lastCall?.[0].time.positionSeconds).toBe(1);
  });

  it("rolls an aborted episode opening back to its parked lease and exact paused position", async () => {
    const { controller, player, api, emit } = setup();
    const signal = new AbortController();
    await controller.start(card, { id: "outgoing" }, false);
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 105, durationSeconds: 600 } };
    emit();
    await controller.setPlaying(false);
    let finish!: () => void;
    player.open.mockImplementationOnce(() => new Promise(done => { finish = done; }));
    const next = { ...card, identity: { ...card.identity, id: "episode-2" } };
    const switching = controller.startEpisode(next, { id: "incoming" }, { resume: false, direct: false, forceGateway: false, signal: signal.signal });
    const cancelled = expect(switching).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(finish).toBeDefined());
    signal.abort();
    await cancelled;
    finish();
    expect(controller.leaseId).toBe("1");
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.release).toHaveBeenCalledWith("/api/playback/2");
    expect(api.release).not.toHaveBeenCalledWith("/api/playback/1");
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ startAtSeconds: 105, paused: true }));
  });

  it("suspends by releasing the player and restores the same position paused without auto-play", async () => {
    const { controller, player, api, emit, publish } = setup();
    await controller.start(card, { id: "source" }, false, 0, { audio_track: 2 });
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 111, durationSeconds: 600 } };
    emit();
    api.admit.mockClear();
    api.release.mockClear();
    player.open.mockClear();
    player.play.mockClear();
    player.pause.mockClear();

    await controller.suspend();

    expect(player.stop).toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    expect(controller.leaseId).toBeUndefined();
    expect(controller.hasSuspended).toBe(true);

    api.admit.mockResolvedValueOnce({
      ...lease("restored"),
      delivery: { ...lease("restored").delivery!, position: 111 },
    });
    await controller.restoreSuspended();

    expect(controller.hasSuspended).toBe(false);
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.admit.mock.calls[0].slice(1)).toEqual([false, expect.any(AbortSignal), 111, { audio_track: 2 }, undefined, false]);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ startAtSeconds: 111, paused: true }));
    expect(player.pause).toHaveBeenCalled();
    expect(player.play).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("restored");
    expect(publish).toHaveBeenCalled();
  });
  it("suspends and restores an opening title at its requested start", async () => {
    const { controller, player, api, emit } = setup();
    const opening = { ...lease("opening"), delivery: { ...lease("opening").delivery!, position: 900 } };
    api.admit
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "restored" });
    let finish!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const starting = controller.start(card, { id: "source" }, false, 900);
    await vi.waitFor(() => expect(finish).toBeDefined());
    player.snapshot = { ...player.snapshot, state: "opening", time: { positionSeconds: 0, durationSeconds: null } };
    emit();
    await controller.suspend();
    finish();
    await expect(starting).rejects.toMatchObject({ name: "AbortError" });
    expect(controller.hasSuspended).toBe(true);
    await controller.restoreSuspended();
    expect(api.admit.mock.calls[1][3]).toBe(900);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ startAtSeconds: 900 }));
  });

  it("re-admits an opening title at its requested start", async () => {
    const { controller, player, api, emit } = heartbeatSetup();
    const source = { id: "source" };
    const opening = { ...lease("heartbeat"), expires_at: 60, renew_after_seconds: 20, delivery: { ...lease("heartbeat").delivery!, position: 900 } };
    api.admit.mockReset()
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "readmitted" });
    api.call.mockRejectedValueOnce(new RemoteError(404, "playback_not_found", "This source or playback session is unavailable."));
    api.sources.mockResolvedValueOnce([source]);
    await controller.start(card, source, false, 900);
    player.snapshot = { ...player.snapshot, state: "opening", time: { positionSeconds: 0, durationSeconds: null } };
    emit();
    await vi.advanceTimersByTimeAsync(20_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(api.admit.mock.calls[1][3]).toBe(900);
    expect(controller.leaseId).toBe("readmitted");
  });

  it("keeps a real zero after playback started when suspending and restoring", async () => {
    const { controller, player, api, emit } = setup();
    const opening = { ...lease("opening"), delivery: { ...lease("opening").delivery!, position: 900 } };
    api.admit
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "restored", delivery: { ...opening.delivery!, position: 0 } });
    await controller.start(card, { id: "source" }, false, 900);
    player.snapshot = {
      ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 900, durationSeconds: 600 },
    };
    emit();
    player.snapshot = { ...player.snapshot, time: { positionSeconds: 0, durationSeconds: 600 } };
    emit();
    await controller.suspend();
    await controller.restoreSuspended();
    expect(api.admit.mock.calls[1][3]).toBe(0);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ startAtSeconds: 0 }));
  });

  it("keeps a real zero after playback started for source replacement and track selection", async () => {
    const { controller, player, api, emit } = setup();
    const opening = { ...lease("opening"), delivery: { ...lease("opening").delivery!, position: 900 } };
    api.admit
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "replaced", delivery: { ...opening.delivery!, position: 0 } });
    await controller.start(card, { id: "source" }, false, 900);
    player.snapshot = {
      ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 900, durationSeconds: 600 },
    };
    emit();
    player.snapshot = { ...player.snapshot, time: { positionSeconds: 0, durationSeconds: 600 } };
    emit();
    await controller.replaceSource({ id: "next" });
    expect(api.admit.mock.calls[1][5]).toEqual({ playback_id: "opening", observed_position: 0 });
  });

  it("reports the requested start for replacement and track selection while opening", async () => {
    const { controller, api } = setup();
    const opening = { ...lease("opening"), delivery: { ...lease("opening").delivery!, position: 900 } };
    api.admit
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "replaced" })
      .mockResolvedValueOnce({ ...opening, id: "tracks" });
    await controller.start(card, { id: "source" }, false, 900);
    await controller.replaceSource({ id: "next" });
    expect(api.admit.mock.calls[1][5]).toEqual({ playback_id: "opening", observed_position: 900 });
    await controller.selectTrack("audio", 4);
    expect(api.admit.mock.calls[2][5]).toEqual({ playback_id: "replaced", observed_position: 900 });
  });

  it("re-admits at a real zero after playback started", async () => {
    const { controller, player, api, emit } = heartbeatSetup();
    const source = { id: "source" };
    const started = { ...lease("heartbeat"), expires_at: 60, renew_after_seconds: 20, delivery: { ...lease("heartbeat").delivery!, position: 900 } };
    api.admit.mockReset()
      .mockResolvedValueOnce(started)
      .mockResolvedValueOnce({ ...started, id: "readmitted", delivery: { ...started.delivery!, position: 0 } });
    api.sources.mockResolvedValueOnce([source]);
    await controller.start(card, source, false, 900);
    player.snapshot = {
      ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 900, durationSeconds: 600 },
    };
    emit();
    player.snapshot = { ...player.snapshot, time: { positionSeconds: 0, durationSeconds: 600 } };
    emit();
    await Promise.resolve();
    api.call.mockRejectedValue(new RemoteError(404, "playback_not_found", "This source or playback session is unavailable."));
    await vi.advanceTimersByTimeAsync(20_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(api.admit.mock.calls[1][3]).toBe(0);
  });

  it("retries a pre-first-frame automatic fallback from the requested start", async () => {
    const { controller, player, api } = setup();
    Object.assign(api, {
      resolveCapabilities: vi.fn(async () => ({
        containers: ["hls_fmp4"], video: [], video_codecs: ["hevc"], audio_codecs: ["aac"],
        max_width: 3840, max_height: 2160, enhanced: true,
      })),
    });
    const opening = { ...lease("enhanced"), delivery: { ...lease("enhanced").delivery!, position: 900 } };
    api.admit
      .mockResolvedValueOnce(opening)
      .mockResolvedValueOnce({ ...opening, id: "baseline" });
    player.open.mockRejectedValueOnce(new Error("HEVC decode failed"));
    await controller.start(card, { id: "source" }, true);
    expect(api.admit.mock.calls[1][3]).toBe(900);
    expect(controller.leaseId).toBe("baseline");
  });

  it("reports the requested start when a title fails while opening", async () => {
    const { controller, player, api, emit, failure } = setup();
    const opening = { ...lease("opening"), delivery: { ...lease("opening").delivery!, position: 900 } };
    api.admit.mockResolvedValueOnce(opening);
    await controller.start(card, { id: "source" }, true);
    player.snapshot = {
      ...player.snapshot, state: "error", error: { code: "connection-failed", message: "Stream failed" },
      time: { positionSeconds: 0, durationSeconds: null },
    };
    emit();
    await Promise.resolve();
    expect(failure).toHaveBeenCalledWith(expect.any(Error), 900);
  });

  it("publishes newly admitted actions before decoder open resolves", async () => {
    const {controller,player,publish}=setup();
    let finish!:()=>void;
    player.open.mockImplementationOnce(()=>new Promise<void>(resolve=>{finish=resolve;}));
    const actions: boolean[]=[];
    publish.mockImplementation(()=>{actions.push(controller.actions.seek);});
    const starting=controller.start(card,{id:"source"},false);
    await vi.waitFor(()=>expect(finish).toBeDefined());
    expect(actions).toContain(true);
    finish();await starting;
  });

  it("returns from Back and releases its lease while native Stop is pending", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    let finish!: () => void;
    player.stop.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    let returned = false;
    const stopping = controller.stop().then(() => { returned = true; });
    try {
      await vi.waitFor(() => expect(returned).toBe(true), { timeout: 100 });
      expect(controller.leaseId).toBeUndefined();
      expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    } finally {
      finish();
      await stopping;
    }
  });

  it("releases before a pending native Stop but waits before opening the replacement decoder", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    let finish!: () => void;
    player.stop.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const opening = controller.start(card, { id: "second" }, false);
    try {
      await vi.waitFor(() => expect(api.release).toHaveBeenCalledWith("/api/playback/1"));
      expect(api.admit).toHaveBeenCalledTimes(2);
      expect(player.open).toHaveBeenCalledTimes(1);
    } finally {
      finish();
      await opening;
    }
    expect(player.open).toHaveBeenCalledTimes(2);
  });

  it("releases its lease even when native Stop throws synchronously", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    player.stop.mockImplementationOnce(() => { throw new Error("Native close failed"); });
    await controller.stop();
    expect(controller.leaseId).toBeUndefined();
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
  });

  it("releases an admitted replacement when Back cancels pending decoder cleanup", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    let finish!: () => void;
    player.stop.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const opening = controller.start(card, { id: "second" }, false);
    const outcome = opening.catch(error => error);
    try {
      await vi.waitFor(() => expect(api.release).toHaveBeenCalledWith("/api/playback/1"));
      expect(controller.cancelPendingStart()).toBe(true);
      await controller.stop();
      await vi.waitFor(() => expect(api.release).toHaveBeenCalledWith("/api/playback/2"));
      expect(await outcome).toMatchObject({ name: "AbortError" });
      expect(player.open).toHaveBeenCalledTimes(1);
    } finally {
      finish();
      await outcome;
    }
  });

  it("releases an admitted replacement if the outgoing decoder cannot stop", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    player.stop.mockRejectedValueOnce(new Error("Native close failed"));
    await expect(controller.start(card, { id: "second" }, false)).rejects.toThrow("Native close failed");
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    expect(api.release).toHaveBeenCalledWith("/api/playback/2");
    expect(player.open).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("seeking preserves tracks and direct mode with paused=%s", async paused => {
    const { controller, api, player } = setup();
    const selection = { audio_track: 2, subtitle_track: 3 };
    await controller.start(card, { id: "source" }, false, 0, selection, undefined, true);
    if (paused) await controller.setPlaying(false);
    player.play.mockClear();
    player.pause.mockClear();
    await controller.seek(120);
    expect(api.admit.mock.calls[1]).toEqual([
      { id: "source" }, false, expect.any(AbortSignal), 120, selection, undefined, true,
    ]);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused }));
    expect(player.pause).toHaveBeenCalledOnce(); // outgoing hold or incoming paused intent
    expect(player.play).toHaveBeenCalledTimes(paused ? 0 : 1);
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
  });

  it.each([false, true])("server track replacement preserves paused=%s without native track APIs", async paused => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false);
    if (paused) await controller.setPlaying(false);
    await controller.selectTrack("audio", 4);
    expect(api.admit.mock.calls[1][4]).toEqual({ audio_track: 4 });
    expect(api.admit.mock.calls[1][5]).toMatchObject({ playback_id: "1" });
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused }));
    expect(player.snapshot.state).toBe(paused ? "paused" : "playing");
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
  });

  it("carries server-selected subtitle language and explicit Off to the decoder", async () => {
    const { controller, api, player } = setup();
    api.admit.mockResolvedValueOnce({ ...lease("subtitles"), delivery: {
      ...lease("subtitles").delivery!, subtitle_tracks: [
        { input_index: 7, language: "eng", selected: true, selectable: true, supported: true },
      ],
    } });
    await controller.start(card, { id: "source" }, false);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ preferredSubtitleLanguage: "eng" }));
    api.admit.mockResolvedValueOnce({ ...lease("off"), delivery: {
      ...lease("off").delivery!, subtitle_tracks: [
        { input_index: 7, language: "eng", selected: false, selectable: true, supported: true },
      ],
    } });
    await controller.selectTrack("text", null);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ textTrackId: null }));
  });

  it.each([false, true])("confirming current tracks never restarts playback with subtitles=%s", async subtitles => {
    const { controller, api, player } = setup();
    api.admit.mockResolvedValueOnce({ ...lease("current"), delivery: {
      ...lease("current").delivery!, subtitles_supported: true,
      audio_tracks: [{ input_index: 2, selected: true, selectable: true, supported: true }],
      subtitle_tracks: [{ input_index: 4, selected: subtitles, selectable: true, supported: true }],
    } });
    await controller.start(card, { id: "source" }, false);
    await controller.selectTrack("audio", 2);
    await controller.selectTrack("text", subtitles ? 4 : null);
    expect(api.admit).toHaveBeenCalledOnce();
    expect(player.open).toHaveBeenCalledOnce();
    expect(api.release).not.toHaveBeenCalled();
  });

  it("retries terminal playback failure with fresh discovery rather than a retired lease", async () => {
    const { controller, player, api, failure, emit } = setup();
    await controller.start(card, { id: "source" }, false);
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { ...player.snapshot.time, positionSeconds: 123, durationSeconds: 600 } };
    emit();
    player.snapshot = { ...player.snapshot, state: "error", error: { message: "Media failed" } } as typeof player.snapshot;
    emit();await Promise.resolve();
    expect(controller.canReplaceSource).toBe(false);
    expect(failure).toHaveBeenCalledWith(expect.any(Error), 123);
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
  });
  it("drops a replacement binding if admission succeeded but the new decoder failed", async () => {
    const { controller, player } = setup();
    await controller.start(card, { id: "source" }, false);
    player.open.mockRejectedValueOnce(new Error("Decoder failed"));
    await expect(controller.replaceSource({ id: "next" })).rejects.toThrow("Decoder failed");
    expect(controller.canReplaceSource).toBe(false);
  });

  it("keeps the outgoing lease on replacement failure and uses the new lease on the next replacement", async () => {
    const { controller, api, player } = setup();
    await controller.start(card, { id: "source" }, false, 0, {}, undefined, true);
    player.stop.mockClear();
    api.admit.mockRejectedValueOnce(new Error("Source unavailable"));
    await expect(controller.replaceSource({ id: "failed" })).rejects.toThrow("Source unavailable");
    expect(controller.leaseId).toBe("1");
    expect(controller.canReplaceSource).toBe(true);
    expect(player.stop).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    await controller.replaceSource({ id: "replacement" });
    await controller.replaceSource({ id: "another" });
    expect(api.admit.mock.calls[3][5]).toEqual({ playback_id: "2", observed_position: 0 });
    expect(api.admit.mock.calls[3][6]).toBe(false);
    await controller.stop();
    await controller.start(card, { id: "fresh" }, false);
    expect(api.admit.mock.calls[4][6]).toBe(false);
  });

  it("aborts superseded admission and releases a late lease without opening it", async () => {
    const { controller, api, player } = setup();
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = controller.start(card, { id: "old" }, false);
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    const signal = api.admit.mock.calls[0][2] as AbortSignal;
    await controller.start(card, { id: "new" }, false);
    expect(signal.aborted).toBe(true);
    finish(lease("late"));
    await rejected;
    expect(api.release).toHaveBeenCalledWith("/api/playback/late");
    expect(player.open).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("1");
  });
});


it("observes a source only once after a presented frame, never from admission alone", async () => {
 const { controller,player,presented,emit }=setup();await controller.start(card,{id:"manual"},false);
 expect(presented).not.toHaveBeenCalled();
 player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",firstFrameMs:0}};emit();emit();
 expect(presented).toHaveBeenCalledOnce();expect(presented).toHaveBeenCalledWith("1",card,{id:"manual"});
});
it("cancels an incoming admission while retaining the outgoing lease and releases a late result", async () => {
 const { controller,api,player }=setup();await controller.start(card,{id:"outgoing"},false);player.stop.mockClear();
 let finish!:(value:Lease)=>void;api.admit.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const incoming=controller.start(card,{id:"incoming"},false);expect(controller.cancelPendingStart()).toBe(true);
 expect(controller.leaseId).toBe("1");expect(player.stop).not.toHaveBeenCalled();
 finish(lease("late"));await expect(incoming).rejects.toMatchObject({name:"AbortError"});
 expect(controller.leaseId).toBe("1");expect(api.release).toHaveBeenCalledWith("/api/playback/late");
});
it("keeps the final frame available after terminal authorization until Next or Back", async () => {
 vi.useFakeTimers();const {controller,api,player,emit,failure}=setup();await controller.start(card,{id:"source"},false);player.stop.mockClear();
 player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",firstFrameMs:0}};emit();
 player.snapshot={...player.snapshot,state:"ended"};emit();
 await vi.advanceTimersByTimeAsync(3601000);
 expect(api.call.mock.calls.filter(([path])=>String(path).endsWith("/heartbeat"))).toHaveLength(0);
 expect(failure).not.toHaveBeenCalled();expect(controller.leaseId).toBe("1");expect(player.stop).not.toHaveBeenCalled();
});

it("records completion once and does not overwrite it with an ordinary stop when advancing", async () => {
 const {controller,api,player,emit}=setup();
 Object.assign(api,{profile:"1",scopeEpoch:0,scoped:()=>"/api/profiles/1"});
 api.admit.mockResolvedValueOnce({...lease("completed"),actions:{...lease("completed").actions!,report_progress:true}});
 await controller.start(card,{id:"source"},false);
 player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",firstFrameMs:0}};emit();
 player.snapshot={...player.snapshot,state:"ended"};emit();
 await controller.stop();await Promise.resolve();await Promise.resolve();
 await vi.waitFor(() => {
  const events=api.call.mock.calls.filter(([path])=>String(path).endsWith("/playback-events")).map(([_path,_method,body])=>body);
  expect(events.filter(body=>body.event==="stop")).toEqual([expect.objectContaining({ended:true})]);
 });
});

it("holds seek target/duration and controls through stopped/preparing decoder snapshots", async () => {
 const {controller,player,publish,emit,api}=setup();api.admit.mockResolvedValueOnce({...lease("tracks"),delivery:{...lease("tracks").delivery!,audio_tracks:[{input_index:2,language:"en",selected:true,supported:true,selectable:true}]}});await controller.start(card,{id:"source"},false);
 player.snapshot={...player.snapshot,time:{positionSeconds:30,durationSeconds:600}};
 let finish!:()=>void;player.open.mockImplementationOnce(async()=>{player.snapshot={...player.snapshot,state:"opening",time:{positionSeconds:0,durationSeconds:null}};emit();await new Promise<void>(resolve=>{finish=resolve});player.snapshot={...player.snapshot,state:"ready",time:{positionSeconds:120,durationSeconds:600}};emit();});
 player.stop.mockImplementationOnce(async()=>{player.snapshot={...player.snapshot,state:"stopped",time:{positionSeconds:0,durationSeconds:null}};emit();expect(controller.actions.seek).toBe(true);expect(controller.tracks.audio).toHaveLength(1);});
 publish.mockClear();const seeking=controller.seek(120,false);await vi.waitFor(()=>expect(finish).toBeDefined());
 expect(publish.mock.calls.every(([snapshot])=>snapshot.time.positionSeconds===120&&snapshot.time.durationSeconds===600)).toBe(true);
 finish();await seeking;expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({time:{positionSeconds:120,durationSeconds:600}}));
});

it("keeps the seek presentation after open resolves until real position metadata arrives", async()=>{
 const {controller,player,publish,emit}=setup();await controller.start(card,{id:"source"},false);player.snapshot={...player.snapshot,time:{positionSeconds:30,durationSeconds:600}};
 player.open.mockImplementationOnce(async()=>{player.snapshot={...player.snapshot,state:"opening",time:{positionSeconds:0,durationSeconds:null}};emit();});
 await controller.seek(120,false);expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({time:{positionSeconds:120,durationSeconds:600}}));
 await controller.seek(180,false);expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({time:{positionSeconds:180,durationSeconds:600}}));
 player.snapshot={...player.snapshot,time:{positionSeconds:180,durationSeconds:600}};emit();expect(publish).toHaveBeenLastCalledWith(player.snapshot);
});

it("releases the outgoing seek lease before admission without stopping its decoder picture",async()=>{
 const {controller,player,api,emit,failure}=setup();await controller.start(card,{id:"source"},false);player.stop.mockClear();api.admit.mockImplementationOnce(async()=>{expect(api.release).toHaveBeenCalledWith("/api/playback/1");expect(player.pause).toHaveBeenCalledOnce();expect(player.stop).not.toHaveBeenCalled();player.snapshot={...player.snapshot,state:"error",error:{code:"connection-failed",message:"Retired stream closed"}};emit();expect(failure).not.toHaveBeenCalled();return lease("seek");});await controller.seek(60,false);expect(player.stop).toHaveBeenCalledOnce();
});

describe('provider-only subtitle capability', () => {
  it('exposes browser provider selection independently of embedded subtitle availability', async () => {
    const { controller, api } = setup();
    api.admit.mockResolvedValueOnce({ ...lease('provider-only'), delivery: { ...lease('provider-only').delivery!, external_subtitles_supported: true, provider_subtitles_version: 1, subtitles_supported: false } });
    await controller.start(card, { id: 'source' }, false);
    vi.stubGlobal('__viptvCreatePlayer', undefined);
    vi.stubGlobal('VTTCue', class {});
    expect(controller.tracks.subtitlesSupported).toBe(false);
    expect(controller.providerSubtitleSupport).toBe(true);
    api.call.mockResolvedValueOnce({ candidates: [{ id: 'scoped-id', label: 'English', language: 'eng' }] });
    expect(await controller.providerSubtitles()).toEqual([{ id: 'scoped-id', label: 'English', language: 'eng' }]);
    expect(api.call).toHaveBeenCalledWith('/api/subtitles/movie/title?metadata_provider_id=stremio');
  });
  it('does not advertise new provider controls against a backend without the canonical-caption version', async () => {
    const {controller,api}=setup();
    api.admit.mockResolvedValueOnce({...lease('old-backend'),delivery:{...lease('old-backend').delivery!,external_subtitles_supported:true}});
    await controller.start(card,{id:'source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
    expect(controller.providerSubtitleSupport).toBe(false);
  });
  it('does not advertise browser timing on unsupported native hosts or deliveries', async () => {
    const { controller, api } = setup();
    api.admit.mockResolvedValueOnce({ ...lease('native'), delivery: { ...lease('native').delivery!, external_subtitles_supported: true, provider_subtitles_version: 1 } });
    await controller.start(card, { id: 'source' }, false);
    expect(controller.providerSubtitleSupport).toBe(false);
    vi.stubGlobal('__viptvCreatePlayer', undefined);
    await controller.start(card, { id: 'other' }, false);
    expect(controller.providerSubtitleSupport).toBe(false);
  });
});

it("keeps the live Roku cue callback connected while a different release attaches and fails", async () => {
  let currentText = "";
  const f = setup(vi.fn(), "roku", value => { currentText = value; return true; });
  const ready = lease("provider-native");
  ready.delivery = { ...ready.delivery!, external_subtitles_supported: true, provider_subtitles_version: 1 };
  f.api.admit.mockResolvedValueOnce(ready);
  await f.controller.start(card, { id: "source" }, false);
  let rejectIncoming!: (error: Error) => void;
  const asset = { canonical_vtt: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nFirst old cue\n\n00:00:03.000 --> 00:00:04.000\nSecond old cue\n\n00:00:05.000 --> 00:00:06.000\nThird old cue\n", subtitle_hash: "a".repeat(64) };
  f.api.call.mockImplementation(async (path: string, _method?: string, body?: { subtitle_id?: string }) => {
    if (!path.endsWith("/subtitles")) return {};
    if (body?.subtitle_id === "incoming") return new Promise((_, reject) => { rejectIncoming = reject; });
    return asset;
  });
  await f.controller.selectProviderSubtitle({ id: "outgoing", label: "English", language: "en" });
  const tick = (positionSeconds: number) => {
    f.player.snapshot = { ...f.player.snapshot, time: { positionSeconds, durationSeconds: 120 } };
    f.emit();
  };
  tick(1.5);
  expect(currentText).toBe("First old cue");
  const replacing = f.controller.selectProviderSubtitle({ id: "incoming", label: "English dub", language: "en" });
  const failed = expect(replacing).rejects.toThrow("release unavailable");
  await vi.waitFor(() => expect(rejectIncoming).toBeDefined());
  tick(3.5);
  expect(currentText).toBe("Second old cue");
  rejectIncoming(new Error("release unavailable"));
  await failed;
  tick(5.5);
  expect(currentText).toBe("Third old cue");
  expect(f.controller.providerSubtitleSelected).toBe("outgoing");
  await f.controller.selectProviderSubtitle(null);
  expect(currentText).toBe("");
});

it("does not send retired subtitle cleanup through a newly paired session", async () => {
  const f = setup(vi.fn(), "roku", () => true);
  const api = Object.assign(f.api, { scopeEpoch: 7 });
  const ready = lease("provider-native");
  ready.delivery = {
    ...ready.delivery!, external_subtitles_supported: true, provider_subtitles_version: 1,
    mode: "remux", audio_mode: "copy", duration: 120,
    audio_tracks: [{ input_index: 0, output_audio_ordinal: 0, selected: true, language: "en" }],
  };
  const hash = "a".repeat(64);
  let acceptObservation!: (result: Record<string, unknown>) => void;
  api.admit.mockResolvedValueOnce(ready);
  api.call.mockImplementation(async (path: string, method?: string) => {
    if (path.endsWith("/subtitles")) return {
      canonical_vtt: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nFirst cue\n",
      subtitle_hash: hash,
    };
    if (path.endsWith("/subtitle-sync") && method === "POST") return new Promise(resolve => { acceptObservation = resolve; });
    return {};
  });
  await f.controller.start(card, { id: "source" }, false);
  await f.controller.selectProviderSubtitle({ id: "caption", label: "English", language: "en" });
  const timing = f.controller.runSubtitleTiming("auto");
  await vi.waitFor(() => expect(acceptObservation).toBeDefined());
  api.scopeEpoch++;
  await f.controller.stop();
  acceptObservation({
    version: 1, playback_generation: "old-generation", subtitle_hash: hash, media_identity: "old-media",
    audio_identity: "old-audio", algorithm_version: "activity-offset-affine-v1", revision: 1,
    state: "observing", manual: false, correction: null,
  });
  await timing;
  expect(api.call.mock.calls.filter(([path]) => path.endsWith("/subtitle-sync")).map(([, method]) => method)).toEqual(["POST"]);
  expect(f.controller.providerSubtitleSelected).toBeUndefined();
});

function providerSeekFixture(changedHash = false, changedAudio = false, platform = "web", onCue = () => true) {
  const f = setup(vi.fn(), platform, platform === "roku" ? onCue : undefined);
  Object.assign(f.api, { origin: "https://fixture.example", profile: "qa" });
  let number=0;
  f.api.admit.mockImplementation(async()=> {
    const id=String(++number), value=lease(id);
    value.delivery={...value.delivery!,external_subtitles_supported:true,provider_subtitles_version:1,
      audio_tracks:[{input_index:changedAudio && number>1?2:1,language:'en',title:'English',selected:true}],timeline_offset_seconds:number>1?70:0};
    return value;
  });
  const track={mode:'disabled',addCue:vi.fn(),removeCue:vi.fn()};
  vi.spyOn(HTMLMediaElement.prototype,'addTextTrack').mockReturnValue(track as any);
  vi.stubGlobal('VTTCue',class {constructor(public startTime:number,public endTime:number,public text:string){}});
  const asset={canonical_vtt:'WEBVTT\n\n00:00:10.000 --> 00:00:11.000\nDialogue\n',subtitle_hash:'a'.repeat(64)};
  const record=(id:string,manual=false)=>({version:1,playback_generation:`generation-${id}`,media_identity:`session-${id}`,audio_identity:'same-audio',subtitle_hash:asset.subtitle_hash,algorithm_version:'activity-offset-affine-v1',revision:manual?2:1,state:'unavailable',manual,correction:null});
  f.api.call.mockImplementation(async(path:string,method?:string)=> {
    const id=/playback\/(\d+)/.exec(path)?.[1] ?? '1';
    if(path.endsWith('/subtitles'))return {...asset,subtitle_hash:changedHash && id==='2'?'b'.repeat(64):asset.subtitle_hash};
    return record(id,method==='PUT');
  });
  return {...f,asset,record,track};
}
const selectedProvider={id:'scoped-provider',label:'English',language:'en'};
function releaseMemoryFixture(options: {
  accountId?: string;
  profile?: string;
  origin?: string;
  episode?: number;
  edition?: string;
  fingerprint?: string;
  timingRelease?: string;
  delivery?: string | null;
  audioTracks?: Delivery["audio_tracks"];
  selectedAudio?: Delivery["selected_audio"];
  providerId?: string;
  language?: string;
  releaseIdentity?: string;
  subtitleHash?: string;
  native?: boolean;
  sourceAddonId?: string;
  onCue?: () => boolean;
} = {}) {
  const f = providerSeekFixture(false, false, options.native ? "roku" : "web", options.onCue);
  Object.assign(f.api, { accountId: options.accountId ?? "test-account", profile: options.profile ?? "test-profile",
    origin: options.origin ?? "https://test-server.example" });
  const playable = { ...card, identity: { ...card.identity, kind: "series",
    episode: { order: "aired", season: 1, episode: options.episode ?? 1 }, edition: options.edition } };
  const audioTracks = options.audioTracks ?? [{ input_index: 1, language: "en", selected: true }];
  const release = lease("release-lease");
  release.delivery = { ...release.delivery!, mode: "remux", audio_tracks: audioTracks, selected_audio: options.selectedAudio,
    timing_release: options.timingRelease,
    external_subtitles_supported: true, provider_subtitles_version: 1 };
  const request = f.api.call.getMockImplementation()!;
  f.api.call.mockImplementation(async (path, method) => path.endsWith("/subtitles")
    ? { ...f.asset, subtitle_hash: options.subtitleHash ?? f.asset.subtitle_hash }
    : request(path, method));
  const open = async (sourceId: string, candidateId: string, beforeSelect?: () => void) => {
    const source = { id: sourceId, source_fingerprint: options.fingerprint ?? "b".repeat(64),
      delivery: options.delivery === null ? undefined : options.delivery ?? "direct", source_addon_id: options.sourceAddonId ?? "vsources:7", filename: "Private source name" };
    f.api.admit.mockResolvedValueOnce(release);
    await f.controller.start(playable, source, false);
    vi.stubGlobal("__viptvCreatePlayer", undefined);
    f.api.call.mockResolvedValueOnce({ candidates: [{ id: candidateId, label: "English", language: options.language ?? "en",
      provider_id: options.providerId ?? "addon:5", release_identity: options.releaseIdentity }] });
    const [candidate] = await f.controller.providerSubtitles();
    beforeSelect?.();
    await f.controller.selectProviderSubtitle(candidate);
    return candidate;
  };
  const tick = (positionSeconds: number) => {
    f.video.currentTime = positionSeconds;
    f.player.snapshot = { ...f.player.snapshot, time: { positionSeconds, durationSeconds: 120 } };
    f.emit();
  };
  return { ...f, open, tick, release };
}

describe("provider subtitle release memory", () => {
  const storageKey = "viptv.subtitle-delay.v1";
  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
    localStorage.removeItem(storageKey);
  });
  afterEach(() => localStorage.removeItem(storageKey));

  it("restores acknowledged manual timing after fresh source and caption discovery", async () => {
    const first = releaseMemoryFixture();
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    expect(first.controller.subtitleTiming).toMatchObject({ status: "manual", effectiveDelaySeconds: 0.3, reason: "Auto paused" });
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toMatch(/^\[\["[a-f0-9]{64}",0\.3\]\]$/));
    await first.controller.dispose();

    const fresh = releaseMemoryFixture();
    await fresh.open("source-fresh", "caption-fresh");
    expect(fresh.controller.providerSubtitleSelected).toBe("caption-fresh");
    expect(fresh.controller.subtitleTiming).toMatchObject({ status: "manual", effectiveDelaySeconds: 0.3, reason: "Auto paused" });
    fresh.tick(10.1);
    expect(fresh.track.addCue).not.toHaveBeenCalled();
    fresh.tick(10.4);
    expect(fresh.track.addCue).toHaveBeenCalledWith(expect.objectContaining({ text: "Dialogue" }));
  });

  it.each<{
    name: string;
    scope: NonNullable<Parameters<typeof releaseMemoryFixture>[0]>;
  }>([
    { name: "account", scope: { accountId: "other-account" } },
    { name: "profile", scope: { profile: "other-profile" } },
    { name: "server", scope: { origin: "https://other-server.example" } },
    { name: "episode", scope: { episode: 2 } },
    { name: "edition", scope: { edition: "extended" } },
    { name: "source", scope: { fingerprint: "c".repeat(64) } },
    { name: "audio", scope: { audioTracks: [{ input_index: 2, language: "ja", selected: true }] } },
    { name: "provider", scope: { providerId: "addon:6" } },
    { name: "language", scope: { language: "es" } },
    { name: "caption hash", scope: { subtitleHash: "d".repeat(64) } },
    { name: "explicit release identity", scope: { releaseIdentity: "other-release" } },
  ])("does not restore a manual delay with a different $name", async ({ scope }) => {
    const first = releaseMemoryFixture({ releaseIdentity: "original-release" });
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toContain("0.3"));
    await first.controller.dispose();

    const fresh = releaseMemoryFixture({ releaseIdentity: "original-release", ...scope });
    await fresh.open("source-fresh", "caption-fresh");
    expect(fresh.controller.subtitleTiming?.effectiveDelaySeconds).toBe(0);
  });

  it("uses authoritative delivery proof for otherwise identical HTTP source labels", async () => {
    const scope = { sourceAddonId: "addon:7", timingRelease: "c".repeat(64) };
    const first = releaseMemoryFixture(scope);
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toContain("0.3"));
    await first.controller.dispose();

    const fresh = releaseMemoryFixture({ ...scope, fingerprint: "d".repeat(64) });
    await fresh.open("source-fresh", "caption-fresh");
    expect(fresh.controller.providerSubtitleDelay).toBe(0.3);

    const different = releaseMemoryFixture({ ...scope, timingRelease: "e".repeat(64) });
    await different.open("source-different", "caption-different");
    expect(different.controller.providerSubtitleDelay).toBe(0);
  });

  it.each([
    { name: "missing account", scope: { accountId: "" } },
    { name: "missing source fingerprint", scope: { fingerprint: "" } },
    { name: "an HTTP add-on fingerprint based on labels", scope: { sourceAddonId: "addon:7" } },
    { name: "a torrent whose file is unproven", scope: { sourceAddonId: "addon:7", delivery: "torrent" } },
    { name: "missing vSources delivery type", scope: { delivery: null } },
    { name: "missing provider ID", scope: { providerId: "" } },
    { name: "ambiguous audio", scope: { audioTracks: [{ input_index: 1, selected: true }, { input_index: 2, selected: true }] } },
    { name: "conflicting audio identity", scope: { selectedAudio: { input_index: 2 } } },
  ])("keeps a delay in the active session with $name", async ({ scope }) => {
    const f = releaseMemoryFixture(scope);
    const candidate = await f.open("source-first", "caption-first");
    await f.controller.adjustProviderSubtitle(0.3);
    await f.controller.selectProviderSubtitle(null);
    await f.controller.selectProviderSubtitle(candidate);
    expect(f.controller.providerSubtitleDelay).toBe(0.3);

    await f.open("source-fresh", "caption-fresh");
    expect(f.controller.providerSubtitleDelay).toBe(0);
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it("keeps a delay in the active session when the host rejects storage writes", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Storage disabled", "SecurityError"); });
    try {
      const f = releaseMemoryFixture();
      const candidate = await f.open("source-first", "caption-first");
      await f.controller.adjustProviderSubtitle(0.3);
      await f.controller.selectProviderSubtitle(null);
      await f.controller.selectProviderSubtitle(candidate);
      expect(f.controller.providerSubtitleDelay).toBe(0.3);

      await f.open("source-fresh", "caption-fresh");
      expect(f.controller.providerSubtitleDelay).toBe(0);
      expect(localStorage.getItem(storageKey)).toBeNull();
    } finally {
      storage.mockRestore();
    }
  });

  it("does not read or overwrite another dub's delay when the native selection differs from delivery", async () => {
    const selectedAudio = { input_index: 1, output_audio_ordinal: 0, language: "eng", selected: true };
    const options = { native: true, selectedAudio,
      audioTracks: [selectedAudio, { input_index: 2, language: "jpn", selected: false }] };
    const setNativeAudio = (f: ReturnType<typeof releaseMemoryFixture>, language: string) => {
      f.player.snapshot = { ...f.player.snapshot, tracks: { ...f.player.snapshot.tracks,
        selectedAudioId: `audio-${language}`, audio: [{ id: `audio-${language}`, label: language, language, available: true }] } };
    };
    const first = releaseMemoryFixture(options);
    setNativeAudio(first, "eng");
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toContain("0.3"));
    first.api.admit.mockResolvedValueOnce({ ...first.release, id: "native-dub-lease" });
    first.player.open.mockImplementationOnce(async () => { setNativeAudio(first, "jpn"); });

    await first.controller.selectTrack("audio", 2);
    await vi.waitFor(() => expect(first.controller.providerSubtitleSelected).toBe("caption-first"));
    expect(first.controller.providerSubtitleDelay).toBe(0);
    await first.controller.adjustProviderSubtitle(0.6);
    expect(first.controller.providerSubtitleDelay).toBe(0.6);
    await first.controller.dispose();

    const reopened = releaseMemoryFixture(options);
    setNativeAudio(reopened, "eng");
    await reopened.open("source-fresh", "caption-fresh");
    expect(reopened.controller.providerSubtitleDelay).toBe(0.3);
  });

  it("keeps an acknowledged override when a later renderer refuses to restore it", async () => {
    const audio = { input_index: 1, output_audio_ordinal: 0, language: "en", selected: true };
    const scope = { native: true, audioTracks: [audio], selectedAudio: audio };
    const first = releaseMemoryFixture(scope);
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toContain("0.3"));
    await first.controller.dispose();

    const onCue = vi.fn(() => true);
    const fresh = releaseMemoryFixture({ ...scope, onCue });
    const candidate = await fresh.open("source-fresh", "caption-fresh", () => {
      onCue.mockReturnValue(false).mockReturnValueOnce(true);
    });
    expect(fresh.controller.subtitleTiming?.status).toBe("failed");
    expect(fresh.controller.providerSubtitleDelay).toBe(0);
    await fresh.controller.selectProviderSubtitle(null);
    onCue.mockReturnValue(true);
    await fresh.controller.selectProviderSubtitle(candidate);
    expect(fresh.controller.providerSubtitleDelay).toBe(0.3);
  });

  it("forgets a saved override on Reset", async () => {
    const first = releaseMemoryFixture();
    await first.open("source-first", "caption-first");
    await first.controller.adjustProviderSubtitle(0.3);
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toContain("0.3"));
    await first.controller.resetProviderSubtitle();
    await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toBe("[]"));
    await first.controller.dispose();

    const fresh = releaseMemoryFixture();
    await fresh.open("source-fresh", "caption-fresh");
    expect(fresh.controller.providerSubtitleDelay).toBe(0);
  });
});

it('same-source managed seek preserves provider/manual intent after playback starts and revalidation',async()=> {
  const f=providerSeekFixture();await f.controller.start(card,{id:'same-source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
  await f.controller.selectProviderSubtitle(selectedProvider);await f.controller.adjustProviderSubtitle(1.5);
  let resolveAsset!: (value:typeof f.asset)=>void;
  const previous=f.api.call.getMockImplementation()!;
  f.api.call.mockImplementation(async(path:string,method?:string)=>path==='/api/playback/2/subtitles'?new Promise(resolve=>{resolveAsset=resolve;}):previous(path,method));
  await f.controller.seek(70,false);
  expect(f.player.open).toHaveBeenCalledTimes(2);expect(f.controller.leaseId).toBe('2');
  await vi.waitFor(()=>expect(resolveAsset).toBeTypeOf('function'));
  expect(f.controller.providerSubtitleSelected).toBeUndefined();
  resolveAsset(f.asset);
  await vi.waitFor(()=>expect(f.controller.providerSubtitleSelected).toBe(selectedProvider.id));
  expect(f.controller.providerSubtitleDelay).toBe(1.5);expect(f.controller.providerSubtitleTiming).toBe('Manual +1.5 s');
  expect(f.api.call.mock.calls.some(([path]) => path.endsWith('/subtitle-sync'))).toBe(false);
});
it('changed subtitle hash or selected audio invalidates managed-seek retention',async()=> {
  for(const [changedHash,changedAudio] of [[true,false],[false,true]]) {
    const f=providerSeekFixture(changedHash,changedAudio);await f.controller.start(card,{id:'same-source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
    await f.controller.selectProviderSubtitle(selectedProvider);await f.controller.adjustProviderSubtitle(1);
    await f.controller.seek(70,false);await new Promise(resolve=>setTimeout(resolve,10));
    expect(f.controller.providerSubtitleSelected).toBeUndefined();expect(f.controller.providerSubtitleDelay).toBe(0);
    expect(f.api.call.mock.calls.some(([path,method])=>path==='/api/playback/2/subtitle-sync' && method==='PUT')).toBe(false);
  }
});
it('new source and Off retire pending seek reattachment without reviving old captions',async()=> {
  const f=providerSeekFixture();await f.controller.start(card,{id:'same-source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
  await f.controller.selectProviderSubtitle(selectedProvider);await f.controller.adjustProviderSubtitle(1);
  let resolveAsset!: (value:typeof f.asset)=>void;const previous=f.api.call.getMockImplementation()!;
  f.api.call.mockImplementation(async(path:string,method?:string)=>path==='/api/playback/2/subtitles'?new Promise(resolve=>{resolveAsset=resolve;}):previous(path,method));
  await f.controller.seek(70,false);await vi.waitFor(()=>expect(resolveAsset).toBeTypeOf('function'));
  await f.controller.selectProviderSubtitle(null);resolveAsset(f.asset);await new Promise(resolve=>setTimeout(resolve,10));
  expect(f.controller.providerSubtitleSelected).toBeUndefined();expect(f.controller.providerSubtitleDelay).toBe(0);
  f.api.call.mockImplementation(previous);
  await f.controller.selectProviderSubtitle(selectedProvider);
  await f.controller.start(card,{id:'different-source'},false);await new Promise(resolve=>setTimeout(resolve,10));
  expect(f.controller.providerSubtitleSelected).toBeUndefined();
  expect(f.api.call.mock.calls.some(([path])=>path==='/api/playback/3/subtitles')).toBe(false);
});

it('a newer explicit provider selection wins over a pending seek reattachment',async()=> {
  const f=providerSeekFixture();await f.controller.start(card,{id:'same-source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
  await f.controller.selectProviderSubtitle(selectedProvider);await f.controller.adjustProviderSubtitle(1);
  let resolveAsset!: (value:typeof f.asset)=>void;const previous=f.api.call.getMockImplementation()!;
  f.api.call.mockImplementation(async(path:string,method?:string,body?:any)=>path==='/api/playback/2/subtitles' && body?.subtitle_id===selectedProvider.id?new Promise(resolve=>{resolveAsset=resolve;}):previous(path,method,body));
  await f.controller.seek(70,false);await vi.waitFor(()=>expect(resolveAsset).toBeTypeOf('function'));
  const newer={...selectedProvider,id:'newer-provider'};await f.controller.selectProviderSubtitle(newer);
  resolveAsset(f.asset);await new Promise(resolve=>setTimeout(resolve,10));
  expect(f.controller.providerSubtitleSelected).toBe(newer.id);expect(f.controller.providerSubtitleDelay).toBe(0);
});

it('old gateway without sync preserves provider/manual intent across a managed seek',async()=> {
  const f=providerSeekFixture();const previous=f.api.call.getMockImplementation()!;
  f.api.call.mockImplementation(async(path:string,method?:string,body?:any)=> {
    if(path.endsWith('/subtitle-sync'))throw new Error('404: optional subtitle sync unavailable');
    return previous(path,method,body);
  });
  await f.controller.start(card,{id:'same-source'},false);vi.stubGlobal('__viptvCreatePlayer',undefined);
  await f.controller.selectProviderSubtitle(selectedProvider);await f.controller.adjustProviderSubtitle(1.5);
  expect(f.controller.providerSubtitleTiming).toBe('Manual +1.5 s');
  await f.controller.seek(70,false);
  await vi.waitFor(()=>expect(f.controller.providerSubtitleSelected).toBe(selectedProvider.id));
  expect(f.controller.providerSubtitleDelay).toBe(1.5);expect(f.controller.providerSubtitleTiming).toBe('Manual +1.5 s');
  expect(f.player.open).toHaveBeenCalledTimes(2);expect(f.controller.leaseId).toBe('2');
});


it("does not acknowledge an all-dropped video total as first-frame evidence", async () => {
  const {controller,player,api,emit,presented}=setup();await controller.start(card,{id:"source"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",videoFrames:3,droppedFrames:3}};emit();
  expect(presented).not.toHaveBeenCalled();expect(api.call.mock.calls.some(([path])=>String(path).endsWith('/first-frame'))).toBe(false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",videoFrames:3,droppedFrames:2}};emit();
  expect(presented).toHaveBeenCalledOnce();
});


it("keeps clock-only startup usable and observes the source once without double-firing on later frame evidence", async () => {
  const {controller,player,api,emit,presented}=setup();await controller.start(card,{id:"source"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",presentationEvidence:"media-progress"},time:{positionSeconds:2,durationSeconds:100}};emit();
  expect(controller.hasPlaybackProgress).toBe(true);expect(controller.hasPresentedFrame).toBe(false);
  expect(presented).toHaveBeenCalledOnce();expect(api.call.mock.calls.filter(([path])=>String(path).endsWith('/first-frame'))).toHaveLength(1);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",presentedFrames:2,presentedPositionSeconds:2}};emit();emit();
  expect(controller.hasPresentedFrame).toBe(true);expect(presented).toHaveBeenCalledOnce();
  expect(api.call.mock.calls.filter(([path])=>String(path).endsWith('/first-frame'))).toHaveLength(1);
  await controller.start(card,{id:"next"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",presentationEvidence:"media-progress"}};emit();
  expect(controller.hasPlaybackProgress).toBe(true);expect(controller.hasPresentedFrame).toBe(false);
  expect(presented).toHaveBeenCalledTimes(2);
});

it.each([0,3])("does not promote decoded-only progress to presentedFrame over valid all-dropped quality counters (total=%s)",async total=>{
  const {controller,player,api,emit,presented}=setup();await controller.start(card,{id:"source"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",decodedFrames:3,videoFrames:total,droppedFrames:total}};emit();emit();
  expect(controller.hasPlaybackProgress).toBe(true);expect(controller.hasPresentedFrame).toBe(false);expect(controller.firstVideoEvidence).toBeUndefined();
  expect(presented).toHaveBeenCalledOnce();expect(api.call.mock.calls.filter(([path])=>String(path).endsWith('/first-frame'))).toHaveLength(1);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",decodedFrames:3,videoFrames:3,droppedFrames:2}};emit();emit();
  expect(controller.hasPresentedFrame).toBe(true);expect(controller.firstVideoEvidence).toBe("playback-quality");expect(presented).toHaveBeenCalledOnce();
  expect(api.call.mock.calls.filter(([path])=>String(path).endsWith('/first-frame'))).toHaveLength(1);
});


it("prioritizes compositor evidence over conflicting quality counters",async()=>{
  const {controller,player,emit,presented}=setup();await controller.start(card,{id:"source"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",presentedFrames:1,decodedFrames:3,videoFrames:3,droppedFrames:3}};emit();emit();
  expect(controller.hasPresentedFrame).toBe(true);expect(controller.firstVideoEvidence).toBe("compositor");expect(presented).toHaveBeenCalledOnce();
});

it("labels decoded-only fallback without claiming compositor evidence when quality is unavailable",async()=>{
  const {controller,player,emit,presented}=setup();await controller.start(card,{id:"source"},false);
  player.snapshot={...player.snapshot,diagnostics:{engine:"native-html",transport:"hls",decodedFrames:3}};emit();emit();
  expect(controller.hasPresentedFrame).toBe(true);expect(controller.firstVideoEvidence).toBe("decoded-counter");expect(presented).toHaveBeenCalledOnce();
  expect(player.snapshot.diagnostics?.presentedFrames).toBeUndefined();
  await controller.start(card,{id:"next"},false);expect(controller.hasPresentedFrame).toBe(false);expect(controller.firstVideoEvidence).toBeUndefined();
});


it("keeps a valid lease through a transient heartbeat timeout and renews before expiry", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const { controller, api, player, failure } = setup();
  Object.defineProperty(api, "serverNow", { get: () => Date.now() });
  const authorized = { ...lease("heartbeat"), expires_at: 60, renew_after_seconds: 20 };
  api.admit.mockResolvedValueOnce(authorized);
  api.call.mockRejectedValueOnce(new RemoteError(502, "gateway_unavailable", "Temporary gateway timeout"));
  api.call.mockResolvedValue({ ...authorized, expires_at: 90 });
  await controller.start(card, { id: "source" }, false);
  player.stop.mockClear();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(failure).not.toHaveBeenCalled();
  expect(player.stop).not.toHaveBeenCalled();
  expect(api.release).not.toHaveBeenCalled();
  expect(controller.leaseId).toBe("heartbeat");
  await vi.advanceTimersByTimeAsync(1_000);
  expect(api.call).toHaveBeenCalledTimes(2);
  expect(failure).not.toHaveBeenCalled();
  expect(api.release).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(38_000);
  expect(controller.leaseId).toBe("heartbeat");
});

function heartbeatSetup(expires = 60, renew = 20) {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const result = setup();
  Object.defineProperty(result.api, "serverNow", { get: () => Date.now() });
  const authorized = { ...lease("heartbeat"), expires_at: expires, renew_after_seconds: renew };
  result.api.admit.mockResolvedValueOnce(authorized);
  result.api.call.mockResolvedValue(authorized);
  return { ...result, authorized };
}

it("fails closed after exactly two transient heartbeat retries", async () => {
  const { controller, api, failure } = heartbeatSetup();
  api.call.mockRejectedValue(new RemoteError(502, "gateway_unavailable", "Temporary gateway timeout"));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1_000);
  expect(api.call).toHaveBeenCalledTimes(2);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(api.call).toHaveBeenCalledTimes(3);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.call).toHaveBeenCalledTimes(3);
});

it("expires at the original server deadline while a heartbeat request is stalled", async () => {
  const { controller, api, failure, player, authorized } = heartbeatSetup(24, 20);
  let finish!: (value: Lease) => void;
  let signal: AbortSignal | undefined;
  api.call.mockImplementationOnce((_path, _method, _body, scope) => {
    signal = scope;
    return new Promise(resolve => { finish = resolve; });
  });
  await controller.start(card, { id: "source" }, false);
  player.stop.mockClear();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2_999);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(failure).toHaveBeenCalledOnce();
  expect(signal?.aborted).toBe(true);
  expect(player.stop).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
  finish({ ...authorized, expires_at: 200 });
  await vi.advanceTimersByTimeAsync(40_000);
  expect(controller.leaseId).toBeUndefined();
  expect(api.call).toHaveBeenCalledTimes(1);
});

it("does not schedule a transient retry past the known expiry", async () => {
  const { controller, api, failure } = heartbeatSetup(21.5, 20);
  api.call.mockRejectedValue(new RemoteError(503, "service_unavailable", "Temporary failure"));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(api.release).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(500);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(controller.leaseId).toBeUndefined();
});

it.each([401, 403, 410, 500])("never retries terminal heartbeat HTTP%s", async status => {
  const { controller, api, failure } = heartbeatSetup();
  api.call.mockRejectedValue(new RemoteError(status, "authorization_expired", "Ended"));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
  await vi.advanceTimersByTimeAsync(10_000);
  expect(api.call).toHaveBeenCalledTimes(1);
});

it("re-admits once at the current position when a heartbeat answers playback_not_found", async () => {
  const { controller, api, player, failure, authorized, emit } = heartbeatSetup();
  const source = { id: "source-old", title: "Same source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-a" } };
  api.sources.mockResolvedValueOnce([
    { id: "source-other", title: "Other source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-b" } },
    { id: "source-fresh", title: "Same source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-a" } },
  ]);
  api.admit.mockResolvedValueOnce({ ...authorized, id: "readmitted", expires_at: 120, renew_after_seconds: 20 });
  await controller.start(card, source, false);
  player.snapshot = { ...player.snapshot, state: "playing",
    diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
    time: { positionSeconds: 42, durationSeconds: 600 } };
  emit();
  await Promise.resolve();
  api.call.mockRejectedValueOnce(new RemoteError(404, "playback_not_found", "This source or playback session is unavailable."));
  await vi.advanceTimersByTimeAsync(20_000);
  await vi.advanceTimersByTimeAsync(0);
  expect(api.sources).toHaveBeenCalledOnce();
  expect(api.sources.mock.calls[0][0]).toEqual(card);
  expect(api.admit).toHaveBeenCalledTimes(2);
  expect(api.admit.mock.calls[1][0]).toEqual({ id: "source-fresh", title: "Same source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-a" } });
  expect(api.admit.mock.calls[1][1]).toBe(false);
  expect(api.admit.mock.calls[1][3]).toBe(42);
  expect(failure).not.toHaveBeenCalled();
  expect(controller.leaseId).toBe("readmitted");
  expect(player.open).toHaveBeenCalledTimes(2);
});

it("fails without admitting when the re-resolved sources lack the same source", async () => {
  const { controller, api, player, failure } = heartbeatSetup();
  const source = { id: "source-old", title: "Same source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-a" } };
  api.sources.mockResolvedValueOnce([
    { id: "source-other", title: "Other source", source_addon_id: "addon:fixture", presentation: { source_id: "supplier-b" } },
  ]);
  api.call.mockRejectedValueOnce(new RemoteError(404, "playback_not_found", "This source or playback session is unavailable."));
  await controller.start(card, source, false);
  player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 42, durationSeconds: 600 } };
  await vi.advanceTimersByTimeAsync(20_000);
  await vi.advanceTimersByTimeAsync(0);
  expect(api.sources).toHaveBeenCalledOnce();
  expect(api.admit).toHaveBeenCalledOnce();
  expect(player.open).toHaveBeenCalledOnce();
  expect(failure).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
});

it("fails when a second heartbeat answers playback_not_found after one re-admission", async () => {
  const { controller, api, player, failure, authorized } = heartbeatSetup();
  api.sources.mockResolvedValue([{ id: "source-fresh", title: "Title" }]);
  api.call.mockRejectedValue(new RemoteError(404, "playback_not_found", "This source or playback session is unavailable."));
  api.admit.mockResolvedValueOnce({ ...authorized, id: "readmitted", expires_at: 80, renew_after_seconds: 20 });
  await controller.start(card, { id: "source-old", title: "Title" }, false);
  player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 15, durationSeconds: 600 } };
  await vi.advanceTimersByTimeAsync(20_000);
  await vi.advanceTimersByTimeAsync(0);
  expect(controller.leaseId).toBe("readmitted");
  expect(api.admit).toHaveBeenCalledTimes(2);
  expect(failure).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(20_000);
  await vi.advanceTimersByTimeAsync(0);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.sources).toHaveBeenCalledOnce();
  expect(api.admit).toHaveBeenCalledTimes(2);
  expect(api.release).toHaveBeenCalledWith("/api/playback/readmitted");
});

it.each([
  new RemoteError(404, "source_not_found", "Unavailable"),
  new RemoteError(410, "playback_expired", "Expired"),
])("never re-admits on heartbeat error %s", async error => {
  const { controller, api, failure } = heartbeatSetup();
  api.call.mockRejectedValue(error);
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.sources).not.toHaveBeenCalled();
  expect(api.admit).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
});

it.each([new Error("Unexpected failure"), new TypeError("Unknown type failure"), new RemoteError(502, "invalid_response", "Malformed")])(
  "does not retry unclassified heartbeat error %s", async error => {
    const { controller, api, failure } = heartbeatSetup();
    api.call.mockRejectedValue(error);
    await controller.start(card, { id: "source" }, false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(failure).toHaveBeenCalledOnce();
    expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(api.call).toHaveBeenCalledTimes(1);
  },
);

it.each(["expired", "released", "preparing"])("does not retry non-ready heartbeat authority %s", async status => {
  const { controller, api, failure, authorized } = heartbeatSetup();
  api.call.mockResolvedValue({ ...authorized, status });
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
  expect(api.call).toHaveBeenCalledTimes(1);
});

it("cancels a scheduled retry immediately when the user stops", async () => {
  const { controller, api, failure } = heartbeatSetup();
  api.call.mockRejectedValueOnce(new RemoteError(504, "timeout", "Timeout"));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  await controller.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(api.release).toHaveBeenCalledOnce();
  expect(failure).not.toHaveBeenCalled();
});

it("fences a late renewal when a new playback reuses the same lease ID", async () => {
  const { controller, api, failure, authorized } = heartbeatSetup();
  let finish!: (value: Lease) => void;
  api.call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  api.admit.mockResolvedValueOnce({ ...authorized, expires_at: 120, renew_after_seconds: 60 });
  await controller.start(card, { id: "replacement" }, false);
  finish({ ...authorized, expires_at: 21 });
  await vi.advanceTimersByTimeAsync(2_000);
  expect(controller.leaseId).toBe("heartbeat");
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(failure).not.toHaveBeenCalled();
});

it("coalesces foreground events with an in-flight scheduled renewal and respects manual pause", async () => {
  const { controller, api, player, failure, authorized } = heartbeatSetup();
  let finish!: (value: Lease) => void;
  api.call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  try {
    player.pause.mockClear(); player.play.mockClear();
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(api.call).toHaveBeenCalledTimes(1);
    expect(player.pause).toHaveBeenCalledOnce();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    finish({ ...authorized, expires_at: 90 });
    await vi.advanceTimersByTimeAsync(0);
    expect(player.play).not.toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
  } finally { visibility.mockRestore(); }
});

it("keeps foreground playback paused until a transient renewal succeeds", async () => {
  const { controller, api, player, authorized } = heartbeatSetup();
  await controller.start(card, { id: "source" }, false);
  api.call.mockRejectedValueOnce(new RemoteError(502, "gateway_unavailable", "Temporary failure"));
  api.call.mockResolvedValue({ ...authorized, expires_at: 90 });
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  try {
    player.play.mockClear();
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(player.snapshot.state).toBe("paused");
    expect(player.play).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(api.call).toHaveBeenCalledTimes(2);
    expect(player.play).toHaveBeenCalledOnce();
  } finally { visibility.mockRestore(); }
});

it("does not retry an outgoing lease after the API authorization scope changes", async () => {
  const { controller, api, failure } = heartbeatSetup();
  Object.assign(api, { scopeEpoch: 0 });
  api.call.mockRejectedValueOnce(new RemoteError(502, "gateway_unavailable", "Temporary failure"));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  Object.assign(api, { scopeEpoch: 1 });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(failure).toHaveBeenCalledOnce();
  expect(api.release).toHaveBeenCalledWith("/api/playback/heartbeat");
});

it("does not renew an existing lease under a replacement API scope", async () => {
  const { controller, api, failure } = heartbeatSetup();
  Object.assign(api, { scopeEpoch: 0 });
  await controller.start(card, { id: "source" }, false);
  Object.assign(api, { scopeEpoch: 1 });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(api.call).not.toHaveBeenCalled();
  expect(failure).toHaveBeenCalledOnce();
  expect(controller.leaseId).toBeUndefined();
});

it("never reschedules a late heartbeat after the decoder ended", async () => {
  const { controller, api, player, failure, emit, authorized } = heartbeatSetup();
  let finish!: (value: Lease) => void;
  api.call.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await controller.start(card, { id: "source" }, false);
  await vi.advanceTimersByTimeAsync(20_000);
  player.snapshot = { ...player.snapshot, state: "ended" };
  emit();
  finish({ ...authorized, expires_at: 200 });
  await vi.advanceTimersByTimeAsync(200_000);
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(failure).not.toHaveBeenCalled();
  expect(api.release).not.toHaveBeenCalled();
  expect(controller.leaseId).toBe("heartbeat");
});

it("does not apply a queued foreground pause after the user stopped", async () => {
  const { controller, api, player, failure } = heartbeatSetup();
  await controller.start(card, { id: "source" }, false);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  try {
    player.pause.mockClear(); player.play.mockClear();
    document.dispatchEvent(new Event("visibilitychange"));
    await controller.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(player.pause).not.toHaveBeenCalled();
    expect(player.play).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledOnce();
    expect(failure).not.toHaveBeenCalled();
  } finally { visibility.mockRestore(); }
});

it("exposes the captured final progress flush without delaying Back on decoder or release", async () => {
  const { controller, api, player, emit } = setup();
  Object.assign(api, { profile: "fixture", scopeEpoch: 0, scoped: () => "/api/profiles/fixture" });
  api.admit.mockResolvedValueOnce({ ...lease("progress"), actions: { ...lease("progress").actions!, report_progress: true } });
  await controller.start(card, { id: "source" }, false);
  player.snapshot = { ...player.snapshot, diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 } };
  emit(); await controller.flushProgress();
  let finishPut!: () => void;
  api.call.mockImplementation(async (path: string) => {
    if (path.endsWith("/progress")) await new Promise<void>(resolve => { finishPut = resolve; });
    return {};
  });
  player.stop.mockImplementationOnce(() => new Promise<void>(() => {}));
  api.release.mockImplementationOnce(() => new Promise<void>(() => {}));
  player.snapshot = { ...player.snapshot, time: { positionSeconds: 123, durationSeconds: 600 } };
  await controller.stop();
  let flushed = false;
  const settled = controller.flushProgress().then(() => { flushed = true; });
  await vi.waitFor(() => expect(finishPut).toBeDefined());
  expect(flushed).toBe(false);
  expect(controller.leaseId).toBeUndefined();
  finishPut(); await settled;
  expect(flushed).toBe(true);
  expect(api.call).toHaveBeenCalledWith("/api/profiles/fixture/progress", "PUT", expect.objectContaining({ record: expect.objectContaining({ position_millis: 123000 }) }));
});

describe("1-shot safe-baseline automatic fallback", () => {
  const enhancedCaps = {
    containers: ["hls_fmp4", "hls_ts"] as ("hls_fmp4" | "hls_ts")[],
    video: [
      { codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10" as const] },
    ],
    video_codecs: ["hevc"],
    audio_codecs: ["aac", "eac3"],
    max_width: 3840,
    max_height: 2160,
    enhanced: true,
  };

  function enhancedSetup() {
    const f = setup();
    Object.assign(f.api, { resolveCapabilities: vi.fn(async () => enhancedCaps) });
    return f;
  }

  function copiedLease(id = "copy", delivery: Partial<Delivery> = {}): Lease {
    return { ...lease(id), delivery: {
      kind: "gateway", format: "hls", mode: "remux", video_mode: "copy",
      url: "https://media.example/media/copy/token/index.m3u8", ...delivery,
    } };
  }

  it("retries once with safeBaseline when open() rejects before the first frame on an enhanced gateway attempt", async () => {
    const { controller, api, player, failure } = enhancedSetup();
    api.admit
      .mockResolvedValueOnce({ ...lease("1"), delivery: { ...lease("1").delivery!, position: 45 } })
      .mockResolvedValueOnce({ ...lease("2"), delivery: { ...lease("2").delivery!, position: 45 } });
    player.open.mockRejectedValueOnce(new Error("HEVC decode failed"));

    await controller.start(card, { id: "source-4k" }, false, 45);

    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[0][7]).toEqual({ capabilities: enhancedCaps });
    expect(api.admit.mock.calls[1][7]).toEqual({ safeBaseline: true });
    expect(api.admit.mock.calls[1][3]).toBe(45);
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    expect(controller.leaseId).toBe("2");
    expect(failure).not.toHaveBeenCalled();
  });

  it("retries once with safeBaseline when play() rejects before the first frame, and stops if the fallback also fails", async () => {
    const { controller, api, player } = enhancedSetup();
    player.play
      .mockRejectedValueOnce(new Error("HDR pipeline failed"))
      .mockRejectedValueOnce(new Error("Baseline decode failed"));

    await expect(controller.start(card, { id: "source-4k" }, false)).rejects.toThrow("Baseline decode failed");
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][7]).toEqual({ safeBaseline: true });
  });

  it("retries once with safeBaseline on an async decoder snapshot.error before the first frame", async () => {
    const { controller, api, player, emit, failure } = enhancedSetup();
    await controller.start(card, { id: "source-4k" }, false);
    expect(api.admit).toHaveBeenCalledTimes(1);

    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", message: "HEVC hardware error" } };
    emit();

    await vi.waitFor(() => expect(api.admit).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(controller.leaseId).toBe("2"));
    expect(api.admit.mock.calls[1][7]).toEqual({ safeBaseline: true });
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
    expect(failure).not.toHaveBeenCalled();

    // A second pre-first-frame error on the safe-baseline attempt fails without retrying again.
    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", message: "H.264 failed" } };
    emit();
    await Promise.resolve();
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(failure).toHaveBeenCalledWith(expect.objectContaining({ message: "H.264 failed" }), expect.any(Number));
  });

  it("does NOT retry with safeBaseline after the first video frame has been presented", async () => {
    const { controller, api, player, emit, failure } = enhancedSetup();
    await controller.start(card, { id: "source-4k" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 } };
    emit();

    player.snapshot = { ...player.snapshot, state: "error", error: { code: "connection-failed", message: "Stream dropped mid-playback" } };
    emit();
    await Promise.resolve();

    expect(api.admit).toHaveBeenCalledTimes(1);
    expect(failure).toHaveBeenCalledWith(expect.objectContaining({ message: "Stream dropped mid-playback" }), expect.any(Number));
  });

  it("does NOT retry with safeBaseline on user abort or direct playback", async () => {
    const { controller, api, player } = enhancedSetup();
    player.open.mockRejectedValueOnce(new DOMException("Playback cancelled", "AbortError"));
    await expect(controller.start(card, { id: "source-4k" }, false)).rejects.toMatchObject({ name: "AbortError" });
    expect(api.admit).toHaveBeenCalledTimes(1);

    player.open.mockRejectedValueOnce(new Error("Direct open failed"));
    await expect(controller.start(card, { id: "source-direct" }, false, 0, {}, undefined, true)).rejects.toThrow("Direct open failed");
    expect(api.admit).toHaveBeenCalledTimes(2);
  });

  it("escalates 3 steps when auto-direct fails before first frame: direct -> gateway enhanced -> safeBaseline", async () => {
    const { controller, api, player, failure } = enhancedSetup();
    const directLease = {
      ...lease("direct-1"),
      delivery: { kind: "direct" as const, url: "https://media.example/video.mkv", format: "mkv" },
    };
    const gwEnhancedLease = {
      ...lease("gw-2"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/video.m3u8",
        format: "hls",
        mode: "remux" as const,
        video_mode: "copy" as const,
        audio_mode: "copy" as const,
      },
    };
    const safeLease = {
      ...lease("safe-3"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/safe.m3u8",
        format: "hls",
        mode: "transcode" as const,
        video_mode: "encode" as const,
        audio_mode: "encode" as const,
      },
    };
    api.admit
      .mockResolvedValueOnce(directLease)
      .mockResolvedValueOnce(gwEnhancedLease)
      .mockResolvedValueOnce(safeLease);
    player.open
      .mockRejectedValueOnce(new Error("Roku direct container error"))
      .mockRejectedValueOnce(new Error("HEVC remux error"));

    await controller.start(card, { id: "source-4k" }, false, 30);

    expect(api.admit).toHaveBeenCalledTimes(3);
    expect(api.admit.mock.calls[0][7]).toEqual({ capabilities: enhancedCaps });
    expect(api.admit.mock.calls[1][7]).toEqual({ capabilities: enhancedCaps, forceGateway: true });
    expect(api.admit.mock.calls[2][7]).toEqual({ safeBaseline: true });
    expect(api.release).toHaveBeenCalledWith("/api/playback/direct-1");
    expect(api.release).toHaveBeenCalledWith("/api/playback/gw-2");
    expect(controller.leaseId).toBe("safe-3");
    expect(controller.deliveryBadge).toBe("Transcoding");
    expect(failure).not.toHaveBeenCalled();
  });

  it("formats delivery badges for Direct Play, Proxying, Transmuxing, Transmuxing · Audio, Transcoding and Gateway", () => {
    expect(formatDeliveryBadge(undefined)).toBe("");
    expect(formatDeliveryBadge({ kind: "direct", url: "https://x/a.mp4", format: "mp4" })).toBe("Direct Play");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "direct", video_mode: "copy", audio_mode: "copy" })).toBe("Proxying");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.mp4", format: "mp4", mode: "direct", video_mode: "copy", audio_mode: "copy" })).toBe("Proxying");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "remux", video_mode: "copy", audio_mode: "copy" })).toBe("Transmuxing");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "remux", video_mode: "copy", audio_mode: "encode" })).toBe("Transmuxing · Audio");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "transcode", video_mode: "copy", audio_mode: "encode" })).toBe("Transmuxing · Audio");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "transcode", video_mode: "encode", audio_mode: "encode" })).toBe("Transcoding");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "remux", video_mode: "none", audio_mode: "copy" })).toBe("Transmuxing");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "transcode", video_mode: "none", audio_mode: "encode" })).toBe("Transmuxing · Audio");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls", mode: "direct", video_mode: "none", audio_mode: "copy" })).toBe("Proxying");
    expect(formatDeliveryBadge({ kind: "gateway", url: "https://x/a.m3u8", format: "hls" })).toBe("Gateway");
  });

  it("preserves the viewer's paused intent across a manually chosen replacement source", async () => {
    const { controller, player, api } = enhancedSetup();
    api.admit.mockResolvedValueOnce(lease("first")).mockResolvedValueOnce(lease("second"));
    await controller.start(card, { id: "source-1" }, false);
    await controller.setPlaying(false);
    expect(player.snapshot.state).toBe("paused");
    player.open.mockClear();
    player.play.mockClear();

    await controller.replaceSource({ id: "source-2" });
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    expect(player.play).not.toHaveBeenCalled();
    expect(player.snapshot.state).toBe("paused");
  });

  it("publishes snapshot updates when async safe-baseline fallback retry starts and finishes", async () => {
    const { controller, player, api, publish, emit } = enhancedSetup();
    const observedRetrying: boolean[] = [];
    publish.mockImplementation(() => { observedRetrying.push(controller.isRetrying); });
    let resolveFallback!: (value: Lease) => void;
    api.admit
      .mockResolvedValueOnce(lease("enhanced-1"))
      .mockImplementationOnce(() => new Promise<Lease>(resolve => { resolveFallback = resolve; }));

    await controller.start(card, { id: "source-hevc" }, false, 15);
    observedRetrying.length = 0;

    // Post-open decoder rejection triggers async 1-shot safe-baseline fallback.
    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", message: "HEVC unsupported" } };
    emit();
    await vi.waitFor(() => expect(resolveFallback).toBeTypeOf("function"));
    expect(controller.isRetrying).toBe(true);
    expect(observedRetrying).toContain(true);

    resolveFallback(lease("baseline-2"));
    await vi.waitFor(() => expect(controller.isRetrying).toBe(false));
    expect(observedRetrying.at(-1)).toBe(false);
    expect(controller.leaseId).toBe("baseline-2");
  });

  it("inspects a normally selected replacement after an explicit Direct play choice", async () => {
    const { controller, api } = setup();
    api.admit.mockResolvedValueOnce({
      ...lease("original"),
      delivery: { kind: "direct", url: "https://media.example/original.mp4", format: "mp4" },
    });
    await controller.start(card, { id: "source-1" }, false, 0, {}, undefined, true);
    await controller.replaceSource({ id: "source-2" });

    expect(api.admit.mock.calls[0][6]).toBe(true);
    expect(api.admit.mock.calls[1]).toEqual([
      { id: "source-2" }, false, expect.any(AbortSignal), undefined, {},
      { playback_id: "original", observed_position: 0 }, false,
    ]);
  });

  it("switches from direct playback to explicit gateway delivery via replaceSource(source, true)", async () => {
    const { controller, api } = enhancedSetup();
    const directLease = {
      ...lease("direct-start"),
      delivery: { kind: "direct" as const, url: "https://media.example/video.mkv", format: "mkv" },
    };
    const remuxLease = {
      ...lease("gw-replace"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/video.m3u8",
        format: "hls",
        mode: "remux" as const,
        video_mode: "copy" as const,
        audio_mode: "copy" as const,
      },
    };
    api.admit.mockResolvedValueOnce(directLease).mockResolvedValueOnce(remuxLease);

    await controller.start(card, { id: "source-1" }, false, 0, {}, undefined, true);
    expect(controller.deliveryBadge).toBe("Direct Play");

    await controller.replaceSource({ id: "source-2" }, true);
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][6]).toBe(false);
    expect(api.admit.mock.calls[1][7]).toEqual({ capabilities: enhancedCaps, forceGateway: true });
    expect(controller.deliveryBadge).toBe("Transmuxing");
  });

  it("switches from gateway playback to explicit Direct Play via replaceSource(source, false, true) and forwards sniffed container", async () => {
    const { controller, api, player } = enhancedSetup();
    const remuxLease = {
      ...lease("gw-start"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/video.m3u8",
        format: "hls",
        mode: "remux" as const,
        video_mode: "copy" as const,
        audio_mode: "copy" as const,
      },
    };
    const directMkvLease = {
      ...lease("direct-replace"),
      delivery: {
        kind: "direct" as const,
        url: "https://cdn.example/opaque-id",
        format: "original",
        container: "mkv",
      },
    };
    api.admit.mockResolvedValueOnce(remuxLease).mockResolvedValueOnce(directMkvLease);

    await controller.start(card, { id: "source-1" }, false, 0, {}, undefined, false, false, false, false, true);
    expect(controller.deliveryBadge).toBe("Transmuxing");

    await controller.replaceSource({ id: "source-2" }, false, true);
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][6]).toBe(true);
    expect(player.open).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: "https://cdn.example/opaque-id",
        deliveryMode: "direct",
        deliveryFormat: "mkv",
      }),
    );
    expect(controller.deliveryBadge).toBe("Direct Play");
  });

  it.each([
    ["proxied", { mode: "direct" }],
    ["sound-only", { video_mode: "none" }],
    ["file", { format: "mp4", url: "https://media.example/media/copy/token/video.mp4" }],
  ] as const)("a %s delivery cannot trigger the copied HLS recovery path", async (_, delivery) => {
    const { controller, api, player } = setup();
    api.admit.mockResolvedValueOnce(copiedLease("other", delivery));
    const refused = new PlayerOperationError("unsupported-format", "Format unavailable", undefined, "container");
    player.open.mockRejectedValueOnce(refused);
    await expect(controller.start(card, { id: "original" }, false)).rejects.toThrow("Format unavailable");
    expect(api.admit).toHaveBeenCalledOnce();
  });

  it("escalates a live copied HLS refusal during playback to video encoding at position 0", async () => {
    const { controller, api, player, emit, failure } = setup();
    const liveCard = { ...card, identity: { ...card.identity, kind: "channel" } };
    api.admit
      .mockResolvedValueOnce(copiedLease("live-copy", { live: true }))
      .mockResolvedValueOnce(copiedLease("live-encode", { live: true, video_mode: "encode" }));
    await controller.start(liveCard, { id: "channel-1", live: true }, false);
    player.snapshot = {
      ...player.snapshot,
      state: "playing",
      time: { positionSeconds: 582, durationSeconds: 0 },
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 300 },
    };
    emit();
    player.snapshot = {
      ...player.snapshot,
      state: "error",
      error: { code: "unsupported-format", reason: "container", message: "The selected HLS source could not be played." },
    };
    emit();
    await vi.waitFor(() => expect(controller.leaseId).toBe("live-encode"));
    expect(api.release.mock.calls).toEqual([["/api/playback/live-copy"]]);
    expect(api.admit.mock.calls[1]).toEqual([
      { id: "channel-1", live: true }, false, expect.any(AbortSignal), 0, {}, undefined, false,
      { forceGateway: true, conversion: "video" },
    ]);
    expect(failure).not.toHaveBeenCalled();
  });

  it("escalates an opening live copied HLS refusal at position 0 even after clock movement", async () => {
    const { controller, api, player } = setup();
    const liveCard = { ...card, identity: { ...card.identity, kind: "channel" } };
    api.admit
      .mockResolvedValueOnce(copiedLease("live-copy", { live: true }))
      .mockResolvedValueOnce(copiedLease("live-encode", { live: true, video_mode: "encode" }));
    player.open.mockImplementationOnce(async () => {
      player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 12, durationSeconds: 0 } };
      throw new PlayerOperationError("unsupported-format", "The selected HLS source could not be played.", undefined, "container");
    });
    await controller.start(liveCard, { id: "channel-1", live: true }, false);
    expect(controller.leaseId).toBe("live-encode");
    expect(api.admit.mock.calls[1][3]).toBe(0);
    expect(api.admit.mock.calls[1][7]).toEqual({ forceGateway: true, conversion: "video" });
  });

  it.each([true, false])("keeps the outgoing episode parked while a pre-frame refusal converts the incoming episode (success=%s)", async success => {
    vi.useFakeTimers();
    const { controller, player, api, emit, failure } = setup();
    api.admit.mockResolvedValueOnce(lease("parked"))
      .mockResolvedValueOnce(copiedLease("incoming", { timeline_offset_seconds: 47 }))
      .mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode", timeline_offset_seconds: 47 }));
    await controller.start(card, { id: "outgoing" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 105, durationSeconds: 600 },
      diagnostics: { engine: "native-html", transport: "hls", presentedFrames: 45 } };
    emit();
    const next = { ...card, identity: { ...card.identity, id: "episode-2" } };
    const switching = controller.startEpisode(next, { id: "incoming-source" }, {
      resume: false, position: 47, direct: false, forceGateway: false, signal: new AbortController().signal,
    });
    const outcome = switching.then(() => "completed", () => "rolled back");
    await vi.advanceTimersByTimeAsync(80);
    expect(controller.leaseId).toBe("incoming");
    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", reason: "container", message: "HLS refused" } };
    emit();
    await vi.advanceTimersByTimeAsync(80);
    expect(controller.leaseId).toBe("encoded");
    expect(api.release.mock.calls).toEqual([["/api/playback/incoming"]]);
    expect(api.admit.mock.calls[2]).toEqual([
      { id: "incoming-source" }, false, expect.any(AbortSignal), 47, {}, undefined, false, { forceGateway: true, conversion: "video" },
    ]);
    if (success) player.snapshot = { ...player.snapshot, state: "playing", error: null,
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 1 } };
    emit();
    await vi.advanceTimersByTimeAsync(80);
    expect(await outcome).toBe(success ? "completed" : "rolled back");
    expect(controller.leaseId).toBe(success ? "encoded" : "parked");
    expect(api.release.mock.calls[1]).toEqual([success ? "/api/playback/parked" : "/api/playback/encoded"]);
    expect(api.admit).toHaveBeenCalledTimes(3);
    expect(failure).not.toHaveBeenCalled();
  });

  it("a classified refusal survives a later generic decoder error on the same open", async () => {
    const { controller, player, api, emit } = setup();
    api.admit.mockResolvedValueOnce(copiedLease()).mockResolvedValueOnce(copiedLease("converted", { video_mode: "encode" }));
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    player.open.mockImplementationOnce(async () => {
      player.snapshot = { ...player.snapshot, state: "error", error: {
        code: "unsupported-format", reason: "container", message: "HLS refused",
      } };
      emit();
      player.snapshot = { ...player.snapshot, error: { code: "connection-failed", message: "HTML media error" } };
      emit();
      throw new Error("Generic decoder error");
    });
    await controller.start(card, { id: "original" }, false);
    expect(fetch).not.toHaveBeenCalled();
    expect(api.admit.mock.calls[1][7]).toEqual({ forceGateway: true, conversion: "video" });
    expect(controller.leaseId).toBe("converted");
  });

  it("keeps native decoder details private when the playlist is available", async () => {
    const { controller, api, player } = setup();
    api.admit.mockResolvedValueOnce(copiedLease());
    player.open.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "Decoder https://media.example/private", { code: 4 }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    await expect(controller.start(card, { id: "original" }, false)).rejects.toThrow("This video could not play. Try again or choose another source.");
    expect(api.admit).toHaveBeenCalledOnce();
  });

  it("times out a stalled status check without requesting conversion", async () => {
    vi.useFakeTimers();
    const { controller, api, player } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease());
    player.open.mockRejectedValueOnce(new PlayerOperationError("connection-failed", "HTML media error", { code: 2 }));
    const fetch = vi.fn((_request: Request, _init: RequestInit) => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetch);
    const failed = expect(controller.start(card, { id: "original" }, false)).rejects.toThrow("The stream connection failed.");
    await vi.advanceTimersByTimeAsync(2000);
    await failed;
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
  });

  it("a native MEDIA_ERR_ABORTED does not probe a playlist or start another attempt", async () => {
    const { controller, api, player } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease());
    player.open.mockRejectedValueOnce(new PlayerOperationError("prepare-failed", "Cancelled", { code: 1 }));
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(controller.start(card, { id: "original" }, false)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).not.toHaveBeenCalled();
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(api.admit).toHaveBeenCalledOnce();
  });

  it("retires a current native cancellation after open without renewing or converting the failed session", async () => {
    vi.useFakeTimers();
    const { controller, api, player, emit, failure } = enhancedSetup();
    api.admit.mockResolvedValueOnce({ ...copiedLease(), renew_after_seconds: 1 });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await controller.start(card, { id: "original" }, false);
    player.snapshot = { ...player.snapshot, state: "error",
      error: { code: "connection-failed", message: "Decoder https://media.example/private", cause: { code: 1 } } };
    emit();
    emit();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(api.call).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(controller.leaseId).toBeUndefined();
    expect(failure).toHaveBeenCalledOnce();
    expect(failure.mock.calls[0][0].message).toBe("Playback was interrupted. Retry playback or choose another source.");
  });

  it.each([
    [403, "Media authorization was refused."],
    [404, "This stream is unavailable."],
    [410, "Playback authorization expired."],
    [502, "The stream connection failed."],
  ] as const)("a hidden HTTP %i fails without conversion or exposing the media capability", async (status, message) => {
    const { controller, api, player } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease());
    player.open.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "Decoder https://media.example/private", { code: 4 }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status })));
    await expect(controller.start(card, { id: "original" }, false)).rejects.toThrow(message);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(api.admit).toHaveBeenCalledOnce();
  });

  it.each([406, 410])("a delayed HTTP %i cannot affect a lease readmitted by the heartbeat", async status => {
    vi.useFakeTimers();
    const { controller, api, player, emit, failure } = setup();
    const source = { id: "original" };
    api.admit.mockResolvedValueOnce({ ...copiedLease(), renew_after_seconds: 1 })
      .mockResolvedValueOnce(copiedLease("renewed", { url: "https://media.example/media/renewed/token/index.m3u8" }));
    api.call.mockRejectedValueOnce(new RemoteError(404, "playback_not_found", "Playback expired."));
    api.sources.mockResolvedValueOnce([source]);
    let reply!: (response: Response) => void;
    const fetch = vi.fn((_request: Request, _init: RequestInit) => new Promise<Response>(resolve => { reply = resolve; }));
    vi.stubGlobal("fetch", fetch);
    await controller.start(card, source, false);
    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", message: "HTML media error" } };
    emit();
    expect(fetch).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(controller.leaseId).toBe("renewed");
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    reply(new Response(null, { status }));
    await vi.advanceTimersByTimeAsync(1);
    expect(controller.leaseId).toBe("renewed");
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(failure).not.toHaveBeenCalled();
  });

  it.each(["stop", "source change", "profile change"])("discards a late refusal after %s", async action => {
    const { controller, api, player, failure } = enhancedSetup();
    const session = Object.assign(api, { scopeEpoch: 1 });
    api.admit.mockResolvedValueOnce(copiedLease()).mockResolvedValueOnce(lease("other"));
    player.open.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "HTML media error", { code: 4 }));
    let reply!: (response: Response) => void;
    const fetch = vi.fn((_request: Request, _init: RequestInit) => new Promise<Response>(resolve => { reply = resolve; }));
    vi.stubGlobal("fetch", fetch);
    const opening = controller.start(card, { id: "original" }, false);
    const cancelled = expect(opening).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    if (action === "stop") await controller.stop();
    else if (action === "source change") await controller.start(card, { id: "next" }, false);
    else session.scopeEpoch++;
    reply(new Response(null, { status: 406 }));
    await cancelled;
    if (action !== "profile change") expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(api.admit).toHaveBeenCalledTimes(action === "source change" ? 2 : 1);
    expect(controller.leaseId).toBe(action === "source change" ? "other" : undefined);
    expect(failure).not.toHaveBeenCalled();
  });

  it.each([false, true])("an already encoded admission never restarts the delivery ladder or exposes decoder details (direct=%s)", async direct => {
    const { controller, player, api, emit, publish, failure } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease("auto-encoded", { video_mode: "encode", mode: "transcode" }));
    const refused = new PlayerOperationError("unsupported-format", "Decoder https://media.example/private", { code: 4 });
    player.open.mockImplementationOnce(async () => {
      player.snapshot = { ...player.snapshot, state: "error", error: refused.toFailure() };
      emit();
      throw refused;
    });
    const start = startSourceCandidate({
      player: controller, source: { id: "selected" }, action: { card, label: "Play", resume: true, source_selection: "ask" },
      direct, manual: true, replacing: false, position: () => 90, current: () => true, notify: vi.fn(),
    });
    await expect(start).rejects.toThrow("This video could not play. Try again or choose another source.");
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release.mock.calls).toEqual([["/api/playback/auto-encoded"]]);
    expect(failure).not.toHaveBeenCalled();
    expect(JSON.stringify(publish.mock.calls)).not.toContain("media.example/private");
  });

  it("releases the new encode before reporting a sanitized handoff failure", async () => {
    vi.useFakeTimers();
    const { controller, api, player } = setup();
    api.admit.mockResolvedValueOnce(copiedLease()).mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode" }));
    let release!: () => void;
    api.release.mockResolvedValueOnce(undefined)
      .mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
    player.open.mockImplementationOnce(async () => {
      player.stop.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Decoder https://media.example/private"));
      throw new PlayerOperationError("unsupported-format", "HLS refused", undefined, "container");
    });
    const settled = vi.fn();
    const opening = controller.start(card, { id: "original" }, false).catch(error => settled(error.message));
    await vi.advanceTimersByTimeAsync(1_200);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"], ["/api/playback/encoded"]]);
    expect(settled).not.toHaveBeenCalled();
    release();
    await opening;
    expect(settled).toHaveBeenCalledExactlyOnceWith("The gateway could not convert this source into a compatible stream. Try again or choose another source.");
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(controller.leaseId).toBeUndefined();
  });

  it("can still check the retained lease after Back cancels a replacement", async () => {
    const { controller, api, player, emit, failure } = setup();
    let finish!: (lease: Lease) => void;
    api.admit.mockResolvedValueOnce(copiedLease())
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode" }));
    const fetch = vi.fn(async () => new Response(null, { status: 406 }));
    vi.stubGlobal("fetch", fetch);
    await controller.start(card, { id: "original" }, false);
    const incoming = controller.replaceSource({ id: "replacement" });
    expect(controller.cancelPendingStart()).toBe(true);
    finish(lease("cancelled"));
    await expect(incoming).rejects.toMatchObject({ name: "AbortError" });
    expect(controller.leaseId).toBe("copy");
    player.snapshot = { ...player.snapshot, state: "error", error: { code: "unsupported-format", message: "HTML media error" } };
    emit();
    expect(fetch).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(controller.leaseId).toBe("encoded"));
    expect(api.admit.mock.calls[2][0]).toEqual({ id: "original" });
    expect(api.release.mock.calls).toEqual([["/api/playback/cancelled"], ["/api/playback/copy"]]);
    expect(failure).not.toHaveBeenCalled();
  });

  it("waits for in-flight release and conversion across the automatic startup deadline", async () => {
    vi.useFakeTimers();
    const { controller, api, player, emit } = setup();
    api.admit.mockResolvedValueOnce(copiedLease()).mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode" }));
    let release!: () => void;
    api.release.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
    const settled = vi.fn();
    const candidate = startSourceCandidate({
      player: controller, action: { card, label: "Play", resume: false, source_selection: "best" },
      source: { id: "selected" }, direct: false, manual: false, replacing: false,
      position: () => 0, current: () => true, notify: vi.fn(),
    }).then(() => settled("playing"), () => settled("failed"));
    await vi.advanceTimersByTimeAsync(19_900);
    player.snapshot = { ...player.snapshot, state: "error", error: {
      code: "unsupported-format", reason: "container", message: "HLS refused",
    } };
    emit();
    await vi.advanceTimersByTimeAsync(1_200);
    expect(settled).not.toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(200);
    expect(controller.leaseId).toBe("encoded");
    expect(settled).not.toHaveBeenCalled();
    player.snapshot = { ...player.snapshot, state: "playing", error: null,
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 1 } };
    emit();
    await vi.advanceTimersByTimeAsync(50);
    await candidate;
    expect(settled).toHaveBeenCalledExactlyOnceWith("playing");
  });

  it("reports a failed conversion open once after a late refusal releases both leases in scope zero", async () => {
    vi.useFakeTimers();
    const { controller, api, player, emit, failure } = setup();
    Object.assign(api, { scopeEpoch: 0 });
    api.admit.mockResolvedValueOnce(copiedLease())
      .mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode", timeline_offset_seconds: 81 }));
    await controller.start(card, { id: "source" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 81, durationSeconds: 600 },
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 3 } };
    emit();
    player.open.mockRejectedValueOnce(new Error("Decoder https://media.example/private"));
    player.snapshot = { ...player.snapshot, state: "error", error: {
      code: "unsupported-format", reason: "container", message: "HLS refused",
    } };
    emit();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"], ["/api/playback/encoded"]]);
    expect(controller.isRetrying).toBe(false);
    expect(failure).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: "compatible_delivery_required" }), 81);
  });

  it("waits for a slow encoded lease release even if decoder Stop fails and keeps the URL private", async () => {
    vi.useFakeTimers();
    const { controller, player, api, emit, failure, publish } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease("auto-encoded", { video_mode: "encode", mode: "transcode" }));
    let release!: () => void;
    api.release.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
    await controller.start(card, { id: "source" }, false);
    player.stop.mockRejectedValueOnce(new Error("Decoder stop failed"));
    player.snapshot = { ...player.snapshot, state: "error", error: {
      code: "unsupported-format", message: "Decoder https://media.example/private", cause: { code: 4 },
    } };
    emit();
    await vi.advanceTimersByTimeAsync(1200);
    expect(controller.isRetrying).toBe(true);
    expect(failure).not.toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(failure).toHaveBeenCalledOnce();
    expect(controller.isRetrying).toBe(false);
    expect(failure.mock.calls[0][0].message).toBe("This video could not play. Try again or choose another source.");
    expect(JSON.stringify(publish.mock.calls)).not.toContain("media.example/private");
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release.mock.calls).toEqual([["/api/playback/auto-encoded"]]);
  });

  it.each([false, true])("stops after one failed conversion even when a direct request returned a gateway lease (direct=%s)", async direct => {
    const { controller, player, api, emit } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease("copy", { timeline_offset_seconds: 90 }))
      .mockResolvedValueOnce(copiedLease("encoded", { video_mode: "encode" }));
    const denied = new PlayerOperationError("unsupported-format", "internal https://media.example/private", undefined, "container");
    const failOpen = async () => {
      player.snapshot = { ...player.snapshot, state: "error", error: denied.toFailure() };
      emit();
      throw denied;
    };
    player.open.mockImplementationOnce(failOpen).mockImplementationOnce(failOpen);
    const start = startSourceCandidate({
      player: controller, source: { id: "selected" }, action: { card, label: "Play", resume: true, source_selection: "ask" },
      direct, manual: true, replacing: false, position: () => 90, current: () => true, notify: vi.fn(),
    });
    await expect(start).rejects.toThrow("The gateway could not convert this source into a compatible stream. Try again or choose another source.");
    expect(api.admit.mock.calls.map(call => call[7])).toEqual([
      direct ? undefined : { capabilities: enhancedCaps },
      { capabilities: enhancedCaps, forceGateway: true, conversion: "video" },
    ]);
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"], ["/api/playback/encoded"]]);
    expect(controller.leaseId).toBeUndefined();
  });

  it("verifies an opaque HTML failure once against the live media playlist and resumes the selected tracks paused", async () => {
    const { controller, player, api, emit, failure } = enhancedSetup();
    api.admit.mockResolvedValueOnce(copiedLease("copy", {
      url: "https://media.example/media/copy/token/master.m3u8",
      audio_tracks: [{ input_index: 3, selected: true }],
      subtitle_tracks: [{ input_index: 5, selected: true }],
    })).mockResolvedValueOnce(copiedLease("converted", { video_mode: "encode" }));
    let confirm!: (response: Response) => void;
    const fetch = vi.fn((_request: Request) => new Promise<Response>(resolve => { confirm = resolve; }));
    vi.stubGlobal("fetch", fetch);
    const source = { id: "episode-source" };
    await controller.start(card, source, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 97.75, durationSeconds: 1200 },
      diagnostics: { engine: "native-html", transport: "hls", presentedFrames: 45 } };
    emit();
    await controller.setPlaying(false);
    expect(fetch).not.toHaveBeenCalled();
    player.snapshot = { ...player.snapshot, state: "error",
      error: { code: "connection-failed", message: "HTML media error 2", cause: { code: 2 } } };
    emit();
    emit();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toMatchObject({
      method: "HEAD", url: "https://media.example/media/copy/token/index.m3u8",
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    });
    expect(api.release).not.toHaveBeenCalled();
    confirm(new Response(null, { status: 406 }));
    await vi.waitFor(() => expect(controller.leaseId).toBe("converted"));
    expect(api.admit.mock.calls[1]).toEqual([
      source, false, expect.any(AbortSignal), 97.75, { audio_track: 3, subtitle_track: 5, subtitles_off: false },
      undefined, false, { capabilities: enhancedCaps, forceGateway: true, conversion: "video" },
    ]);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    expect(api.release.mock.calls).toEqual([["/api/playback/copy"]]);
    expect(failure).not.toHaveBeenCalled();
  });

  it("escalates mid-playback HTTP 406 compatible_delivery_required to conversion=video at current position and preserves it across seeks", async () => {
    const { controller, player, api, emit, failure } = enhancedSetup();
    const copyLease = {
      ...lease("copy-1"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/copy/index.m3u8",
        format: "hls",
        mode: "remux" as const,
        video_mode: "copy" as const,
        audio_mode: "copy" as const,
      },
    };
    const transcodeLease = {
      ...lease("transcode-2"),
      delivery: {
        kind: "gateway" as const,
        url: "https://media.example/encode/index.m3u8",
        format: "hls",
        mode: "transcode" as const,
        video_mode: "encode" as const,
        audio_mode: "copy" as const,
      },
    };
    const seekLease = { ...transcodeLease, id: "transcode-3" };
    api.admit
      .mockResolvedValueOnce(copyLease)
      .mockResolvedValueOnce(transcodeLease)
      .mockResolvedValueOnce(seekLease);

    await controller.start(card, { id: "source-gop" }, false, 0);
    // Simulate 23 minutes of active playback (firstVideo + started both true).
    player.snapshot = {
      ...player.snapshot,
      state: "playing",
      time: { positionSeconds: 1393.2, durationSeconds: 2468, bufferedEndSeconds: 1410 },
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 1200 },
    };
    emit();
    expect(controller.hasPresentedFrame).toBe(true);
    expect(controller.deliveryBadge).toBe("Transmuxing");

    // Gateway returns HTTP 406 (copied HLS GOP exceeded initial target duration).
    player.snapshot = {
      ...player.snapshot,
      state: "error",
      error: { code: "unsupported-format", message: "The selected HLS source could not be played.", reason: "container" },
    };
    emit();

    await vi.waitFor(() => expect(controller.leaseId).toBe("transcode-2"));
    await vi.waitFor(() => expect(controller.isRetrying).toBe(false));
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][3]).toBeCloseTo(1393.2, 1);
    expect(api.admit.mock.calls[1][7]).toEqual({ capabilities: enhancedCaps, forceGateway: true, conversion: "video" });
    expect(api.release).toHaveBeenCalledWith("/api/playback/copy-1");
    expect(controller.deliveryBadge).toBe("Transcoding");
    expect(failure).not.toHaveBeenCalled();

    // Seeking after escalation keeps conversion=video so it does not hit the same long GOP again.
    await controller.seek(1500);
    expect(api.admit).toHaveBeenCalledTimes(3);
    expect(api.admit.mock.calls[2][7]).toEqual({ capabilities: enhancedCaps, forceGateway: true, conversion: "video" });

    player.snapshot = {
      ...player.snapshot,
      state: "playing",
      time: { positionSeconds: 1505, durationSeconds: 2468, bufferedEndSeconds: 1520 },
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 30 },
    };
    emit();

    // A second 406 on the already-transcoded stream fails terminally rather than looping.
    player.snapshot = {
      ...player.snapshot,
      state: "error",
      error: { code: "unsupported-format", message: "The selected HLS source could not be played.", reason: "container" },
    };
    emit();
    await Promise.resolve();
    expect(api.admit).toHaveBeenCalledTimes(3);
    expect(failure).toHaveBeenCalledOnce();
  });

  it("performs instant local seek on direct play and gateway range-proxied MP4 without tearing down the server lease", async () => {
    const directLease = {
      ...lease("direct-mp4"),
      delivery: { kind: "direct" as const, url: "https://media.example/movie.mp4", format: "mp4", duration: 600 },
    };
    const proxyMp4Lease = {
      ...lease("proxy-mp4"),
      delivery: { kind: "gateway" as const, mode: "direct" as const, url: "https://gateway.example/media/1/stream.mp4", format: "mp4", duration: 600 },
    };
    for (const activeLease of [directLease, proxyMp4Lease]) {
      const { controller, api, player, emit } = setup();
      api.admit.mockResolvedValueOnce(activeLease);
      await controller.start(card, { id: "source-mp4" }, false);
      player.snapshot = {
        ...player.snapshot,
        state: "playing",
        time: { positionSeconds: 10, durationSeconds: 600 },
        diagnostics: { engine: "native-html", transport: "file", presentedFrames: 30 },
      };
      emit();
      api.admit.mockClear();
      api.release.mockClear();

      await controller.seek(240, false);
      expect(player.seek).toHaveBeenCalledWith(240);
      expect(api.admit).not.toHaveBeenCalled();
      expect(api.release).not.toHaveBeenCalled();
      expect(controller.leaseId).toBe(activeLease.id);
      await controller.dispose();
    }
  });

  it("performs instant local seek inside buffered HLS window and falls back to server re-admission outside it", async () => {
    const hlsLease = {
      ...lease("hls-buf"),
      delivery: {
        kind: "gateway" as const,
        mode: "remux" as const,
        video_mode: "copy" as const,
        url: "https://gateway.example/media/hls/index.m3u8",
        format: "hls",
        timeline_offset_seconds: 600,
        duration: 1800,
      },
    };
    const { controller, api, player, emit } = setup();
    api.admit.mockResolvedValueOnce(hlsLease);
    await controller.start(card, { id: "source-hls" }, false);
    player.snapshot = {
      ...player.snapshot,
      state: "playing",
      time: {
        positionSeconds: 615,
        durationSeconds: 1800,
        bufferedRanges: [{ start: 600, end: 660 }],
        bufferedEndSeconds: 660,
      },
      diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 30 },
    };
    emit();
    api.admit.mockClear();
    api.release.mockClear();

    // Inside buffered window [600.25, 659]: instant local seek!
    await controller.seek(640, false);
    expect(player.seek).toHaveBeenCalledWith(640);
    expect(api.admit).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();

    // Outside buffered window: server re-admission seek.
    api.admit.mockResolvedValueOnce({ ...hlsLease, id: "hls-seek-2" });
    await controller.seek(1200, false);
    expect(api.release).toHaveBeenCalledWith("/api/playback/hls-buf");
    expect(api.admit).toHaveBeenCalledOnce();
    await controller.dispose();
  });

  it("reveals video within 200ms fallback when readyState >= 2 and videoWidth > 0, or immediately on timeupdate/canplay", async () => {
    vi.useFakeTimers();
    try {
      const { controller, video, player } = setup();
      await controller.start(card, { id: "source" }, false);
      Object.defineProperty(video, "readyState", { configurable: true, value: 2 });
      Object.defineProperty(video, "videoWidth", { configurable: true, value: 1920 });
      Object.defineProperty(video, "videoHeight", { configurable: true, value: 1080 });
      Object.defineProperty(video, "paused", { configurable: true, value: false });
      Object.defineProperty(video, "ended", { configurable: true, value: false });
      player.snapshot = { ...player.snapshot, state: "buffering" };
      video.dispatchEvent(new Event("playing"));
      expect(video.style.visibility).toBe("hidden");
      await vi.advanceTimersByTimeAsync(200);
      expect(video.style.visibility).toBe("visible");
      await controller.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("fails over mid-playback Direct Play decoder error to Gateway at current position", async () => {
    const directLease = {
      ...lease("direct-mid"),
      delivery: { kind: "direct" as const, url: "https://media.example/video.mp4", format: "mp4", duration: 600 },
    };
    const gatewayLease = {
      ...lease("gw-recovery"),
      delivery: { kind: "gateway" as const, mode: "remux" as const, video_mode: "copy" as const, url: "https://gateway.example/media/gw/index.m3u8", format: "hls", duration: 600 },
    };
    const { controller, api, player, emit, failure } = setup();
    api.admit.mockResolvedValueOnce(directLease).mockResolvedValueOnce(gatewayLease);
    await controller.start(card, { id: "source" }, false);
    player.snapshot = {
      ...player.snapshot,
      state: "playing",
      time: { positionSeconds: 185, durationSeconds: 600 },
      diagnostics: { engine: "native-html", transport: "file", presentedFrames: 120 },
    };
    emit();

    // Mid-playback network/media failure on direct play seamlessly fails over to Gateway.
    player.snapshot = {
      ...player.snapshot,
      state: "error",
      error: { code: "connection-failed", message: "Upstream dropped connection" },
    };
    emit();

    await vi.waitFor(() => expect(controller.leaseId).toBe("gw-recovery"));
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][3]).toBeCloseTo(185, 1);
    expect(api.admit.mock.calls[1][7]).toMatchObject({ forceGateway: true });
    expect(failure).not.toHaveBeenCalled();
    await controller.dispose();
  });

  it("escalates stalled Web/Vizio copied-HLS playback to conversion=video after 4500ms frame stall", async () => {
    vi.useFakeTimers();
    try {
      const copyLease = {
        ...lease("copy-stall"),
        delivery: {
          kind: "gateway" as const,
          mode: "remux" as const,
          video_mode: "copy" as const,
          audio_mode: "copy" as const,
          url: "https://gateway.example/media/copy/index.m3u8",
          format: "hls",
          duration: 1200,
        },
      };
      const transcodeLease = {
        ...lease("transcode-stall"),
        delivery: {
          kind: "gateway" as const,
          mode: "transcode" as const,
          video_mode: "encode" as const,
          audio_mode: "copy" as const,
          url: "https://gateway.example/media/transcode/index.m3u8",
          format: "hls",
          duration: 1200,
        },
      };
      const { controller, api, player, emit, failure } = setup();
      api.admit.mockResolvedValueOnce(copyLease).mockResolvedValueOnce(transcodeLease);
      await controller.start(card, { id: "source" }, false);
      player.snapshot = {
        ...player.snapshot,
        state: "playing",
        time: { positionSeconds: 320, durationSeconds: 1200 },
        diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 300, videoFrameProgress: "stalled" },
      };
      emit();

      await vi.advanceTimersByTimeAsync(4499);
      expect(api.admit).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await vi.runAllTicks();
      await Promise.resolve();
      await Promise.resolve();
      expect(api.admit).toHaveBeenCalledTimes(2);
      expect(api.admit.mock.calls[1][3]).toBeCloseTo(320, 1);
      expect(api.admit.mock.calls[1][7]).toEqual({ safeBaseline: true, conversion: "video" });
      expect(failure).not.toHaveBeenCalled();
      await controller.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("copied-HLS watchdog visibility", () => {
  const copyLease = (id: string) => ({
    ...lease(id),
    delivery: {
      kind: "gateway" as const,
      mode: "remux" as const,
      video_mode: "copy" as const,
      audio_mode: "copy" as const,
      url: "https://gateway.example/media/copy/index.m3u8",
      format: "hls",
      duration: 1200,
    },
  });
  const transcodeLease = (id: string) => ({
    ...lease(id),
    delivery: {
      kind: "gateway" as const,
      mode: "transcode" as const,
      video_mode: "encode" as const,
      audio_mode: "copy" as const,
      url: "https://gateway.example/media/transcode/index.m3u8",
      format: "hls",
      duration: 1200,
    },
  });

  it("clears the frame stall timer while hidden and re-arms on visibilitychange", async () => {
    vi.useFakeTimers();
    try {
      const { controller, api, player, emit, failure } = setup();
      api.admit.mockResolvedValueOnce(copyLease("copy-hidden")).mockResolvedValueOnce(transcodeLease("transcode-visible"));
      await controller.start(card, { id: "source" }, false);
      player.snapshot = {
        ...player.snapshot,
        state: "playing",
        time: { positionSeconds: 320, durationSeconds: 1200 },
        diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 300, videoFrameProgress: "stalled" },
      };
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      emit();
      await vi.advanceTimersByTimeAsync(5000);
      expect(api.admit).toHaveBeenCalledTimes(1);
      expect(failure).not.toHaveBeenCalled();

      hidden.mockReturnValue(false);
      vi.spyOn(controller as unknown as { renew: () => Promise<boolean> }, "renew").mockResolvedValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(4500);
      await vi.runAllTicks();
      expect(api.admit).toHaveBeenCalledTimes(2);
      expect(failure).not.toHaveBeenCalled();
      await controller.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not arm a watchdog for a background tab even if the snapshot is already stalled", async () => {
    vi.useFakeTimers();
    try {
      const { controller, api, player, failure } = setup();
      api.admit.mockResolvedValueOnce(copyLease("copy-bg"));
      await controller.start(card, { id: "source" }, false);
      player.snapshot = {
        ...player.snapshot,
        state: "playing",
        time: { positionSeconds: 200, durationSeconds: 1200 },
        diagnostics: { engine: "hls.js", transport: "hls", presentedFrames: 120, videoFrameProgress: "stalled" },
      };
      vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      (controller as unknown as { updateStallWatchdogs(snapshot: typeof player.snapshot): void })
        .updateStallWatchdogs(player.snapshot);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(api.admit).toHaveBeenCalledTimes(1);
      expect(failure).not.toHaveBeenCalled();
      await controller.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("viewer play intent across replacements", () => {
  it("preserves a pending pause across a manually chosen source replacement", async () => {
    const { controller, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("first")).mockResolvedValueOnce(lease("second"));
    await controller.start(card, { id: "source-1" }, false);
    let finishPause!: () => void;
    player.pause.mockImplementationOnce(() => new Promise<void>(resolve => {
      finishPause = () => { player.snapshot = { ...player.snapshot, state: "paused" }; resolve(); };
    }));
    const pausing = controller.setPlaying(false);
    expect(player.snapshot.state).toBe("playing");
    player.open.mockClear();
    player.play.mockClear();

    await controller.replaceSource({ id: "source-2" });
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    expect(player.play).not.toHaveBeenCalled();
    expect(player.snapshot.state).toBe("paused");
    finishPause();
    await pausing;
  });

  it("applies a pause requested while the replacement is opening", async () => {
    const { controller, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("first")).mockResolvedValueOnce(lease("second"));
    await controller.start(card, { id: "source-1" }, false);
    let finishOpen!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finishOpen = resolve; }));
    player.play.mockClear();
    const replacing = controller.replaceSource({ id: "source-2" });
    await vi.waitFor(() => expect(finishOpen).toBeTypeOf("function"));
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    await controller.setPlaying(false);
    finishOpen();
    await replacing;
    expect(player.snapshot.state).toBe("paused");
    expect(player.play).not.toHaveBeenCalled();
  });

  it("applies play requested while a paused replacement is opening", async () => {
    const { controller, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("first")).mockResolvedValueOnce(lease("second"));
    await controller.start(card, { id: "source-1" }, false);
    await controller.setPlaying(false);
    let finishOpen!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finishOpen = resolve; }));
    player.play.mockClear();
    const replacing = controller.replaceSource({ id: "source-2" });
    await vi.waitFor(() => expect(finishOpen).toBeTypeOf("function"));
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    await controller.setPlaying(true);
    finishOpen();
    await replacing;
    expect(player.snapshot.state).toBe("playing");
    expect(player.play).toHaveBeenCalled();
  });

  it("managed seek preserves a pending pause across re-admission", async () => {
    const { controller, player, api } = setup();
    const hlsLease = {
      ...lease("hls"),
      delivery: {
        ...lease("hls").delivery!,
        mode: "remux" as const, video_mode: "copy" as const, audio_mode: "copy" as const, duration: 1800,
      },
    };
    api.admit.mockResolvedValueOnce(hlsLease).mockResolvedValueOnce({ ...hlsLease, id: "hls-seek" });
    await controller.start(card, { id: "source-hls" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 30, durationSeconds: 1800 } };
    let finishPause!: () => void;
    player.pause.mockImplementationOnce(() => new Promise<void>(resolve => {
      finishPause = () => { player.snapshot = { ...player.snapshot, state: "paused" }; resolve(); };
    }));
    const pausing = controller.setPlaying(false);
    let finishOpen!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finishOpen = resolve; }));
    player.play.mockClear();
    const seeking = controller.seek(1200);
    await vi.waitFor(() => expect(finishOpen).toBeTypeOf("function"));
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    finishOpen();
    await seeking;
    expect(player.snapshot.state).toBe("paused");
    expect(player.play).not.toHaveBeenCalled();
    finishPause();
    await pausing;
  });

  it("applies a pause requested while a managed seek is opening", async () => {
    const { controller, player, api } = setup();
    const hlsLease = {
      ...lease("hls"),
      delivery: {
        ...lease("hls").delivery!,
        mode: "remux" as const, video_mode: "copy" as const, audio_mode: "copy" as const, duration: 1800,
      },
    };
    api.admit.mockResolvedValueOnce(hlsLease).mockResolvedValueOnce({ ...hlsLease, id: "hls-seek" });
    await controller.start(card, { id: "source-hls" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 30, durationSeconds: 1800 } };
    let finishOpen!: () => void;
    player.open.mockImplementationOnce(() => new Promise<void>(resolve => { finishOpen = resolve; }));
    player.play.mockClear();
    const seeking = controller.seek(1200, false);
    await vi.waitFor(() => expect(finishOpen).toBeTypeOf("function"));
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    await controller.setPlaying(false);
    finishOpen();
    await seeking;
    expect(player.snapshot.state).toBe("paused");
    expect(player.play).not.toHaveBeenCalled();
  });

  it("an automatic fallback retry keeps a pause requested while its decoder opens", async () => {
    const { controller, player, api } = setup();
    const directLease = {
      ...lease("direct-1"),
      delivery: { kind: "direct" as const, url: "https://media.example/video.mkv", format: "original" },
    };
    api.admit.mockResolvedValueOnce(directLease).mockResolvedValueOnce(lease("gateway-2"));
    let finishRetryOpen!: () => void;
    player.open
      .mockRejectedValueOnce(new Error("direct container refused"))
      .mockImplementationOnce(() => new Promise<void>(resolve => { finishRetryOpen = resolve; }));
    const starting = controller.start(card, { id: "source" }, false);
    await vi.waitFor(() => expect(finishRetryOpen).toBeTypeOf("function"));
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    await controller.setPlaying(false);
    finishRetryOpen();
    await starting;
    expect(player.snapshot.state).toBe("paused");
    expect(player.play).not.toHaveBeenCalled();
  });
});

describe("viewer play intent belongs to its stream", () => {
  const nextCard: Card = { ...card, identity: { ...card.identity, id: "next-episode" } };
  const nextSource: Source = { id: "next-source" };

  async function holdNextAdmission(paused = false) {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    if (paused) await controller.setPlaying(false);
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const admitting = controller.start(nextCard, nextSource, false).catch(error => error);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    return { controller, player, api, finish, admitting };
  }

  it("paused, next, back keeps the outgoing episode paused", async () => {
    const { controller, player } = await holdNextAdmission(true);
    player.play.mockClear();
    expect(controller.cancelPendingStart()).toBe(true);
    await controller.resumeFromCancelledTransition();
    expect(player.play).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("1");
    expect(player.snapshot.state).toBe("paused");
  });

  it("paused, next, admission fails keeps the outgoing episode paused", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    await controller.setPlaying(false);
    player.play.mockClear();
    api.admit.mockRejectedValueOnce(new Error("Source unavailable"));
    await expect(controller.start(nextCard, nextSource, false)).rejects.toThrow("Source unavailable");
    await controller.resumeFromCancelledTransition();
    expect(player.play).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("1");
    expect(player.snapshot.state).toBe("paused");
  });

  it("playing, next, back plays the outgoing episode again", async () => {
    const { controller, player, finish, admitting } = await holdNextAdmission();
    player.play.mockClear();
    expect(controller.cancelPendingStart()).toBe(true);
    await controller.resumeFromCancelledTransition();
    expect(player.play).toHaveBeenCalledOnce();
    finish(lease("late"));
    expect(await admitting).toMatchObject({ name: "AbortError" });
    expect(controller.leaseId).toBe("1");
    expect(player.snapshot.state).toBe("playing");
  });

  it("paused, next, completion starts playing", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    await controller.setPlaying(false);
    api.admit.mockResolvedValueOnce(lease("next"));
    player.open.mockClear();
    player.play.mockClear();
    await controller.start(nextCard, nextSource, false);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    expect(player.play).toHaveBeenCalled();
    expect(controller.leaseId).toBe("next");
    expect(player.snapshot.state).toBe("playing");
  });

  it("a pause during next admission does not leak into the outgoing episode after back", async () => {
    const { controller, player, finish, admitting } = await holdNextAdmission();
    player.pause.mockClear();
    await controller.setPlaying(false);
    expect(player.pause).toHaveBeenCalled();
    expect(player.snapshot.state).toBe("paused");
    player.play.mockClear();
    expect(controller.cancelPendingStart()).toBe(true);
    await controller.resumeFromCancelledTransition();
    expect(player.play).toHaveBeenCalledOnce();
    finish(lease("late"));
    expect(await admitting).toMatchObject({ name: "AbortError" });
    expect(player.snapshot.state).toBe("playing");
  });

  it("a play during next admission carries into the new episode", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    await controller.setPlaying(false);
    controller.pauseForTransition();
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const admitting = controller.start(nextCard, nextSource, false);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    player.play.mockClear();
    await controller.setPlaying(true);
    expect(player.play).not.toHaveBeenCalled();
    expect(player.snapshot.state).toBe("paused");
    player.open.mockClear();
    player.play.mockClear();
    finish(lease("next"));
    await admitting;
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    expect(player.play).toHaveBeenCalled();
    expect(player.snapshot.state).toBe("playing");
  });
});

describe("same-title admission intent", () => {
  it("pauses the outgoing picture immediately during a held track switch and opens paused", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source" }, false);
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    player.pause.mockClear();
    player.open.mockClear();
    const switching = controller.selectTrack("audio", 4);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    await controller.setPlaying(false);
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.snapshot.state).toBe("paused");
    finish(lease("switched"));
    await switching;
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    expect(controller.leaseId).toBe("switched");
    expect(player.snapshot.state).toBe("paused");
  });

  it("leaves the outgoing stream paused when a held track switch fails", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source" }, false);
    let rejectAdmission!: (error: Error) => void;
    api.admit.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectAdmission = reject; }));
    const switching = controller.selectTrack("audio", 4);
    await vi.waitFor(() => expect(rejectAdmission).toBeTypeOf("function"));
    await controller.setPlaying(false);
    expect(player.snapshot.state).toBe("paused");
    player.play.mockClear();
    rejectAdmission(new Error("Source unavailable"));
    await expect(switching).rejects.toThrow("Source unavailable");
    await controller.resumeFromCancelledTransition();
    expect(player.play).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("1");
    expect(player.snapshot.state).toBe("paused");
  });

  it("pause then play during a held track switch resumes the outgoing picture", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source" }, false);
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const switching = controller.selectTrack("audio", 4);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    await controller.setPlaying(false);
    expect(player.snapshot.state).toBe("paused");
    player.play.mockClear();
    await controller.setPlaying(true);
    expect(player.play).toHaveBeenCalledOnce();
    expect(player.snapshot.state).toBe("playing");
    finish(lease("switched"));
    await switching;
  });

  it("a manual source switch held by the transition records play without resuming the outgoing stream", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    controller.pauseForTransition();
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    player.play.mockClear();
    const replacing = controller.replaceSource({ id: "source-2" });
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    await controller.setPlaying(true);
    expect(player.play).not.toHaveBeenCalled();
    expect(player.snapshot.state).toBe("paused");
    finish(lease("second"));
    await replacing;
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    expect(player.play).toHaveBeenCalledOnce();
  });

  it("a same-title source switch paused during admission stays paused after back", async () => {
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source-1" }, false);
    controller.pauseForTransition();
    let finish!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const replacing = controller.replaceSource({ id: "source-2" }).catch(error => error);
    await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
    await controller.setPlaying(false);
    player.play.mockClear();
    expect(controller.cancelPendingStart()).toBe(true);
    await controller.resumeFromCancelledTransition();
    expect(player.play).not.toHaveBeenCalled();
    finish(lease("late"));
    expect(await replacing).toMatchObject({ name: "AbortError" });
    expect(controller.leaseId).toBe("1");
    expect(player.snapshot.state).toBe("paused");
  });
});

describe("remembered audio language on direct play", () => {
  const directLease = (id: string, kind: "direct" | "gateway" = "direct"): Lease => ({
    ...lease(id), delivery: { kind, url: "https://media.example/video.mkv", format: kind === "direct" ? "original" : "hls" },
  });
  function bilingual() {
    const fixture = setup();
    const audio = [
      { id: "audio:0", label: "Spanish", language: "spa", available: true },
      { id: "audio:1", label: "English", language: "eng", available: true },
    ];
    Object.assign(fixture.player, {
      capabilities: { platform: "html5", canSelectAudioTrack: true },
      loadAudioTracks: vi.fn(async () => {}),
      selectAudioTrack: vi.fn(async (id: string) => {
        fixture.player.snapshot = { ...fixture.player.snapshot, tracks: { ...fixture.player.snapshot.tracks, selectedAudioId: id } };
      }),
    });
    fixture.player.snapshot = { ...fixture.player.snapshot, tracks: { audio, text: [], selectedAudioId: "audio:0", selectedTextId: null } };
    return fixture as typeof fixture & { player: typeof fixture.player & { selectAudioTrack: ReturnType<typeof vi.fn>; loadAudioTracks: ReturnType<typeof vi.fn> } };
  }

  it("switches a direct start to the remembered language before playing", async () => {
    const { controller, player, api } = bilingual();
    api.admit.mockResolvedValueOnce(directLease("direct"));
    const order: string[] = [];
    player.selectAudioTrack.mockImplementationOnce(async (id: string) => { order.push(`select:${id}`); });
    player.play.mockImplementationOnce(async () => { order.push("play"); });
    await controller.start(card, { id: "source", reuse_audio_language: "en" }, false);
    expect(order).toEqual(["select:audio:1", "play"]);
  });

  it("keeps an explicit audio track and gateway deliveries untouched", async () => {
    const { controller, player, api } = bilingual();
    api.admit.mockResolvedValueOnce(directLease("explicit"));
    await controller.start(card, { id: "source", reuse_audio_language: "en" }, false, undefined, { audio_track: 0 });
    api.admit.mockResolvedValueOnce(directLease("gateway", "gateway"));
    await controller.start(card, { id: "source", reuse_audio_language: "en" }, false);
    expect(player.selectAudioTrack).not.toHaveBeenCalled();
  });

  it("starts on the source default when the remembered language is missing or switching fails", async () => {
    const { controller, player, api, failure } = bilingual();
    api.admit.mockResolvedValueOnce(directLease("missing"));
    await controller.start(card, { id: "source", reuse_audio_language: "fr" }, false);
    expect(player.selectAudioTrack).not.toHaveBeenCalled();
    player.selectAudioTrack.mockRejectedValueOnce(new Error("unavailable"));
    api.admit.mockResolvedValueOnce(directLease("refused"));
    await controller.start(card, { id: "source", reuse_audio_language: "en" }, false);
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(failure).not.toHaveBeenCalled();
  });
});


describe("sound-only deliveries", () => {
  function soundLease(id: string, overrides: Partial<Delivery> = {}): Lease {
    const result = lease(id);
    result.actions = { ...result.actions!, report_progress: true };
    result.delivery = {
      ...result.delivery!, url: "https://media.example/sound/index.m3u8", format: "hls",
      mode: "remux", video_mode: "none", audio_mode: "copy", position: 0,
      timeline_offset_seconds: 48.6, duration: 600, ...overrides,
    };
    return result;
  }

  it.each(["web", "webos"])("starts a %s lease without a picture when its clock passes the start place and saves the place", async platform => {
    const { controller, player, api, emit, presented } = setup(vi.fn(), platform);
    Object.assign(api, { profile: "fixture", scopeEpoch: 0, scoped: () => "/api/profiles/fixture" });
    api.admit.mockResolvedValueOnce(soundLease("sound"));
    await controller.start(card, { id: "radio" }, false);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedVideo: false }));
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 48.6, durationSeconds: 600 } };
    emit();
    expect(controller.hasPresentedFrame).toBe(false);
    expect(controller.hasPlaybackProgress).toBe(false);
    expect(presented).not.toHaveBeenCalled();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toHaveLength(0);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 49.7, durationSeconds: 600 } };
    emit();
    expect(controller.hasPresentedFrame).toBe(true);
    expect(controller.hasPlaybackProgress).toBe(true);
    expect(controller.firstVideoEvidence).toBe("sound-only");
    expect(presented).toHaveBeenCalledOnce();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toEqual([
      ["/api/playback/sound/first-frame", "POST", {}],
    ]);
    await controller.flushProgress();
    expect(api.call).toHaveBeenCalledWith("/api/profiles/fixture/progress", "PUT", expect.objectContaining({
      record: expect.objectContaining({ position_millis: 49700 }),
    }));
  });

  it.each(["web", "webos"])("keeps a %s none lease playing past eight seconds", async platform => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const { controller, player, api, failure, emit } = setup(vi.fn(), platform);
    Object.defineProperty(api, "serverNow", { get: () => Date.now() });
    api.admit.mockResolvedValueOnce(soundLease("sound"));
    await controller.start(card, { id: "radio" }, false);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 50, durationSeconds: 600 } };
    emit();
    await vi.advanceTimersByTimeAsync(8_100);
    expect(controller.leaseId).toBe("sound");
    expect(controller.hasPlaybackProgress).toBe(true);
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
  });

  it("starts a Roku lease without a picture when presentation sampling reports none", async () => {
    const { controller, player, api, emit, presented } = setup(vi.fn(), "roku");
    Object.assign(api, { profile: "fixture", scopeEpoch: 0, scoped: () => "/api/profiles/fixture" });
    player.presentationSampling = true;
    player.decoderStarted = true;
    api.admit.mockResolvedValueOnce(soundLease("roku-sound"));
    await controller.start(card, { id: "radio" }, false);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedVideo: false, expectedAudio: true }));
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 48.6, durationSeconds: 600 } };
    emit();
    expect(controller.hasPlaybackProgress).toBe(false);
    expect(controller.hasPresentedFrame).toBe(false);
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toHaveLength(0);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 49.7, durationSeconds: 600 } };
    emit();
    expect(controller.hasPlaybackProgress).toBe(true);
    expect(controller.hasPresentedFrame).toBe(true);
    expect(presented).toHaveBeenCalledOnce();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toEqual([
      ["/api/playback/roku-sound/first-frame", "POST", {}],
    ]);
    await controller.flushProgress();
    expect(api.call).toHaveBeenCalledWith("/api/profiles/fixture/progress", "PUT", expect.objectContaining({
      record: expect.objectContaining({ position_millis: 49700 }),
    }));
  });

  it.each(["web", "roku"])("reaches a sound-only episode on %s through an episode switch", async platform => {
    const { controller, player, api, emit } = setup(vi.fn(), platform);
    api.admit.mockResolvedValueOnce(lease("1")).mockResolvedValueOnce(soundLease("2"));
    await controller.start(card, { id: "outgoing" }, false);
    player.snapshot = { ...player.snapshot, state: "playing",
      diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 105, durationSeconds: 600 } };
    emit();
    const next = { ...card, identity: { ...card.identity, id: "episode-2" } };
    const switching = controller.startEpisode(next, { id: "incoming" }, {
      resume: false, direct: false, forceGateway: false, signal: new AbortController().signal,
    });
    await vi.waitFor(() => expect(player.open).toHaveBeenCalledTimes(2));
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 48.6, durationSeconds: 600 } };
    emit();
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 49.7, durationSeconds: 600 } };
    emit();
    await switching;
    expect(controller.leaseId).toBe("2");
    expect(controller.hasPlaybackProgress).toBe(true);
    expect(controller.hasPresentedFrame).toBe(true);
    expect(api.release).toHaveBeenCalledWith("/api/playback/1");
  });

  it("still does not start a copied lease from the clock without a picture", async () => {
    const { controller, player, api, emit, presented, failure } = setup(vi.fn(), "web");
    api.admit.mockResolvedValueOnce(soundLease("copy", { video_mode: "copy", audio_mode: "copy" }));
    await controller.start(card, { id: "video" }, false);
    const opened = (player.open.mock.calls as unknown[][])[0]?.[0] as Record<string, unknown>;
    expect(opened).not.toHaveProperty("expectedVideo");
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 49.7, durationSeconds: 600 } };
    emit();
    expect(controller.hasPlaybackProgress).toBe(false);
    expect(controller.hasPresentedFrame).toBe(false);
    expect(presented).not.toHaveBeenCalled();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toHaveLength(0);
    expect(failure).not.toHaveBeenCalled();
  });
});

describe("Roku missing sound recovery", () => {
  function ready(id: string, audio_mode: "copy" | "encode" | "none", video_mode: "copy" | "encode" | "none" = "copy") {
    const result = lease(id);
    result.delivery = { ...result.delivery!, position: 70, duration: 100, audio_mode, video_mode };
    return result;
  }

  async function startRoku() {
    const device = setup(vi.fn(), "roku");
    device.api.admit.mockResolvedValueOnce(ready("original", "copy"));
    await device.controller.start(card, { id: "roku-source" }, false, 70, { audio_track: 2, subtitle_track: 5 }, undefined, false, true);
    return device;
  }

  it("acknowledges the Roku picture while waiting for audio without reporting source success", async () => {
    const { player, api, emit, presented, controller } = await startRoku();
    player.decoderStarted = true;
    player.snapshot = { ...player.snapshot, state: "buffering" };
    emit();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toHaveLength(0);
    player.snapshot = { ...player.snapshot, diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 850 } };
    emit();
    emit();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toEqual([
      ["/api/playback/original/first-frame", "POST", {}],
    ]);
    expect(presented).not.toHaveBeenCalled();
    expect(controller.hasPlaybackProgress).toBe(false);
    expect(controller.hasPresentedFrame).toBe(false);
    player.snapshot = { ...player.snapshot, state: "playing", diagnostics: {
      engine: "native-html", transport: "hls", firstFrameMs: 850,
    } };
    emit();
    expect(presented).toHaveBeenCalledOnce();
    expect(api.call.mock.calls.filter(([path]) => String(path).endsWith("/first-frame"))).toHaveLength(1);
  });

  it("only uses the decoder startup acknowledgement when the Roku has no presentation API", async () => {
    const { player, api, emit, controller } = await startRoku();
    player.decoderStarted = true;
    player.presentationSampling = false;
    player.snapshot = { ...player.snapshot, state: "buffering" };
    emit();
    expect(api.call).toHaveBeenCalledWith("/api/playback/original/first-frame", "POST", {});
    expect(controller.hasPresentedFrame).toBe(false);
  });

  it("passes expected audio and explicit video-only from inspected delivery to Roku", async () => {
    const { player, api, controller } = await startRoku();
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedAudio: true }));
    api.admit.mockResolvedValueOnce(ready("video-only", "none"));
    await controller.start(card, { id: "video-only" }, false);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedAudio: false }));
  });

  it("keeps the converted lease when a sound-only source reports video_mode none", async () => {
    const { controller, api, player } = setup(vi.fn(), "roku");
    api.admit.mockResolvedValueOnce(ready("sound-only", "copy", "none"))
      .mockResolvedValueOnce(ready("sound-converted", "encode", "none"));
    await controller.start(card, { id: "radio" }, false, 70, { audio_track: 2 }, undefined, false, true);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedVideo: false }));
    await controller.fixMissingSound();
    expect(api.admit.mock.calls[1][7]).toEqual(expect.objectContaining({ forceGateway: true, conversion: "audio" }));
    expect(controller.leaseId).toBe("sound-converted");
    expect(controller.soundRecoveryState).toBe("applied");
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ expectedVideo: false }));
  });

  it("preserves source, position, requested audio and subtitle while replacing with audio conversion", async () => {
    const { controller, api, player } = await startRoku();
    api.admit.mockResolvedValueOnce(ready("with-stereo", "encode"));
    await controller.fixMissingSound();
    expect(api.admit.mock.calls[1]).toEqual([
      { id: "roku-source" }, false, expect.any(AbortSignal), 70,
      { audio_track: 2, subtitle_track: 5 }, undefined, false,
      expect.objectContaining({ forceGateway: true, conversion: "audio" }),
    ]);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true, startAtSeconds: 70 }));
    expect(api.release).toHaveBeenCalledWith("/api/playback/original");
    expect(controller.leaseId).toBe("with-stereo");
    expect(controller.soundRecoveryState).toBe("applied");
  });

  it("escalates once after an audio-only compatibility failure", async () => {
    const { controller, api, player } = await startRoku();
    await controller.setPlaying(true);
    api.admit.mockResolvedValueOnce(ready("with-stereo", "encode"))
      .mockResolvedValueOnce(ready("converted", "encode", "encode"));
    player.play.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "Audio could not be decoded.", undefined, "audio-codec"));
    await controller.fixMissingSound();
    expect(api.admit.mock.calls.slice(1).map(args => args[7])).toEqual([
      expect.objectContaining({ conversion: "audio" }),
      expect.objectContaining({ conversion: "audio_video" }),
    ]);
    expect(api.release).toHaveBeenCalledWith("/api/playback/with-stereo");
    expect(controller.leaseId).toBe("converted");
  });

  it("tries a supported same-language stereo track before requesting conversion", async () => {
    const { controller, api } = setup(vi.fn(), "roku");
    const original = ready("original", "copy");
    const tracks = [
      { input_index: 2, codec: "eac3", language: "eng", channels: 6, selected: true },
      { input_index: 3, codec: "aac", language: "spa", channels: 2, selectable: true, supported: true },
      { input_index: 4, codec: "aac", language: "en", channels: 2, selectable: true, supported: true },
    ];
    original.delivery!.audio_tracks = tracks;
    const alternate = ready("stereo-track", "copy");
    alternate.delivery!.audio_tracks = tracks.map(track => ({ ...track, selected: track.input_index === 4 }));
    api.admit.mockResolvedValueOnce(original).mockResolvedValueOnce(alternate);
    await controller.start(card, { id: "source" }, false, 70, { subtitle_track: 5 }, undefined, false, true);
    await controller.fixMissingSound();
    expect(api.admit.mock.calls[1][4]).toEqual({ audio_track: 4, subtitle_track: 5 });
    expect(api.admit.mock.calls[1][7]).not.toHaveProperty("conversion");
    expect(controller.tracks.audio.find(track => track.selected)?.input_index).toBe(4);
    expect(controller.soundRecoveryState).toBe("applied");
  });

  it("does not request conversion for a confirmed video-only delivery", async () => {
    const { controller, api } = setup(vi.fn(), "roku");
    api.admit.mockResolvedValueOnce(ready("video-only", "none"));
    await controller.start(card, { id: "video-only" }, false);
    expect(controller.canFixMissingSound).toBe(true);
    await controller.fixMissingSound();
    expect(api.admit).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("video-only");
    expect(controller.soundRecoveryState).toBe("failed");
  });

  it("restores the original source and pause after cancellation during decoder handoff", async () => {
    const { controller, api, player } = await startRoku();
    api.admit.mockResolvedValueOnce(ready("candidate", "encode"))
      .mockResolvedValueOnce(ready("restored", "copy"));
    let opened!: () => void;
    player.open.mockImplementationOnce(() => new Promise(resolve => { opened = resolve; }));
    const recovering = controller.fixMissingSound();
    await vi.waitFor(() => expect(opened).toBeDefined());
    expect(controller.cancelSoundRecovery()).toBe(true);
    await recovering;
    opened();
    await Promise.resolve();
    expect(controller.leaseId).toBe("restored");
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true, startAtSeconds: 70 }));
    expect(api.release).toHaveBeenCalledWith("/api/playback/candidate");
    expect(controller.soundRecoveryState).toBe("idle");
  });

  it("times out an idle audio recovery and releases a late admission", async () => {
    vi.useFakeTimers();
    const { controller, api } = await startRoku();
    let admitted!: (candidate: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { admitted = resolve; }));
    const recovering = controller.fixMissingSound();
    await vi.advanceTimersByTimeAsync(30_000);
    await recovering;
    expect(controller.soundRecoveryState).toBe("failed");
    expect(controller.leaseId).toBe("original");
    admitted(ready("late", "encode"));
    await vi.advanceTimersByTimeAsync(0);
    expect(api.release).toHaveBeenCalledWith("/api/playback/late");
  });

  it("defers the paused recovery confirmation until the native audio route has been observed", async () => {
    const { controller, api, player, emit } = await startRoku();
    player.audioConfirmed = false;
    api.admit.mockResolvedValueOnce(ready("prepared", "encode"));
    await controller.fixMissingSound();
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }));
    expect(player.play).not.toHaveBeenCalled();
    expect(controller.soundRecoveryState).toBe("idle");
    player.play.mockImplementationOnce(async () => {
      player.audioConfirmed = true;
      player.snapshot = { ...player.snapshot, state: "playing" };
      emit();
    });
    await controller.setPlaying(true);
    expect(controller.soundRecoveryState).toBe("applied");
  });

  it("continues a paused audio-only recovery on resume when the decoder proves audio is still unsupported", async () => {
    const { controller, api, player } = await startRoku();
    player.audioConfirmed = false;
    api.admit.mockResolvedValueOnce(ready("prepared", "encode"))
      .mockResolvedValueOnce(ready("full-conversion", "encode", "encode"));
    await controller.fixMissingSound();
    player.play.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "No audio.", undefined, "audio-codec"));
    player.play.mockImplementationOnce(async () => { player.audioConfirmed = true; });
    await controller.setPlaying(true);
    expect(api.admit.mock.calls.slice(1).map(args => args[7])).toEqual([
      expect.objectContaining({ conversion: "audio" }),
      expect.objectContaining({ conversion: "audio_video" }),
    ]);
    expect(player.open).toHaveBeenLastCalledWith(expect.objectContaining({ paused: false }));
    expect(controller.soundRecoveryState).toBe("applied");
  });

  it("restores the original playable route when both paused recovery rungs fail on resume", async () => {
    const { controller, api, player } = await startRoku();
    player.audioConfirmed = false;
    api.admit.mockResolvedValueOnce(ready("stereo", "encode"))
      .mockResolvedValueOnce(ready("full", "encode", "encode"))
      .mockResolvedValueOnce(ready("restored", "copy"));
    await controller.fixMissingSound();
    const unsupported = new PlayerOperationError("unsupported-format", "No audio.", undefined, "audio-codec");
    player.play.mockRejectedValueOnce(unsupported).mockRejectedValueOnce(unsupported);
    await controller.setPlaying(true);
    expect(api.release).toHaveBeenCalledWith("/api/playback/stereo");
    expect(api.release).toHaveBeenCalledWith("/api/playback/full");
    expect(api.admit.mock.calls.at(-1)?.slice(3, 5)).toEqual([70, { audio_track: 2, subtitle_track: 5 }]);
    expect(controller.leaseId).toBe("restored");
    expect(controller.soundRecoveryState).toBe("failed");
  });

  it("restores a failed native track selection if audio conversion cannot be admitted", async () => {
    const { controller, api, player } = await startRoku();
    player.snapshot = { ...player.snapshot, tracks: {
      audio: [
        { id: "original", label: "English 5.1", language: "eng", codec: "eac3", available: true },
        Object.assign({ id: "alternate", label: "English Stereo", language: "eng", codec: "aac", available: true }, { channels: 2 }),
      ],
      selectedAudioId: "original", text: [], selectedTextId: null,
    } };
    player.selectAudioTrack.mockRejectedValueOnce(new PlayerOperationError("unsupported-format", "Track failed.", undefined, "audio-codec"));
    api.admit.mockRejectedValueOnce(new RemoteError(503, "gateway_unavailable", "Gateway unavailable."));
    await controller.fixMissingSound();
    expect(player.selectAudioTrack.mock.calls).toEqual([["alternate"], ["original"]]);
    expect(controller.leaseId).toBe("original");
    expect(controller.soundRecoveryState).toBe("failed");
  });

  it("uses audio_video when the server reports an incompatible audio-only output", async () => {
    const { controller, api } = await startRoku();
    api.admit.mockRejectedValueOnce(new RemoteError(422, "delivery_unsupported", "Cannot copy this video."))
      .mockResolvedValueOnce(ready("converted", "encode", "encode"));
    await controller.fixMissingSound();
    expect(api.admit.mock.calls.slice(1).map(args => args[7])).toEqual([
      expect.objectContaining({ conversion: "audio" }),
      expect.objectContaining({ conversion: "audio_video" }),
    ]);
    expect(controller.leaseId).toBe("converted");
  });

  it("stops automatic attempts after a recovered path loses audio, while offering an explicit retry", async () => {
    const { controller, api, player, emit } = await startRoku();
    api.admit.mockResolvedValueOnce(ready("with-stereo", "encode"))
      .mockResolvedValueOnce(ready("manual-retry", "encode"));
    await controller.fixMissingSound();
    expect(controller.soundRecoveryState).toBe("applied");
    player.snapshot = { ...player.snapshot, state: "error",
      error: { code: "unsupported-format", reason: "audio-codec", message: "No audio." } };
    emit();
    emit();
    await Promise.resolve();
    expect(controller.soundRecoveryState).toBe("diagnosed");
    expect(api.admit).toHaveBeenCalledTimes(2);
    await controller.fixMissingSound();
    expect(api.admit).toHaveBeenCalledTimes(3);
    expect(controller.leaseId).toBe("manual-retry");
  });

  it("deduplicates and cancels recovery before handoff, releasing a late successful admission", async () => {
    const { controller, api, player } = await startRoku();
    let admit!: (value: Lease) => void;
    api.admit.mockImplementationOnce(() => new Promise(resolve => { admit = resolve; }));
    const recovering = controller.fixMissingSound();
    const duplicate = controller.fixMissingSound();
    await vi.waitFor(() => expect(admit).toBeDefined());
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(controller.cancelSoundRecovery()).toBe(true);
    await Promise.all([recovering, duplicate]);
    admit(ready("late", "encode"));
    await vi.waitFor(() => expect(api.release).toHaveBeenCalledWith("/api/playback/late"));
    expect(player.open).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("original");
    expect(controller.soundRecoveryState).toBe("idle");
  });

  it.each([
    [503, "gateway_unavailable"],
    [422, "invalid_request"],
    [404, "source_unavailable"],
    [403, "forbidden"],
  ] as const)("keeps the old route after %d %s without trying to transcode video", async (status, code) => {
    const { controller, api } = await startRoku();
    api.admit.mockRejectedValueOnce(new RemoteError(status, code, "Admission failed."));
    await controller.fixMissingSound();
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(controller.leaseId).toBe("original");
    expect(controller.soundRecoveryState).toBe("failed");
  });
});
