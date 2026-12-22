import type { Accessor } from "solid-js";
import type { PlayerSnapshot } from "../../../vendor/video/src/types";

/** Everything a browser session can read without looking at the canvas.
 *
 * The TV screens draw their state; a test cannot query a canvas. This surface
 * publishes exactly the facts the specs assert on — screen, focus, overlay,
 * player, picker, live — so a session can be checked in the same terms the
 * contract uses. It writes and decides nothing.
 */
const lastDataset: Record<string, string> = {};

function writeDataset(root: HTMLElement, key: string, value: string): void {
  if (lastDataset[key] === value) return;
  lastDataset[key] = value;
  root.dataset[key] = value;
}

function debugSurfaceEnabled(): boolean {
  if (typeof navigator !== "undefined" && navigator.webdriver === true) return true;
  if (typeof location === "undefined") return false;
  const params = new URLSearchParams(location.search);
  return params.get("focusdebug") === "1" || params.has("perfdebug");
}

export function publishStandaloneSurface(state: {
  screen: string;
  ready: boolean;
  focus: string;
}): void {
  const root = document.documentElement;
  writeDataset(root, "tvReady", String(state.ready));
  const videoLayer = document.getElementById("video-layer");
  if (videoLayer && videoLayer.style.display !== "none") {
    videoLayer.style.display = "none";
  }
  if (!debugSurfaceEnabled()) return;
  writeDataset(root, "tvScreen", state.screen);
  writeDataset(root, "tvOverlay", "");
  writeDataset(root, "tvFocus", state.focus);
}

export function publishTestSurface(view: Accessor<{
  screen: string;
  zone: string;
  column: number;
  row: number;
  heroAction: number;
  choice: number;
  navs: readonly { id: string }[];
  overlayKind: string | undefined;
  sources: number;
  sourceProviders: string;
  playerState: string;
  playbackError: string;
  notReady: string;
  showControls: boolean;
  heroStarted: number | undefined;
  seeking: boolean;
  snapshot: PlayerSnapshot | undefined;
  timelineFocused: boolean;
  playerLive: boolean;
  playerTools: string;
  playerAspect?: string;
  sourcePhase: string;
  sourcePreparing: boolean;
  busy: boolean;
  sourceIdentity: string;
  episode: number | undefined;
  nextStatus: string;
  nextPrepared: boolean;
  countdownRemaining: number | null | undefined;
  sourceMenu: string | undefined;
  sourceFilterFocus: boolean;
  sourceFacet: number;
  sourceMenuChoice: number;
  sourceFilter: string | undefined;
  sourceFailure: string;
  librarySort: string;
  calendarEntries: number;
  calendarMonth?: string;
  sourceStatus: string;
  ready: boolean;
  channelId: string;
  searchRow: string;
  searchRows: number;
  saver: boolean;
  liveSpread: string;
}>): void {
  const root = document.documentElement;
  const value = view();
  writeDataset(root, "tvReady", String(value.ready));
  if (value.screen !== "player") {
    const videoLayer = document.getElementById("video-layer");
    if (videoLayer && videoLayer.style.display !== "none") {
      videoLayer.style.display = "none";
    }
  }
  if (!debugSurfaceEnabled()) return;
  writeDataset(root, "tvScreen", value.screen);
  writeDataset(root, "tvNavigation", value.navs.map(item => item.id).join(","));
  writeDataset(root, "tvOverlay", value.overlayKind ?? "");
  writeDataset(root, "tvSources", String(value.sources));
  writeDataset(root, "tvSourceProviders", value.sourceProviders);
  writeDataset(root, "tvSourceChoice", String(value.choice));
  writeDataset(root, "tvPlayerState", value.playerState);
  writeDataset(root, "tvPlaybackError", value.playbackError);
  writeDataset(root, "tvNotReady", value.notReady);
  writeDataset(root, "tvPlayerControls", String(value.showControls));
  writeDataset(root, "tvHeroCycle", value.heroStarted === undefined ? "" : String(value.heroStarted));
  writeDataset(root, "tvPlayerSeeking", String(value.seeking));
  const time = value.snapshot?.time;
  writeDataset(root, "tvPlayerPosition", String(time?.positionSeconds ?? ""));
  writeDataset(root, "tvPlayerDuration", String(time?.durationSeconds ?? ""));
  const diagnostics = value.snapshot?.diagnostics;
  writeDataset(root, "tvPlayerVideoFrames", String(diagnostics?.videoFrames ?? ""));
  writeDataset(root, "tvPlayerDecodedFrames", String(diagnostics?.decodedFrames ?? ""));
  writeDataset(root, "tvPlayerPresentedFrames", String(diagnostics?.presentedFrames ?? ""));
  writeDataset(root, "tvPlayerPresentedPosition", String(diagnostics?.presentedPositionSeconds ?? ""));
  writeDataset(root, "tvPlayerVideoProgress", diagnostics?.videoFrameProgress ?? "");
  writeDataset(root, "tvPlayerTimelineFocus", String(value.timelineFocused));
  writeDataset(root, "tvPlayerLive", String(value.playerLive));
  // The row's order, so a session can reach a control by name instead of by
  // counting presses.
  writeDataset(root, "tvPlayerTools", value.playerTools);
  if (value.playerAspect !== undefined) {
    writeDataset(root, "tvPlayerAspect", value.playerAspect);
  }
  writeDataset(root, "tvSourcePhase", value.sourcePhase);
  writeDataset(root, "tvSourcePreparing", String(value.sourcePreparing));
  writeDataset(root, "tvPlayerBusy", String(value.busy));
  writeDataset(root, "tvSourceIdentity", value.sourceIdentity);
  writeDataset(root, "tvPlayerEpisode", String(value.episode ?? ""));
  writeDataset(root, "tvNextStatus", value.nextStatus);
  writeDataset(root, "tvNextPrepared", String(value.nextPrepared));
  writeDataset(root, "tvAutoplayCountdown", String(value.countdownRemaining ?? ""));
  writeDataset(root, "tvSourceMenu", value.sourceMenu ?? "");
  writeDataset(root, "tvSourceFilterFocus", String(value.sourceFilterFocus));
  writeDataset(root, "tvSourceFacet", String(value.sourceFacet));
  writeDataset(root, "tvSourceMenuChoice", String(value.sourceMenuChoice));
  writeDataset(root, "tvSourceFilter", value.sourceFilter ?? "");
  writeDataset(root, "tvSourceFailure", value.sourceFailure);
  writeDataset(root, "tvLibrarySort", value.librarySort);
  writeDataset(root, "tvCalendarEntries", String(value.calendarEntries));
  if (value.calendarMonth !== undefined) {
    writeDataset(root, "tvCalendarMonth", value.calendarMonth);
  }
  // The picker's own state, so a session can be checked without reading the
  // canvas: the status line and the empty state are drawn, not queried.
  writeDataset(root, "tvSourceStatus", value.sourceStatus);
  writeDataset(root, "tvChannelId", value.channelId);
  writeDataset(root, "tvSearchRow", value.searchRow);
  writeDataset(root, "tvSearchRows", String(value.searchRows));
  writeDataset(root, "tvFocus", value.zone === "confirmation"
    ? `confirmation:${value.row}:${value.column}`
    : `${value.zone}:${value.column}:${value.row}:${value.heroAction}:${value.choice}`);
  writeDataset(root, "tvSaver", String(value.saver));
  // The Live page's own state: the empty, loading and failed forms are not all
  // visible as copy on screen.
  writeDataset(root, "tvLiveSpread", value.liveSpread);
}
