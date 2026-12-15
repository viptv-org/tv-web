import { expect, it } from "vitest";
import { audioTrackLabel, subtitleTrackLabel } from "../../src/tv-solid/remote/track-label";

it("labels named audio tracks with the name, then channel layout (PLAY-TRACKS-10)", () => {
  expect(audioTrackLabel({ input_index: 1, language: "jpn", title: "Japanese", channels: 2 }, 1)).toBe("Japanese · Stereo");
  expect(audioTrackLabel({ input_index: 2, language: "eng", title: "English", channels: 2 }, 2)).toBe("English · Stereo");
  expect(audioTrackLabel({ input_index: 3, language: "eng", title: "Commentary", channels: 2 }, 3)).toBe("Commentary · English · Stereo");
});

it("labels unnamed audio by language in full words, else by ordinal", () => {
  expect(audioTrackLabel({ input_index: 1, language: "jpn", title: "audio track 1", channels: 6 }, 1)).toBe("Japanese · 5.1");
  expect(audioTrackLabel({ input_index: 1, language: "en-US", channels: 8 }, 1)).toBe("English · 7.1");
  expect(audioTrackLabel({ input_index: 1, language: "und", channels: 1 }, 2)).toBe("Audio track 2 · Mono");
  expect(audioTrackLabel({ input_index: 1, channels: 4 }, 3)).toBe("Audio track 3 · 4 channels");
  expect(audioTrackLabel({ input_index: 1, language: "hin", title: "Dolby Digital Plus / 5.1 / 48 kHz / 192 kbps" }, 1)).toBe("Hindi · 5.1");
});

it("never shows a language as a raw code", () => {
  for (const label of [
    audioTrackLabel({ input_index: 1, language: "qaa" }, 1),
    subtitleTrackLabel({ input_index: 1, language: "qaa" }, 1),
    subtitleTrackLabel({ input_index: 1, language: "xx-YY", title: "subtitle track 1" }, 4),
  ]) expect(label).not.toMatch(/\b(qaa|QAA|XX|xx)\b/);
  expect(subtitleTrackLabel({ input_index: 1, language: "hrv" }, 1)).toBe("Croatian");
});

it("gives every embedded subtitle its own name-first row (PLAY-TRACKS-09)", () => {
  expect(subtitleTrackLabel({ input_index: 3, language: "eng", title: "Signs & Songs" }, 1)).toBe("Signs & Songs · English");
  expect(subtitleTrackLabel({ input_index: 4, language: "eng", title: "Full Subtitles" }, 2)).toBe("Full Subtitles · English");
  expect(subtitleTrackLabel({ input_index: 5, language: "eng", title: "subtitle track 5" }, 3)).toBe("English");
  expect(subtitleTrackLabel({ input_index: 6, language: "eng", title: "English (SDH)" }, 4)).toBe("English (SDH)");
  expect(subtitleTrackLabel({ input_index: 7, language: "und", title: "subtitle track 7" }, 5)).toBe("Subtitle 5");
});
