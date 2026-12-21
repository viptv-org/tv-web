import { describe, expect, it } from "vitest";
import { rememberedAudioTrackId } from "../../src/tv-solid/remote/player/remembered-audio";
import type { PlayerTrack, PlayerTracks } from "../../vendor/video/src/types";

const track = (id: string, language?: string, extra: Partial<PlayerTrack> = {}): PlayerTrack =>
  ({ id, label: id, available: true, ...(language ? { language } : {}), ...extra });
const tracks = (audio: PlayerTrack[], selectedAudioId: string | null = audio[0]?.id ?? null): PlayerTracks =>
  ({ audio, text: [], selectedAudioId, selectedTextId: null });

describe("remembered direct-play audio language", () => {
  it("selects the track in the remembered language", () => {
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "eng")]), "eng")).toBe("a1");
  });

  it("matches two-letter and three-letter codes in either direction", () => {
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "eng")]), "en")).toBe("a1");
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "en-US")]), "eng")).toBe("a1");
    expect(rememberedAudioTrackId(tracks([track("a0", "eng"), track("a1", "ES")]), "spa")).toBe("a1");
  });

  it("keeps the source default when no track has the remembered language", () => {
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "fra")]), "en")).toBeUndefined();
    expect(rememberedAudioTrackId(tracks([track("a0"), track("a1")]), "en")).toBeUndefined();
    expect(rememberedAudioTrackId(tracks([]), "en")).toBeUndefined();
  });

  it("does nothing when the playing track already has the remembered language", () => {
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "eng")], "a1"), "en")).toBeUndefined();
  });

  it("does nothing without a remembered language", () => {
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "eng")]), undefined)).toBeUndefined();
    expect(rememberedAudioTrackId(tracks([track("a0", "spa"), track("a1", "eng")]), " ")).toBeUndefined();
  });

  it("skips tracks the player cannot switch to locally", () => {
    const audio = [track("a0", "spa"), track("a1", "eng", { available: false }), track("server-audio:1", "eng", { delivery: "server" })];
    expect(rememberedAudioTrackId(tracks(audio), "en")).toBeUndefined();
  });
});
