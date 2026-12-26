import { onCleanup } from "solid-js";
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
type CueState = { line: number | null; watched: boolean; tracks: WeakSet<object> };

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

export function placeBrowserCues(video: { textTracks?: BrowserTracks; currentTime?: number } | null | undefined, line: number | null): void {
  const tracks = video?.textTracks;
  if (!tracks) return;
  const host = video as { __viptvCues?: CueState };
  const state = host.__viptvCues ?? (host.__viptvCues = { line: null, watched: false, tracks: new WeakSet() });
  state.line = line;
  const active = (cue: BrowserCue) => {
    const time = Number(video?.currentTime);
    return Number.isFinite(time) && time >= Number(cue.startTime ?? NaN) && time < Number(cue.endTime ?? NaN);
  };
  const apply = (track: BrowserTrack, cues: ArrayLike<BrowserCue> | null | undefined) => {
    for (const cue of Array.from(cues ?? [])) {
      if (cue.line === "auto") cue.viptvLifted = true;
      if (!cue.viptvLifted) continue;
      const target = state.line === null ? "auto" : state.line;
      if (cue.line === target) continue;
      const reflow = active(cue) && typeof track.removeCue === "function" && typeof track.addCue === "function";
      if (reflow) { try { track.removeCue!(cue); } catch {} }
      try { cue.line = target; } catch {}
      if (reflow) { try { track.addCue!(cue); } catch {} }
    }
  };
  const follow = (track: BrowserTrack | undefined) => {
    if (!track || state.tracks.has(track)) return;
    state.tracks.add(track);
    apply(track, track.cues);
    track.addEventListener?.("cuechange", () => apply(track, track.activeCues));
  };
  if (!state.watched) {
    state.watched = true;
    tracks.addEventListener?.("addtrack", event => follow(event.track));
  }
  for (const track of Array.from(tracks)) {
    follow(track);
    apply(track, track.cues);
  }
}

export function applyCaptionAppearance(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined, covered = 0) {
  const nativeAppearance = (globalThis as any).__viptvApplyCaptionAppearance;
  if (typeof nativeAppearance === "function") {
    nativeAppearance(appliedCaptionAppearance(appearance, preferencesValue));
    return;
  }
  let style = document.getElementById("tv-caption-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "tv-caption-style";
    document.head.append(style);
  }
  style.textContent = `#tv-video::cue { ${browserCaptionDeclarations(appearance, preferencesValue)}; }`;
  placeBrowserCues(document.getElementById("tv-video") as unknown as { textTracks?: BrowserTracks } | null, browserCueLine(appearance as CaptionAppearanceInput | undefined, preferencesValue as CaptionPreferenceInput | undefined, covered));
  onCleanup(() => style?.remove());
}
