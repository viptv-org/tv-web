/** @jsxImportSource @solidtv/solid */
import { createMemo, createSignal, Index, Show } from "solid-js";
import { TvView } from "../runtime";
import type { CatalogAction, CatalogCarousel } from "./catalog-carousel";
import { imagePixels, imageSource } from "./image-source";
import { CONTENT_WIDTH, DOUBLE_FEATURE, FILMSTRIP, LAYOUT, LINEUP } from "./layout";
import { reducedMotion } from "./motion";
import { hasSavedPosition } from "./resume-position";
import { sdfTextWidth } from "./text-measure";
import { TitleMetadata } from "./TitleMetadata";
import type { Card } from "./types";
import { icon, Label, Logo, palette } from "./visuals";

const slide = { duration: 150, easing: "cubic-bezier(.2,0,0,1)" } as const;
const yMotion = { y: slide } as const;
const stripMotion = { x: slide, width: slide } as const;
const reveal = { alpha: slide } as const;

type CarouselProps = { carousel: CatalogCarousel };
const clear = "rgba(11,11,12,0)";
const number = (index: number) => String(index + 1).padStart(2, "0");

function Art(props: { card: Card; width: number; height: number; poster?: boolean; small?: boolean; limit?: number }) {
  const [failed, setFailed] = createSignal<string>();
  const [ready, setReady] = createSignal<string>();
  const posterOnly = () => !props.card.landscape?.trim() && !!props.card.poster &&
    !props.small && !props.poster && !props.limit;
  const decode = () => Math.min(1, (props.limit ?? 1280) / props.width);
  const width = () => imagePixels(props.width * decode());
  const height = () => imagePixels(props.height * decode());
  const src = createMemo(() => imageSource(props.poster
    ? props.card.poster || props.card.landscape : props.card.landscape || props.card.poster,
    posterOnly() ? Math.round(height() * 2 / 3) : width(), height()));
  return <TvView w={props.width} h={props.height}>
    <Show when={failed() !== src() && src()} keyed fallback={
      <TvView w={props.width} h={props.height} shape="panel" color={palette.surface2}>
        <Show when={props.poster}>
          <Label x={10} centerY={props.height / 2} content={props.card.title} size={22}
            maxwidth={props.width - 20} maxlines={3} align="center" />
        </Show>
      </TvView>
    }>{url => <TvView x={posterOnly() ? Math.round(props.width * .72 - props.height / 3) : 0}
      w={posterOnly() ? Math.round(props.height * 2 / 3) : props.width} h={props.height}
      shape={props.small ? "thumbnail" : "panel"} fit="cover" src={url} preload
      alpha={props.small || props.poster || reducedMotion() || ready() === url ? 1 : 0}
      transition={reducedMotion() || props.small || props.poster ? undefined : reveal}
      decodeWidth={posterOnly() ? Math.round(height() * 2 / 3) : width()} decodeHeight={height()}
      onLoad={() => { if (src() === url) setReady(url); }}
      onError={() => { if (src() === url) setFailed(url); }} />}
    </Show>
  </TvView>;
}

function Action(props: { x: number; width: number; name: string; label?: string; focused: boolean; square?: boolean }) {
  const labelWidth = createMemo(() => props.label ? sdfTextWidth("26px Onest700", props.label) ?? 80 : 0);
  const inset = () => (props.width - 28 - (props.label ? 12 + labelWidth() : 0)) / 2;
  return <TvView x={props.x} w={props.width} h={76} shape={props.square ? "button" : "pill"}
    color={props.focused ? palette.text : "rgba(255,255,255,.15)"}>
    <TvView x={inset()} y={24} w={28} h={28} src={icon(props.name, false, 2.2, "#FFFFFF")} color={props.focused ? palette.bg : palette.text} />
    <Show when={props.label}><Label x={inset() + 40} centerY={38} size={26} font="Onest700"
      content={props.label} color={props.focused ? palette.bg : palette.text} /></Show>
  </TvView>;
}

function Actions(props: CarouselProps & { card: Card; compact?: boolean; details?: boolean }) {
  const focused = (name: CatalogAction) => props.carousel.focusedAction() === name;
  const second = () => props.compact ? 76 : props.details ? 192 : 174;
  return <>
    <Action x={0} width={208} name="play" square={props.compact} focused={focused("play")}
      label={hasSavedPosition(props.card) ? "Resume" : "Play"} />
    <Action x={226} width={second()} name={props.carousel.saved() ? "check" : "plus"} square={props.compact}
      focused={focused("save")} label={props.compact ? undefined : "My List"} />
    <Action x={244 + second()} width={props.details ? 192 : 76} name="info" square={props.compact}
      focused={focused("details")} label={props.details ? "Details" : undefined} />
  </>;
}

function FeatureCopy(props: CarouselProps & { card: Card; compact?: boolean }) {
  const width = props.compact ? 550 : 590;
  return <TvView x={props.compact ? 62 : 96} y={props.compact ? 144 : 212} w={760} h={390}>
    <Logo card={props.card} maxWidth={width} h={128} title={props.card.title} size={44} />
    <TitleMetadata featured card={props.card} y={154} />
    <Label y={202} size={props.compact ? 24 : 26} maxwidth={props.compact ? 596 : 755}
      lineheight={1.4} maxlines={2} color={palette.body} content={props.card.description ?? ""} />
    <TvView y={props.compact ? 303 : 322}><Actions {...props} /></TvView>
  </TvView>;
}

export function DoubleFeature(props: CarouselProps) {
  const c = props.carousel;
  const panelWidth = () => c.cards().length > 1 ? DOUBLE_FEATURE.width : CONTENT_WIDTH;
  const next = () => c.cards().length > 1 && c.cards()[(c.index() + 1) % c.cards().length];
  return <Show when={c.current()}>{card =>
    <TvView w={1920} h={636}>
      <TvView x={LAYOUT.inset} w={panelWidth()} h={DOUBLE_FEATURE.height} color={palette.surface} shape="panel">
        <TvView x={348}><Art card={card()} width={panelWidth() - 348} height={DOUBLE_FEATURE.height} /></TvView>
        <TvView x={348} w={625} h={DOUBLE_FEATURE.height} colorLeft={palette.surface} colorRight="rgba(22,22,24,0)" />
        <TvView y={288} w={panelWidth()} h={290} colorTop={clear} colorBottom="rgba(11,11,12,.75)" />
        <FeatureCopy carousel={c} card={card()} compact />
      </TvView>
      <Show when={next()}>{later =>
        <TvView x={DOUBLE_FEATURE.nextX} w={DOUBLE_FEATURE.nextWidth} h={DOUBLE_FEATURE.height}>
          <TvView w={DOUBLE_FEATURE.nextWidth} h={DOUBLE_FEATURE.height} clipping>
            <TvView x={-488}><Art card={later()} width={1028} height={DOUBLE_FEATURE.height} limit={640} /></TvView>
          </TvView>
          <TvView w={DOUBLE_FEATURE.nextWidth} h={200} colorTop="rgba(11,11,12,.7)" colorBottom={clear} />
          <TvView y={220} w={DOUBLE_FEATURE.nextWidth} h={358} colorTop={clear} colorBottom="rgba(11,11,12,.94)" />
          <Label x={32} y={32} size={18} letterspacing={2.5} font="Onest700" content="UP NEXT" />
          <TvView x={38} y={430}><Logo card={later()} maxWidth={226} h={108} centered title={later().title} size={24} /></TvView>
        </TvView>
      }</Show>
      <Show when={next()}>
        <TvView x={(1920 - c.visible().length * 34 - 21) / 2} y={614}>
          <Index each={c.visible()}>{(_, i) =>
            <TvView x={i * 34 + (c.first() + i > c.index() ? 31 : 0)} h={5} shape="pill"
              w={c.first() + i === c.index() ? 55 : 24} color={c.first() + i === c.index() ? palette.text : palette.muted} />
          }</Index>
        </TvView>
      </Show>
    </TvView>
  }</Show>;
}

export function Lineup(props: CarouselProps & { heading?: string }) {
  const c = props.carousel;
  return <Show when={c.current()}>{card =>
    <TvView w={1920} h={LINEUP.height}>
      <TvView x={LINEUP.x}><Art card={card()} width={LINEUP.width} height={LINEUP.height} /></TvView>
      <TvView x={LINEUP.x} w={860} h={LINEUP.height} colorLeft={palette.bg} colorRight={clear} />
      <TvView x={900} w={510} h={LINEUP.height} colorLeft={clear} colorRight={palette.bg} />
      <TvView w={1410} h={115} colorTop={palette.bg} colorBottom={clear} />
      <TvView y={200} w={1410} h={480} colorTop={clear} colorBottom={palette.bg} />
      <FeatureCopy carousel={c} card={card()} />
      <TvView x={1346} w={478} h={650}>
        <Label size={28} font="Onest700" content={props.heading ?? "Featured"} maxwidth={330} maxlines={1} />
        <Label x={340} y={6} size={19} maxwidth={138} align="right" color={palette.muted}
          content={number(c.index()) + " / " + number(c.cards().length - 1)} />
        <TvView y={50 + (c.index() - c.first()) * 118} w={478} h={112} shape="button"
          color="rgba(255,255,255,.09)" transition={reducedMotion() ? undefined : yMotion}>
          <TvView w={4} h={112} color={palette.accent} />
        </TvView>
        <Index each={c.visible()}>{(item, i) => {
          const meta = () => item().metadata;
          return <TvView y={50 + i * 118} w={478} h={112}>
            <TvView x={12} y={14}><Art card={item()} width={146} height={84} small /></TvView>
            <Label x={180} y={14} size={22} lineheight={1.2} font="Onest700" maxlines={2} maxwidth={286} content={item().title} />
            <Label x={180} y={73} size={17} color={palette.muted} maxlines={1} maxwidth={286}
              content={[meta()?.year, meta()?.genres.slice(0, 2).join(" / ")].filter(Boolean).join(" · ")} />
          </TvView>;
        }}</Index>
      </TvView>
    </TvView>
  }</Show>;
}

export function Filmstrip(props: CarouselProps) {
  const c = props.carousel;
  const expanded = () => CONTENT_WIDTH - (c.visible().length - 1) * FILMSTRIP.step;
  return <Show when={c.current()}>{card =>
    <TvView x={LAYOUT.inset} w={CONTENT_WIDTH} h={620}>
      <Index each={c.visible()}>{(item, i) => {
        const selected = () => i + c.first() === c.index();
        const width = () => selected() ? expanded() : FILMSTRIP.width;
        return <TvView x={i * FILMSTRIP.step + (i + c.first() > c.index() ? expanded() - FILMSTRIP.width : 0)} w={width()} h={FILMSTRIP.height}
          clipping shape="panel" color={palette.surface} transition={reducedMotion() ? undefined : stripMotion}>
          <Art card={item()} width={width()} height={FILMSTRIP.height} poster={!selected()} />
          <TvView y={190} w={width()} h={280} colorTop={clear} colorBottom="rgba(11,11,12,.92)" />
          <Show when={selected()} fallback={
            <Label centerY={426} align="center" maxwidth={FILMSTRIP.width} font="Onest700" size={39} content={number(i + c.first())} />
          }>
            <TvView x={44} y={308}><Logo card={item()} maxWidth={580} h={120} title={item().title} size={42} /></TvView>
          </Show>
        </TvView>;
      }}</Index>
      <TitleMetadata featured card={card()} y={497} />
      <Label y={540} maxwidth={990} maxlines={2} size={25} lineheight={1.4}
        content={card().description ?? ""} color={palette.body} />
      <TvView x={CONTENT_WIDTH - 628} y={520}><Actions carousel={c} card={card()} details /></TvView>
    </TvView>
  }</Show>;
}
