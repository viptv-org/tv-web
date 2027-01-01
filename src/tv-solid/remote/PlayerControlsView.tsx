/** @jsxImportSource @solidtv/solid */
import { For, Index, Show, createMemo, type Accessor } from "solid-js";
import { TvView, measureTvText } from "../runtime";
import { Button, Label, icon, palette } from "./visuals";
import { ChannelEmblem, channelEmblemSources } from "./ChannelEmblem";
import { compactPlayer, transportSize } from "./player-chrome";
import { PlaybackBrand } from "./PlaybackPreparation";
import { createClockLayer } from "./player/clock-layer";
import { TransportLayer } from "./player/transport-layer";
import { BAR, CLOCK, THUMB, bufferedSegments, timelineSegments } from "./playerTimeline";
import { liveHeaderInfo } from "./player/live-header";
import { clockTime as clock } from "./time";
import { playerScrimSource } from "./tv-artwork.generated";
import type { Card, Channel, PlaybackSegment, Program } from "./types";
import { SKIP_BUTTON } from "./player/skip-intro";
import { CONTENT_WIDTH, LAYOUT } from "./layout";
import type { PlayerSnapshot } from "../../../vendor/video/src/types";

interface PlayerTool { id: string; label: string; x: number; width: number; icon: string }
interface PlaybackChrome {
  snapshot: Accessor<PlayerSnapshot | undefined>;
  card: Accessor<Card | undefined>;
  parentCard?: Accessor<Card | undefined>;
  live?: Accessor<boolean>;
  liveChannel?: Accessor<Channel | undefined>;
  liveProgram?: Accessor<Program | undefined>;
  liveNow?: Accessor<number>;
  canSeek: Accessor<boolean>;
  tools: Accessor<readonly PlayerTool[]>;
  segments?: Accessor<readonly PlaybackSegment[]>;
  deliveryBadge?: Accessor<string>;
}
const segmentColor = (kind: PlaybackSegment["kind"]) =>
  kind === "recap" ? palette.segmentRecap : kind === "credits" ? palette.segmentCredits : palette.segmentIntro;
interface PlayerFocus { selected: Accessor<number>; timeline: Accessor<boolean>; preview: Accessor<number | undefined> }

const LIVE_RED = "#FF5A4E";

export function SkipIntroButton(props: { label: string; focused: boolean }) {
  const ink = () => props.focused ? "#111113" : palette.text;
  if (compactPlayer) return <TvView shape="pill" x={SKIP_BUTTON.x} y={LAYOUT.controlRow - 8}
    w={SKIP_BUTTON.width} h={transportSize} color={props.focused ? palette.text : "rgba(255,255,255,.13)"}>
    <TvView x={23} y={23} w={26} h={26} src={icon("player-skip", false, 1.95, "#FFFFFF")} color={ink()} />
    <Label x={63} centerY={transportSize / 2} size={23} font="Onest700" maxlines={1}
      maxwidth={SKIP_BUTTON.width - 78} color={ink()} content={props.label} />
  </TvView>;
  return <TvView x={SKIP_BUTTON.x} y={SKIP_BUTTON.y}>
    <Button x={0} y={0} w={SKIP_BUTTON.width} h={SKIP_BUTTON.height} label={props.label} focused={props.focused} />
  </TvView>;
}

const CHROME_TITLE_Y = 64;
const CHROME_LINE_SIZE = 30;
const CHROME_SUBTITLE_Y = 110;
const CHROME_RIGHT_WIDTH = 360;
const LIVE_EMBLEM_W = 84;
const LIVE_EMBLEM_H = 52;
const LIVE_EMBLEM_GAP = 18;

export function PlayerControlsView(props: { playback: PlaybackChrome; focus: PlayerFocus }) {
  const duration = createMemo(() => props.playback.snapshot()?.time.durationSeconds ?? 0);
  const position = createMemo(() => props.playback.snapshot()?.time.positionSeconds ?? 0);
  const elapsedSecond = createMemo(() => Math.floor(position()));
  const remainingSecond = createMemo(() => Math.max(0, Math.floor(duration() - position())));
  const fraction = (seconds: number) => Math.max(0, Math.min(1, seconds / (duration() || 1)));
  const timelineFraction = () => fraction(props.focus.preview() ?? position());
  const buffered = createMemo(() => props.playback.snapshot()?.time.bufferedRanges, undefined, {
    equals: (a, b) => a === b || (!!a && !!b && a.length === b.length &&
      a.every((range, i) => range.start === b[i].start && range.end === b[i].end)),
  });
  const playing = createMemo(() => props.playback.snapshot()?.state === "playing");
  const live = () => props.playback.live?.() === true;
  const seekable = createMemo(() => props.playback.canSeek() && !live());
  const played = createMemo(() => seekable() ? Math.round(CONTENT_WIDTH * fraction(position())) : 0);
  const ranges = createMemo(() => seekable() ? bufferedSegments(buffered(), duration()) : []);
  const markers = createMemo(() => seekable() ? timelineSegments(props.playback.segments?.(), duration()) : []);
  const clockLayer = createClockLayer({
    enabled: () => compactPlayer && playing() && seekable() &&
      props.focus.preview() === undefined && duration() > 0,
    focused: () => props.focus.timeline(),
    elapsed: elapsedSecond, remaining: remainingSecond, played, buffered: ranges, markers, markerColor: segmentColor,
  });
  const liveCard = createMemo(() => props.playback.liveChannel?.()?.card ?? props.playback.card());
  const liveHasEmblem = createMemo(() => channelEmblemSources(liveCard()).length > 0);
  const liveHeader = createMemo(() =>
    liveHeaderInfo(props.playback.card(), props.playback.liveChannel?.(), props.playback.liveProgram?.(), props.playback.liveNow?.()),
  );
  const liveFillWidth = createMemo(() => Math.max(12, Math.round(CONTENT_WIDTH * liveHeader().progress)));
  const liveTextX = () => LAYOUT.inset + (liveHasEmblem() ? LIVE_EMBLEM_W + LIVE_EMBLEM_GAP : 0);
  const liveTextWidth = () =>
    CONTENT_WIDTH - (liveHasEmblem() ? LIVE_EMBLEM_W + LIVE_EMBLEM_GAP : 0) -
    (props.playback.deliveryBadge?.() ? CHROME_RIGHT_WIDTH + 24 : 0);

  const titleText = () => props.playback.card()?.title ?? "";
  const subtitleWidth = () =>
    live() || props.playback.deliveryBadge?.()
      ? CONTENT_WIDTH - CHROME_RIGHT_WIDTH
      : CONTENT_WIDTH;
  const titleHeight = (maxlines: number) =>
    measureTvText({
      content: titleText(),
      font: "Onest700",
      size: CHROME_LINE_SIZE,
      maxwidth: CONTENT_WIDTH,
      maxlines,
    }).h;
  const subtitleY = createMemo(
    () => compactPlayer ? CHROME_TITLE_Y :
      CHROME_SUBTITLE_Y + Math.max(0, titleHeight(2) - titleHeight(1)),
  );
  return <>
    <TvView nativePaintBand="scrim" w={1920} h={1080} src={playerScrimSource()} preload />
    <Show when={live()}>
      <Show when={liveHasEmblem()}>
        <ChannelEmblem card={liveCard()} x={LAYOUT.inset} y={60} w={LIVE_EMBLEM_W} h={LIVE_EMBLEM_H} shape="dense" size={18} />
      </Show>
      <Label
        x={liveTextX()}
        y={liveHeader().subline ? 56 : 68}
        size={34}
        maxwidth={liveTextWidth()}
        maxlines={1}
        font="Onest700"
        content={liveHeader().headline}
      />
      <Show when={liveHeader().subline}>
        <Label
          x={liveTextX()}
          y={100}
          size={22}
          maxwidth={liveTextWidth()}
          maxlines={1}
          font="Onest500"
          content={liveHeader().subline}
          color={palette.body}
        />
      </Show>
    </Show>
    <Show when={compactPlayer && !live()}>
      <PlaybackBrand card={props.playback.card()} parentCard={props.playback.parentCard?.()}
        x={LAYOUT.inset} infoWidth={subtitleWidth()} />
    </Show>
    <Show when={!compactPlayer && !live()}>
      <Label
        x={LAYOUT.inset}
        y={CHROME_TITLE_Y}
        size={CHROME_LINE_SIZE}
        maxwidth={CONTENT_WIDTH}
        maxlines={2}
        font="Onest700"
        content={titleText()}
      />
      <Label
        x={LAYOUT.inset}
        y={subtitleY()}
        size={24}
        maxwidth={subtitleWidth()}
        maxlines={1}
        content={props.playback.card()?.subtitle?.trim() || ""}
        color={palette.body}
      />
    </Show>
    <Show when={props.playback.deliveryBadge?.()}>
      <Label
        x={LAYOUT.rightEdge - CHROME_RIGHT_WIDTH}
        y={live() ? CHROME_TITLE_Y : subtitleY()}
        w={CHROME_RIGHT_WIDTH}
        maxlines={1}
        align="right"
        size={22}
        content={props.playback.deliveryBadge!()}
        color={palette.body}
      />
    </Show>
    <Show when={live()}>
      <TvView shape="pill" x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={BAR.height} color={BAR.track} />
      <TvView shape="pill" x={LAYOUT.inset} y={LAYOUT.timeline} w={liveFillWidth()} h={BAR.height} color={LIVE_RED} />
      <TvView shape="pill" x={Math.min(LAYOUT.rightEdge - 12, LAYOUT.inset + liveFillWidth() - 6)} y={LAYOUT.timeline - 2} w={12} h={12} color={LIVE_RED} />
      <TvView shape="pill" x={LAYOUT.inset} y={CLOCK.y + 9} w={8} h={8} color={LIVE_RED} />
      <Label x={LAYOUT.inset + 16} y={CLOCK.y} size={20} font="Onest700" content="LIVE" color={palette.text} />
      <Show when={liveHeader().endsText}>
        <Label x={CLOCK.right} y={CLOCK.y} w={CLOCK.width} align="right" size={CLOCK.size}
          content={liveHeader().endsText} color={palette.body} />
      </Show>
    </Show>
    <Show when={seekable()}>
      <Show when={!clockLayer()}>
        <TvView x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={BAR.height} color={BAR.track} />
        {/* The buffer needs its own node: a For created after the played
            fill would append its quads over it. */}
        <TvView x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={BAR.height}>
          <Index
            each={ranges()}
          >
            {(segment) => (
              <TvView
                x={CONTENT_WIDTH * segment().left}
                y={0}
                w={CONTENT_WIDTH * segment().width}
                h={BAR.height}
                color={palette.buffered}
              />
            )}
          </Index>
        </TvView>
        <TvView
          x={LAYOUT.inset}
          y={LAYOUT.timeline}
          w={played()}
          h={BAR.height}
          color={palette.accent}
        />
        <TvView x={LAYOUT.inset} y={LAYOUT.timeline} w={CONTENT_WIDTH} h={BAR.height}>
          <Index
            each={markers()}
          >
            {(marker) => (
              <TvView
                x={CONTENT_WIDTH * marker().left}
                y={0}
                w={Math.max(BAR.minimumMarker, CONTENT_WIDTH * marker().width)}
                h={BAR.height}
                color={segmentColor(marker().kind)}
              />
            )}
          </Index>
        </TvView>
        <Show when={props.focus.timeline()}>
          <TvView shape="pill" x={LAYOUT.inset + Math.round(CONTENT_WIDTH * timelineFraction()) - THUMB.w / 2} y={THUMB.top} w={THUMB.w} h={THUMB.h} color={palette.text} />
        </Show>
        <Show when={props.focus.preview() !== undefined}>
          <TvView shape="dense" x={Math.max(LAYOUT.inset, Math.min(LAYOUT.rightEdge - 120, LAYOUT.inset + CONTENT_WIDTH * timelineFraction() - 60))} y={878} w={120} h={44} color={palette.surface}>
            <Label centerY={22} w={120} align="center" size={22} font="Onest700" content={clock(props.focus.preview() ?? 0)} />
          </TvView>
        </Show>
        <Label
          x={LAYOUT.inset}
          y={CLOCK.y}
          size={CLOCK.size}
          content={clock(elapsedSecond())}
        />
        <Label
          x={CLOCK.right}
          y={CLOCK.y}
          w={CLOCK.width}
          align="right"
          size={CLOCK.size}
          content={`−${clock(remainingSecond())}`}
        />
      </Show>
    </Show>
    <Show when={props.focus.preview() === undefined}>
      <Show when={compactPlayer}>
        <TransportLayer live={live()} selected={props.focus.timeline() ? -1 : props.focus.selected()}
          playing={playing()} tools={props.playback.tools()} />
      </Show>
      <Show when={!compactPlayer}>
        <Show when={!live()}>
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
              ? <SkipIntroButton label={button.label} focused={props.focus.selected() === index() + (live() ? 0 : 1)} />
              : <Button
                  x={button.x}
                  y={LAYOUT.controlRow}
                  w={button.width}
                  h={56}
                  label={button.label}
                  icon={button.icon}
                  iconSize={22}
                  focused={props.focus.selected() === index() + (live() ? 0 : 1)}
                />
          )}
        </For>
      </Show>
    </Show>
  </>;
}
