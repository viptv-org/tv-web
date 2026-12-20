/** @jsxImportSource @solidtv/solid */
import { For, Index, Show, type Accessor } from "solid-js";
import { TvView } from "../runtime";
import { Button, Label, palette } from "./visuals";
import { bufferedSegments, timelineSegments } from "./playerTimeline";
import { clockTime as clock } from "./time";
import { playerScrimSource } from "./tv-artwork.generated";
import type { Card, PlaybackSegment } from "./types";
import { SKIP_BUTTON } from "./player/skip-intro";
import { CONTENT_WIDTH, LAYOUT } from "./layout";
import type { PlayerSnapshot } from "../../../vendor/video/src/types";

interface PlayerTool { id: string; label: string; x: number; width: number; icon: string }
interface PlaybackChrome {
  snapshot: Accessor<PlayerSnapshot | undefined>;
  card: Accessor<Card | undefined>;
  live?: Accessor<boolean>;
  canSeek: Accessor<boolean>;
  tools: Accessor<readonly PlayerTool[]>;
  segments?: Accessor<readonly PlaybackSegment[]>;
  deliveryBadge?: Accessor<string>;
}
const segmentColor = (kind: PlaybackSegment["kind"]) =>
  kind === "recap" ? palette.segmentRecap : kind === "credits" ? palette.segmentCredits : palette.segmentIntro;
interface PlayerFocus { selected: Accessor<number>; timeline: Accessor<boolean>; preview: Accessor<number | undefined> }

/** The skip affordance, wherever it is drawn: bottom right of the control row,
 * with the remote's real focus ring. */
export function SkipIntroButton(props: { label: string; focused: boolean }) {
  return <TvView x={SKIP_BUTTON.x} y={SKIP_BUTTON.y}>
    <Button x={0} y={0} w={SKIP_BUTTON.width} h={SKIP_BUTTON.height} label={props.label} focused={props.focused} />
  </TvView>;
}

export function PlayerControlsView(props: { playback: PlaybackChrome; focus: PlayerFocus }) {
  const timelineFraction = () => Math.max(0, Math.min(1,
    (props.focus.preview() ?? props.playback.snapshot()?.time.positionSeconds ?? 0) / (props.playback.snapshot()?.time.durationSeconds || 1)));
  return <>
    <TvView nativePaintBand="scrim" w={1920} h={1080} src={playerScrimSource()} preload />
    <Show when={props.playback.live?.()}>
      <TvView shape="dense" x={LAYOUT.inset} y={64} w={64} h={30} color="#FF5A4E">
        <Label w={64} centerY={15} align="center" size={18} font="Onest700" content="LIVE" />
      </TvView>
    </Show>
    <Label
      x={props.playback.live?.() ? LAYOUT.inset + 78 : LAYOUT.inset}
      y={64}
      size={30}
      maxwidth={props.playback.live?.() ? CONTENT_WIDTH - 78 : undefined}
      maxlines={1}
      font="Onest700"
      content={props.playback.card()?.title ?? ""}
    />
    <Label
      x={LAYOUT.inset}
      y={110}
      size={24}
      maxwidth={props.playback.live?.() ? CONTENT_WIDTH - 360 : undefined}
      maxlines={1}
      content={
        props.playback.card()?.subtitle?.trim() ||
        (props.playback.live?.() ? "Live TV" : "")
      }
      color={palette.body}
    />
    <Show when={props.playback.deliveryBadge?.()}>
      <Label
        x={LAYOUT.rightEdge - 360}
        y={110}
        w={360}
        align="right"
        size={22}
        content={props.playback.deliveryBadge!()}
        color={palette.body}
      />
    </Show>
    <Show when={props.playback.canSeek() && !props.playback.live?.()}>
      <TvView
        x={LAYOUT.inset}
        y={LAYOUT.timeline}
        w={CONTENT_WIDTH}
        h={8}
        color="rgba(255,255,255,.14)"
      />
      {/* The buffer needs its own node: a For created after the played
          fill would append its quads over it. */}
      <TvView x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={8}>
        <Index
          each={bufferedSegments(
            props.playback.snapshot()?.time.bufferedRanges,
            props.playback.snapshot()?.time.durationSeconds,
          )}
        >
          {(segment) => (
            <TvView
              x={CONTENT_WIDTH * segment().left}
              y={0}
              w={CONTENT_WIDTH * segment().width}
              h={8}
              color={palette.buffered}
            />
          )}
        </Index>
      </TvView>
      <TvView
        x={LAYOUT.inset}
        y={LAYOUT.timeline}
        w={
          CONTENT_WIDTH *
          Math.min(
            1,
            (props.playback.snapshot()?.time.positionSeconds ?? 0) /
              (props.playback.snapshot()?.time.durationSeconds || 1),
          )
        }
        h={8}
        color={palette.accent}
      />
      <TvView x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={8}>
        <Index
          each={timelineSegments(
            props.playback.segments?.(),
            props.playback.snapshot()?.time.durationSeconds,
          )}
        >
          {(marker) => (
            <TvView
              x={CONTENT_WIDTH * marker().left}
              y={0}
              w={Math.max(4, CONTENT_WIDTH * marker().width)}
              h={8}
              color={segmentColor(marker().kind)}
            />
          )}
        </Index>
      </TvView>
      <Show when={props.focus.timeline()}>
        <TvView shape="pill" x={LAYOUT.inset + CONTENT_WIDTH * timelineFraction() - 6} y={930} w={12} h={20} color={palette.text} />
      </Show>
      <Show when={props.focus.preview() !== undefined}>
        <TvView shape="dense" x={Math.max(LAYOUT.inset, Math.min(LAYOUT.rightEdge - 120, LAYOUT.inset + CONTENT_WIDTH * timelineFraction() - 60))} y={878} w={120} h={44} color={palette.surface}>
          <Label centerY={22} w={120} align="center" size={22} font="Onest700" content={clock(props.focus.preview() ?? 0)} />
        </TvView>
      </Show>
      <Label
        x={LAYOUT.inset}
        y={970}
        size={22}
        content={clock(props.playback.snapshot()?.time.positionSeconds ?? 0)}
      />
      <Label
        x={1660}
        y={970}
        w={164}
        align="right"
        size={22}
        content={`−${clock(Math.max(0, (props.playback.snapshot()?.time.durationSeconds ?? 0) - (props.playback.snapshot()?.time.positionSeconds ?? 0)))}`}
      />
    </Show>
    <Show when={props.focus.preview() === undefined}>
    <Show when={!props.playback.live?.()}>
      <Button
        x={LAYOUT.inset}
        y={LAYOUT.controlRow}
        w={160}
        h={56}
        icon={props.playback.snapshot()?.state === "playing" ? "pause" : "play"}
        iconSize={22}
        label={props.playback.snapshot()?.state === "playing" ? "Pause" : "Play"}
        focused={props.focus.selected() === 0 && !props.focus.timeline()}
      />
    </Show>
    <For each={props.playback.tools()}>
      {(button, index) => (
        button.id === "skip"
          ? <SkipIntroButton label={button.label} focused={props.focus.selected() === index() + (props.playback.live?.() ? 0 : 1)} />
          : <Button
              x={button.x}
              y={LAYOUT.controlRow}
              w={button.width}
              h={56}
              label={button.label}
              icon={button.icon}
              iconSize={22}
              focused={props.focus.selected() === index() + (props.playback.live?.() ? 0 : 1)}
            />
      )}
    </For>
    </Show>

  </>;
}
