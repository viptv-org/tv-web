import type { ImageTexture } from "@solidtv/renderer";
import { getRenderer } from "@solidtv/solid";

let finalErrors: WeakSet<object> | undefined;

function imageTexture(src: string, w: number, h: number) {
  return getRenderer().createTexture("ImageTexture", { src, w, h }) as ImageTexture;
}

export function imageLoaded(src: string, w: number, h: number) {
  return imageTexture(src, w, h).state === "loaded";
}

/** Node events carry no URL, so one raised for an earlier source is told apart by its error. */
export function confirmImageFailure(src: string, w: number, h: number, error: unknown) {
  const texture = imageTexture(src, w, h);
  if (texture.state !== "failed" || texture.error !== error) return false;
  if (error && typeof error === "object") (finalErrors ??= new WeakSet<object>()).add(error);
  return true;
}

/** A texture also reads as failed between retries; only an error a node reported is final. */
export function imageFailed(src: string, w: number, h: number) {
  if (!finalErrors) return false;
  const texture = imageTexture(src, w, h);
  return texture.state === "failed" && !!texture.error && finalErrors.has(texture.error);
}
