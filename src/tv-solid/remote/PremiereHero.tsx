/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, Index, onCleanup, Show } from "solid-js";
import { textScale, TvView } from "../runtime";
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
import { Button, icon, Label, palette } from "./visuals";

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
  let playLabel: ElementNode, savedLabel: ElementNode;
  let hero: ElementNode;
  const [atRest, setAtRest] = createSignal(false);
  const rowVisible = createMemo(() => props.visible);
  createEffect(() => {
    setAtRest(false);
    if (!rowVisible()) return;
    if (typeof document === "undefined" || document.documentElement?.dataset?.rendererBackend !== "webgl") return;
    let frame = 0;
    // A quick reversal keeps this component alive while the copy is still travelling.
    const reveal = () => {
      if (!hero?.rendered) return;
      if (hero.lng.y === 0) setAtRest(true);
      else frame = requestAnimationFrame(reveal);
    };
    const cancel = afterPreparedFrame(reveal);
    onCleanup(() => { cancel(); cancelAnimationFrame(frame); });
  });
  const savedIcon = createMemo(() => props.saved ? "check" : "plus");
  const action = createFocusLayer("tv-action-layer", 662, 76, () => props.action, () => !atRest() || !props.visible || !props.ready || !!props.covered, () => {
    const w = playWidth(), saved = savedIcon();
    textScale();
    return renderer => [
      { x: 0, w, glyph: "play", text: playLabel, inset: 56 },
      { x: w + 18, w: 174, glyph: saved, text: savedLabel, inset: 28 },
      { x: w + 210, w: 78, glyph: "info", text: undefined, inset: 25 },
    ].map(button => ({
      x: LAYOUT.inset + button.x, w: button.w, ink: 0x111113ff, text: button.text,
      background: 0xf4f2eeff, radius: 38, icon: { x: button.inset, size: 28 },
      texture: renderer.createTexture("ImageTexture", { src: icon(button.glyph, true), type: "svg", w: 28, h: 28 }),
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
      <Button x={0} y={662} w={playWidth()} h={76} pill icon="play" iconSize={28}
        label={resume() ? "Resume" : "Play"} labelRef={node => playLabel = node} focused={!action() && props.action === 0} />
      <Button x={playWidth() + 18} y={662} w={174} h={76} pill icon={props.saved ? "check" : "plus"}
        label="My List" labelRef={node => savedLabel = node} focused={!action() && props.action === 1} />
      <Button x={playWidth() + 210} y={662} w={78} h={76} pill icon="info" focused={!action() && props.action === 2} />
    </TvView>
    <Index each={previews()}>{(card, i) => <Preview card={card()} active={i === active()}
      x={left() + i * 162 + (i > active() ? 16 : 0)} started={props.started} running={props.running} />}
    </Index>
  </TvView>;
}
