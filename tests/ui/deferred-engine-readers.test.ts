import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RemotePlayback } from "../../src/tv-solid/remote/playback";
import type { RemoteTvApi } from "../../src/tv-solid/remote/api";
import type { Card, Delivery, Lease, Source } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, type Player, type PlayerListener, type PlayerSnapshot } from "../../vendor/video/src/types";

const engineModule = vi.hoisted(() => ({ create: (): unknown => undefined }));
vi.mock("../../src/tv-solid/remote/hls-engine", () => ({ createHtmlHlsPlayer: () => engineModule.create() }));

const card: Card = {
  identity: { kind: "movie", id: "title", ids: [] },
  provider_id: "stremio", title: "Title", badges: [],
};
const advertised: Partial<Delivery> = {
  subtitles_supported: true,
  audio_tracks: [
    { input_index: 0, language: "en", selected: true, selectable: true, supported: true },
    { input_index: 1, language: "fr", selected: false, selectable: true, supported: true },
  ],
  subtitle_tracks: [{ input_index: 2, language: "en", selected: true, selectable: true, supported: true }],
  external_subtitles_supported: true,
  provider_subtitles_version: 1,
};
function lease(id: string, live: boolean, delivery: Partial<Delivery>): Lease {
  return {
    id, status: "ready", expires_at: Date.now() / 1000 + 3600, renew_after_seconds: 1200,
    actions: { pause: !live, seek: !live, restart: !live, change_source: true, episodes: false,
      next_episode: false, tracks: true, subtitle_style: true, report_progress: false },
    delivery: { kind: "gateway", url: `https://media.example/${id}.m3u8`, format: "hls", live, ...delivery },
  };
}

function htmlEngine() {
  const listeners = new Set<PlayerListener>();
  const engine = {
    snapshot: IDLE_SNAPSHOT as PlayerSnapshot,
    capabilities: { platform: "vizio", engine: "HTMLMediaElement", canSelectAudioTrack: true, canSelectTextTrack: true },
    subscribe: (listener: PlayerListener) => {
      listeners.add(listener);
      listener(engine.snapshot);
      return () => listeners.delete(listener);
    },
    emit(patch: Partial<PlayerSnapshot>) {
      engine.snapshot = { ...engine.snapshot, ...patch };
      for (const listener of listeners) listener(engine.snapshot);
    },
    open: vi.fn(async () => { engine.emit({ state: "opening" }); }),
    play: vi.fn(async () => { engine.emit({ state: "playing" }); }),
    pause: vi.fn(async () => {}), seek: vi.fn(async () => {}), stop: vi.fn(async () => {}), dispose: vi.fn(async () => {}),
    loadAudioTracks: vi.fn(async () => {}), selectAudioTrack: vi.fn(async () => {}), selectTextTrack: vi.fn(async () => {}),
  };
  return engine;
}

const controllers: RemotePlayback[] = [];
let arrive: (engine: ReturnType<typeof htmlEngine>) => void;
beforeEach(() => {
  const loading = new Promise<Player>(resolve => { arrive = engine => resolve(engine as unknown as Player); });
  engineModule.create = () => loading;
});
afterEach(async () => {
  await Promise.all(controllers.splice(0).map(controller => controller.dispose()));
});

async function startBeforeEngine(options: {
  live?: boolean; delivery?: Partial<Delivery>; source?: Source; chrome?: (controller: RemotePlayback) => void;
} = {}) {
  const live = options.live ?? false;
  let nextId = 0;
  const api = {
    admit: vi.fn(async (..._args: unknown[]) => lease(String(++nextId), live, options.delivery ?? advertised)),
    release: vi.fn(async () => {}), call: vi.fn(async () => ({})), serverNow: Date.now(),
  };
  const failure = vi.fn();
  const controller: RemotePlayback = new RemotePlayback(api as unknown as RemoteTvApi, "vizio",
    document.createElement("video"), () => options.chrome?.(controller), failure);
  controllers.push(controller);
  const source = options.source ?? { id: "source", live };
  const starting = controller.start(card, source, false);
  const settled = vi.fn();
  void starting.then(settled, settled);
  await vi.waitFor(() => expect(controller.leaseId ?? settled.mock.calls[0]?.[0]).toBeDefined());
  return { controller, api, failure, starting, settled };
}

const getters = Object.entries(Object.getOwnPropertyDescriptors(RemotePlayback.prototype))
  .filter(([, descriptor]) => descriptor.get).map(([name]) => name as keyof RemotePlayback);

describe.each([["live", true], ["VOD", false]])("a %s start whose engine is still loading", (_kind, live) => {
  it("survives chrome that reads every playback getter on each snapshot", async () => {
    const chrome = vi.fn((controller: RemotePlayback) => { for (const name of getters) void controller[name]; });
    const { controller, api, failure, starting, settled } = await startBeforeEngine({ live, chrome });
    expect(getters).toEqual(expect.arrayContaining(["tracks", "actions", "providerSubtitleSupport"]));
    expect(chrome).toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();

    const engine = htmlEngine();
    arrive(engine);
    await starting;

    expect(engine.open).toHaveBeenCalledOnce();
    expect(engine.play).toHaveBeenCalledOnce();
    expect(controller.leaseId).toBe("1");
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release).not.toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
  });

  it.each(getters)("reads %s", async name => {
    const { controller } = await startBeforeEngine({ live });
    expect(() => controller[name]).not.toThrow();
  });

  it("lists the advertised audio and subtitle tracks", async () => {
    const { controller } = await startBeforeEngine({ live });
    expect(controller.tracks).toEqual({
      audio: advertised.audio_tracks, text: advertised.subtitle_tracks, subtitlesSupported: true,
    });
  });

  it("lists no tracks when none are advertised", async () => {
    const { controller } = await startBeforeEngine({ live, delivery: {} });
    expect(controller.tracks).toEqual({ audio: [], text: [], subtitlesSupported: false });
    expect(controller.providerSubtitleSupport).toBe(false);
  });

  it("offers advertised provider subtitles, before and after the engine arrives", async () => {
    vi.stubGlobal("VTTCue", class {});
    const { controller, starting } = await startBeforeEngine({ live });
    expect(controller.providerSubtitleSupport).toBe(true);
    arrive(htmlEngine());
    await starting;
    expect(controller.providerSubtitleSupport).toBe(true);
  });

  it("takes seek and pause from the lease", async () => {
    const { controller } = await startBeforeEngine({ live });
    expect(controller.actions).toMatchObject({ seek: !live, pause: !live, tracks: true });
  });

  it("re-admits a track chosen before the engine arrives and opens only that lease", async () => {
    const { controller, api, starting } = await startBeforeEngine({ live });
    const abandoned = expect(starting).rejects.toMatchObject({ name: "AbortError" });
    const choosing = controller.selectTrack("audio", 1);
    await vi.waitFor(() => expect(controller.leaseId).toBe("2"));
    const engine = htmlEngine();
    arrive(engine);
    await choosing;
    await abandoned;
    expect(api.admit.mock.calls[1][4]).toEqual({ audio_track: 1 });
    expect(engine.open).toHaveBeenCalledOnce();
    expect(engine.open).toHaveBeenCalledWith(expect.objectContaining({ url: "https://media.example/2.m3u8" }));
  });
});

it("opens paused and never plays when Pause arrives before the held engine", async () => {
  const { controller, starting } = await startBeforeEngine();
  await controller.setPlaying(false);
  const engine = htmlEngine();
  arrive(engine);
  await starting;
  expect(engine.open).toHaveBeenCalledWith(expect.objectContaining({ paused: true }));
  expect(engine.play).not.toHaveBeenCalled();
  expect(controller.leaseId).toBe("1");
});

it("applies the remembered audio language once the engine arrives", async () => {
  const { starting } = await startBeforeEngine({
    delivery: { kind: "direct" }, source: { id: "source", reuse_audio_language: "fr" },
  });
  const engine = htmlEngine();
  engine.loadAudioTracks.mockImplementation(async () => engine.emit({
    tracks: { ...IDLE_SNAPSHOT.tracks, selectedAudioId: "a0", audio: [
      { id: "a0", label: "English", language: "en", available: true },
      { id: "a1", label: "French", language: "fr", available: true },
    ] },
  }));
  arrive(engine);
  await starting;
  expect(engine.selectAudioTrack).toHaveBeenCalledWith("a1");
});
