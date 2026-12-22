import {
  captionBacking,
  captionTextColor,
  parseCaptionColor,
  type CaptionColor,
} from "../../../src/tv-solid/remote/player/caption-backing";

export interface CaptionAppearance { font_scale?: number; text_color?: string; background_color?: string; }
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
  const scale = Number(appearance.font_scale ?? 1);
  const text = captionTextColor(appearance.text_color ?? "#FFFFFF");
  const background = parseCaptionColor(appearance.background_color ?? "#00000000");
  const backing = captionBacking(appearance.background_color ?? "#00000000");
  return {
    "Text/Size": !Number.isFinite(scale) || scale < 1 ? "Small" : scale < 1.25 ? "Medium" : "Large",
    "Text/Color": colorName(text),
    "Text/Effect": backing.kind === "outline" ? "Uniform" : "None",
    "Background/Color": background ? colorName(background) : "Default",
    "Background/Opacity": backing.kind === "outline" ? "Off" : `${Math.max(25, Math.min(100, Math.round((background?.a ?? 0) * 4) * 25))}%`,
  };
}
