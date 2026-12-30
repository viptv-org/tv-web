import type { SurfaceShape } from "../surface-shape";
import { homeCardSize } from "./focus-frame";
import { detailEpisodeLayout } from "./hero-layout";
import { catalogTop, collectionHeight, CONTENT_WIDTH, DOUBLE_FEATURE, FILMSTRIP, LAYOUT, LINEUP } from "./layout";
import {
  LIVE_GUIDE_CHANNEL_WIDTH, LIVE_GUIDE_COLUMN_GAP, LIVE_GUIDE_ROW_GAP, LIVE_GUIDE_ROW_HEIGHT, LIVE_GUIDE_TOP,
} from "./live/guide-geometry";

export interface SkeletonBlock {
  x: number; y: number; w: number; h: number;
  shape: SurfaceShape;
  fill?: "card" | "surface";
}

const repeat = <T,>(count: number, block: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => block(index));
const line = (x: number, y: number, w: number, h: number, fill?: SkeletonBlock["fill"]): SkeletonBlock => ({ x, y, w, h, shape: "pill", fill });
const art = (x: number, y: number, w: number, h: number): SkeletonBlock => ({ x, y, w, h, shape: "catalogArt" });
const captions = (x: number, y: number, w: number) => [line(x, y + 18, w * 0.8, 20), line(x, y + 51, w * 0.5, 16)];

export const libraryControlsSkeleton = (): SkeletonBlock[] => [
  line(LAYOUT.inset, 140, 176, 64), line(LAYOUT.inset + 176 + LAYOUT.controlGap, 140, 300, 64),
];

export function gridSkeleton(library: boolean, layout: Parameters<typeof collectionHeight>[0]): SkeletonBlock[] {
  const y = catalogTop(library);
  const row = (top: number) => repeat(7, i => art(LAYOUT.inset + i * 248, top, 232, 324));
  if (!layout) return [...row(y), ...row(y + (library ? 418 : 424))];
  const panel = (x: number, w: number, h: number): SkeletonBlock => ({ x, y, w, h, shape: "panel" });
  const cards = row(y + collectionHeight(layout));
  if (layout === "double") return [
    panel(LAYOUT.inset, DOUBLE_FEATURE.width, DOUBLE_FEATURE.height),
    panel(DOUBLE_FEATURE.nextX, DOUBLE_FEATURE.nextWidth, DOUBLE_FEATURE.height),
    ...cards,
  ];
  if (layout === "lineup") return [
    panel(LINEUP.x, LINEUP.width, LINEUP.height),
    line(1346, y + 4, 136, 26),
    ...repeat<SkeletonBlock>(5, i => ({ x: 1346, y: y + 50 + i * 118, w: 478, h: 112, shape: "button", fill: "card" })),
    ...cards,
  ];
  const end = LAYOUT.rightEdge - 4 * FILMSTRIP.step;
  return [
    panel(LAYOUT.inset, end - LAYOUT.inset, FILMSTRIP.height),
    ...repeat(4, i => panel(end + (i + 1) * FILMSTRIP.step - FILMSTRIP.width, FILMSTRIP.width, FILMSTRIP.height)),
    line(LAYOUT.inset, y + 497, 390, 24),
    line(LAYOUT.inset, y + 545, 860, 22),
    ...cards,
  ];
}

const LIVE_ROWS = 6;

export function liveSkeleton(): SkeletonBlock[] {
  const info = LAYOUT.inset + 320 + 24, timeline = LAYOUT.inset + LIVE_GUIDE_CHANNEL_WIDTH + LIVE_GUIDE_COLUMN_GAP;
  return [
    { x: LAYOUT.inset, y: 240, w: 320, h: 180, shape: "thumbnail" },
    line(info, 244, 180, 16), line(info, 274, 460, 26), line(info, 313, 260, 16), line(info, 342, 760, 16),
    line(info, 396, 156, 44),
    ...repeat(LIVE_ROWS, row => {
      const y = LIVE_GUIDE_TOP + row * (LIVE_GUIDE_ROW_HEIGHT + LIVE_GUIDE_ROW_GAP);
      return [
        { x: LAYOUT.inset, y, w: LIVE_GUIDE_CHANNEL_WIDTH, h: LIVE_GUIDE_ROW_HEIGHT, shape: "dense" as const },
        { x: timeline, y, w: LAYOUT.inset + CONTENT_WIDTH - timeline, h: LIVE_GUIDE_ROW_HEIGHT, shape: "dense" as const },
      ];
    }).flat(),
  ];
}

export const calendarDaysSkeleton = (x: number): SkeletonBlock[] =>
  repeat(6, index => ({ x: x + index * 150, y: 140, w: 140, h: 64, shape: "button" }));

export const calendarSkeleton = (): SkeletonBlock[] => [
  ...repeat(5, index => ({ x: LAYOUT.inset, y: 250 + index * 128, w: 1100, h: 112, shape: "row" as const })),
  { x: 1292, y: 250, w: 532, h: 299, shape: "thumbnail" },
  line(1292, 582, 420, 32), line(1292, 676, 220, 18), line(1292, 716, 500, 20), line(1292, 750, 380, 20),
  { x: 1292, y: 858, w: 320, h: 64, shape: "button" },
];

export const searchCardsSkeleton = (): SkeletonBlock[] =>
  repeat(5, index => [art(index * 228, 68, 212, 318), ...captions(index * 228, 386, 212)]).flat();

export const searchRowSkeleton = (): SkeletonBlock[] => [line(0, 14, 260, 28), ...searchCardsSkeleton()];

export const searchChannelsSkeleton = (): SkeletonBlock[] => repeat(3, index => [
  { x: index * 376, y: 56, w: 356, h: 200, shape: "channel" as const }, line(index * 376, 271, 220, 18),
]).flat();

export const homeCardsSkeleton = (portrait: boolean): SkeletonBlock[] => {
  const card = homeCardSize(portrait);
  return repeat(portrait ? 7 : 4, index => art(index * card.step, 0, card.width, card.height));
};

export const homeSkeleton = (shelfTop: number): SkeletonBlock[] => [
  line(LAYOUT.inset, 426, 520, 60), line(LAYOUT.inset, 522, 420, 22),
  line(LAYOUT.inset, 574, 760, 20), line(LAYOUT.inset, 612, 600, 20),
  ...[[0, 220], [240, 72], [332, 72]].map(([x, w]) => ({ x: LAYOUT.inset + x, y: 668, w, h: 72, shape: "button" as const })),
  ...homeShelfSkeleton(shelfTop),
];

const homeShelfSkeleton = (top: number): SkeletonBlock[] => [
  line(LAYOUT.inset, top + 4, 300, 28),
  ...homeCardsSkeleton(false).map(block => ({ ...block, x: block.x + LAYOUT.inset, y: top + LAYOUT.sectionGap })),
];

export const detailMetadataSkeleton = (y: number): SkeletonBlock[] => [line(0, y + 4, 440, 22)];

export const detailDescriptionSkeleton = (y: number): SkeletonBlock[] =>
  [760, 800, 520].map((w, index) => line(0, y + 9 + index * 37.7, w, 20));

export const detailCardsSkeleton = (hasEpisodes: boolean, y: number): SkeletonBlock[] => hasEpisodes
  ? repeat(detailEpisodeLayout.columns, index => [
    art(index * detailEpisodeLayout.step, y, detailEpisodeLayout.width, detailEpisodeLayout.height),
    ...captions(index * detailEpisodeLayout.step, y + detailEpisodeLayout.height, detailEpisodeLayout.width),
  ]).flat()
  : repeat(7, index => art(index * 248, y, 232, 348));

export const detailListHeaderSkeleton = (hasEpisodes: boolean): SkeletonBlock[] => hasEpisodes
  ? [line(0, 10, 160, 32), line(192, 0, 260, 52), line(480, 16, 140, 20)]
  : [line(0, 4, 240, 28)];

export const settingsSkeleton = (): SkeletonBlock[] => repeat(7, row => {
  const y = 220 + row * 108;
  return [
    { x: 640, y, w: 1184, h: 96, shape: "settingsRow" as const, fill: "surface" as const },
    line(668, y + 24, 280 + (row % 3) * 70, 20, "card"), line(668, y + 58, 420 - (row % 2) * 90, 14, "card"), line(1660, y + 36, 128, 24, "card"),
  ];
}).flat();

export const profilesSkeleton = (tileX: (index: number) => number): SkeletonBlock[] => repeat(3, index => [
  { x: tileX(index), y: 380, w: 200, h: 200, shape: "avatar" as const }, line(tileX(index) + 40, 606, 120, 22),
]).flat();
