/** @jsxImportSource @solidtv/solid */
import { Show, createEffect, createMemo, createSignal, onCleanup, untrack } from "solid-js";
import { TvView } from "../runtime";
import { Label, Logo, palette } from "./visuals";
import { clearlogoSource, imagePixels, imageSource } from "./image-source";
import { easeProgress, reducedMotion } from "./motion";
import { sdfTextMetrics } from "./text-measure";
import { preparationEpisodeText } from "./preparation-text";
import type { Card } from "./types";

const isRokuUi = () => typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";

/** The art box the title logo or the title fallback is drawn in. */
const ART = { x: 560, y: 310, w: 800, h: 220 } as const;
/** The transparent wordmark sits above the status block at the frame's centre. */
const LOGO_MAX_WIDTH = 800;
const LOGO_MAX_HEIGHT = 220;
const BACKDROP_MIN_WIDTH = 1000;
const FILL_DURATION = 200;

type LogoPixels = { pixels: ImageData; width: number; height: number };
type LogoArt = { src: string | ImageData; width: number; height: number };
type ArtBox = { src?: string | ImageData; x: number; y: number; width: number; height: number };

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Artwork failed to load"));
    image.src = url;
  });
}

/** Convert an opaque black matte to alpha, the same rule the hero logo uses.
 * A wordmark that already carries alpha keeps its pixels untouched. */
function convertLogo(image: HTMLImageElement): LogoPixels {
  const scale = Math.min(LOGO_MAX_WIDTH / image.width, LOGO_MAX_HEIGHT / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height);
  let hasAlpha = false;
  for (let index = 3; index < data.data.length; index += 4) {
    if (data.data[index] < 250) {
      hasAlpha = true;
      break;
    }
  }
  if (!hasAlpha) {
    for (let index = 0; index < data.data.length; index += 4) {
      const white = Math.max(data.data[index], data.data[index + 1], data.data[index + 2]);
      data.data[index + 3] = Math.round((data.data[index + 3] * white) / 255);
      if (white) {
        data.data[index] = (data.data[index] * 255) / white;
        data.data[index + 1] = (data.data[index + 1] * 255) / white;
        data.data[index + 2] = (data.data[index + 2] * 255) / white;
      }
    }
  }
  return { pixels: data, width, height };
}

export function PlaybackPreparation(props: { card?: Card; parentCard?: Card; fill: number; status: string }) {
  const rawBackdrop = () => props.card?.landscape?.trim() || props.parentCard?.landscape?.trim() || "";
  const rawLogo = () => props.card?.logo?.trim() || props.parentCard?.logo?.trim() || "";
  const episodeText = createMemo(() => {
    const label = preparationEpisodeText(props.card, props.parentCard);
    if (!label) return "";
    if (!rawLogo() && label.toLowerCase() === titleText().toLowerCase()) return "";
    return label;
  });

  // The background is the page ground unless the title carries a genuinely
  // high-resolution landscape. A low-resolution or portrait still is worse
  // than clean black, and its dimensions are never guessed from the URL.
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

  // The transparent wordmark is the progress indicator. It is loaded once,
  // fitted into the art box, and never blocks playback: the title baseline is
  // already a valid progress bar while the artwork is still decoding.
  const [logoArt, setLogoArt] = createSignal<LogoArt>();
  createEffect(() => {
    const raw = rawLogo();
    setLogoArt(undefined);
    if (!raw || isRokuUi()) return;
    let cancelled = false;
    const clearlogo = clearlogoSource(raw);
    if (clearlogo) {
      const image = new Image();
      image.onload = () => {
        if (!cancelled)
          setLogoArt({ src: clearlogo, width: image.naturalWidth, height: image.naturalHeight });
      };
      image.src = clearlogo;
      onCleanup(() => {
        cancelled = true;
        image.onload = image.onerror = null;
      });
      return;
    }
    const proxied = imageSource(raw, LOGO_MAX_WIDTH);
    const urls = proxied && proxied !== raw ? [proxied, raw] : [raw];
    void (async () => {
      for (const url of urls) {
        try {
          const converted = convertLogo(await loadImage(url));
          if (!cancelled) setLogoArt({ src: converted.pixels, width: converted.width, height: converted.height });
          return;
        } catch {
          /* try the public proxy, then fall back to the title */
        }
      }
    })();
    onCleanup(() => { cancelled = true; });
  });

  const logoBox = createMemo<ArtBox | undefined>(() => {
    const art = logoArt();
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

  const titleText = () =>
    (props.card?.identity?.episode ? props.parentCard?.title?.trim() : undefined) ||
    props.card?.title?.trim() ||
    "";
  const titleBox = createMemo<ArtBox | undefined>(() => {
    const value = titleText();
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

  // Ease the logical fill for the eye, never the other way round: reduced
  // motion snaps, and every frame still only ever draws towards the target.
  const [displayFill, setDisplayFill] = createSignal(0);
  let frame = 0;
  createEffect(() => {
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

  const edge = (box: ArtBox) => Math.round(box.width * displayFill());

  return <TvView w={1920} h={1080} color={palette.bg}>
    <Show when={backdrop()}>
      <TvView w={1920} h={1080} fit="cover" src={imageSource(backdrop()!, imagePixels(1920), imagePixels(1080), "cover", 0)} />
      <TvView w={1920} h={1080} color="rgba(11,11,12,.76)" />
    </Show>

    <Show when={isRokuUi()}>
      <Show
        when={rawLogo()}
        fallback={
          <Show when={titleText()}>
            <Label x={460} y={356} w={1000} align="center" size={56} font="Onest700"
              maxwidth={1000} maxlines={2} content={titleText()} />
          </Show>
        }
      >
        <TvView x={ART.x} y={ART.y} w={ART.w} h={ART.h}>
          <Logo src={rawLogo()} w={ART.w} h={ART.h} maxWidth={ART.w} boxH={ART.h}
            centered fade={false} title={titleText()} size={56} />
        </TvView>
      </Show>
      <TvView shape="pill" x={740} y={episodeText() ? 598 : 562} w={440} h={6} color="rgba(255,255,255,.18)">
        <TvView shape="pill" x={0} y={0} w={Math.max(12, Math.round(440 * displayFill()))} h={6} color={palette.accent} />
      </TvView>
    </Show>

    <Show when={!isRokuUi() && logoBox()}>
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

    <Show when={!isRokuUi() && !logoBox() && titleBox()}>
      {(box) => (
        <>
          <TvView x={box().x} y={box().y} w={edge(box())} h={box().height} clipping={true} show={edge(box()) > 0}>
            <Label x={0} y={0} w={box().width} h={box().height} align="center" size={60} font="Onest700"
              maxwidth={box().width} maxlines={2} alpha={1} content={titleText()} />
          </TvView>
          <TvView x={box().x + edge(box())} y={box().y} w={box().width - edge(box())} h={box().height}
            clipping={true} show={edge(box()) < box().width}>
            <Label x={-edge(box())} y={0} w={box().width} h={box().height} align="center" size={60} font="Onest700"
              maxwidth={box().width} maxlines={2} alpha={0.25} content={titleText()} />
          </TvView>
        </>
      )}
    </Show>

    <Show when={episodeText()}>
      <Label x={460} y={544} w={1000} align="center" size={30} font="Onest600"
        maxwidth={1000} maxlines={2} color={palette.text} content={episodeText()} />
    </Show>

    <Label x={460} y={episodeText() ? 626 : 604} w={1000} align="center" size={26} font="Onest500" color={palette.muted} content={props.status} />
    <Label x={460} y={episodeText() ? 672 : 650} w={1000} align="center" size={22} color="rgba(182,180,175,.65)" content="Press Back to cancel" />
  </TvView>;
}
