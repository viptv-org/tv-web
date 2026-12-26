import {
  resolveCaptionAppearance,
  type CaptionColor,
} from "../../../src/tv-solid/remote/player/caption-backing";

export interface CaptionAppearance { font_scale?: number; text_color?: string; background_color?: string; edge_style?: string; lift?: number; }
const colors: Record<string, string> = {
  "255,255,255": "White", "0,0,0": "Black", "255,0,0": "Red", "0,255,0": "Green",
  "0,0,255": "Blue", "255,255,0": "Yellow", "255,0,255": "Magenta", "0,255,255": "Cyan",
};
function key(color: CaptionColor): string {
  return `${color.r},${color.g},${color.b}`;
}
function colorName(color: CaptionColor): string {
  return colors[key(color)] ?? "Default";
}
export function nativeCaptionStyle(appearance: CaptionAppearance): Record<string, string> {
  const resolved = resolveCaptionAppearance(appearance, undefined);
  const box = resolved.backing.kind === "box" ? resolved.backing.color : undefined;
  return {
    "Text/Size": resolved.fontScale < 1 ? "Small" : resolved.fontScale < 1.25 ? "Medium" : "Large",
    "Text/Color": colorName(resolved.textColor),
    "Text/Effect": resolved.edge === "outline" ? "Uniform" : resolved.edge === "shadow" ? "ShadowRight" : "None",
    "Background/Color": box ? colorName(box) : "Default",
    "Background/Opacity": box ? `${Math.max(25, Math.min(100, Math.round(box.a * 4) * 25))}%` : "Off",
  };
}
