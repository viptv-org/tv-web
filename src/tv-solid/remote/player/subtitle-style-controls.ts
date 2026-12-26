import type { Preferences } from "../types";
import { captionBacking, parseCaptionColor } from "./caption-backing";

export const subtitleAppearanceFields = ["subtitle_font_scale", "subtitle_background_color", "subtitle_text_color", "subtitle_edge_style", "subtitle_lift"];
export const subtitlePreferenceError = "Couldn't save this setting. Try again.";
type Choices = NonNullable<NonNullable<Preferences["controls"]>[number]["choices"]>;

export function captionPreferenceValue(pref: Preferences["preferences"], field: string, choices?: Choices) {
  const value = pref[field];
  if (field === "subtitle_edge_style" && (value === "auto" || !value)) {
    return captionBacking(pref.subtitle_background_color).kind === "box" ? "none" : "outline";
  }
  if (!choices?.length || choices.some(choice => choice.value === value)) return value;
  if (field === "subtitle_text_color" && typeof value === "string") {
    return choices.find(choice => typeof choice.value === "string" && choice.value.toLowerCase() === value.toLowerCase())?.value ?? value;
  }
  const number = (candidate: unknown) => field === "subtitle_background_color" ? parseCaptionColor(candidate)?.a
    : ["subtitle_font_scale", "subtitle_lift"].includes(field) && typeof candidate === "number" ? candidate : undefined;
  const current = number(value);
  if (current === undefined) return value;
  let nearest = value, distance = Infinity;
  for (const choice of choices) {
    const option = number(choice.value);
    if (option !== undefined && Math.abs(option - current) < distance) {
      nearest = choice.value;
      distance = Math.abs(option - current);
    }
  }
  return nearest;
}
