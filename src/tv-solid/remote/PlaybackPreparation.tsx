/** @jsxImportSource @solidtv/solid */
import { Show, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "solid-js";
import { TvView } from "../runtime";
import { Label, Logo, palette } from "./visuals";
import { imagePixels, imageSource, titleLogoRequest, type TitleLogoInput } from "./image-source";
import { createTitleLogoBrowser } from "./title-logo";
import { easeProgress, reducedMotion } from "./motion";
import { deviceTitleKey } from "./device-playback";
import { preparationEpisodeText } from "./preparation-text";
import type { Card, Home } from "./types";

const isRokuUi = () => typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";

const ART = { x: 560, y: 310, w: 800, h: 220 } as const;
const LOGO_MAX_WIDTH = 800;
const LOGO_MAX_HEIGHT = 220;
const BACKDROP_MIN_WIDTH = 1000;
const FILL_DURATION = 200;

type ArtBox = { src: string | ImageData | HTMLCanvasElement; x: number; y: number; width: number; height: number };

const mark = () => isRokuUi() ? "pkg:/assets/viptv-mark.png" : `${import.meta.env.BASE_URL}assets/viptv-mark.png`;
const fallback: Omit<ArtBox, "src"> = { x: 862, y: 336, width: 195, height: 167 };

function playbackArtwork(input: Accessor<TitleLogoInput>) {
  const request = createMemo(() => titleLogoRequest(input(), true), undefined, {
    equals: (a, b) => a?.key === b?.key,
  });
  const logo = createTitleLogoBrowser({
    request,
    height: () => LOGO_MAX_HEIGHT,
    width: () => LOGO_MAX_WIDTH,
    maxWidth: () => LOGO_MAX_WIDTH,
  });
  const [failed, setFailed] = createSignal<string>();
  const logoBox = createMemo<ArtBox>(() => {
    const art = logo.art();
    if (!art || logo.status() !== "ready" || failed() === request()?.key) return { ...fallback, src: mark() };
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
  return { logoBox, error: (box: ArtBox) => {
    if (box === logoBox() && box.src !== mark()) setFailed(request()?.key);
  } };
}

function BrowserPreparationLogo(props: { input: TitleLogoInput; fill: Accessor<number> }) {
  const { logoBox, error } = playbackArtwork(() => props.input);
  const edge = createMemo(() => Math.round(logoBox().width * props.fill()));
  return <Show when={logoBox()} keyed>{box => {
    const onError = () => error(box);
    return <TvView x={box.x} y={box.y} w={box.width} h={box.height}>
      <TvView w={edge()} h={box.height} clipping show={edge() > 0}>
        <TvView w={box.width} h={box.height} src={box.src} onError={onError} />
      </TvView>
      <TvView x={edge()} w={box.width - edge()} h={box.height} clipping show={edge() < box.width}>
        <TvView x={-edge()} w={box.width} h={box.height} src={box.src} alpha={0.25} onError={onError} />
      </TvView>
    </TvView>;
  }}</Show>;
}

function NativePreparationLogo(props: { input: TitleLogoInput }) {
  const [ready, setReady] = createSignal<string>();
  const key = () => titleLogoRequest(props.input)?.key;
  return <>
    <Show when={!key() || ready() !== key()}>
      <TvView x={fallback.x} y={fallback.y} w={fallback.width} h={fallback.height} src={mark()} />
    </Show>
    <TvView x={ART.x} y={ART.y} w={ART.w} h={ART.h}>
      <Logo card={props.input} w={ART.w} h={ART.h} maxWidth={ART.w} boxH={ART.h}
        centered fade={false} fallback={false} onReady={() => setReady(key())} onError={() => setReady(undefined)} />
    </TvView>
  </>;
}

export function playbackParent(card: Card | undefined, detail?: Card, home?: Home, picker?: Card) {
  if (!card) return;
  const title = deviceTitleKey("", card);
  const matches = (value?: Card) => !!value && !value.identity.episode && deviceTitleKey("", value) === title;
  const parent = matches(detail) ? detail : undefined;
  if (parent?.logo || card.logo) return parent;
  if (picker?.logo && deviceTitleKey("", picker) === title) {
    if (!picker.identity.episode) return picker;
    if (parent) return { ...parent, logo: picker.logo };
  }
  const available = home?.featured?.find(candidate => candidate.logo && matches(candidate));
  if (available) return available;
  for (const row of home?.rows ?? []) {
    const found = row.cards.find(candidate => candidate.logo && matches(candidate));
    if (found) return found;
  }
  return parent;
}

function playbackIdentity(props: { card?: Card; parentCard?: Card }) {
  const parent = createMemo(() => {
    const current = props.card;
    const candidate = props.parentCard;
    if (!current || !candidate || candidate.identity.episode) return;
    return deviceTitleKey("", current) === deviceTitleKey("", candidate) ? candidate : undefined;
  });
  const input = createMemo<TitleLogoInput>(() => {
    const card = props.card;
    const series = parent();
    return {
      logo: series?.logo?.trim() || card?.logo?.trim(),
      identity: series?.identity ?? card?.parent_identity ?? card?.identity,
    };
  });
  return { input, parent };
}

export function PlaybackBrand(props: { card?: Card; parentCard?: Card; x: number; infoWidth: number }) {
  const { input, parent } = playbackIdentity(props);
  const { logoBox, error } = playbackArtwork(input);
  const art = createMemo(() => {
    const box = logoBox();
    const scale = Math.min(440 / box.width, (box.src === mark() ? 78 : 108) / box.height);
    return { box, w: Math.round(box.width * scale), h: Math.round(box.height * scale) };
  });
  const caption = createMemo(() => {
    const card = props.card;
    const info = preparationEpisodeText(card, parent()) || card?.subtitle?.trim();
    const title = parent()?.title ?? card?.title;
    if (art().box.src !== mark() || !title || info?.includes(title)) return info;
    return info ? `${title}  ·  ${info}` : title;
  });
  return <TvView x={props.x} y={54} w={props.infoWidth} h={158}>
    <Show when={art()} keyed>{a =>
      <TvView w={a.w} h={a.h} src={a.box.src} onError={() => error(a.box)} />
    }</Show>
    <Show when={caption()}>
      <Label y={art().h + 12} maxwidth={props.infoWidth} size={24} font="Onest600"
        maxlines={1} color={palette.text} content={caption()} />
    </Show>
  </TvView>;
}

export function PlaybackPreparation(props: { card?: Card; parentCard?: Card; fill: number; status: string; soundOnly?: boolean }) {
  const { input, parent } = playbackIdentity(props);
  const rawBackdrop = createMemo(() => props.card?.landscape?.trim() || parent()?.landscape?.trim());
  const episodeText = createMemo(() => preparationEpisodeText(props.card, parent()));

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
    const source = imageSource(url, imagePixels(1920), imagePixels(1080), "inside", 0);
    const image = new Image();
    image.onload = () => {
      if (!cancelled && image.naturalWidth >= imagePixels(BACKDROP_MIN_WIDTH) && image.naturalWidth > image.naturalHeight)
        setBackdrop(source);
    };
    image.onerror = () => { if (!cancelled) setBackdrop(undefined); };
    image.src = source;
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
    <TvView w={1920} h={1080} zIndex={-1}>
      <Show when={backdrop()} keyed>{source => <>
        <TvView w={1920} h={1080} fit="cover" src={source} />
        <TvView w={1920} h={1080} color="rgba(11,11,12,.76)" />
      </>}</Show>
    </TvView>

    <Show when={isRokuUi()}>
      <NativePreparationLogo input={input()} />
      <Show when={!props.soundOnly}>
        <TvView shape="pill" x={740} y={episodeText() ? 598 : 562} w={440} h={6} color="rgba(255,255,255,.18)">
          <TvView shape="pill" x={0} y={0} w={Math.max(12, Math.round(440 * shownFill()))} h={6} color={palette.accent} />
        </TvView>
      </Show>
    </Show>

    <Show when={!isRokuUi()}>
      <BrowserPreparationLogo input={input()} fill={shownFill} />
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
