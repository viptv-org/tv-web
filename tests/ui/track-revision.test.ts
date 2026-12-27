import { describe, expect, it } from "vitest";
import { tracksRevisionKey } from "../../src/tv-solid/remote/player/track-revision";

const tracks = () => ({
  selectedAudioId: "audio-1",
  selectedTextId: "sub-1",
  audio: [
    { id: "audio-1", label: "English", language: "eng", codec: "aac", available: true },
    { id: "audio-2", label: "Russian", language: "rus", codec: "ac3", available: true },
  ],
  text: [
    { id: "sub-1", label: "English", language: "eng", codec: "srt", available: true },
    { id: "sub-2", label: "Russian", language: "rus", codec: "srt", available: true },
  ],
});

describe("tracksRevisionKey", () => {
  it("stays identical across fresh snapshot objects with the same tracks", () => {
    expect(tracksRevisionKey(tracks() as never)).toBe(tracksRevisionKey(tracks() as never));
  });

  it("changes when selection, labels, or availability change", () => {
    const base = tracksRevisionKey(tracks() as never);
    expect(tracksRevisionKey({ ...tracks(), selectedTextId: "sub-2" } as never)).not.toBe(base);
    const renamed = tracks();
    renamed.audio[0].label = "English 5.1";
    expect(tracksRevisionKey(renamed as never)).not.toBe(base);
    const unavailable = tracks();
    unavailable.text[1].available = false;
    expect(tracksRevisionKey(unavailable as never)).not.toBe(base);
  });

  it("changes when the provider subtitle selection changes", () => {
    const base = tracksRevisionKey(tracks() as never, undefined);
    expect(tracksRevisionKey(tracks() as never, "provider-en")).not.toBe(base);
    expect(tracksRevisionKey(tracks() as never, "provider-en")).toBe(
      tracksRevisionKey(tracks() as never, "provider-en"),
    );
  });

  it("handles missing tracks", () => {
    expect(tracksRevisionKey(undefined)).toBe("");
  });
});
