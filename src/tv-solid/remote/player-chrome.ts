import { createEffect, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import { SKIP_BUTTON } from "./player/skip-intro";
import type { VideoAspectMode } from "./player/video-aspect";
import { LAYOUT } from "./layout";

/** Whether a player session is a live channel rather than a VOD title. The
 * lease kind is authoritative once playback exists; before the first snapshot
 * the active channel or card identity answers for the chrome. */
export function isLivePlayback(
  snapshot: { kind?: string | null } | undefined,
  kind?: string | null,
  channel?: string | null,
): boolean {
  const normalized = kind?.toLowerCase();
  return !!channel || snapshot?.kind === "live" ||
    normalized === "live" || normalized === "channel";
}

export const compactPlayer = typeof (globalThis as any).__SolidTVRokuRenderer === "undefined";
export const transportSize = 72;
const expandedWidths: Record<string, number> = {
  primary: 162, tracks: 282, aspect: 132, episodes: 194, sources: 168,
  next: 240, skip: SKIP_BUTTON.width,
};
export function expandedWidth(id: string) {
  return expandedWidths[id] ?? transportSize;
}
export function primaryWidth(focused: boolean) {
  if (!compactPlayer) return 160;
  return focused ? expandedWidth("primary") : transportSize;
}

export interface PlayerButton { id: string; label: string }
export interface PlayerTool extends PlayerButton { x: number; width: number; icon: string }
export interface PlayerButtonBounds { x: number; width: number }

function reuseKeyed<T extends { id: string }>(previous: readonly T[] | undefined, next: T[], equal: (a: T, b: T) => boolean): T[] {
  if (!previous) return next;
  const old = new Map(previous.map(item => [item.id, item]));
  const reused = next.map(item => {
    const prior = old.get(item.id);
    return prior && equal(prior, item) ? prior : item;
  });
  return previous.length === reused.length && reused.every((item, index) => item === previous[index])
    ? previous as T[]
    : reused;
}

/** The player's chrome: the control row's buttons, their geometry, and the
 * auto-hide clock.
 *
 * The row is one list with two layout groups. Play, Episodes, Tracks and Source
 * flow from the inset; Next episode and Skip are laid out from the right edge,
 * because they belong to a *moment* (the end of an episode, its opening) rather
 * than to the row's order. Skip keeps one rect whether the chrome is showing it
 * or the hidden-chrome button is.
 */
export function createPlayerChrome(options: {
  screen: Accessor<string>;
  overlay: Accessor<unknown>;
  choice: Accessor<number>;
  setChoice: Setter<number>;
  seek: Accessor<number | undefined>;
  setSeek: Setter<number | undefined>;
  setShowControls: Setter<boolean>;
  live?: Accessor<boolean>;
  canPause: Accessor<boolean>;
  canSeek: Accessor<boolean>;
  canEpisodes: Accessor<boolean>;
  canTracks: Accessor<boolean>;
  canChangeSource: Accessor<boolean>;
  canAspect?: Accessor<boolean>;
  aspectMode?: Accessor<VideoAspectMode>;
  nextAvailable: Accessor<boolean>;
  segment: Accessor<unknown>;
  skipEnabled: Accessor<boolean>;
  skipText: () => string;
  seekBusy: Accessor<boolean>;
  pauseRequested: Accessor<boolean>;
  loading: Accessor<boolean>;
  error: Accessor<string>;
  playing: Accessor<boolean>;
}) {
  const [timelineFocused, setTimelineFocused] = createSignal(true);
  const controls = createMemo(() => {
    const segment = options.segment();
    const canSeek = options.canSeek();
    const skip = !!segment && canSeek && options.skipEnabled();
    return {
      live: options.live?.() === true,
      canPause: options.canPause(),
      canSeek,
      canEpisodes: options.canEpisodes(),
      canTracks: options.canTracks(),
      canChangeSource: options.canChangeSource(),
      canAspect: options.canAspect?.() === true,
      aspectFill: options.aspectMode?.() === "fill",
      nextAvailable: options.nextAvailable(),
      skipLabel: skip ? options.skipText() : "",
    };
  }, undefined, {
    equals: (a, b) => a.live === b.live && a.canPause === b.canPause && a.canSeek === b.canSeek &&
      a.canEpisodes === b.canEpisodes && a.canTracks === b.canTracks &&
      a.canChangeSource === b.canChangeSource && a.canAspect === b.canAspect &&
      a.aspectFill === b.aspectFill && a.nextAvailable === b.nextAvailable &&
      a.skipLabel === b.skipLabel,
  });
  const buttons = createMemo((previous: PlayerButton[] | undefined): PlayerButton[] => {
    const value = controls();
    const next = value.live
      ? [
          // Android TV live policy: no Pause, seek bar, Episodes, Next or Aspect.
          // Audio & subtitles is the first focus stop when tracks exist.
          ...(value.canTracks ? [{ id: "tracks", label: "Audio & subtitles" }] : []),
          ...(value.canChangeSource ? [{ id: "sources", label: "Source" }] : []),
        ]
      : [
          { id: value.canPause || value.canSeek ? "timeline" : "status", label: "" },
          ...(value.canEpisodes ? [{ id: "episodes", label: "Episodes" }] : []),
          ...(value.canTracks ? [{ id: "tracks", label: "Audio & subtitles" }] : []),
          ...(value.canChangeSource ? [{ id: "sources", label: "Source" }] : []),
          ...(value.canAspect
            ? [{ id: "aspect", label: value.aspectFill ? "Fill" : "Fit" }]
            : []),
          ...(value.nextAvailable ? [{ id: "next", label: "Next episode" }] : []),
          // Skip is a control-row button like Next episode: last, at the far right, so
          // it is one button in one place whatever the chrome does.
          ...(value.skipLabel ? [{ id: "skip", label: value.skipLabel }] : []),
        ];
    return reuseKeyed(previous, next, (a, b) => a.id === b.id && a.label === b.label);
  });
  const tools = createMemo((previous: PlayerTool[] | undefined): PlayerTool[] => {
    const live = controls().live;
    const focused = compactPlayer && !live && !timelineFocused() ? options.choice() : -1;
    let left = live ? LAYOUT.inset : LAYOUT.inset + primaryWidth(focused === 0) + LAYOUT.controlGap;
    const laid = (live ? buttons() : buttons().slice(1)).map((button, index) => {
      if (button.id === "skip" || button.id === "next")
        return { ...button, x: 0, width: expandedWidth(button.id), icon: "" };
      const width = compactPlayer && !live
        ? focused === index + 1 ? expandedWidth(button.id) : transportSize
        : button.id === "tracks" ? 304 : button.id === "aspect" ? 148 : 228;
      const icon = button.id === "episodes"
        ? "episodes"
        : button.id === "tracks"
          ? "audio"
          : button.id === "aspect"
            ? (button.label === "Fill" ? "fill" : "fit")
            : "settings";
      const tool = { ...button, x: left, width, icon };
      left += width + LAYOUT.controlGap;
      return tool;
    });
    let edge = LAYOUT.rightEdge;
    for (let index = laid.length - 1; index >= 0; index--) {
      if (laid[index].id !== "skip" && laid[index].id !== "next") continue;
      edge -= laid[index].width;
      laid[index].x = edge;
      edge -= LAYOUT.controlGap;
    }
    return reuseKeyed(previous, laid, (a, b) =>
      a.id === b.id && a.label === b.label && a.x === b.x && a.width === b.width && a.icon === b.icon);
  });
  const buttonBounds = createMemo((previous: PlayerButtonBounds[] | undefined): PlayerButtonBounds[] => {
    const next = controls().live
      ? tools().map(tool => ({ x: tool.x, width: tool.width }))
      : [{ x: LAYOUT.inset, width: primaryWidth(!timelineFocused() && options.choice() === 0) }, ...tools().map(tool => ({ x: tool.x, width: tool.width }))];
    if (!previous || previous.length !== next.length) return next;
    const reused = next.map((bounds, index) =>
      previous[index].x === bounds.x && previous[index].width === bounds.width ? previous[index] : bounds);
    return reused.every((bounds, index) => bounds === previous[index]) ? previous : reused;
  });
  // Keep the selection inside the row: a segment ending removes Skip, and a
  // lease that cannot seek removes the timeline. Live streams never focus the
  // invisible seek bar: their first stop is Audio & subtitles.
  createEffect(() => {
    const value = controls();
    const count = buttons().length;
    if (options.screen() === "player" && !options.overlay() && options.choice() >= count)
      options.setChoice(Math.max(0, count - 1));
    if (value.live || !value.canSeek) {
      if (timelineFocused()) setTimelineFocused(false);
      if (options.seek() !== undefined) options.setSeek(undefined);
    }
  });

  let hideAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function hideControls(activity = true) {
    if (activity || !hideAt) hideAt = Date.now() + 5000;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!options.error() && !options.overlay() && !options.seekBusy() && !options.pauseRequested() &&
        !options.loading() && options.playing())
        options.setShowControls(false);
    }, Math.max(0, hideAt - Date.now()));
  }
  // A timer armed during buffering used to give up and never re-arm. Re-arm on
  // every transition back to playing so the chrome always clears itself.
  const canAutoHide = createMemo(() =>
    options.screen() === "player" && !options.overlay() && options.playing() &&
    !options.seekBusy() && !options.pauseRequested() && !options.loading() && !options.error());
  createEffect(() => {
    // Memo equality keeps position/buffer snapshots from rearming this timer.
    if (canAutoHide()) hideControls(false);
    else clearTimeout(timer);
  });
  const cancelHide = () => clearTimeout(timer);
  return { buttons, tools, buttonBounds, timelineFocused, setTimelineFocused, hideControls, canAutoHide, cancelHide };
}

export type PlayerChrome = ReturnType<typeof createPlayerChrome>;
