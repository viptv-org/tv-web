import type { Accessor, Setter } from "solid-js";
import type { PlayerSnapshot } from "../../../../vendor/video/src/types";
import type { RemotePlayback } from "../playback";
import type { PlaybackSegment, TitleAction } from "../types";
import type { PlayIntent } from "../source-picker/intent-types";
import { skipSegment } from "../player/skip-intro";

const SEEK_DEBOUNCE_MS = 350;

export function createPlayerMediaKeys(options: {
  player: Pick<RemotePlayback, "player" | "seek">; snapshot: Accessor<PlayerSnapshot | undefined>; actions: Accessor<RemotePlayback["actions"]>;
  active: Accessor<TitleAction | undefined>; seeking: {current: Accessor<boolean>; set: Setter<boolean>};
  preview?: {current: Accessor<number | undefined>; set: Setter<number | undefined>};
  revealEnded: () => boolean; play: PlayIntent;
  setPlaying: (playing: boolean) => Promise<void>;
  chrome: {show: Setter<boolean>; hide: () => void};
  segments: {clear: () => void; refresh: () => Promise<void>; active: Accessor<PlaybackSegment | undefined>; skipEnabled: Accessor<boolean>};
  fail: (error: unknown) => void;
}) {
  const {player, snapshot, actions: playerActions, active: activeAction, revealEnded: revealEndedControls, play: playIntent, fail} = options;
  const {current: seeking, set: setSeeking} = options.seeking;
  const {show: setShowControls, hide: hideControls} = options.chrome;
  const {clear: clearSegments, refresh: refreshPlaybackSegments} = options.segments;
  let seekTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingTarget: number | undefined;
  const cancel = () => {
    if (seekTimer !== undefined) {
      clearTimeout(seekTimer);
      seekTimer = undefined;
    }
    if (pendingTarget !== undefined) {
      pendingTarget = undefined;
      options.preview?.set(undefined);
    }
  };
  const handler = (event: KeyboardEvent) => {
    if (
      ["MediaPlayPause", "MediaPlay", "MediaPause", " "].includes(
        event.key,
      ) ||
      [10252, 415, 19].includes(event.keyCode)
    ) {
      event.preventDefault();
      if (event.repeat) return true;
      cancel();
      if (revealEndedControls()) return true;
      if (snapshot()?.state === "ended") {
        const pause = event.key === "MediaPause" || event.keyCode === 19;
        if (!pause && playerActions().restart && activeAction())
          void playIntent(activeAction()!.card, false, true).catch(fail);
        return true;
      }
      if (!playerActions().pause) return true;
      // The remote's play key skips the segment it is offered for; a bare
      // pause key still pauses, and Space keeps its browser meaning.
      const skip = options.segments.active();
      if (skip && options.segments.skipEnabled() && playerActions().seek &&
        event.key !== "MediaPause" && event.keyCode !== 19 && event.key !== " ") {
        void skipSegment(skip, {
          seek: player.seek.bind(player),
          clearSegments, refreshSegments: refreshPlaybackSegments,
          seeking: setSeeking, showControls: setShowControls, hideControls,
        }).catch(fail);
        return true;
      }
      const play =
        event.key === "MediaPlay" ||
        event.keyCode === 415 ||
        (!(["MediaPause"].includes(event.key) || event.keyCode === 19) &&
          snapshot()?.state !== "playing");
      void options.setPlaying(play).catch(fail);
      return true;
    }
    if (
      ["MediaFastForward", "MediaRewind"].includes(event.key) ||
      [412, 417].includes(event.keyCode)
    ) {
      event.preventDefault();
      if (event.repeat || revealEndedControls() || !playerActions().seek || seeking()) return true;
      const direction =
        event.key === "MediaRewind" || event.keyCode === 412 ? -1 : 1;
      const currentPos = snapshot()?.time.positionSeconds ?? 0;
      const base = pendingTarget ?? options.preview?.current() ?? currentPos;
      const duration = Number(snapshot()?.time.durationSeconds);
      const raw = base + direction * 10;
      const position = Math.max(
        0,
        Number.isFinite(duration) && duration > 0
          ? Math.min(duration, raw)
          : raw,
      );
      if (pendingTarget === undefined && Math.abs(position - currentPos) < 0.5)
        return true;
      pendingTarget = position;
      options.preview?.set(position);
      setShowControls(true);
      if (seekTimer !== undefined) clearTimeout(seekTimer);
      seekTimer = setTimeout(() => {
        seekTimer = undefined;
        const commit = pendingTarget;
        pendingTarget = undefined;
        options.preview?.set(undefined);
        if (commit === undefined || !playerActions().seek) return;
        if (Math.abs(commit - (snapshot()?.time.positionSeconds ?? 0)) < 0.5) {
          hideControls();
          return;
        }
        setSeeking(true);
        clearSegments();
        void player
          .seek(commit)
          .then(() => void refreshPlaybackSegments())
          .catch(fail)
          .finally(() => {
            setSeeking(false);
            hideControls();
          });
      }, SEEK_DEBOUNCE_MS);
      return true;
    }
    return false;
  };
  return Object.assign(handler, { cancel });
}
