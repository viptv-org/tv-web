import { afterEach, describe, expect, it, vi } from "vitest";
import { RemotePlayback } from "../../src/tv-solid/remote/playback";
import type { RemoteTvApi } from "../../src/tv-solid/remote/api";
import type { Card, Lease, ServerTrack } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, type Player, type PlayerSnapshot } from "../../vendor/video/src/types";

const card: Card = {
  identity: { kind: "movie", id: "title", ids: [] },
  provider_id: "stremio", title: "Title", badges: [],
};
function directLease(id: string): Lease {
  return {
    id, status: "ready", expires_at: Date.now() / 1000 + 3600,
    renew_after_seconds: 1200,
    actions: { pause: true, seek: true, restart: true, change_source: true,
      episodes: false, next_episode: false, tracks: true,
      subtitle_style: false, report_progress: false },
    delivery: { kind: "direct", url: "https://media.example/movie.mkv", format: "original", external_subtitles_supported: true },
  };
}
const controllers: RemotePlayback[] = [];
afterEach(async () => {
  await Promise.all(controllers.splice(0).map(controller => controller.dispose()));
  vi.unstubAllGlobals();
});

function setup() {
  let listener: ((snapshot: PlayerSnapshot) => void) | undefined;
  const player = {
    capabilities: {
      platform: "html5", engine: "roku-native", canSelectAudioTrack: true,
      canSelectTextTrack: true, canDisableTextTrack: true,
    },
    snapshot: {
      ...IDLE_SNAPSHOT,
      tracks: {
        audio: [
          { id: "eng-1", label: "English", language: "eng", available: true },
          { id: "jpn-1", label: "Japanese", language: "jpn", available: true },
        ],
        text: [
          { id: "English.vtt", label: "English", language: "eng", available: true },
          { id: "Spanish.vtt", label: "Spanish", language: "spa", available: true },
        ],
        selectedAudioId: "eng-1",
        selectedTextId: "English.vtt",
      },
    } as PlayerSnapshot,
    subscribe: vi.fn((next: (snapshot: PlayerSnapshot) => void) => { listener = next; return () => {}; }),
    open: vi.fn(async () => {}),
    play: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "playing" }; }),
    pause: vi.fn(async () => { player.snapshot = { ...player.snapshot, state: "paused" }; }),
    seek: vi.fn(async () => {}),
    stop: vi.fn(async () => {}), dispose: vi.fn(async () => {}),
    selectAudioTrack: vi.fn(async (id: string) => {
      player.snapshot = { ...player.snapshot, tracks: { ...player.snapshot.tracks, selectedAudioId: id } };
      listener?.(player.snapshot);
    }),
    selectTextTrack: vi.fn(async (id: string | null) => {
      player.snapshot = { ...player.snapshot, tracks: { ...player.snapshot.tracks, selectedTextId: id } };
      listener?.(player.snapshot);
    }),
  };
  vi.stubGlobal("__viptvCreatePlayer", () => player as unknown as Player);
  let nextId = 0;
  const api = {
    admit: vi.fn(async (..._args: unknown[]) => directLease(String(++nextId))),
    release: vi.fn(async () => {}), call: vi.fn(async () => ({})), serverNow: Date.now(),
  };
  const publish = vi.fn();
  const controller = new RemotePlayback(api as unknown as RemoteTvApi,
    "roku", document.createElement("video"), publish, vi.fn());
  controllers.push(controller);
  return { controller, player, api };
}

describe("Roku native track picker", () => {
  it("lists native tracks on a direct delivery and switches them natively", async () => {
    vi.stubGlobal("__SolidTVRokuRenderer", {});
    const { controller, player, api } = setup();
    await controller.start(card, { id: "source" }, false, 0, {}, undefined, true);
    const tracks = controller.tracks;
    expect(tracks.subtitlesSupported).toBe(true);
    expect(tracks.audio.map(track => [track.input_index, track.title, track.selected])).toEqual([
      [0, "English", true],
      [1, "Japanese", false],
    ]);
    expect(tracks.text.map(track => [track.input_index, track.title, track.selected])).toEqual([
      [0, "English", true],
      [1, "Spanish", false],
    ]);
    await controller.selectTrack("audio", 1);
    expect(player.selectAudioTrack).toHaveBeenCalledWith("jpn-1");
    expect(controller.tracks.audio.find(track => track.selected)?.input_index).toBe(1);
    await controller.selectTrack("text", 1);
    expect(player.selectTextTrack).toHaveBeenCalledWith("Spanish.vtt");
    expect(controller.tracks.text.find(track => track.selected)?.input_index).toBe(1);
    await controller.selectTrack("text", null);
    expect(player.selectTextTrack).toHaveBeenLastCalledWith(null);
    expect(controller.tracks.text.some(track => track.selected)).toBe(false);
    expect(api.admit).toHaveBeenCalledOnce();
    expect(api.release).not.toHaveBeenCalled();
  });

  it("keeps server replacement for prepared deliveries with server tracks", async () => {
    vi.stubGlobal("__SolidTVRokuRenderer", {});
    const { controller, player, api } = setup();
    const serverLease = directLease("gateway");
    serverLease.delivery = {
      kind: "gateway", url: "https://media.example/video.m3u8", format: "hls",
      subtitles_supported: true,
      audio_tracks: [{ input_index: 2, title: "English", selected: true, selectable: true, supported: true }] as ServerTrack[],
      subtitle_tracks: [{ input_index: 4, title: "English", selected: true, selectable: true, supported: true }] as ServerTrack[],
    };
    api.admit.mockResolvedValue(serverLease);
    await controller.start(card, { id: "source" }, false);
    serverLease.delivery = { ...serverLease.delivery!, audio_tracks: [{ input_index: 2, title: "English", selected: false, selectable: true, supported: true }] as ServerTrack[] };
    await controller.selectTrack("audio", 2);
    expect(player.selectAudioTrack).not.toHaveBeenCalled();
    expect(player.selectTextTrack).not.toHaveBeenCalled();
    expect(api.admit).toHaveBeenCalledTimes(2);
    expect(api.admit.mock.calls[1][4]).toEqual({ audio_track: 2 });
  });
});
