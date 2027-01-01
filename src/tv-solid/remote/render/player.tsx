/** @jsxImportSource @solidtv/solid */
import { TIMING_PANEL } from "../player/timing-overlay";
import { TRACK_PANEL } from "../player/track-panel-layout";
import { createMemo, For, Show, type Accessor } from "solid-js";
import { TvView } from "../../runtime";
import { Label } from "../visuals";
import { FRAME, LAYOUT } from "../layout";
import { BusySpinner, BusySurface } from "../BusySurface";
import { PlayerControlsView, SkipIntroButton } from "../PlayerControlsView";
import { SKIP_FADE, skipLabel, type SkipOffer } from "../player/skip-intro";
import { PlayerFailurePage, NOT_READY_ACTIONS } from "../PlayerFailurePage";
import { NOT_READY_HEADLINE, notReadyDescription, type NotReadyPlayback } from "../stand-in-clip";
import { sourceFailureName } from "../source-presentation";
import type { Card, Channel, PlaybackSegment, Program, TitleAction } from "../types";
import type { PlayerSnapshot } from "../../../../vendor/video/src/types";
import { overlayCaptionStyle } from "../player/caption-backing";

type PlayerTool = { id: string; label: string; x: number; width: number; icon: string };

/** Everything the player draws over the video, in the order it stacks.
 *
 * The three layers never really coexist: the skip offer belongs to the moment
 * before the controls are touched, the busy surface to loading and seeking, and
 * the controls to the rest. The skip button is the same component at the same
 * rect as the one in the control row, so it never moves between the two.
 */
export function PlayerChrome(props: {
  screen: string;
  overlay: boolean;
  overlayKind?: string;
  advancing: boolean;
  openingSource: boolean;
  initialBuffering?: boolean;
  hasPresentedFrame?: boolean;
  live?: boolean;
  liveChannel?: Channel;
  liveProgram?: Program;
  liveNow?: number;
  showControls: boolean;
  loading: boolean;
  seeking: boolean;
  buffering: boolean;
  fixingSound?: boolean;
  skipStage: SkipOffer;
  segment: PlaybackSegment | undefined;
  segments?: Accessor<readonly PlaybackSegment[]>;
  subtitleSyncStatus?: string;
  subtitleCue?: string;
  subtitleAppearance?: { fontScale: number; textColor: string; backgroundColor: string; edgeStyle?: string; lift?: number };
  deliveryBadge?: string;
  snapshot: Accessor<PlayerSnapshot | undefined>;
  action: TitleAction | undefined;
  parentCard?: Card;
  canSeek: Accessor<boolean>;
  tools: Accessor<readonly PlayerTool[]>;
  choice: Accessor<number>;
  timelineFocused: Accessor<boolean>;
  preview: Accessor<number | undefined>;
  notReady?: NotReadyPlayback;
}) {
  const player = () => props.screen === "player" && !props.overlay;
  const preparing = () => props.openingSource || !!props.initialBuffering;
  const cueStyle = createMemo(() => overlayCaptionStyle(props.subtitleAppearance));
  const cueFontSize = () => cueStyle().fontSize;
  const cueLines = () => {
    const text = props.subtitleCue?.trim() ?? "";
    if (!text) return 0;
    const rawLines = text.split(/\r?\n/);
    let total = 0;
    for (const line of rawLines) total += Math.max(1, Math.ceil(line.length / 46));
    return Math.min(3, Math.max(1, total));
  };
  const cueBoxColor = () => cueStyle().boxColor ?? "rgba(0,0,0,0)";
  const cueBoxHeight = () => Math.round(cueLines() * cueFontSize() * 1.32 + 28);
  const cueBoxBottom = () => {
    const rest = 68 + Math.round(FRAME.height * cueStyle().lift);
    const tracks = props.overlayKind === "tracks";
    const clearance = tracks ? FRAME.height - TRACK_PANEL.y + 12 : props.overlayKind === "subtitle-timing" ? FRAME.height - TIMING_PANEL.y + 18 : props.showControls ? 260 : 0;
    const bottom = FRAME.height - Math.max(rest, clearance);
    const floor = tracks ? TRACK_PANEL.y - 12 : FRAME.height / 2;
    return Math.max(bottom, floor);
  };
  const cueBoxY = () => cueBoxBottom() - cueBoxHeight();
  const presentedLive = () => props.live === true && props.hasPresentedFrame === true;
  const notReady = () => props.screen === "player" && props.notReady;
  return <>
    <Show when={notReady()}>
      {(value) => (
        <PlayerFailurePage headline={NOT_READY_HEADLINE}
          description={notReadyDescription(sourceFailureName(value().source), value().positionMillis)}
          actions={NOT_READY_ACTIONS} selected={props.choice()} />
      )}
    </Show>
    <Show when={!notReady()}>
    <Show when={props.screen === "player" && !preparing() && props.subtitleCue?.trim()}>
      <TvView shape="dense"
        x={220}
        y={cueBoxY()}
        w={1480}
        h={cueBoxHeight()}
        color={cueBoxColor()}
      >
        <For each={cueStyle().layers}>
          {(layer) => (
            <Label
              x={28 + layer.x * cueFontSize()}
              y={14 + layer.y * cueFontSize()}
              w={1424}
              align="center"
              size={cueFontSize()}
              font="Onest600"
              lineheight={1.32}
              maxwidth={1424}
              maxlines={3}
              color={layer.kind === "text" ? cueStyle().textColor : "#000000"}
              content={props.subtitleCue!.trim()}
            />
          )}
        </For>
      </TvView>
    </Show>
    <Show when={player() && props.advancing}>
      <Label x={LAYOUT.inset} y={790} size={26} content="Preparing next episode…" />
    </Show>
    <Show when={player() && !preparing() && props.subtitleSyncStatus}>
      <TvView x={LAYOUT.rightEdge - 420} y={64} w={420} h={48} color="rgba(17,17,19,.78)">
        <Label x={16} centerY={24} w={388} align="right" size={22} content={props.subtitleSyncStatus!} />
      </TvView>
    </Show>
    <Show when={player() && !props.showControls && !props.loading && !props.seeking && !preparing() && props.skipStage !== "none"}>
      <TvView alpha={props.skipStage === "button" ? 1 : 0} transition={SKIP_FADE}>
        <SkipIntroButton label={skipLabel(props.segment)} focused={props.skipStage === "button"} />
      </TvView>
    </Show>
    <Show when={props.screen === "player" && props.fixingSound && props.hasPresentedFrame &&
      ["opening", "ready", "buffering", "stopped"].includes(props.snapshot()?.state ?? "")}>
      <BusySpinner x={936} y={516} size={48} />
    </Show>
    <Show when={player() && !props.fixingSound && !preparing() && (props.seeking || ((props.loading || props.buffering) && !presentedLive()))}>
      <BusySurface label={props.seeking ? "Seeking…" : "Buffering…"} />
    </Show>
    <Show when={player() && !props.fixingSound && !preparing() && presentedLive() && (props.buffering || props.loading) && !props.seeking}>
      <BusySpinner x={936} y={516} size={48} />
    </Show>
    <Show when={player() && props.showControls && !preparing()}>
      <PlayerControlsView
        playback={{
          snapshot: props.snapshot, card: () => props.action?.card, parentCard: () => props.parentCard,
          live: () => props.live === true, liveChannel: () => props.liveChannel, liveProgram: () => props.liveProgram,
          liveNow: () => props.liveNow ?? Date.now(),
          canSeek: props.canSeek, tools: props.tools, segments: props.segments, deliveryBadge: () => props.deliveryBadge ?? "",
        }}
        focus={{ selected: props.choice, timeline: props.timelineFocused, preview: props.preview }} />
    </Show>
    </Show>
  </>;
}
