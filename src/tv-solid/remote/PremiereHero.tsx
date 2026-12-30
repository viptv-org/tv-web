/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, Index, onCleanup, Show } from "solid-js";
import { textScale, tvColor, TvView } from "../runtime";
import { createFocusLayer } from "../platform/navigation-layer";
import type { ElementNode } from "@solidtv/solid";
import { HeroProgress } from "./Billboard";
import { afterPreparedFrame } from "./hero-retirement";
import { imagePixels, imageSource, titleLogoRequest } from "./image-source";
import { LAYOUT } from "./layout";
import { reducedMotion } from "./motion";
import { hasSavedPosition } from "./resume-position";
import { sdfTextWidth } from "./text-measure";
import { bottomTitleY } from "./title-layout";
import { TitleMetadata } from "./TitleMetadata";
import type { Card } from "./types";
import { Button, buttonIconSize, buttonIconX, buttonInk, buttonShade, icon, Label, palette } from "./visuals";

const copyMotion = { y: { duration: 220, easing: "cubic-bezier(.2,0,0,1)" } } as const;

type PremiereProps = {
  card: Card;
  featured: readonly Card[];
  ready: boolean;
  visible: boolean;
  action: number;
  saved: boolean;
  slide: number;
  started: number;
  running: boolean;
  covered?: boolean;
};

const PREVIEW_PROGRESS_INSET = 7;
const actionTop = 662, actionHeight = 76;
const actionGap = 18, savedWidth = 174, infoWidth = 78;

function Preview(props: { card: Card; active: boolean; x: number; started: number; running: boolean }) {
  const [failed, setFailed] = createSignal<string>();
  const source = createMemo(() => imageSource(props.card.landscape ?? props.card.poster, imagePixels(164), imagePixels(92)));
  const width = () => props.active ? 164 : 148;
  const height = () => props.active ? 92 : 84;
  return <TvView x={props.x} y={props.active ? 651 : 655} w={width()} h={height()} alpha={props.active ? 1 : .66}>
    <Show when={source() !== failed() && source()} keyed fallback={
      <TvView w={width()} h={height()} shape="thumbnail" color={palette.surface2}>
        <Label x={10} centerY={height() / 2} content={props.card.title} size={18} maxwidth={width() - 20} maxlines={2} />
      </TvView>
    }>
      {url => <TvView shape="thumbnail" w={width()} h={height()} fit="cover" src={url}
        decodeWidth={imagePixels(164)} decodeHeight={imagePixels(92)} onError={() => setFailed(url)} />}
    </Show>
    <Show when={props.active}>
      <TvView x={PREVIEW_PROGRESS_INSET} y={86}>
        <HeroProgress started={props.started} running={props.running} trackX={props.x + PREVIEW_PROGRESS_INSET} />
      </TvView>
    </Show>
  </TvView>;
}

export function PremiereHero(props: PremiereProps) {
  const [prepared, setPrepared] = createSignal(false);
  createEffect(() => {
    if (!props.ready || !props.visible) setPrepared(false);
    else onCleanup(afterPreparedFrame(() => setPrepared(true)));
  });
  const start = () => Math.max(0, Math.min(props.slide - 2, props.featured.length - 5));
  const previews = createMemo(() => prepared() && props.featured.length > 1 ? props.featured.slice(start(), start() + 5) : []);
  const active = () => props.slide - start();
  const left = () => LAYOUT.rightEdge - (previews().length - 1) * 162 - 164;
  const synopsisWidth = createMemo(() => {
    const natural = sdfTextWidth("26px Onest400", props.card.description ?? "") ?? 0;
    return natural > 708 ? Math.min(708, Math.ceil(natural / 2) + 70) : 708;
  });
  const resume = () => hasSavedPosition(props.card);
  const playWidth = createMemo(() => resume() ? 248 : 208);
  const savedX = () => playWidth() + actionGap;
  const infoX = () => savedX() + savedWidth + actionGap;
  let playLabel: ElementNode, savedLabel: ElementNode;
  let hero: ElementNode;
  const [atRest, setAtRest] = createSignal(false);
  const rowVisible = createMemo(() => props.visible);
  createEffect(() => {
    setAtRest(false);
    if (!rowVisible()) return;
    if (typeof document === "undefined" || !document.documentElement?.dataset?.rendererBackend) return;
    let frame = 0;
    const deadline = performance.now() + copyMotion.y.duration * 2;
    // A quick reversal keeps this component alive while the copy is still travelling.
    const reveal = () => {
      if (!hero?.rendered) return;
      if (hero.lng.y === 0) setAtRest(true);
      else if (performance.now() < deadline) frame = requestAnimationFrame(reveal);
    };
    const cancel = afterPreparedFrame(reveal);
    onCleanup(() => { cancel(); cancelAnimationFrame(frame); });
  });
  const savedIcon = createMemo(() => props.saved ? "check" : "plus");
  const { projected: action, paired } = createFocusLayer("tv-action-layer", actionTop, actionHeight, () => props.action, () => !atRest() || !props.visible || !props.ready || !!props.covered, () => {
    const w = playWidth(), listX = savedX(), aboutX = infoX(), saved = savedIcon();
    const size = buttonIconSize;
    textScale();
    return (renderer, focused) => !playLabel || !savedLabel ? [] : [
      { x: 0, w, glyph: "play", text: playLabel },
      { x: listX, w: savedWidth, glyph: saved, text: savedLabel },
      { x: aboutX, w: infoWidth, glyph: "info" },
    ].map(button => ({
      x: LAYOUT.inset + button.x, w: button.w, ink: tvColor(focused ? buttonInk : palette.text), text: button.text,
      background: tvColor(focused ? palette.text : `rgba(255,255,255,${buttonShade})`), restingAlpha: focused ? buttonShade : 0,
      icon: { x: buttonIconX(button.w, size, button.glyph, !!button.text, true), size },
      texture: renderer.createTexture("ImageTexture", { src: icon(button.glyph, focused), type: "svg", w: size, h: size }),
    }));
  });
  return <TvView nodeRef={(node: ElementNode) => hero = node} w={1920} h={824} y={props.visible ? 0 : -700} show={props.visible}
    transition={reducedMotion() ? undefined : copyMotion}>
    <TvView x={LAYOUT.inset} w={820} h={740}>
      <Show when={!titleLogoRequest(props.card)}>
        <Label content={props.card.title} font="Onest700" y={288 + bottomTitleY(props.card.title, 56, 758, 172)}
          size={56} lineheight={1.2} maxwidth={758} maxheight={172} maxlines={2} />
      </Show>
      <TitleMetadata featured card={props.card} y={500} />
      <Label y={550} size={26} lineheight={1.45} maxwidth={synopsisWidth()} maxlines={2}
        color={palette.body} content={props.card.description ?? ""} />
      <Button x={0} y={actionTop} w={playWidth()} h={actionHeight} hidden={paired()} pill icon="play"
        label={resume() ? "Resume" : "Play"} labelRef={node => playLabel = node} focused={!action() && props.action === 0} />
      <Button x={savedX()} y={actionTop} w={savedWidth} h={actionHeight} hidden={paired()} pill icon={savedIcon()}
        label="My List" labelRef={node => savedLabel = node} focused={!action() && props.action === 1} />
      <Button x={infoX()} y={actionTop} w={infoWidth} h={actionHeight} hidden={paired()} pill icon="info" focused={!action() && props.action === 2} />
    </TvView>
    <Index each={previews()}>{(card, i) => <Preview card={card()} active={i === active()}
      x={left() + i * 162 + (i > active() ? 16 : 0)} started={props.started} running={props.running} />}
    </Index>
  </TvView>;
}
