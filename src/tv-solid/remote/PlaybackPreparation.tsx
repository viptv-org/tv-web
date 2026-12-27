/** @jsxImportSource @solidtv/solid */
import { Show, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "solid-js";
import { TvView } from "../runtime";
import { Label, Logo, palette } from "./visuals";
import { imagePixels, imageSource, titleLogoRequest, type TitleLogoInput } from "./image-source";
import { createTitleLogoBrowser } from "./title-logo";
import { easeProgress, reducedMotion } from "./motion";
import { sdfTextMetrics } from "./text-measure";
import { preparationEpisodeText } from "./preparation-text";
import type { Card } from "./types";

const isRokuUi = () => typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";

const ART = { x: 560, y: 310, w: 800, h: 220 } as const;
const LOGO_MAX_WIDTH = 800;
const LOGO_MAX_HEIGHT = 220;
const BACKDROP_MIN_WIDTH = 1000;
const FILL_DURATION = 200;

type ArtBox = { src?: string | ImageData | HTMLCanvasElement; x: number; y: number; width: number; height: number };

function logoInput(card?: Card, parentCard?: Card): TitleLogoInput {
  const logo = card?.logo?.trim() || parentCard?.logo?.trim() || "";
  return {
    logo,
    identity: card?.identity ?? parentCard?.identity ?? null,
    parent_identity: card?.parent_identity ?? parentCard?.identity ?? null,
  };
}

function BrowserPreparationLogo(props: {
  card?: Card;
  parentCard?: Card;
  title: Accessor<string>;
  fill: Accessor<number>;
}) {
  const request = createMemo(() => titleLogoRequest(logoInput(props.card, props.parentCard)));
  const logo = createTitleLogoBrowser({
    request,
    height: () => LOGO_MAX_HEIGHT,
    width: () => LOGO_MAX_WIDTH,
    maxWidth: () => LOGO_MAX_WIDTH,
  });
  const logoBox = createMemo<ArtBox | undefined>(() => {
    if (logo.status() !== "ready") return undefined;
    const art = logo.art();
    if (!art) return undefined;
    const scale = Math.min(LOGO_MAX_WIDTH / art.width, LOGO_MAX_HEIGHT / art.height);
    const width = Math.max(1, Math.round(art.width * scale));
    const height = Math.max(1, Math.round(art.height * scale));
    return {
      src: art.src,
      x: ART.x + (ART.w - width) / 2,
      y: ART.y + (ART.h - height) / 2,
      width,
      height,
    };
  });
  const titleBox = createMemo<ArtBox | undefined>(() => {
    const value = props.title();
    if (!value) return undefined;
    const measured = sdfTextMetrics("60px Onest700").measureText(value).width;
    const width = Math.min(ART.w, Math.max(1, Math.ceil(measured)));
    const lines = measured > ART.w ? 2 : 1;
    const height = Math.round(60 * 1.3 * lines) + 12;
    return {
      x: ART.x + (ART.w - width) / 2,
      y: ART.y + (ART.h - height) / 2,
      width,
      height,
    };
  });
  const edge = (box: ArtBox) => Math.round(box.width * props.fill());

  return <>
    <Show when={logoBox()}>
      {(box) => (
        <>
          <TvView x={box().x} y={box().y} w={edge(box())} h={box().height} clipping={true} show={edge(box()) > 0}>
            <TvView x={0} y={0} w={box().width} h={box().height} src={box().src} alpha={1} />
          </TvView>
          <TvView x={box().x + edge(box())} y={box().y} w={box().width - edge(box())} h={box().height}
            clipping={true} show={edge(box()) < box().width}>
            <TvView x={-edge(box())} y={0} w={box().width} h={box().height} src={box().src} alpha={0.25} />
          </TvView>
        </>
      )}
    </Show>

    <Show when={!logoBox() && titleBox()}>
      {(box) => (
        <>
          <TvView x={box().x} y={box().y} w={edge(box())} h={box().height} clipping={true} show={edge(box()) > 0}>
            <Label x={0} y={0} w={box().width} h={box().height} align="center" size={60} font="Onest700"
              maxwidth={box().width} maxlines={2} alpha={1} content={props.title()} />
          </TvView>
          <TvView x={box().x + edge(box())} y={box().y} w={box().width - edge(box())} h={box().height}
            clipping={true} show={edge(box()) < box().width}>
            <Label x={-edge(box())} y={0} w={box().width} h={box().height} align="center" size={60} font="Onest700"
              maxwidth={box().width} maxlines={2} alpha={0.25} content={props.title()} />
          </TvView>
        </>
      )}
    </Show>
  </>;
}

export function PlaybackPreparation(props: { card?: Card; parentCard?: Card; fill: number; status: string; soundOnly?: boolean }) {
  const rawBackdrop = () => props.card?.landscape?.trim() || props.parentCard?.landscape?.trim() || "";
  const rawLogo = () => props.card?.logo?.trim() || props.parentCard?.logo?.trim() || "";
  const titleText = () =>
    (props.card?.identity?.episode ? props.parentCard?.title?.trim() : undefined) ||
    props.card?.title?.trim() ||
    "";

  const episodeText = createMemo(() => {
    const label = preparationEpisodeText(props.card, props.parentCard);
    if (!label) return "";
    if (!rawLogo() && label.toLowerCase() === titleText().toLowerCase()) return "";
    return label;
  });

  const [backdrop, setBackdrop] = createSignal<string>();
  createEffect(() => {
    const url = rawBackdrop();
    setBackdrop(undefined);
    if (!url) return;
    if (isRokuUi()) {
      setBackdrop(url);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled && image.naturalWidth >= BACKDROP_MIN_WIDTH && image.naturalWidth > image.naturalHeight)
        setBackdrop(url);
    };
    image.onerror = () => { if (!cancelled) setBackdrop(undefined); };
    image.src = url;
    onCleanup(() => {
      cancelled = true;
      image.onload = image.onerror = null;
    });
  });

  const [displayFill, setDisplayFill] = createSignal(0);
  const shownFill = () => props.soundOnly ? 1 : displayFill();
  let frame = 0;
  createEffect(() => {
    if (props.soundOnly) return;
    const goal = Math.max(0, Math.min(1, props.fill));
    cancelAnimationFrame(frame);
    if (reducedMotion()) {
      setDisplayFill(goal);
      return;
    }
    const from = untrack(displayFill);
    if (Math.abs(goal - from) < 0.001) {
      setDisplayFill(goal);
      return;
    }
    const started = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(1, Math.max(0, (now - started) / FILL_DURATION));
      setDisplayFill(from + (goal - from) * easeProgress(elapsed, 0.2, 0));
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  onCleanup(() => cancelAnimationFrame(frame));

  return <TvView w={1920} h={1080} color={palette.bg}>
    <Show when={backdrop()}>
      <TvView w={1920} h={1080} fit="cover" src={imageSource(backdrop()!, imagePixels(1920), imagePixels(1080), "cover", 0)} />
      <TvView w={1920} h={1080} color="rgba(11,11,12,.76)" />
    </Show>

    <Show when={isRokuUi()}>
      <TvView x={ART.x} y={ART.y} w={ART.w} h={ART.h}>
        <Logo card={logoInput(props.card, props.parentCard)} w={ART.w} h={ART.h} maxWidth={ART.w} boxH={ART.h}
          centered fade={false} pendingText title={titleText()} size={56}
          label={{ align: "center", w: ART.w, maxwidth: ART.w, size: 56, font: "Onest700", maxlines: 2, centerY: ART.h / 2 }} />
      </TvView>
      <Show when={!props.soundOnly}>
        <TvView shape="pill" x={740} y={episodeText() ? 598 : 562} w={440} h={6} color="rgba(255,255,255,.18)">
          <TvView shape="pill" x={0} y={0} w={Math.max(12, Math.round(440 * shownFill()))} h={6} color={palette.accent} />
        </TvView>
      </Show>
    </Show>

    <Show when={!isRokuUi()}>
      <BrowserPreparationLogo card={props.card} parentCard={props.parentCard} title={titleText} fill={shownFill} />
    </Show>

    <Show when={episodeText()}>
      <Label x={460} y={544} w={1000} align="center" size={30} font="Onest600"
        maxwidth={1000} maxlines={2} color={palette.text} content={episodeText()} />
    </Show>

    <Show when={!props.soundOnly}>
      <Label x={460} y={episodeText() ? 626 : 604} w={1000} align="center" size={26} font="Onest500" color={palette.muted} content={props.status} />
      <Label x={460} y={episodeText() ? 672 : 650} w={1000} align="center" size={22} color="rgba(182,180,175,.65)" content="Press Back to cancel" />
    </Show>
  </TvView>;
}
