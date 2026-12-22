export type CaptionColor = { r: number; g: number; b: number; a: number };
export type CaptionBacking =
  | { kind: "box"; color: CaptionColor }
  | { kind: "outline" };

export const CAPTION_NO_BOX = "#00000000";
export const CAPTION_OUTLINE_EM = 0.05;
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
    const channels = expanded.length === 6
      ? expanded
      : expanded.slice(0, 6);
    const alphaHex = expanded.length === 8 ? expanded.slice(6, 8) : "ff";
    return {
      r: parseInt(channels.slice(0, 2), 16),
      g: parseInt(channels.slice(2, 4), 16),
      b: parseInt(channels.slice(4, 6), 16),
      a: parseInt(alphaHex, 16) / 255,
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
  return color && color.a > 0 ? { kind: "box", color } : { kind: "outline" };
}

export function captionCssColor(color: CaptionColor): string {
  const alpha = Math.round(color.a * 1000) / 1000;
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

export interface CaptionAppearanceInput {
  font_scale?: number;
  text_color?: string;
  background_color?: string;
}

export interface CaptionPreferenceInput {
  subtitle_font_scale?: number;
  subtitle_text_color?: string;
  subtitle_background_color?: string;
}

export interface ResolvedCaptionAppearance {
  fontScale: number;
  textColor: CaptionColor;
  backing: CaptionBacking;
}

export function resolveCaptionAppearance(
  appearance: CaptionAppearanceInput | null | undefined,
  preferences: CaptionPreferenceInput | null | undefined,
): ResolvedCaptionAppearance {
  const rawScale = Number(appearance?.font_scale ?? preferences?.subtitle_font_scale ?? 1);
  const fontScale = Number.isFinite(rawScale) ? Math.min(2, Math.max(0.5, rawScale)) : 1;
  const textColor = captionTextColor(appearance?.text_color ?? preferences?.subtitle_text_color ?? "#FFFFFF");
  const backing = captionBacking(appearance?.background_color ?? preferences?.subtitle_background_color ?? CAPTION_NO_BOX);
  return { fontScale, textColor, backing };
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

export function captionOutlineOffsets(fontSize: number, steps = CAPTION_OVERLAY_STEPS): { x: number; y: number }[] {
  return captionOutlineRing(steps).map(({ x, y }) => ({
    x: round(x * fontSize, 4),
    y: round(y * fontSize, 4),
  }));
}

export type CaptionOverlayLayer = { x: number; y: number; outline: boolean };
export const CAPTION_OVERLAY_OUTLINE_LAYERS: readonly CaptionOverlayLayer[] = [
  ...captionOutlineRing(CAPTION_OVERLAY_STEPS).map(({ x, y }) => ({ x, y, outline: true })),
  { x: 0, y: 0, outline: false },
];
export const CAPTION_OVERLAY_BOX_LAYERS: readonly CaptionOverlayLayer[] = [{ x: 0, y: 0, outline: false }];

export interface OverlayCaptionAppearance {
  fontScale?: number;
  textColor?: string;
  backgroundColor?: string;
}

export interface OverlayCaptionStyle {
  fontSize: number;
  textColor: string;
  boxColor: string | undefined;
  layers: readonly CaptionOverlayLayer[];
}

export function overlayCaptionStyle(appearance: OverlayCaptionAppearance | undefined): OverlayCaptionStyle {
  const scale = Number.isFinite(appearance?.fontScale) ? Math.min(2, Math.max(0.5, Number(appearance?.fontScale))) : 1;
  const fontSize = Math.max(24, Math.min(54, Math.round(36 * scale)));
  const backing = captionBacking(appearance?.backgroundColor);
  return {
    fontSize,
    textColor: captionCssColor(captionTextColor(appearance?.textColor)),
    boxColor: backing.kind === "box" ? captionCssColor(backing.color) : undefined,
    layers: backing.kind === "outline" ? CAPTION_OVERLAY_OUTLINE_LAYERS : CAPTION_OVERLAY_BOX_LAYERS,
  };
}
