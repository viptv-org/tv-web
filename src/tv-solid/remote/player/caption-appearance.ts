import { createMemo, createRenderEffect, onCleanup, type Accessor } from "solid-js";
import type { RemotePlayback } from "../playback";
import type { Preferences } from "../types";
import {
  browserCueLine,
  captionCssColor,
  captionOutlineShadows,
  captionShadow,
  CAPTION_NO_BOX,
  resolveCaptionAppearance,
  type CaptionAppearanceInput,
  type CaptionPreferenceInput,
} from "./caption-backing";

type Appearance = RemotePlayback["subtitleAppearance"];
type BrowserCue = { line?: number | string; viptvLifted?: boolean; startTime?: number; endTime?: number };
type BrowserTrack = {
  cues?: ArrayLike<BrowserCue> | null;
  activeCues?: ArrayLike<BrowserCue> | null;
  addCue?: (cue: BrowserCue) => void;
  removeCue?: (cue: BrowserCue) => void;
  addEventListener?: (type: string, listener: () => void) => void;
};
type BrowserTracks = ArrayLike<BrowserTrack> & {
  addEventListener?: (type: string, listener: (event: { track: BrowserTrack }) => void) => void;
};
type CueState = { line: number | null; watched: boolean; tracks: WeakSet<object>; known: BrowserTrack[] };
type CueHost = { textTracks?: BrowserTracks; currentTime?: number; __viptvCues?: CueState };
const CAPTION_NEAR_SECONDS = 60;

function videoTime(video: CueHost | null | undefined): number {
  const time = Number(video?.currentTime);
  return Number.isFinite(time) ? time : 0;
}

function sameTracks(tracks: BrowserTracks, known: BrowserTrack[]): boolean {
  if (known.length !== tracks.length) return false;
  for (let index = 0; index < tracks.length; index++) if (tracks[index] !== known[index]) return false;
  return true;
}

function writeCue(track: BrowserTrack, cue: BrowserCue, target: number | "auto", time: number): void {
  const current = cue.line;
  if (current === "auto") cue.viptvLifted = true;
  else if (!cue.viptvLifted) return;
  if (current === target) return;
  const start = Number(cue.startTime);
  const end = Number(cue.endTime);
  const reflow = time >= start && time < end && typeof track.removeCue === "function" && typeof track.addCue === "function";
  if (reflow) { try { track.removeCue!(cue); } catch {} }
  try { cue.line = target; } catch {}
  if (reflow) { try { track.addCue!(cue); } catch {} }
}

function upcomingStart(cues: ArrayLike<BrowserCue>, time: number): number {
  let low = 0, high = cues.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const start = Number(cues[middle]?.startTime);
    if (Number.isFinite(start) && start <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}

function applyWindow(track: BrowserTrack, state: CueState, time: number): void {
  const target = state.line === null ? "auto" : state.line;
  const active = track.activeCues;
  const activeCount = active?.length ?? 0;
  for (let index = 0; index < activeCount; index++) {
    const cue = active![index];
    if (cue) writeCue(track, cue, target, time);
  }
  const cues = track.cues;
  if (!cues) return;
  const limit = time + CAPTION_NEAR_SECONDS;
  for (let index = upcomingStart(cues, time); index < cues.length; index++) {
    const cue = cues[index];
    const start = Number(cue?.startTime);
    if (!cue || !Number.isFinite(start) || start > limit) break;
    writeCue(track, cue, target, time);
  }
}

function followTrack(video: CueHost, state: CueState, track: BrowserTrack): void {
  if (state.tracks.has(track)) return;
  state.tracks.add(track);
  track.addEventListener?.("cuechange", () => applyWindow(track, state, videoTime(video)));
}

export function appliedCaptionAppearance(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined): CaptionAppearanceInput {
  const resolved = resolveCaptionAppearance(appearance as CaptionAppearanceInput | undefined, preferencesValue as CaptionPreferenceInput | undefined);
  return {
    font_scale: resolved.fontScale,
    text_color: captionCssColor(resolved.textColor),
    background_color: resolved.backing.kind === "box" ? captionCssColor(resolved.backing.color) : CAPTION_NO_BOX,
    edge_style: resolved.edge,
    lift: Math.round(resolved.lift * 100),
  };
}

export function browserCaptionDeclarations(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined): string {
  const resolved = resolveCaptionAppearance(appearance as CaptionAppearanceInput | undefined, preferencesValue as CaptionPreferenceInput | undefined);
  const declarations = [
    `font-size: ${2.2 * resolved.fontScale}vw`,
    `color: ${captionCssColor(resolved.textColor)}`,
  ];
  if (resolved.backing.kind === "box") declarations.push(`background-color: ${captionCssColor(resolved.backing.color)}`);
  else declarations.push("background-color: transparent");
  if (resolved.edge === "outline") declarations.push(`text-shadow: ${captionOutlineShadows()}`);
  else if (resolved.edge === "shadow") declarations.push(`text-shadow: ${captionShadow()}`);
  return declarations.join("; ");
}

export function placeBrowserCues(video: CueHost | null | undefined, line: number | null): void {
  const tracks = video?.textTracks;
  if (!tracks) return;
  const host = video as CueHost;
  const state = host.__viptvCues ?? (host.__viptvCues = { line: null, watched: false, tracks: new WeakSet(), known: [] });
  const first = !state.watched;
  const lineChanged = first || state.line !== line;
  if (!first && !lineChanged && sameTracks(tracks, state.known)) return;
  state.line = line;
  if (first) {
    state.watched = true;
    tracks.addEventListener?.("addtrack", event => {
      const track = event.track;
      if (!track || state.tracks.has(track)) return;
      followTrack(video, state, track);
      applyWindow(track, state, videoTime(video));
      state.known.push(track);
    });
  }
  const time = videoTime(video);
  const known: BrowserTrack[] = [];
  for (let index = 0; index < tracks.length; index++) {
    const track = tracks[index];
    if (!track) continue;
    const added = !state.tracks.has(track);
    if (added) followTrack(video, state, track);
    if (lineChanged || added) applyWindow(track, state, time);
    known.push(track);
  }
  state.known = known;
}

/** The stylesheet lives as long as the player host. Its contents, cue
 * position and track list change independently. A TV may add tracks without
 * firing addtrack, so keep the cheap list check on decoder publications. */
export function bindCaptionAppearance(
  appearance: Accessor<Appearance>,
  preferences: Accessor<Preferences["preferences"] | undefined>,
  covered: Accessor<number>,
  playbackTick?: Accessor<unknown>,
) {
  const nativeAppearance = (globalThis as any).__viptvApplyCaptionAppearance;
  if (typeof nativeAppearance === "function") {
    createRenderEffect(() => nativeAppearance(appliedCaptionAppearance(appearance(), preferences())));
    return;
  }
  const style = document.getElementById("tv-caption-style") ?? document.createElement("style");
  if (!style.parentNode) {
    style.id = "tv-caption-style";
    document.head.append(style);
  }
  onCleanup(() => style.remove());
  const rule = createMemo(() => `#tv-video::cue { ${browserCaptionDeclarations(appearance(), preferences())}; }`);
  createRenderEffect(() => { style.textContent = rule(); });
  const line = createMemo(() => browserCueLine(appearance(), preferences(), covered()));
  createRenderEffect(() => {
    playbackTick?.();
    placeBrowserCues(document.getElementById("tv-video") as CueHost | null, line());
  });
}
