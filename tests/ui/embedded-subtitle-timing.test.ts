import { afterEach, expect, it, vi } from "vitest";
import { controllableEmbeddedTrack, EmbeddedSubtitleTiming } from "../../src/tv-solid/remote/player/embedded-subtitle-timing";

class Cue {
  id = "";
  line = 0;
  constructor(public startTime: number, public endTime: number, public text: string) {}
}
afterEach(() => vi.unstubAllGlobals());

it("shifts a controllable embedded track while retaining canonical cue data and authored placement", () => {
  vi.stubGlobal("VTTCue", Cue);
  const canonical = new Cue(2, 5, "Embedded text");
  canonical.line = 12;
  const source = { kind: "subtitles", label: "English", mode: "showing", cues: [canonical] };
  const cues = new Set<Cue>();
  const output = { mode: "disabled", addCue: (cue: Cue) => { cues.add(cue); }, removeCue: (cue: Cue) => { cues.delete(cue); } };
  const video = { currentTime: 3, textTracks: [source], addTextTrack: vi.fn(() => output) } as unknown as HTMLVideoElement;
  expect(controllableEmbeddedTrack(video)).toBe(source);
  const timing = new EmbeddedSubtitleTiming(video, source as unknown as TextTrack, vi.fn());
  expect(timing.uiState.autoAvailable).toBe(false);
  expect(timing.uiState.effectiveDelaySeconds).toBe(0);
  timing.act("later");
  expect(timing.uiState.label).toBe("Manual +0.1 s");
  expect(source.mode).toBe("hidden");
  expect(output.mode).toBe("showing");
  expect([...cues][0]).toMatchObject({ text: "Embedded text", line: 12, startTime: 2.1, endTime: 5.1 });
  expect(canonical).toMatchObject({ startTime: 2, endTime: 5 });
  timing.act("undo");
  expect(timing.uiState.effectiveDelaySeconds).toBe(0);
  expect(source.mode).toBe("showing");
  expect(output.mode).toBe("disabled");
  timing.dispose();
});

it("leaves raster and hidden native tracks unavailable for manual timing", () => {
  vi.stubGlobal("VTTCue", Cue);
  const nonText = { kind: "subtitles", mode: "showing", cues: [{ startTime: 1, endTime: 2 }] };
  const hiddenText = { kind: "subtitles", mode: "hidden", cues: [new Cue(1, 2, "Text")] };
  const video = { textTracks: [nonText, hiddenText], addTextTrack: vi.fn() } as unknown as HTMLVideoElement;
  expect(controllableEmbeddedTrack(video)).toBeUndefined();
});
