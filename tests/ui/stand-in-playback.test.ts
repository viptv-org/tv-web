import { afterEach, describe, expect, it, vi } from "vitest";
import { RemotePlayback, StandInClipError } from "../../src/tv-solid/remote/playback";
import type { RemoteTvApi } from "../../src/tv-solid/remote/api";
import type { Card, Delivery, Lease, Source } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, type Player } from "../../vendor/video/src/types";

const card = (overrides: Partial<Card> = {}): Card => ({
  identity: { kind: "series", id: "episode-11", ids: [], episode: { order: "aired", season: 1, episode: 11 } },
  parent_identity: { kind: "series", id: "show", ids: [] },
  provider_id: "stremio", title: "Episode 11", badges: [],
  metadata: { year: 2026, runtime_minutes: 24, genres: [] },
  ...overrides,
});

const source = (overrides: Partial<Source> = {}): Source => ({
  id: "stream-0", name: "Fixture source", source_addon_id: "addon:fixture",
  presentation: { source_id: "supplier-a", provider_name: "Supplier A", size_bytes: null },
  quality_height: 1080,
  view: { title: "Fixture source", debrid_cached: true },
  ...overrides,
});

const lease = (id: string, delivery: Partial<Delivery> = {}): Lease => ({
  id, status: "ready", expires_at: Date.now() / 1000 + 3600, renew_after_seconds: 1200,
  actions: {
    pause: true, seek: true, restart: true, change_source: true, episodes: true,
    next_episode: true, tracks: true, subtitle_style: false, report_progress: true,
  },
  delivery: {
    kind: "gateway", url: "https://media.example/video.m3u8", format: "hls",
    ...delivery,
  } as Delivery,
});

const controllers: RemotePlayback[] = [];
afterEach(async () => {
  await Promise.all(controllers.splice(0).map(controller => controller.dispose()));
  vi.unstubAllGlobals();
});

function setup() {
  let snapshotListener: ((snapshot: any) => void) | undefined;
  const failure = vi.fn();
  const presented = vi.fn();
  const player = {
    snapshot: { ...IDLE_SNAPSHOT },
    capabilities: { platform: "html5" },
    subscribe: vi.fn((listener: any) => { snapshotListener = listener; return () => {}; }),
    open: vi.fn(async () => {}),
    play: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "playing" }; }),
    pause: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "paused" }; }),
    seek: vi.fn(async () => {}),
    selectTextTrack: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    dispose: vi.fn(async () => {}),
  };
  vi.stubGlobal("__viptvCreatePlayer", () => player as unknown as Player);
  let nextId = 0;
  const api = {
    admit: vi.fn(async (..._args: unknown[]) => lease(String(++nextId))),
    release: vi.fn(async () => {}),
    call: vi.fn(async (..._args: unknown[]) => ({})),
    serverNow: Date.now(),
    sources: vi.fn(async () => []),
  };
  const publish = vi.fn();
  const video = document.createElement("video");
  const emit = () => snapshotListener?.(player.snapshot);
  const make = (expectedTitle?: any) => {
    const controller = new RemotePlayback(
      api as unknown as RemoteTvApi, "web", video, publish, failure, presented,
      undefined, undefined, undefined, expectedTitle,
    );
    controllers.push(controller);
    return controller;
  };
  return { make, player, api, failure, presented, publish, video, emit };
}

const writes = (api: { call: ReturnType<typeof vi.fn> }) =>
  api.call.mock.calls.filter(([path]) => {
    const value = String(path);
    return value.endsWith("/playback-events") || value.endsWith("/progress") || value.endsWith("/first-frame");
  });

describe("stand-in clip detection", () => {
  it("refuses an admitted clip before opening the decoder and writes nothing", async () => {
    const { make, player, api, failure, presented } = setup();
    api.admit.mockResolvedValueOnce(lease("clip", {
      duration: 30, position: 0, timeline_offset_seconds: 467,
    }));
    const controller = make();
    const error = await controller.start(card(), source(), true, 467).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect((error as StandInClipError).refusal.positionMillis).toBe(467_000);
    expect((error as StandInClipError).refusal.source.id).toBe("stream-0");
    expect(player.open).not.toHaveBeenCalled();
    expect(player.play).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/clip");
    expect(writes(api)).toEqual([]);
    expect(failure).not.toHaveBeenCalled();
    expect(presented).not.toHaveBeenCalled();
    expect(controller.leaseId).toBeUndefined();
  });

  it("refuses an admitted clip from the beginning on its listed runtime", async () => {
    const { make, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("clip", { duration: 30, position: 0 }));
    const controller = make();
    const error = await controller.start(card(), source(), false, 0).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect((error as StandInClipError).refusal.positionMillis).toBe(0);
    expect(player.open).not.toHaveBeenCalled();
    expect(writes(api)).toEqual([]);
  });

  it("refuses a clip whose duration the player only reports during open", async () => {
    const { make, player, api, emit, presented } = setup();
    api.admit.mockResolvedValueOnce(lease("clip", {
      kind: "direct", url: "https://media.example/title.mp4", format: "original", position: 0,
    }));
    player.open.mockImplementationOnce(async () => {
      player.snapshot = { ...player.snapshot, state: "ready", time: { positionSeconds: 0, durationSeconds: 30 } };
      emit();
    });
    const controller = make();
    const error = await controller.start(card(), source(), false, 0).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect(player.play).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/clip");
    expect(writes(api)).toEqual([]);
    expect(presented).not.toHaveBeenCalled();
  });

  it("reads a direct file's own length when the player reports none", async () => {
    const { make, player, api, video, emit } = setup();
    Object.defineProperty(video, "duration", { configurable: true, value: 30 });
    api.admit.mockResolvedValueOnce(lease("clip", {
      kind: "direct", url: "https://media.example/title.mp4", format: "original", position: 0,
    }));
    player.open.mockImplementationOnce(async () => {
      player.snapshot = { ...player.snapshot, state: "ready", time: { positionSeconds: 0, durationSeconds: null } };
      emit();
    });
    const controller = make();
    const error = await controller.start(card(), source(), false, 0).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect(player.play).not.toHaveBeenCalled();
    expect(writes(api)).toEqual([]);
  });

  it("stops a clip that reveals its length after playing started and writes no ended event", async () => {
    const { make, player, api, failure, presented, emit } = setup();
    api.admit.mockResolvedValueOnce(lease("clip", {
      kind: "direct", url: "https://media.example/title.mp4", format: "original", position: 0,
    }));
    const controller = make();
    await controller.start(card(), source(), false, 0);
    player.snapshot = {
      ...player.snapshot, state: "playing", diagnostics: { engine: "native-html", transport: "file", firstFrameMs: 0 },
      time: { positionSeconds: 0, durationSeconds: 30 },
    };
    emit();
    expect(failure).toHaveBeenCalledTimes(1);
    expect(failure.mock.calls[0][0]).toBeInstanceOf(StandInClipError);
    expect((failure.mock.calls[0][0] as StandInClipError).refusal.positionMillis).toBe(0);
    expect(player.stop).toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/clip");
    expect(writes(api)).toEqual([]);
    expect(presented).not.toHaveBeenCalled();
    expect(controller.leaseId).toBeUndefined();
  });

  it("never judges live playback", async () => {
    const { make, player, api, failure, emit } = setup();
    api.admit.mockResolvedValueOnce(lease("live", {
      duration: 30, position: 0, live: true, url: "https://media.example/live.m3u8",
    }));
    const controller = make();
    await controller.start(card(), source({ live: true }), false, 0);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 0, durationSeconds: 30 } };
    emit();
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("live");
  });

  it("never judges a growing playlist the server gave no length for", async () => {
    const { make, player, api, failure, emit } = setup();
    api.admit.mockResolvedValueOnce(lease("growing", {
      duration: undefined, position: 0, timeline_offset_seconds: 467,
    }));
    const controller = make();
    await controller.start(card(), source(), true, 467);
    player.snapshot = { ...player.snapshot, state: "playing", time: { positionSeconds: 0, durationSeconds: 30 } };
    emit();
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("growing");
  });

  it("judges a playlist whose length the server knows", async () => {
    const { make, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("whole", {
      duration: 30, position: 0, timeline_offset_seconds: 467,
    }));
    const controller = make();
    const error = await controller.start(card(), source(), true, 467).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect(player.open).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/whole");
  });

  it("plays a real three-minute episode normally", async () => {
    const { make, player, api, failure, presented, emit } = setup();
    api.admit.mockResolvedValueOnce(lease("real", { duration: 180, position: 0 }));
    const controller = make();
    await controller.start(card({ metadata: { year: 2026, runtime_minutes: 3, genres: [] } }), source(), false, 0);
    player.snapshot = {
      ...player.snapshot, state: "playing", diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 0 },
      time: { positionSeconds: 1, durationSeconds: 180 },
    };
    emit();
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(presented).toHaveBeenCalled();
  });

  it("plays a short clip normally when nothing is known about its title", async () => {
    const { make, player, api, failure } = setup();
    api.admit.mockResolvedValueOnce(lease("unknown", { duration: 30, position: 0 }));
    const controller = make();
    await controller.start(card({ metadata: undefined }), source(), false, 0);
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("unknown");
  });

  it("plays a short special normally", async () => {
    const { make, player, api, failure } = setup();
    api.admit.mockResolvedValueOnce(lease("special", { duration: 30, position: 0 }));
    const special = card({
      identity: {
        kind: "series", id: "episode-special", ids: [],
        episode: { order: "aired", season: 0, episode: 1 },
      },
      metadata: { year: 2026, runtime_minutes: 24, genres: [] },
    });
    const controller = make();
    await controller.start(special, source(), false, 0);
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("special");
  });

  it("refuses a two-minute clip when the source is marked not cached", async () => {
    const { make, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("uncached", { duration: 120, position: 0 }));
    const controller = make();
    const uncached = source({ view: { title: "Uncached", debrid_cached: false }, presentation: { provider_name: "Supplier A", size_bytes: null } });
    const error = await controller.start(card({ metadata: undefined }), uncached, false, 0).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect(player.open).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/uncached");
  });

  it("plays an uncached short whose declared size fits its length", async () => {
    const { make, player, api, failure } = setup();
    api.admit.mockResolvedValueOnce(lease("fits", { duration: 90, position: 0 }));
    const controller = make();
    const uncached = source({
      view: { title: "Uncached", debrid_cached: false },
      presentation: { provider_name: "Supplier A", size_bytes: 100_000_000 },
    });
    await controller.start(card({ metadata: undefined }), uncached, false, 0);
    expect(player.open).toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(api.release).not.toHaveBeenCalled();
    expect(controller.leaseId).toBe("fits");
  });

  it("refuses a thirty-second clip whose declared size would need more than 200 Mbps", async () => {
    const { make, player, api } = setup();
    api.admit.mockResolvedValueOnce(lease("huge", { duration: 30, position: 0 }));
    const controller = make();
    const huge = source({
      view: { title: "Huge", debrid_cached: true },
      presentation: { provider_name: "Supplier A", size_bytes: 1_400_000_000 },
    });
    const error = await controller.start(card({ metadata: undefined }), huge, false, 0).catch(cause => cause);
    expect(error).toBeInstanceOf(StandInClipError);
    expect(player.open).not.toHaveBeenCalled();
    expect(api.release).toHaveBeenCalledWith("/api/playback/huge");
  });
});
