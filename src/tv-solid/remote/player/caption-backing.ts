export type CaptionColor = { r: number; g: number; b: number; a: number };
export type CaptionBacking =
  | { kind: "box"; color: CaptionColor }
  | { kind: "none" };
export type CaptionEdge = "outline" | "shadow" | "none";

export const CAPTION_NO_BOX = "#00000000";
export const CAPTION_OUTLINE_EM = 0.05;
export const CAPTION_SHADOW_EM = 0.06;
export const MAX_CAPTION_LIFT = 40;
export const CAPTION_OUTLINE_STEPS = 16;
export const CAPTION_OVERLAY_STEPS = 8;

const named: Record<string, CaptionColor> = {
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  red: { r: 255, g: 0, b: 0, a: 1 },
  green: { r: 0, g: 255, b: 0, a: 1 },
  blue: { r: 0, g: 0, b: 255, a: 1 },
  yellow: { r: 255, g: 255, b: 0, a: 1 },
  magenta: { r: 255, g: 0, b: 255, a: 1 },
  cyan: { r: 0, g: 255, b: 255, a: 1 },
};

function clampChannel(value: number): number | null {
  return Number.isFinite(value) && value >= 0 && value <= 255 ? Math.round(value) : null;
}

function parseAlpha(value: string): number | null {
  const part = value.trim();
  if (!part) return null;
  const percent = part.endsWith("%");
  const number = Number(percent ? part.slice(0, -1) : part);
  if (!Number.isFinite(number)) return null;
  const alpha = percent ? number / 100 : number;
  return alpha >= 0 && alpha <= 1 ? alpha : null;
}

export function parseCaptionColor(value: unknown): CaptionColor | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().toLowerCase();
  if (!raw) return null;
  if (raw in named) return { ...named[raw] };
  if (raw.startsWith("#")) {
    const hex = raw.slice(1);
    if (!/^[0-9a-f]+$/.test(hex) || ![3, 4, 6, 8].includes(hex.length)) return null;
    const expanded = hex.length <= 4
      ? hex.split("").map(part => part + part).join("")
      : hex;
    if (expanded.length === 8) {
      return {
        r: parseInt(expanded.slice(2, 4), 16),
        g: parseInt(expanded.slice(4, 6), 16),
        b: parseInt(expanded.slice(6, 8), 16),
        a: parseInt(expanded.slice(0, 2), 16) / 255,
      };
    }
    return {
      r: parseInt(expanded.slice(0, 2), 16),
      g: parseInt(expanded.slice(2, 4), 16),
      b: parseInt(expanded.slice(4, 6), 16),
      a: 1,
    };
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(raw);
  if (!fn) return null;
  const parts = fn[1].split(",");
  if (parts.length !== 3 && parts.length !== 4) return null;
  const [r, g, b] = parts.slice(0, 3).map(part => part.trim() === "" ? NaN : Number(part));
  const red = clampChannel(r), green = clampChannel(g), blue = clampChannel(b);
  if (red === null || green === null || blue === null) return null;
  const alpha = parts.length === 4 ? parseAlpha(parts[3]) : 1;
  if (alpha === null) return null;
  return { r: red, g: green, b: blue, a: alpha };
}

export function captionTextColor(value: unknown): CaptionColor {
  return parseCaptionColor(value) ?? { r: 255, g: 255, b: 255, a: 1 };
}

export function captionBacking(background: unknown): CaptionBacking {
  const color = parseCaptionColor(background);
  return color && color.a > 0 ? { kind: "box", color } : { kind: "none" };
}

export function captionEdge(value: unknown, hasBox: boolean): CaptionEdge {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "outline" || raw === "shadow" || raw === "none") return raw;
  return hasBox ? "none" : "outline";
}

export function captionLift(value: unknown): number {
  const raw = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(raw)) return 0;
  return Math.min(MAX_CAPTION_LIFT, Math.max(0, raw)) / 100;
}

export function captionCssColor(color: CaptionColor): string {
  const alpha = Math.round(color.a * 1000) / 1000;
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

export interface CaptionAppearanceInput {
  font_scale?: number;
  text_color?: string;
  background_color?: string;
  edge_style?: string;
  lift?: number;
}

export interface CaptionPreferenceInput {
  subtitle_font_scale?: number;
  subtitle_text_color?: string;
  subtitle_background_color?: string;
  subtitle_edge_style?: string;
  subtitle_lift?: number;
}

export interface ResolvedCaptionAppearance {
  fontScale: number;
  textColor: CaptionColor;
  backing: CaptionBacking;
  edge: CaptionEdge;
  lift: number;
}

export function resolveCaptionAppearance(
  appearance: CaptionAppearanceInput | null | undefined,
  preferences: CaptionPreferenceInput | null | undefined,
): ResolvedCaptionAppearance {
  const rawScale = Number(appearance?.font_scale ?? preferences?.subtitle_font_scale ?? 1);
  const fontScale = Number.isFinite(rawScale) ? Math.min(2, Math.max(0.5, rawScale)) : 1;
  const textColor = captionTextColor(appearance?.text_color ?? preferences?.subtitle_text_color ?? "#FFFFFF");
  const backing = captionBacking(appearance?.background_color ?? preferences?.subtitle_background_color ?? CAPTION_NO_BOX);
  const edge = captionEdge(appearance?.edge_style ?? preferences?.subtitle_edge_style, backing.kind === "box");
  const lift = captionLift(appearance?.lift ?? preferences?.subtitle_lift);
  return { fontScale, textColor, backing, edge, lift };
}

function round(value: number, places: number): number {
  const scale = 10 ** places;
  const rounded = Math.round(value * scale) / scale;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function captionOutlineRing(steps = CAPTION_OUTLINE_STEPS): { x: number; y: number }[] {
  return Array.from({ length: steps }, (_, step) => {
    const angle = (2 * Math.PI * step) / steps;
    return {
      x: round(Math.cos(angle) * CAPTION_OUTLINE_EM, 4),
      y: round(Math.sin(angle) * CAPTION_OUTLINE_EM, 4),
    };
  });
}

export function captionOutlineShadows(): string {
  return captionOutlineRing()
    .map(({ x, y }) => `${x}em ${y}em 0 #000`)
    .join(", ");
}

export function captionShadow(): string {
  const offset = round(CAPTION_SHADOW_EM, 4);
  return `${offset}em ${offset}em ${offset}em #000`;
}

export function captionOutlineOffsets(fontSize: number, steps = CAPTION_OVERLAY_STEPS): { x: number; y: number }[] {
  return captionOutlineRing(steps).map(({ x, y }) => ({
    x: round(x * fontSize, 4),
    y: round(y * fontSize, 4),
  }));
}

export type CaptionOverlayLayer = { x: number; y: number; kind: "outline" | "shadow" | "text" };
export const CAPTION_OVERLAY_OUTLINE_LAYERS: readonly CaptionOverlayLayer[] = [
  ...captionOutlineRing(CAPTION_OVERLAY_STEPS).map(({ x, y }) => ({ x, y, kind: "outline" as const })),
  { x: 0, y: 0, kind: "text" },
];
export const CAPTION_OVERLAY_SHADOW_LAYERS: readonly CaptionOverlayLayer[] = [
  { x: round(CAPTION_SHADOW_EM, 4), y: round(CAPTION_SHADOW_EM, 4), kind: "shadow" },
  { x: 0, y: 0, kind: "text" },
];
export const CAPTION_OVERLAY_BOX_LAYERS: readonly CaptionOverlayLayer[] = [{ x: 0, y: 0, kind: "text" }];

const BROWSER_CUE_FONT_VW = 2.2;
const BROWSER_CUE_LINE_HEIGHT = 1.2;
const BROWSER_CUE_ASPECT = 16 / 9;
const BROWSER_CUE_HALF = 0.5;

export function browserCueLine(
  appearance: CaptionAppearanceInput | null | undefined,
  preferences: CaptionPreferenceInput | null | undefined,
  covered = 0,
): number | null {
  const resolved = resolveCaptionAppearance(appearance, preferences);
  const line = (BROWSER_CUE_FONT_VW / 100) * resolved.fontScale * BROWSER_CUE_ASPECT * BROWSER_CUE_LINE_HEIGHT;
  const lifted = Math.round(resolved.lift / line);
  const clear = Math.ceil(Math.max(0, Number.isFinite(covered) ? covered : 0) / line);
  const lines = Math.max(lifted, clear);
  if (lines <= 0) return null;
  return -1 - Math.min(lines, Math.floor(BROWSER_CUE_HALF / line));
}

export interface OverlayCaptionAppearance {
  fontScale?: number;
  textColor?: string;
  backgroundColor?: string;
  edgeStyle?: string;
  lift?: number;
}

export interface OverlayCaptionStyle {
  fontSize: number;
  textColor: string;
  boxColor: string | undefined;
  edge: CaptionEdge;
  lift: number;
  layers: readonly CaptionOverlayLayer[];
}

export function overlayCaptionStyle(appearance: OverlayCaptionAppearance | undefined): OverlayCaptionStyle {
  const scale = Number.isFinite(appearance?.fontScale) ? Math.min(2, Math.max(0.5, Number(appearance?.fontScale))) : 1;
  const fontSize = Math.max(24, Math.min(54, Math.round(36 * scale)));
  const backing = captionBacking(appearance?.backgroundColor);
  const edge = captionEdge(appearance?.edgeStyle, backing.kind === "box");
  const rawLift = Number(appearance?.lift);
  const lift = Number.isFinite(rawLift) ? Math.min(MAX_CAPTION_LIFT / 100, Math.max(0, rawLift)) : 0;
  return {
    fontSize,
    textColor: captionCssColor(captionTextColor(appearance?.textColor)),
    boxColor: backing.kind === "box" ? captionCssColor(backing.color) : undefined,
    edge,
    lift,
    layers: edge === "outline" ? CAPTION_OVERLAY_OUTLINE_LAYERS
      : edge === "shadow" ? CAPTION_OVERLAY_SHADOW_LAYERS
      : CAPTION_OVERLAY_BOX_LAYERS,
  };
}
