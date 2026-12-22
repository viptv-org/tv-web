/** @jsxImportSource @solidtv/solid */
import { Show, createMemo } from "solid-js";
import { TvView, measureTvText } from "../runtime";
import { Button, Label, icon, outline, palette } from "./visuals";
import { reducedMotion } from "./motion";
import { imagePixels, imageSource } from "./image-source";
import { playerScrimSource } from "./tv-artwork.generated";
import { sdfTextMetrics } from "./text-measure";
import type { Card } from "./types";
import { countdownRing, type CountdownState } from "./autoplay-countdown";

const isRokuUi = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
const PANEL = { x: 96, w: 1728, h: 310 } as const;
const PANEL_PLACED = 716;
const PANEL_ENTERING = 744;
const TITLE = { y: 34, size: 40, width: 1180, letterspacing: -0.8, lineheight: 1.15 } as const;
const DESCRIPTION_Y = 88;
const BUTTON_Y = 170;
const RING_Y = 184;
const STILL = { x: 28, y: 32, w: 436, h: 246 } as const;
const CONTENT = { x: 496, y: 32, w: 1204, h: 246 } as const;
const nextPanelMotion = {
  y: { duration: 260, timingFunction: "cubic-bezier(.2,0,0,1)" },
  alpha: { duration: 260, timingFunction: "cubic-bezier(.2,0,0,1)" },
};

/** The episode that will follow this one: a bottom-anchored card that keeps
 * the outgoing picture and its credits visible above it. */
export function NextEpisodePanel(props: {
  episode?: Card;
  countdown: CountdownState;
  selected: number;
  entered: boolean;
}) {
  const entered = () => reducedMotion() || props.entered;
  const still = () => props.episode?.landscape || props.episode?.poster || undefined;
  const eyebrowDetail = () =>
    props.episode?.subtitle?.trim() ||
    (props.episode?.metadata?.runtime_minutes ? `${props.episode.metadata.runtime_minutes} min` : "");
  const eyebrowX = () => Math.ceil(sdfTextMetrics("22px Onest700").measureText("Next episode").width) + 10;
  const title = () => {
    const number = props.episode?.identity.episode?.episode;
    const value = props.episode?.title ?? "";
    return number ? `${number}. ${value}` : value;
  };
  const titleHeight = (maxlines: number) =>
    measureTvText({
      content: title(),
      font: "Onest700",
      size: TITLE.size,
      maxwidth: TITLE.width,
      maxlines,
      lineheight: TITLE.lineheight,
      letterspacing: TITLE.letterspacing,
    }).h;
  const titleExtra = createMemo(() => Math.max(0, titleHeight(2) - titleHeight(1)));
  const panelY = () =>
    (entered() ? PANEL_PLACED : PANEL_ENTERING) - titleExtra();
  const panelHeight = () => PANEL.h + titleExtra();
  const badge = () => {
    const identity = props.episode?.identity.episode;
    if (!identity?.episode) return "";
    return identity.season ? `S${identity.season} E${identity.episode}` : `E${identity.episode}`;
  };
  const ring = () => countdownRing(props.countdown.progress, props.selected === 0);
  const badgeWidth = () => Math.ceil(sdfTextMetrics("20px Onest700").measureText(badge()).width) + 24;

  return <>
    <TvView w={1920} h={1080} zIndex={-1} src={playerScrimSource()} />
    <TvView shape="panel" x={PANEL.x} y={panelY()} w={PANEL.w} h={panelHeight()}
      color="rgba(18,18,21,.92)" alpha={entered() ? 1 : 0}
      transition={reducedMotion() ? undefined : nextPanelMotion}>
      <TvView w={PANEL.w} h={panelHeight()} src={outline(PANEL.w, panelHeight(), 24, 1, "#FFFFFF", 0.12)} />

      <TvView x={STILL.x} y={STILL.y} w={STILL.w} h={STILL.h} shape="thumbnail" clipping={true} color="#1A1A1C">
        <Show when={still()} fallback={
          <TvView x={(STILL.w - 64) / 2} y={(STILL.h - 64) / 2} w={64} h={64} src={icon("episodes", false, 2.2, palette.muted)} />
        }>
          <TvView w={STILL.w} h={STILL.h} shape="thumbnail" fit="cover"
            src={imageSource(still(), imagePixels(STILL.w), imagePixels(STILL.h), "cover")} />
        </Show>
        <Show when={badge()}>
          <TvView x={14} y={14} w={badgeWidth()} h={36} shape="pill" color="rgba(11,11,12,.80)">
            <Label w={badgeWidth()} centerY={18} align="center" size={20} font="Onest700" content={badge()} />
          </TvView>
        </Show>
      </TvView>

      <TvView x={CONTENT.x} y={CONTENT.y} w={CONTENT.w} h={CONTENT.h + titleExtra()}>
        <Label x={0} y={0} size={22} font="Onest700" color={palette.accent} content="Next episode" />
        <Show when={eyebrowDetail()}>
          <Label x={eyebrowX()} y={0} size={22} font="Onest500" color={palette.muted}
            content={`· ${eyebrowDetail()}`} maxlines={1} />
        </Show>
        <Label x={0} y={TITLE.y} w={TITLE.width} size={TITLE.size} font="Onest700" letterspacing={TITLE.letterspacing} maxlines={2} content={title()} />
        <Label x={0} y={DESCRIPTION_Y + titleExtra()} w={1180} size={23} font="Onest" lineheight={1.38} color={palette.body}
          maxlines={2} content={props.episode?.description ?? ""} />

        <Button x={0} y={BUTTON_Y + titleExtra()} w={428} h={68} icon="play"
          iconSize={props.countdown.running && !reducedMotion() ? 18 : 24}
          label={props.countdown.running ? `Next episode in ${props.countdown.remaining}` : "Play next episode"}
          focused={props.selected === 0} />
        <Button x={448} y={BUTTON_Y + titleExtra()} w={340} h={68} label="Keep watching credits" focused={props.selected === 1} />
        <Show when={props.countdown.running && !reducedMotion()}>
          <Show when={isRokuUi} fallback={
            <TvView x={17} y={RING_Y + titleExtra()} w={40} h={40} clipping={true}>
              <TvView x={ring().atlasX} y={ring().atlasY} w={400} h={440} src={`${import.meta.env.BASE_URL}${ring().atlas}`} />
            </TvView>
          }>
            <TvView x={17} y={RING_Y + titleExtra()} w={40} h={40} src={`${import.meta.env.BASE_URL}${ring().frame}`} />
          </Show>
        </Show>
      </TvView>
    </TvView>
  </>;
}
