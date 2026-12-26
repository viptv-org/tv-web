import { SubtitleTiming, type SubtitleSyncUiState, type SubtitleTimingAction } from "./subtitle-timing";

const generatedTracks = new WeakMap<HTMLVideoElement, TextTrack>();
const cueFields = ["vertical", "snapToLines", "line", "lineAlign", "position", "positionAlign", "size", "align", "region"] as const;
const MAX_CUES = 4096;

export function controllableEmbeddedTrack(video: HTMLVideoElement): TextTrack | undefined {
  if (typeof video.addTextTrack !== "function" || typeof VTTCue !== "function" || !video.textTracks) return;
  return Array.from(video.textTracks).find(track => track.mode === "showing" && track !== generatedTracks.get(video) &&
    track.label !== "Provider subtitles" && ["subtitles", "captions"].includes(track.kind) &&
    track.cues !== null && track.cues.length <= MAX_CUES &&
    (track.cues.length === 0 || typeof (track.cues[0] as VTTCue).text === "string"));
}

export class EmbeddedSubtitleTiming {
  private readonly timing: SubtitleTiming;
  private output?: TextTrack;
  private projected: VTTCue[] = [];
  private delay = 0;
  private cueCount = -1;
  private first?: TextTrackCue;
  private last?: TextTrackCue;

  constructor(
    private readonly video: HTMLVideoElement,
    readonly source: TextTrack,
    changed: (state: SubtitleSyncUiState) => void,
  ) {
    this.timing = new SubtitleTiming([], "embedded", false,
      () => this.project(this.timing.snapshot.pending?.manualSeconds ?? this.timing.manualSeconds), changed);
    this.tick();
  }

  get uiState() { return this.timing.uiState; }
  get manual() { return this.timing.manual; }
  get delaySeconds() { return this.timing.manualSeconds; }
  get ownsCaption() { return this.source.mode === "showing" || this.source.mode === "hidden" && this.output?.mode === "showing"; }
  tick() { return this.timing.tick(this.video.currentTime); }
  restore(seconds: number) { this.timing.setManual(seconds, true); }

  act(action: SubtitleTimingAction, step = 0.1) {
    switch (action) {
      case "begin": this.timing.begin(); return;
      case "end": this.timing.end(); return;
      case "earlier": this.timing.nudge(-step); return;
      case "later": this.timing.nudge(step); return;
      case "reset": this.timing.reset(false); return;
      case "undo": this.timing.undo(); return;
      case "retry": this.timing.retry();
    }
  }

  private project(delay: number) {
    const input = this.source.cues;
    if (!this.ownsCaption || !input || input.length > MAX_CUES) return false;
    if (!delay) {
      if (this.output) {
        this.source.mode = "showing";
        this.output.mode = "disabled";
        this.clearOutput();
      }
      this.delay = 0;
      return this.source.mode === "showing";
    }
    if (delay === this.delay && input.length === this.cueCount && input[0] === this.first && input[input.length - 1] === this.last) {
      return this.output?.mode === "showing" && this.source.mode === "hidden";
    }
    const output = this.output ?? generatedTracks.get(this.video) ?? this.video.addTextTrack("subtitles", "Timed embedded subtitles", "");
    this.output = output;
    generatedTracks.set(this.video, output);
    const incoming: VTTCue[] = [];
    const sourceMode = this.source.mode, outputMode = output.mode;
    try {
      for (const item of Array.from(input)) {
        if (typeof (item as VTTCue).text !== "string") throw new Error("This subtitle cue cannot be retimed.");
        if (item.endTime + delay <= 0) continue;
        const original = item as VTTCue;
        const cue = new VTTCue(Math.max(0, original.startTime + delay), original.endTime + delay, original.text);
        cue.id = original.id;
        for (const field of cueFields) {
          const value = original[field];
          if (value !== undefined) Reflect.set(cue, field, value);
        }
        output.addCue(cue);
        incoming.push(cue);
      }
      output.mode = "showing";
      this.source.mode = "hidden";
      if ((output.mode as TextTrackMode) !== "showing" || (this.source.mode as TextTrackMode) !== "hidden") {
        throw new Error("This renderer could not switch the subtitle timing.");
      }
      this.clearOutput();
    } catch {
      for (const cue of incoming) try { output.removeCue(cue); } catch { /* already removed */ }
      this.source.mode = sourceMode;
      output.mode = outputMode;
      return false;
    }
    this.projected = incoming;
    this.delay = delay;
    this.cueCount = input.length;
    this.first = input[0];
    this.last = input[input.length - 1];
    return true;
  }

  private clearOutput() {
    for (const cue of this.projected) this.output?.removeCue(cue);
    this.projected = [];
  }

  dispose(restore = true) {
    this.timing.dispose();
    if (this.output) {
      if (this.source.mode === "hidden") this.source.mode = restore ? "showing" : "disabled";
      this.output.mode = "disabled";
      try { this.clearOutput(); } catch { /* the decoder already removed its text tracks */ }
    }
  }
}
