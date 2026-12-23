import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import {
  imageSource,
  imageVersion,
  markTitleLogoFailed,
  titleLogoFailed,
  type TitleLogoRequest,
} from "./image-source";

export type TitleLogoStatus = "absent" | "pending" | "ready" | "failed";
export type TitleLogoArt = {
  src: string | ImageData | HTMLCanvasElement;
  width: number;
  height: number;
  kind: "route" | "raw";
};
type LogoLayout = { height: number; width?: number; maxWidth?: number };
type LogoPixels = { pixels: ImageData | HTMLCanvasElement; w: number; h: number };

const routeImages = new Map<string, { width: number; height: number }>();
const rawImages = new Map<string, TitleLogoArt>();
const inFlight = new Map<string, Promise<TitleLogoArt>>();
const ROUTE_CACHE_LIMIT = 128;
const RAW_CACHE_LIMIT = 48;

export function clearTitleLogoImages() {
  for (const entry of rawImages.values()) releaseCanvas(entry);
  rawImages.clear();
  routeImages.clear();
}

function storeBounded<T>(cache: Map<string, T>, key: string, value: T, limit: number) {
  if (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}
function releaseCanvas(entry: TitleLogoArt | undefined) {
  if (entry && typeof HTMLCanvasElement !== "undefined" && entry.src instanceof HTMLCanvasElement)
    delete (entry.src as HTMLCanvasElement & { __sharedCanvas?: boolean }).__sharedCanvas;
}
function rawCacheKey(request: TitleLogoRequest, layout: LogoLayout) {
  return `${request.key}|${layout.height}|${layout.width ?? ""}|${layout.maxWidth ?? 800}`;
}
function cachedArt(request: TitleLogoRequest, layout: LogoLayout) {
  if (request.kind === "route") {
    const dims = routeImages.get(request.key);
    return dims ? { src: request.url, width: dims.width, height: dims.height, kind: "route" as const } : undefined;
  }
  return rawImages.get(rawCacheKey(request, layout));
}

function convertLogo(image: HTMLImageElement, layout: LogoLayout): LogoPixels {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const aspect = imageWidth / imageHeight;
  const maxWidth = layout.maxWidth ?? 800;
  const h = layout.width
    ? Math.min(layout.height, layout.width / aspect)
    : Math.max(1, Math.round(Math.min(layout.height, maxWidth / aspect)));
  const w = layout.width
    ? h * aspect
    : Math.max(1, Math.round(aspect * h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = context.getImageData(0, 0, canvas.width, canvas.height);
  let hasAlpha = false;
  const pixels32 = new Uint32Array(data.data.buffer);
  for (let i = 0; i < pixels32.length; i++) {
    if ((pixels32[i] >>> 24) < 250) {
      hasAlpha = true;
      break;
    }
  }
  if (!hasAlpha) {
    const bytes = data.data;
    for (let i = 0; i < bytes.length; i += 4) {
      const r = bytes[i], g = bytes[i + 1], b = bytes[i + 2];
      const white = r >= g ? (r >= b ? r : b) : (g >= b ? g : b);
      bytes[i + 3] = Math.round((bytes[i + 3] * white) / 255);
      if (white) {
        const scale = 255 / white;
        bytes[i] = r * scale;
        bytes[i + 1] = g * scale;
        bytes[i + 2] = b * scale;
      }
    }
  }
  if (typeof document !== "undefined" && document.documentElement.dataset.rendererBackend === "canvas") {
    if (!hasAlpha) context.putImageData(data, 0, 0);
    (canvas as HTMLCanvasElement & { __sharedCanvas?: boolean }).__sharedCanvas = true;
    return { pixels: canvas, w: canvas.width, h: canvas.height };
  }
  return { pixels: data, w: canvas.width, h: canvas.height };
}

function loadLogoImage(url: string, anonymous: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (anonymous) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Logo failed to load"));
    image.src = url;
  });
}

function fetchTitleLogo(request: TitleLogoRequest, layout: LogoLayout): Promise<TitleLogoArt> {
  if (request.kind === "route") {
    return loadLogoImage(request.url, false).then(image => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!(width > 0 && height > 0)) throw new Error("Logo has no dimensions");
      storeBounded(routeImages, request.key, { width, height }, ROUTE_CACHE_LIMIT);
      return { src: request.url, width, height, kind: "route" as const };
    });
  }
  const proxied = imageSource(request.raw, 800);
  const urls = proxied && proxied !== request.raw ? [proxied, request.raw] : [request.raw];
  let lastError: unknown;
  const attempt = (index: number): Promise<TitleLogoArt> => {
    if (index >= urls.length) return Promise.reject(lastError ?? new Error("Logo failed to load"));
    return loadLogoImage(urls[index]!, true).then(image => {
      const converted = convertLogo(image, layout);
      return { src: converted.pixels, width: converted.w, height: converted.h, kind: "raw" as const };
    }).catch(error => {
      lastError = error;
      return attempt(index + 1);
    });
  };
  return attempt(0);
}

function requestTitleLogo(request: TitleLogoRequest, layout: LogoLayout): Promise<TitleLogoArt> {
  const key = request.kind === "route" ? `route:${request.key}` : rawCacheKey(request, layout);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const promise = fetchTitleLogo(request, layout).then(art => {
    if (art.kind === "raw") {
      const cacheKey = rawCacheKey(request, layout);
      if (rawImages.size >= RAW_CACHE_LIMIT) {
        const oldest = rawImages.keys().next().value;
        if (oldest !== undefined) { releaseCanvas(rawImages.get(oldest)); rawImages.delete(oldest); }
      }
      rawImages.set(cacheKey, art);
    }
    return art;
  }, error => {
    markTitleLogoFailed(request);
    throw error;
  }).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function createTitleLogoBrowser(options: {
  request: Accessor<TitleLogoRequest | undefined>;
  height: Accessor<number>;
  width?: Accessor<number | undefined>;
  maxWidth?: Accessor<number | undefined>;
}) {
  const [status, setStatus] = createSignal<TitleLogoStatus>("absent");
  const [art, setArt] = createSignal<TitleLogoArt>();
  createEffect(() => {
    imageVersion();
    const request = options.request();
    const layout: LogoLayout = {
      height: options.height(),
      width: options.width?.(),
      maxWidth: options.maxWidth?.(),
    };
    setArt(undefined);
    if (!request) { setStatus("absent"); return; }
    if (titleLogoFailed(request)) { setStatus("failed"); return; }
    const cached = cachedArt(request, layout);
    if (cached) { setArt(cached); setStatus("ready"); return; }
    setStatus("pending");
    let cancelled = false;
    onCleanup(() => { cancelled = true; });
    void requestTitleLogo(request, layout).then(
      value => { if (!cancelled) { setArt(value); setStatus("ready"); } },
      () => { if (!cancelled) setStatus("failed"); },
    );
  });
  return { status, art };
}
