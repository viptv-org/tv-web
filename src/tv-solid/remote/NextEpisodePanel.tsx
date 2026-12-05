/** @jsxImportSource @solidtv/solid */
import { Show } from "solid-js";
import { TvView } from "../runtime";
import { Button, Label, icon, outline, palette } from "./visuals";
import { reducedMotion } from "./motion";
import { imagePixels, imageSource } from "./image-source";
import { playerScrimSource } from "./tv-artwork.generated";
import { sdfTextMetrics } from "./text-measure";
import type { Card } from "./types";
import type { CountdownState } from "./autoplay-countdown";

const isRokuUi = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
const PANEL = { x: 96, w: 1728, h: 310 } as const;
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
  const panelY = () => (reducedMotion() || props.entered ? 716 : 744);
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
  const badge = () => {
    const identity = props.episode?.identity.episode;
    if (!identity?.episode) return "";
    return identity.season ? `S${identity.season} E${identity.episode}` : `E${identity.episode}`;
  };
  const badgeWidth = () => Math.ceil(sdfTextMetrics("20px Onest700").measureText(badge()).width) + 24;

  return <>
    <TvView w={1920} h={1080} zIndex={-1} src={playerScrimSource()} />
    <TvView shape="panel" x={PANEL.x} y={panelY()} w={PANEL.w} h={PANEL.h}
      color="rgba(18,18,21,.92)" alpha={entered() ? 1 : 0}
      transition={reducedMotion() ? undefined : nextPanelMotion}>
      <TvView w={PANEL.w} h={PANEL.h} src={outline(PANEL.w, PANEL.h, 24, 1, "#FFFFFF", 0.12)} />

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

      <TvView x={CONTENT.x} y={CONTENT.y} w={CONTENT.w} h={CONTENT.h}>
        <Label x={0} y={0} size={22} font="Onest700" color={palette.accent} content="Next episode" />
        <Show when={eyebrowDetail()}>
          <Label x={eyebrowX()} y={0} size={22} font="Onest500" color={palette.muted}
            content={`· ${eyebrowDetail()}`} maxlines={1} />
        </Show>
        <Label x={0} y={34} w={1180} size={40} font="Onest700" letterspacing={-0.8} maxlines={1} content={title()} />
        <Label x={0} y={88} w={1180} size={23} font="Onest" lineheight={1.38} color={palette.body}
          maxlines={2} content={props.episode?.description ?? ""} />

        <Button x={0} y={170} w={428} h={68} icon="play"
          iconSize={props.countdown.running && !reducedMotion() ? 18 : 24}
          label={props.countdown.running ? `Next episode in ${props.countdown.remaining}` : "Play next episode"}
          focused={props.selected === 0} />
        <Button x={448} y={170} w={340} h={68} label="Keep watching credits" focused={props.selected === 1} />
        <Show when={props.countdown.running && !reducedMotion()}>
          <Show when={isRokuUi} fallback={
            <TvView x={17} y={184} w={40} h={40} clipping={true}>
              <TvView x={-(Math.round(props.countdown.progress * 100) % 10) * 40} y={-Math.floor(Math.round(props.countdown.progress * 100) / 10) * 40} w={400} h={440} src={`${import.meta.env.BASE_URL}assets/player/countdown/ring-atlas.png`} />
            </TvView>
          }>
            <TvView x={17} y={184} w={40} h={40} src={`${import.meta.env.BASE_URL}assets/player/countdown/ring-${String(Math.round(props.countdown.progress * 100)).padStart(3, "0")}.png`} />
          </Show>
        </Show>
        <Label x={812} centerY={204} w={388} size={20} color={palette.muted} maxlines={2}
          content={props.countdown.running ? "Starts automatically. Press any button to cancel." : "Nothing plays on its own."} />
      </TvView>
    </TvView>
  </>;
}
