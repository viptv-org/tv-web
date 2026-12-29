/** The ambient band behind Home's hero.
 *
 * The band starts at the top, runs past the poster carousel's title line by a
 * fifth of the poster row, and dissolves into the page ground over its bottom
 * 35%. Where a poster row sets its cards in front of the band the wash is
 * proxy-blurred; the bare hero and Continue rows keep the sharp artwork. The
 * band is the only part of the hero that moves with the carousel, so its
 * geometry lives here instead of in the components that draw it.
 */

import { FRAME } from "./layout";

/** The fixed logical frame every TV screen is laid out in. */
export const FRAME_WIDTH = FRAME.width;
export const FRAME_HEIGHT = FRAME.height;

/** The share of the band that dissolves into the page ground. */
export const HERO_FADE_RATIO = 0.35;
/** The band's proxy blur per mode. A row that sets a poster card in front of
 * the band (the popular-series carousel) is atmosphere, not the subject, so
 * its artwork is blurred by the proxy itself: the renderer has no cheap blur
 * filter and the blurred pixels never have to be sharpened or decoded at the
 * frame width. The bare hero and Continue rows carry the sharp design
 * reference and are never blurred. */
export const HERO_BAND_BLUR = { hero: 0, portrait: 60, continue: 0 } as const;
/** The band is decoded at the frame's width so the 1920 frame stays sharp. */
export const HERO_BAND_DECODE_WIDTH = FRAME_WIDTH;
/** How far the band runs past the carousel's title line, as a fifth of the row's poster height. */
export const HERO_BAND_OVERHANG = { hero: 77, portrait: 77, continue: 48 } as const;

/** Where the poster carousel's title line sits for each kind of row. The band
 * follows that line, so the two must never disagree. */
export const CAROUSEL_TOP = {
  hero: 824,
  portrait: 545.2,
  continue: 690.4,
} as const;

export type HeroBandMode = keyof typeof CAROUSEL_TOP;
export type HeroStageMode = HeroBandMode | "detail";

export interface HeroStageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HeroStage {
  /** The band's rect in the logical frame. */
  band: HeroStageRect;
  /** Where the artwork is drawn. The band crops it with a cover fit. */
  image: HeroStageRect;
  /** The band's bottom 35%: the ramp that dissolves into the page ground. */
  fade: HeroStageRect;
  /** Whether the band carries the ambient scrim. */
  scrim: boolean;
  clipped: boolean;
  decodeWidth: number;
  decodeHeight: number;
  blur?: number;
}

/** The band runs from the top to the carousel's title line, then a fifth of the poster row past it. */
export function heroStage(mode: HeroStageMode, carouselTop?: number): HeroStage {
  if (mode === "detail") {
    const full = { x: 0, y: 0, width: FRAME_WIDTH, height: FRAME_HEIGHT };
    return {
      band: full,
      image: full,
      fade: { x: 0, y: 0, width: 0, height: 0 },
      scrim: false,
      clipped: false,
      decodeWidth: FRAME_WIDTH,
      decodeHeight: FRAME_HEIGHT,
    };
  }
  const line = Math.max(1, Math.round(carouselTop ?? CAROUSEL_TOP[mode]));
  const height = line <= 1 ? 1 : line + HERO_BAND_OVERHANG[mode];
  const fade = Math.round(height * HERO_FADE_RATIO);
  const band = { x: 0, y: 0, width: FRAME_WIDTH, height };
  return {
    band,
    image: mode === "hero" ? { x: 390, y: 26, width: 1760, height: 990 } : band,
    fade: { x: 0, y: height - fade, width: FRAME_WIDTH, height: fade },
    scrim: true,
    clipped: false,
    decodeWidth: mode === "hero" ? 1760 : HERO_BAND_DECODE_WIDTH,
    decodeHeight: mode === "hero" ? 990 : Math.round((HERO_BAND_DECODE_WIDTH * height) / FRAME_WIDTH),
    blur: HERO_BAND_BLUR[mode],
  };
}
