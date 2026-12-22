import { onCleanup } from "solid-js";
import type { RemotePlayback } from "../playback";
import type { Preferences } from "../types";
import {
  captionCssColor,
  captionOutlineShadows,
  resolveCaptionAppearance,
  type CaptionAppearanceInput,
  type CaptionPreferenceInput,
} from "./caption-backing";

type Appearance = RemotePlayback["subtitleAppearance"];

export function appliedCaptionAppearance(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined): CaptionAppearanceInput {
  const resolved = resolveCaptionAppearance(appearance as CaptionAppearanceInput | undefined, preferencesValue as CaptionPreferenceInput | undefined);
  return {
    font_scale: resolved.fontScale,
    text_color: captionCssColor(resolved.textColor),
    background_color: resolved.backing.kind === "box" ? captionCssColor(resolved.backing.color) : "#00000000",
  };
}

export function browserCaptionDeclarations(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined): string {
  const resolved = resolveCaptionAppearance(appearance as CaptionAppearanceInput | undefined, preferencesValue as CaptionPreferenceInput | undefined);
  const declarations = [
    `font-size: ${2.2 * resolved.fontScale}vw`,
    `color: ${captionCssColor(resolved.textColor)}`,
  ];
  if (resolved.backing.kind === "box") declarations.push(`background-color: ${captionCssColor(resolved.backing.color)}`);
  else declarations.push("background-color: transparent", `text-shadow: ${captionOutlineShadows()}`);
  return declarations.join("; ");
}

export function applyCaptionAppearance(appearance: Appearance, preferencesValue: Preferences["preferences"] | undefined) {
  const nativeAppearance = (globalThis as any).__viptvApplyCaptionAppearance;
  if (typeof nativeAppearance === "function") {
    nativeAppearance(appliedCaptionAppearance(appearance, preferencesValue));
    return;
  }
  let style = document.getElementById("tv-caption-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "tv-caption-style";
    document.head.append(style);
  }
  style.textContent = `#tv-video::cue { ${browserCaptionDeclarations(appearance, preferencesValue)}; }`;
  onCleanup(() => style?.remove());
}
