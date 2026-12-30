/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, untrack, Show } from "solid-js";
import { TvView, TvText } from "../runtime";
import { imageSource, markTitleLogoFailed, titleLogoFailed, titleLogoRequest, type TitleLogoInput } from "./image-source";
import { clearTitleLogoImages, createTitleLogoBrowser } from "./title-logo";
import { logoLayout } from "../platform/logo-layout";
import { reducedMotion } from "./motion";
import { tokens } from "../../theme/viptv-tokens.generated";
import { buttonShadow } from "./button-shadow";
import { topbarScrimSource } from "./tv-artwork.generated";
import { labelContent, labelLineheight } from "./label-text";
const [accentColor, setAccentColor] = createSignal<string>(
  tokens["color.accent.default"],
);
/** The server-owned display preference decides the accent; the designed
 * default applies until a profile's preference snapshot arrives. */
export function applyAccentColor(value: string) {
  setAccentColor(value);
}
export const palette = {
  bg: tokens["color.bg"],
  text: tokens["color.text.primary"],
  body: tokens["color.text.body"],
  muted: tokens["color.text.secondary"],
  surface: tokens["color.surface.1"],
  surface2: tokens["color.surface.2"],
  buffered: tokens["color.fill.buffered"],
  segmentIntro: "#9AC7FF",
  segmentRecap: "#B79CFF",
  segmentCredits: "#8CE0A8",
  get accent() {
    return accentColor();
  },
};
const paths: Record<string, string> = {
  star: "M12 1 15 8.4 23 9 17 14.4 18.9 22 12 17.9 5.1 22 7 14.4 1 9 9 8.4Z",
  play: "M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z",
  pause: "M8 5v14M16 5v14",
  lock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4M12 14v3",
  plus: "M12 5v14M5 12h14",
  info: "M12 16v-4M12 8h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z",
  search: "M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  back: "M15 18l-6-6 6-6",
  down: "M6 9l6 6 6-6",
  space: "M22 17v1c0 .5-.5 1-1 1H3c-.5 0-1-.5-1-1v-1",
  delete: "M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM12 9l6 6M18 9l-6 6",
  refresh: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5",
  edit: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4",
  "profile-lock": "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  episodes: "M4 4h16v16H4zM8 4v16M4 9h4M4 15h4",
  "player-episodes": "M7 3h10M5 6h14M4 9h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z",
  "player-tracks": "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM6 10h3m4 0h5M6 14h8m3 0h1",
  "player-sources": "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  "player-fit": "M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4M8 9h8v6H8z",
  "player-next": "M5 5l11 7-11 7zM19 5v14",
  "player-skip": "M5 6l6 6-6 6m8-12 6 6-6 6",
  check: "M5 12l4 4L19 6",
  chevron: "m9 18 6-6-6-6",
  arrow: "M5 12h14M12 5l7 7-7 7",
  close: "M6 6l12 12M6 18L18 6",
  audio: "M4 10v4h4l5 4V6l-5 4zM17 8a6 6 0 0 1 0 8",
  fit: "M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7",
  fill: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7",
  alert: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 8v4M12 16h.01",
  sliders: "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4",
};
const cache = new Map<string, string>();
export function outline(w:number,h:number,radius:number,width:number,color:string,opacity=1) {
  const key=`outline:${w}:${h}:${radius}:${width}:${color}:${opacity}`;
  let value=cache.get(key);
  if(!value){value="data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" data-radius="${radius}" fill="none"><rect x="${width/2}" y="${width/2}" width="${w-width}" height="${h-width}" rx="${Math.max(0,radius-width/2)}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}"/></svg>`);cache.set(key,value);}
  return value;
}
export function cardOutline(w: number, h: number, focused: boolean, radius = 16) {
  if (focused && typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined")
    return `pkg:/assets/focus/${w}x${h}.png`;
  const key = `card-outline:${w}:${h}:${focused}:${radius}`;
  let value = cache.get(key);
  if (!value) {
    value = "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-radius="${radius}" fill="none">` +
      (focused
        ? `<rect x="1.5" y="1.5" width="${w-3}" height="${h-3}" rx="${Math.max(0,radius-1.5)}" stroke="white" stroke-width="3"/><rect x="4" y="4" width="${w-8}" height="${h-8}" rx="${Math.max(0,radius-4)}" stroke="black" stroke-opacity=".35" stroke-width="2"/>`
        : `<rect x=".5" y=".5" width="${w-1}" height="${h-1}" rx="${Math.max(0,radius-0.5)}" stroke="white" stroke-opacity=".08"/>`) + '</svg>',
    );
    cache.set(key, value);
  }
  return value;
}
export const iconPath = (name: string) => paths[name] ?? paths.info;
export function icon(name: string, dark = false, strokeWidth = 2.2, tint?: string) {
  const key = name + dark + strokeWidth + (tint ?? "");
  let value = cache.get(key);
  if (!value) {
    value =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" data-icon="${name}" fill="${(name === "play" || name === "star") ? (tint ?? (dark ? "#111113" : "#F4F2EE")) : "none"}" stroke="${(name === "play" || name === "star") ? "none" : (tint ?? (dark ? "#111113" : "#F4F2EE"))}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] ?? paths.info}"/></svg>`,
      );
    cache.set(key, value);
  }
  return value;
}
/** Settings nav icons: the Tv3 settings boards' exact 28px strokes. */
const navIconPaths: Record<string, string> = {
  Account:
    '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  Profiles:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  Playback:
    '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
  "Subtitles & audio":
    '<rect width="18" height="14" x="3" y="5" rx="2" ry="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>',
  "Add-ons":
    '<path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 0-3.014-3.015 1 1 0 0 1 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/>',
  "Source integrations":
    '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  Display:
    '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
  "Parental controls":
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  About:
    '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
};
export function navIcon(name: string, dark = false, active = false) {
  const key = `nav:${name}:${dark}:${active}`;
  let value = cache.get(key);
  if (!value) {
    const stroke = dark ? "#111113" : active ? "#F4F2EE" : "#B6B4AF";
    const iconSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    value =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" data-icon="${iconSlug}" fill="none" stroke="${stroke}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${navIconPaths[name] ?? navIconPaths.About}</svg>`,
      );
    cache.set(key, value);
  }
  return value;
}
export function Label(props: Record<string, any>) {
  // Keep this a getter: the component body runs once, and a plain value here
  // froze the first content (the Search field then kept its placeholder).
  const content = () => labelContent(props.content);
  return <TvText font="Onest" color={palette.text} {...props} content={content()} lineheight={labelLineheight(props.font, props.size, props.lineheight)} />;
}
export const buttonInk = "#111113";
export const buttonShade = .16;
export const buttonIconSize = 28;
export function buttonIconX(width: number, size: number, glyph: string, labelled: boolean, pill: boolean) {
  if (!labelled) return (width - size) / 2;
  return pill && glyph === "play" ? 56 : 28;
}
export function Button(props: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  label?: string;
  icon?: string;
  iconSize?: number;
  focused: boolean;
  disabled?: boolean;
  shadow?: boolean;
  pill?: boolean;
  hidden?: boolean;
  labelRef?: (node: import("@solidtv/solid").ElementNode) => void;
}) {
  return (
    <TvView x={props.x} y={props.y} alpha={props.hidden ? 0 : 1}>
    <Show when={props.shadow}><TvView x={-100} y={-100} w={(props.w??72)+200} h={(props.h??72)+200} src={buttonShadow(props.w??72,props.h??72,16)} show={props.focused}/></Show>
    <TvView shape={props.pill ? "pill" : "button"}
      w={props.w ?? 72}
      h={props.h ?? 72}
      color={props.focused ? palette.text : `rgba(255,255,255,${buttonShade})`}
      alpha={props.disabled ? 0.45 : 1}
    >
      <Show when={props.icon}>
        <TvView
          x={buttonIconX(props.w ?? 72, props.iconSize ?? buttonIconSize, props.icon!, !!props.label, !!props.pill)}
          y={((props.h ?? 72) - (props.iconSize ?? buttonIconSize)) / 2}
          w={props.iconSize ?? buttonIconSize}
          h={props.iconSize ?? buttonIconSize}
          src={icon(props.icon!, props.focused)}
        />
      </Show>
      <Show when={props.label}>
        <Label
          nodeRef={props.labelRef}
          x={props.icon ? (props.pill && props.icon === "play" ? 96 : 66) : 24}
          centerY={(props.h ?? 72) / 2}
          size={(props.h ?? 72) <= 56 ? 22 : 26}
          font="Onest700"
          maxwidth={(props.w ?? 260) - (props.icon ? 82 : 48)}
          maxlines={1}
          content={props.label}
          color={props.focused ? buttonInk : palette.text}
        />
      </Show>
    </TvView>
    </TvView>
  );
}
export function topBarGradient() {
  return topbarScrimSource();
}

let browseWideScrim: ImageData | undefined;
/** The wide left scrim from TvHomeBackdrop's hero backdrop. It darkens the
 * ambient plane under the browse summary so the sharp art has no visible edge. */
export function browseWideScrimGradient() {
  if (!browseWideScrim) {
    browseWideScrim = new ImageData(480, 2);
    for (let x = 0; x < 480; x++) {
      const t = x / 479,
        alpha = t < 0.625 ? 0.92 * Math.pow(1 - t / 0.625, 1.15) : 0,
        a = Math.round(alpha * 255);
      for (let y = 0; y < 2; y++) {
        const i = (y * 480 + x) * 4;
        browseWideScrim.data[i] = 11;
        browseWideScrim.data[i + 1] = 11;
        browseWideScrim.data[i + 2] = 12;
        browseWideScrim.data[i + 3] = a;
      }
    }
  }
  return browseWideScrim;
}

let leftScrim: ImageData | undefined;
/** The browsing plane's 560px horizontal dissolve into the page background. */
export function leftScrimGradient() {
  if (!leftScrim) {
    leftScrim = new ImageData(140, 2);
    for (let x = 0; x < 140; x++) {
      const a = Math.round(Math.pow(1 - x / 139, 1.25) * 255);
      for (let y = 0; y < 2; y++) {
        const i = (y * 140 + x) * 4;
        leftScrim.data[i] = 11;
        leftScrim.data[i + 1] = 11;
        leftScrim.data[i + 2] = 12;
        leftScrim.data[i + 3] = a;
      }
    }
  }
  return leftScrim;
}

let bottomScrim: ImageData | undefined;
/** The 240px bottom fade under the browsing artwork. */
export function bottomScrimGradient() {
  if (!bottomScrim) {
    bottomScrim = new ImageData(2, 60);
    for (let y = 0; y < 60; y++) {
      const a = Math.round(Math.pow(y / 59, 1.25) * 255);
      for (let x = 0; x < 2; x++) {
        const i = (y * 2 + x) * 4;
        bottomScrim.data[i] = 11;
        bottomScrim.data[i + 1] = 11;
        bottomScrim.data[i + 2] = 12;
        bottomScrim.data[i + 3] = a;
      }
    }
  }
  return bottomScrim;
}

let liveScrim: ImageData | undefined;
/** The 90px bottom scrim under the Live preview's "OK to watch" row. */
export function livePreviewScrim() {
  if (!liveScrim) {
    liveScrim = new ImageData(2, 72);
    for (let y = 0; y < 72; y++) {
      const a = Math.round(0.65 * Math.pow(y / 71, 1.35) * 255);
      for (let x = 0; x < 2; x++) {
        const i = (y * 2 + x) * 4;
        liveScrim.data[i] = 0;
        liveScrim.data[i + 1] = 0;
        liveScrim.data[i + 2] = 0;
        liveScrim.data[i + 3] = a;
      }
    }
  }
  return liveScrim;
}

export function clearLogoCache() {
  clearTitleLogoImages();
}

const LOGO_FADE_TRANSITION = { alpha: { duration: 150, easing: "ease-out" } } as const;

export function Logo(props: {
  src?: string;
  card?: TitleLogoInput;
  h: number;
  w?: number;
  maxWidth?: number;
  title?: string;
  size?: number;
  /** Bottom-align the logo in a fixed box, as the Android TV hero does. */
  boxH?: number;
  centered?: boolean;
  alpha?: number;
  fade?: boolean;
  pendingText?: boolean;
  fallback?: boolean;
  label?: Record<string, any>;
  onReady?: (geometry?: {width:number;height:number}) => void;
  onError?: () => void;
}) {
  const input = (): TitleLogoInput => props.card
    ? { logo: props.card.logo ?? props.src, identity: props.card.identity, parent_identity: props.card.parent_identity }
    : { logo: props.src };
  const request = createMemo(() => titleLogoRequest(input()), undefined, {
    equals: (previous, next) => previous?.key === next?.key,
  });
  const width = () => Math.max(1, props.w ?? props.maxWidth ?? 800);
  const height = () => Math.max(1, props.h);
  const slotHeight = () => props.boxH ?? height();
  const labelProps = () => ({
    content: props.title ?? "",
    size: props.size ?? 56,
    font: "Onest700",
    maxwidth: width(),
    maxlines: 2,
    ...(props.label ?? {}),
  });
  if (typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined") {
    const [stateKey, setStateKey] = createSignal("");
    const [readyKey, setReadyKey] = createSignal("");
    const failed = () => {
      const value = request();
      return !value || titleLogoFailed(value) || stateKey() === `failed:${value.key}`;
    };
    const ready = () => {
      const value = request();
      return !!value && readyKey() === value.key;
    };
    createEffect(() => {
      request()?.key;
      setStateKey("");
      setReadyKey("");
    });
    let notifiedKey = "";
    createEffect(() => {
      const value = request();
      if (value && failed() && notifiedKey !== value.key) {
        notifiedKey = value.key;
        untrack(() => props.onError?.());
      }
    });
    return <TvView w={width()} h={slotHeight()} alpha={props.alpha ?? 1}>
      <Show when={failed() ? undefined : request()} keyed>
        {(value) => (
          <TvView
            w={width()}
            h={height()}
            src={value.kind === "route" ? value.url : imageSource(value.raw, width(), height(), "inside")}
            fit="contain"
            preload
            alpha={ready() ? 1 : 0}
            transition={props.fade === false || reducedMotion() ? undefined : LOGO_FADE_TRANSITION}
            onLoad={() => {
              if (ready()) return;
              setReadyKey(value.key);
              untrack(() => props.onReady?.());
            }}
            onError={() => {
              markTitleLogoFailed(value);
              setStateKey(`failed:${value.key}`);
              setReadyKey("");
            }}
            logo
            centeredLogo={props.centered}
          />
        )}
      </Show>
      <Show when={props.fallback !== false && (failed() || (props.pendingText && !ready()))}>
        <Label {...labelProps()} />
      </Show>
    </TvView>;
  }
  const browser = createTitleLogoBrowser({
    request,
    height,
    width: () => props.w,
    maxWidth: () => props.maxWidth ?? 800,
  });
  const [readyKey, setReadyKey] = createSignal("");
  const [renderFailedKey, setRenderFailedKey] = createSignal("");
  let notifiedKey = "";
  createEffect(() => {
    request()?.key;
    setReadyKey("");
    setRenderFailedKey("");
    notifiedKey = "";
  });
  const effectiveStatus = () => {
    const value = request();
    if (!value) return "absent";
    if (renderFailedKey() === value.key) return "failed";
    return browser.status();
  };
  const geometry = createMemo(() => {
    const value = browser.art();
    return value ? logoLayout(width(), height(), value.width, value.height, props.centered) : undefined;
  });
  createEffect(() => {
    const value = request();
    if (!value) return;
    const status = effectiveStatus();
    if (status === "failed") {
      if (notifiedKey !== value.key) {
        notifiedKey = value.key;
        untrack(() => props.onError?.());
      }
      return;
    }
    if (status === "ready" && readyKey() !== value.key) {
      if (geometry()) setReadyKey(value.key);
    }
  });
  const onRendererError = (value: NonNullable<ReturnType<typeof request>>) => {
    markTitleLogoFailed(value);
    setRenderFailedKey(value.key);
    setReadyKey("");
  };
  const showLabel = () => {
    if (props.fallback === false) return false;
    const status = effectiveStatus();
    return status === "absent" || status === "failed" || (props.pendingText === true && status === "pending");
  };
  const ready = createMemo(() => effectiveStatus() === "ready" ? geometry() : undefined);
  const art = () => browser.art();
  return <TvView w={width()} h={slotHeight()} alpha={props.alpha ?? 1}>
    <Show when={request()} keyed>
      {(value) => (
        <Show when={ready()}>
          {(box) => (
            <TvView
              x={box().x ?? 0}
              y={props.centered ? box().y : Math.max(0, slotHeight() - box().height)}
              w={box().width}
              h={box().height}
              preload={art()?.kind === "route" || !!props.onReady}
              src={art()?.src}
              alpha={art()?.kind === "route" ? (readyKey() === value.key ? 1 : 0) : 1}
              transition={art()?.kind === "route" && props.fade !== false && !reducedMotion() ? LOGO_FADE_TRANSITION : undefined}
              onLoad={() => untrack(() => props.onReady?.(box()))}
              onError={() => onRendererError(value)}
            />
          )}
        </Show>
      )}
    </Show>
    <Show when={showLabel()}><Label {...labelProps()} /></Show>
  </TvView>;
}
