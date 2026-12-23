import { heroStage, type HeroStageMode } from "./hero-stage";
import { sdfTextMetrics } from "./text-measure";
import type { Card } from "./types";

export type HeroMode = 'hero' | 'landscape' | 'portrait' | 'detail';
export interface HeroLogoBox { x: number; y: number; width: number; height: number; rasterHeight?: number }
interface Rect { x: number; y: number; width: number; height: number }

/** The hero's composition names map onto the band's geometry. */
export function heroBandMode(mode: HeroMode): HeroStageMode {
  if (mode === 'detail') return 'detail';
  if (mode === 'landscape') return 'continue';
  return mode;
}

export const BRANDING_MOTION = {
  x: { duration: 220, easing: 'ease-out' },
  y: { duration: 220, easing: 'ease-out' },
  scale: { duration: 220, easing: 'ease-out' },
};
export const compactDetail = (zone: string) => ['episodes', 'seasons', 'recommendations'].includes(zone);
export function homePreviewTop(bottom = 690): number {
  return Math.max(96, 132 + Math.max(0, bottom - 40 - 132 - 310) / 2);
}
export function homeLogoBox(bottom?: number): HeroLogoBox {
  return bottom === undefined
    ? { x: 96, y: 330, width: 640, height: 160, rasterHeight: 160 }
    : { x: 96, y: homePreviewTop(bottom), width: 640, height: 120, rasterHeight: 120 };
}
export function detailLogoBox(episodes: boolean, compact: boolean): HeroLogoBox {
  const rasterHeight = episodes ? 134 : 190;
  return compact
    ? { x: 96, y: 54, width: 220, height: 68, rasterHeight }
    : { x: 96, y: episodes ? 250 : 220, width: 640, height: rasterHeight, rasterHeight };
}
export function detailBodyOffset(episodes: boolean, compact: boolean): number {
  return compact ? episodes ? -480 : -156 : 0;
}
export function detailListTop(episodes: boolean, seasons: boolean, compact: boolean): number {
  return compact ? episodes ? seasons ? 154 : 184 : 680 : seasons ? 816 : 836;
}
export const detailDescriptionWidth = 800;
export const detailDescriptionMaxLines = 3;
const DETAIL_METADATA_HEIGHT = 30;
const DETAIL_METADATA_GAP = 20;
const DETAIL_DESCRIPTION_SIZE = 26;
const DETAIL_DESCRIPTION_LINEHEIGHT = 1.45;
const DETAIL_ACTION_GAP = 48;
export function detailHasMetadata(card: Card | undefined): boolean {
  return Boolean(card?.view?.metadata_parts?.length || card?.view?.hero_badges?.length);
}
function measureDetailText(text: string): number {
  try {
    return sdfTextMetrics("26px Onest400").measureText(text).width;
  } catch {
    return text.length * 13;
  }
}
export function detailDescriptionLines(description: string | null | undefined): number {
  const text = description?.trim();
  if (!text) return 0;
  let lines = 0;
  for (const paragraph of text.split(/\r?\n/)) {
    if (!paragraph.trim()) {
      lines++;
      if (lines >= detailDescriptionMaxLines) return detailDescriptionMaxLines;
      continue;
    }
    let current = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (!current || measureDetailText(candidate) <= detailDescriptionWidth) {
        current = candidate;
      } else {
        lines++;
        if (lines >= detailDescriptionMaxLines) return detailDescriptionMaxLines;
        current = word;
      }
    }
    if (current) lines++;
    if (lines >= detailDescriptionMaxLines) return detailDescriptionMaxLines;
  }
  return Math.min(detailDescriptionMaxLines, lines);
}
export interface DetailBodyLayout {
  metadataY?: number;
  descriptionY?: number;
  actionY: number;
  progressY: number;
  descriptionLines: number;
}
export function detailBodyLayout(input: {
  hasEpisodes: boolean;
  hasMetadata: boolean;
  description?: string | null;
  pending?: boolean;
}): DetailBodyLayout {
  let cursor = input.hasEpisodes ? 410 : 432;
  const hasMetadata = input.hasMetadata || !!input.pending;
  const metadataY = hasMetadata ? Math.round(cursor) : undefined;
  if (hasMetadata) cursor += DETAIL_METADATA_HEIGHT + DETAIL_METADATA_GAP;
  const descriptionLines = detailDescriptionLines(input.description) || (input.pending ? detailDescriptionMaxLines : 0);
  const descriptionY = descriptionLines > 0 ? Math.round(cursor) : undefined;
  if (descriptionLines > 0) {
    cursor += descriptionLines * DETAIL_DESCRIPTION_SIZE * DETAIL_DESCRIPTION_LINEHEIGHT + DETAIL_ACTION_GAP;
  }
  const actionY = Math.round(cursor);
  return { metadataY, descriptionY, actionY, progressY: actionY + 80, descriptionLines };
}
export function heroArtworkImages(card: Card | undefined, kind: HeroMode): { background?: string; poster?: string } {
  if (!card) return {};
  if (kind === "detail") {
    const background = card.landscape ?? undefined;
    return { ...(background ? { background } : {}), ...(!background && card.poster ? { poster: card.poster } : {}) };
  }
  if (kind === "portrait") {
    return {
      ...(card.landscape || card.poster ? { background: card.landscape ?? card.poster ?? undefined } : {}),
      ...(card.poster ? { poster: card.poster } : {}),
    };
  }
  const background = kind === "landscape"
    ? card.view?.preview?.background ?? card.landscape ?? card.poster
    : card.landscape ?? card.poster;
  return background ? { background } : {};
}
export const detailEpisodeLayout = (() => {
  const columns = 4, gap = 24, left = 96, right = 1824;
  const width = Math.floor((right - left - gap * (columns - 1)) / columns);
  return {columns, width, height: Math.round(width * 9 / 16), step: width + gap};
})();
/** Fit the actual prepared pixels, including logos that do not fill their raster slot. */
export function logoScale(box: HeroLogoBox, width: number, height: number) {
  return Math.min(box.width / Math.max(1, width), box.height / Math.max(1, height));
}
/** Decode only the pixels needed by each composition; blur belongs to the proxy. */
export function heroArtworkLayout(mode: HeroMode, carouselTop?: number): {
  viewport: Rect; image: Rect; clipped: boolean; decodeWidth: number; decodeHeight: number; blur?: number; scrim: boolean;
} {
  const stage = heroStage(heroBandMode(mode), carouselTop);
  return {
    viewport: stage.band, image: stage.image, clipped: stage.clipped,
    decodeWidth: stage.decodeWidth, decodeHeight: stage.decodeHeight, blur: stage.blur,
    scrim: stage.scrim,
  };
}

/** Crossfading two frames of different band heights exposes a seam/strip of
 * the taller image below the shorter retiring frame. Only retain an outgoing
 * frame when both frames share the exact same band geometry. */
export function shouldRetainRetiringHeroFrame(
  outgoing: { kind: HeroMode; carouselTop: number } | undefined,
  incoming: { kind: HeroMode; carouselTop: number },
): boolean {
  if (!outgoing) return false;
  if (outgoing.kind === "detail" || incoming.kind === "detail") {
    return outgoing.kind === "detail" && incoming.kind === "detail";
  }
  return heroArtworkLayout(outgoing.kind, outgoing.carouselTop).viewport.height ===
    heroArtworkLayout(incoming.kind, incoming.carouselTop).viewport.height;
}

/** Bound browser TV backdrop decode dimensions so proxy resizing and WebGL
 * uploads stay fast without altering logical frame geometry. */
export function heroBackdropDecode(
  rawW: number,
  rawH: number,
  blur: number | undefined,
  native: boolean,
): { width: number; height: number; blur?: number } {
  if (native) return { width: rawW, height: rawH, blur };
  const maxW = blur && blur > 0 ? 480 : 1280;
  if (rawW <= maxW) return { width: rawW, height: rawH, blur };
  const ratio = maxW / rawW;
  return {
    width: maxW,
    height: Math.max(1, Math.round(rawH * ratio)),
    blur: blur && blur > 0 ? Math.max(1, Math.round(blur * ratio)) : blur,
  };
}
