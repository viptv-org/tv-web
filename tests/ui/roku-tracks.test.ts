import { describe, expect, it } from "vitest";
import { chooseRokuTrack, normalizeRokuTracks } from "../../roku/src/roku/tracks";
import { tracksFromRokuTracks } from "../../src/tv-solid/platform/roku-tracks";

describe("Roku track metadata mapping", () => {
  it("maps Roku audio and subtitle metadata into the shared picker model", () => {
    const audio = normalizeRokuTracks([
      { Track: "eng-1", Language: "eng", Name: "English", Format: "AAC" },
      { Track: "spa-1", Language: "spa", Name: "Spanish", Format: "AAC" },
    ], "audio");
    const text = normalizeRokuTracks([
      { TrackName: "eia608/1", TrackType: "CC608", Language: "und" },
      { TrackName: "English.vtt", TrackType: "WebVTT", Language: "eng", Description: "English" },
    ], "text");
    const tracks = tracksFromRokuTracks({
      audio,
      text,
      selectedAudioId: chooseRokuTrack(audio, "eng-1")?.id ?? null,
      selectedTextId: chooseRokuTrack(text, "English.vtt")?.id ?? null,
    });
    expect(tracks).toEqual({
      audio: [
        { id: "eng-1", label: "English", language: "eng", codec: "AAC", available: true },
        { id: "spa-1", label: "Spanish", language: "spa", codec: "AAC", available: true },
      ],
      text: [
        { id: "eia608/1", label: "eia608/1", available: true },
        { id: "English.vtt", label: "English", language: "eng", available: true },
      ],
      selectedAudioId: "eng-1",
      selectedTextId: "English.vtt",
    });
  });

  it("uses fallback labels and ignores selections missing from the native list", () => {
    const audio = normalizeRokuTracks([{ Track: "track-1" }], "audio");
    const text = normalizeRokuTracks([{ TrackName: "track-2", Language: "und" }], "text");
    const tracks = tracksFromRokuTracks({
      audio,
      text,
      selectedAudioId: "missing",
      selectedTextId: "missing",
    });
    expect(tracks.audio[0]).toEqual({ id: "track-1", label: "track-1", available: true });
    expect(tracks.text[0]).toEqual({ id: "track-2", label: "track-2", available: true });
    expect(tracks.selectedAudioId).toBeNull();
    expect(tracks.selectedTextId).toBeNull();
  });

  it("matches requested ids and two- or three-letter languages", () => {
    const tracks = normalizeRokuTracks([
      { TrackName: "English.vtt", Language: "eng", Description: "English" },
      { TrackName: "Spanish.vtt", Language: "es", Description: "Spanish" },
    ], "text");
    expect(chooseRokuTrack(tracks, "Spanish.vtt")?.id).toBe("Spanish.vtt");
    expect(chooseRokuTrack(tracks, undefined, "es")?.id).toBe("Spanish.vtt");
    expect(chooseRokuTrack(tracks, undefined, "spa")?.id).toBe("Spanish.vtt");
    expect(chooseRokuTrack(tracks, "missing", "en")?.id).toBe("English.vtt");
    expect(chooseRokuTrack(tracks, "missing", "fra")?.id).toBeUndefined();
  });
});
