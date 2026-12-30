import { createSignal } from "solid-js";
import type { Identity } from "./types";

export interface TitleLogoInput {
  logo?: string | null;
  identity?: Identity | null;
  parent_identity?: Identity | null;
}
export interface TitleLogoRequest {
  kind: "route" | "raw";
  url: string;
  raw: string;
  key: string;
}
/** Bumped after an idle saver or a hidden tab is dismissed. The renderer may
 * have freed image textures under memory pressure while the page was covered;
 * a new URL is what makes an existing node request its artwork again. */
const [imageEpoch, setImageEpoch] = createSignal(0);
const [clearlogosSupported, setClearlogosSupported] = createSignal(false);
const IMAGE_FAILURE_TTL_MS = 10 * 60_000;
const IMAGE_FAILURE_LIMIT = 256;
const failedImages = new Map<string, number>();
export function clearImageFailures() { failedImages.clear(); }
function pruneImageFailures(now: number) {
  for (const [key, expiresAt] of failedImages) {
    if (expiresAt <= now) failedImages.delete(key);
  }
}
export function imageFailureRemembered(key: string) {
  const expiresAt = failedImages.get(key);
  if (expiresAt === undefined) return false;
  if (expiresAt > Date.now()) return true;
  failedImages.delete(key);
  return false;
}
export function rememberImageFailure(key: string) {
  const now = Date.now();
  pruneImageFailures(now);
  failedImages.delete(key);
  failedImages.set(key, now + IMAGE_FAILURE_TTL_MS);
  while (failedImages.size > IMAGE_FAILURE_LIMIT) {
    const oldest = failedImages.keys().next().value;
    if (oldest === undefined) break;
    failedImages.delete(oldest);
  }
}
export function titleLogoFailed(request: TitleLogoRequest | undefined) {
  return !!request && imageFailureRemembered(request.key);
}
export function markTitleLogoFailed(request: TitleLogoRequest | undefined) {
  if (request) rememberImageFailure(request.key);
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function")
  window.addEventListener("online", clearImageFailures);
export function configureImageDelivery(clearlogos: boolean) {
  const next = clearlogos === true;
  if (clearlogosSupported() !== next) {
    setClearlogosSupported(next);
    clearImageFailures();
  }
}
const IMAGE_SOURCE_CACHE_LIMIT = 256;
const imageSourceCache = new Map<string, string>();
let imageApiOrigin: string | undefined;
export function configureImageApiOrigin(origin?: string) {
  imageSourceCache.clear();
  clearImageFailures();
  if (origin === undefined) { imageApiOrigin = undefined; return; }
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new Error("Images require a credential-free HTTPS API origin.");
  imageApiOrigin = url.origin;
}

function imdbId(value: string | undefined) {
  return value && /^tt\d{1,16}$/.test(value) ? value : undefined;
}
function identityImdb(identity: Identity | null | undefined) {
  if (!identity) return;
  return imdbId(identity.id) ?? identity.ids?.find(entry => entry.namespace === "imdb" && imdbId(entry.value))?.value;
}
function clearlogoRoute(imdb: string) {
  return versioned(new URL(`/api/images/clearlogo/v1/${imdb}.png`, imageApiOrigin ?? location.origin).toString(), imageEpoch());
}
function metahubLogoImdb(raw: string) {
  try {
    let url = new URL(raw, location.href);
    if (url.hostname === "wsrv.nl" && url.protocol === "https:" && !url.username && !url.password)
      url = new URL(url.searchParams.get("url") ?? "");
    const match = /^\/logo\/(?:small|medium|large)\/(tt\d{1,16})\/img$/.exec(url.pathname);
    if (url.protocol !== "https:" || url.hostname !== "images.metahub.space" || url.port ||
        url.username || url.password || url.search || url.hash || !match) return;
    return match[1];
  } catch { return; }
}
export function clearlogoSource(raw: string, identity?: Identity | null, parentIdentity?: Identity | null): string | undefined {
  if (!clearlogosSupported()) return;
  const imdb = metahubLogoImdb(raw) ?? identityImdb(parentIdentity) ?? identityImdb(identity);
  if (!imdb) return;
  return clearlogoRoute(imdb);
}
export function titleLogoRequest(input: TitleLogoInput, allowIdentityOnly = false): TitleLogoRequest | undefined {
  const raw = input.logo?.trim() ?? "";
  if (!raw && !allowIdentityOnly) return;
  const route = clearlogoSource(raw, input.identity, input.parent_identity);
  if (route) return { kind: "route", url: route, raw, key: `route:${route}` };
  if (!raw || clearlogosSupported()) return;
  return { kind: "raw", url: raw, raw, key: `raw:${raw}` };
}
export function reloadImages() {
  imageSourceCache.clear();
  setImageEpoch((value) => value + 1);
}
export const imageVersion = () => imageEpoch();

/** Request the pixels the stage can show, including its letterbox scale.
 *
 * The backing canvas never exceeds 1920x1080, so bitmap requests are capped at
 * 1x: a 4K/HiDPI window would otherwise ask for 2x artwork, quadrupling decode
 * memory and bandwidth for pixels the canvas cannot display. PS4 Canvas2D
 * renders through a 1280x720 backing store, so it asks for that ratio instead.
 */
export function imagePixels(logical: number): number {
  const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
  if (native || typeof window === "undefined") return Math.max(1, Math.ceil(logical));
  const ps4Canvas =
    typeof document !== "undefined" &&
    document.documentElement.dataset.rendererBackend === "canvas" &&
    typeof navigator !== "undefined" &&
    /PlayStation 4/i.test(navigator.userAgent);
  const cap = ps4Canvas ? 1280 / 1920 : 1;
  const scale = Math.min(cap, window.innerWidth / 1920, window.innerHeight / 1080);
  return Math.max(1, Math.ceil(logical * scale));
}

/** A fragment is not sent to the server. It changes the renderer's texture key
 * after an idle wake without touching signed query parameters or refetching
 * bytes the browser already has. */
function versioned(url: string, version: number) {
  if (!url || typeof url !== "string") return "";
  if (!version || url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("pkg:/")) return url;
  return `${url}${url.includes("#") ? "&" : "#"}_v=${version}`;
}

/** Public artwork transports used by the Android TV client. Proxying public
 * artwork keeps canvas readback and renderer textures same-origin and bounded. */
const publicHosts = new Set([
  "images.metahub.space",
  "episodes.metahub.space",
  "live.metahub.space",
  "image.tmdb.org",
  "artworks.thetvdb.com",
  "assets.fanart.tv",
  "images.fanart.tv",
  "static.tvmaze.com",
  "i.imgur.com",
  "upload.wikimedia.org",
  "api.dicebear.com",
  "simkl.in",
]);

export function imageSource(
  url: string | null | undefined,
  width?: number,
  height?: number,
  fit: "cover" | "inside" = "cover",
  blur?: number,
): string {
  if (!url) return "";
  if (url.startsWith("pkg:/")) return url;
  const version = imageEpoch();
  const originKey = typeof location !== "undefined" ? location.href : "";
  const cacheKey = `${version}|${originKey}|${url}|${width ?? ""}|${height ?? ""}|${fit}|${blur ?? ""}`;
  const cached = imageSourceCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const store = (result: string) => {
    if (imageSourceCache.size >= IMAGE_SOURCE_CACHE_LIMIT) {
      const oldest = imageSourceCache.keys().next().value;
      if (oldest !== undefined) imageSourceCache.delete(oldest);
    }
    imageSourceCache.set(cacheKey, result);
    return result;
  };
  const applyBlur = (parameters: URLSearchParams) => {
    if (blur === undefined) return;
    if (Number.isFinite(blur) && blur > 0) parameters.set("blur", String(Math.max(0.3, Math.min(1000, blur))));
    else parameters.delete("blur");
  };
  try {
    const source = new URL(url, location.href);
    if (
      source.protocol === "https:" && source.hostname === "wsrv.nl" &&
      !source.username && !source.password && source.searchParams.has("url") &&
      (width || height)
    ) {
      if (width) source.searchParams.set("w", String(Math.max(1, Math.min(3840, Math.ceil(width)))));
      else source.searchParams.delete("w");
      if (height) source.searchParams.set("h", String(Math.max(1, Math.min(2160, Math.ceil(height)))));
      else source.searchParams.delete("h");
      source.searchParams.delete("dpr");
      source.searchParams.set("fit", fit);
      source.searchParams.set("we", "true");
      applyBlur(source.searchParams);
      return store(versioned(source.toString(), version));
    }
    const publicProxy = source.origin === (imageApiOrigin ?? location.origin) && source.protocol === "https:" &&
      !source.search && !source.hash && !source.username && !source.password &&
      !/^\d+(?:\.\d+){3}$/.test(source.hostname) && !/^(?:localhost)$|\.(?:local|test|internal)$/.test(source.hostname) &&
      /^\/api\/images\/simkl\/(?:posters|fanart|episodes)\/[A-Za-z0-9/]+_(?:s|cm|c|ca|m|w|medium|mobile|s48|d)\.(?:webp|jpg|png|gif)$/.test(source.pathname);
    if (!publicProxy && (source.origin === location.origin || !publicHosts.has(source.hostname)))
      return store(versioned(url, version));
    const proxy = new URL("https://wsrv.nl/");
    proxy.searchParams.set("url", source.toString());
    if (width) proxy.searchParams.set("w", String(Math.round(width)));
    if (height) proxy.searchParams.set("h", String(Math.round(height)));
    proxy.searchParams.set("fit", fit);
    proxy.searchParams.set("output", "webp");
    proxy.searchParams.set("q", "65");
    proxy.searchParams.set("we", "true");
    applyBlur(proxy.searchParams);
    return store(versioned(proxy.toString(), version));
  } catch {
    return url;
  }
}
