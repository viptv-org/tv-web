import { AVATAR_WORLDS } from "./avatar-catalog.generated";
import vynxcAvatar from "../../../../design-contract/viptv-design-system/reference/assets/5112cc304140378385555c10e98d120d.png";
import zayneAvatar from "../../../../design-contract/viptv-design-system/reference/assets/e12f8d0854be9217fda190bd7a21aebd.png";

export interface AvatarChoice {
  style: string;
  choice: number;
}

export const avatarWorlds = AVATAR_WORLDS;
export const avatarCount = AVATAR_WORLDS.reduce((total, world) => total + world.images.length, 0);
export const DEFAULT_AVATAR: AvatarChoice = { style: "critters", choice: 1 };

export const avatarWorldIndex = (style: string) => AVATAR_WORLDS.findIndex((world) => world.style === style);

export function isCatalogAvatar(value: Partial<AvatarChoice> | undefined): value is AvatarChoice {
  if (!value || typeof value.style !== "string" || typeof value.choice !== "number") return false;
  const world = AVATAR_WORLDS[avatarWorldIndex(value.style)];
  return !!world && Number.isInteger(value.choice) && value.choice >= 1 && value.choice <= world.images.length;
}

export function avatarSource(value: AvatarChoice): string {
  const world = AVATAR_WORLDS[avatarWorldIndex(value.style)];
  const path = world?.images[value.choice - 1];
  return path ? `${import.meta.env.BASE_URL}${path}` : "";
}

export interface AvatarProfile {
  name?: string;
  avatar_id?: string | null;
  avatar_style?: string | null;
  avatar_choice?: number | null;
}

export function profileAvatarChoice(profile: AvatarProfile | undefined): AvatarChoice | undefined {
  const value = { style: profile?.avatar_style ?? undefined, choice: profile?.avatar_choice ?? undefined };
  return isCatalogAvatar(value) ? value : undefined;
}

const assetUri = (value: string | { uri?: string }): string | undefined =>
  typeof value === "string" ? value : typeof value?.uri === "string" ? value.uri : undefined;

export function profileAvatar(profile: AvatarProfile | undefined): string | undefined {
  const choice = profileAvatarChoice(profile);
  if (choice) return avatarSource(choice);
  if (profile?.avatar_id === "vynxc") return assetUri(vynxcAvatar);
  if (profile?.avatar_id === "zayne") return assetUri(zayneAvatar);
  if (profile?.avatar_id === "initial-pink" || profile?.avatar_id === "initial-blue") return undefined;
  return avatarSource(DEFAULT_AVATAR);
}

export function profileAvatarColor(profile: AvatarProfile | undefined): string {
  return profile?.avatar_id === "initial-pink" ? "#C24E6B" : profile?.avatar_id === "initial-blue" ? "#3E6B8A" : "#0E0E10";
}
