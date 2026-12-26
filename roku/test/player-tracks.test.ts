import { beforeEach, describe, expect, it, vi } from "vitest";
const host = vi.hoisted(() => ({
  listener: undefined as ((event: any) => void) | undefined,
  loaded: [] as any[],
  selectedAudio: [] as string[],
  selectedText: [] as (string | null)[],
}));
vi.mock("../src/roku/video", () => ({
  subscribe: (listener: (event: any) => void) => {
    host.listener = listener;
    listener({ state: "idle", position: 0, duration: 0 });
    return () => {};
  },
  init: vi.fn(async () => {}),
  load: vi.fn(async (config: any) => { host.loaded.push(config); }),
  play: vi.fn(),
  pause: vi.fn(),
  seek: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(async () => {}),
  selectAudioTrack: vi.fn(async (id: string) => { host.selectedAudio.push(id); }),
  selectTextTrack: vi.fn(async (id: string | null) => { host.selectedText.push(id); }),
}));
import { RokuPlayer } from "../../src/tv-solid/platform/roku-player";

beforeEach(() => {
  host.loaded = [];
  host.selectedAudio = [];
  host.selectedText = [];
});

describe("RokuPlayer native track contract", () => {
  it("publishes native tracks and selects requested subtitle and audio ids", async () => {
    const player = new RokuPlayer();
    await player.open({
      url: "https://media.example/movie.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
      preferredSubtitleLanguage: "spa",
      preferredAudioLanguage: "jpn",
    });
    expect(host.loaded.at(-1)).toMatchObject({
      preferredSubtitleLanguage: "spa",
      preferredAudioLanguage: "jpn",
      captionsEnabled: true,
    });
    host.listener?.({
      state: "playing",
      position: 0,
      duration: 120,
      tracks: {
        audio: [
          { id: "eng-1", name: "eng-1", label: "English", language: "eng" },
          { id: "jpn-1", name: "jpn-1", label: "Japanese", language: "jpn" },
        ],
        text: [
          { id: "English.vtt", name: "English.vtt", label: "English", language: "eng" },
          { id: "Spanish.vtt", name: "Spanish.vtt", label: "Spanish", language: "spa" },
        ],
        selectedAudioId: "jpn-1",
        selectedTextId: "Spanish.vtt",
      },
    });
    expect(player.snapshot.tracks).toEqual({
      audio: [
        { id: "eng-1", label: "English", language: "eng", available: true },
        { id: "jpn-1", label: "Japanese", language: "jpn", available: true },
      ],
      text: [
        { id: "English.vtt", label: "English", language: "eng", available: true },
        { id: "Spanish.vtt", label: "Spanish", language: "spa", available: true },
      ],
      selectedAudioId: "jpn-1",
      selectedTextId: "Spanish.vtt",
    });
    await player.selectTextTrack("English.vtt");
    expect(host.selectedText.at(-1)).toBe("English.vtt");
    expect(player.snapshot.tracks.selectedTextId).toBe("English.vtt");
    const selecting = player.selectAudioTrack("eng-1");
    expect(host.selectedAudio.at(-1)).toBe("eng-1");
    expect(player.snapshot.tracks.selectedAudioId).toBe("jpn-1");
    host.listener?.({
      state: "playing",
      audioFormat: "aac",
      position: 1,
      duration: 120,
      tracks: { audio: player.snapshot.tracks.audio, selectedAudioId: "eng-1" },
    });
    await selecting;
    expect(player.snapshot.tracks.selectedAudioId).toBe("eng-1");
    await player.selectTextTrack(null);
    expect(host.selectedText.at(-1)).toBe(null);
    expect(player.snapshot.tracks.selectedTextId).toBeNull();
  });

  it("rejects unknown tracks and advertises native selection", async () => {
    const player = new RokuPlayer();
    expect(player.capabilities).toMatchObject({
      canSelectAudioTrack: true,
      canSelectTextTrack: true,
      canDisableTextTrack: true,
    });
    await expect(player.selectTextTrack("missing")).rejects.toMatchObject({ code: "unsupported-operation" });
    await expect(player.selectAudioTrack("missing")).rejects.toMatchObject({ code: "unsupported-operation" });
  });
});
