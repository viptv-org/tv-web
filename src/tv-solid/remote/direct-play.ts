import type { Card, TitleAction } from "./types";

export const isIptvProvider = (providerId: string) =>
  providerId === "iptv" || /^iptv:[1-9][0-9]*$/.test(providerId);

export function isDirectPlay(card: Card, action?: TitleAction): boolean {
  if (action?.direct_play === true || action?.card?.direct_play === true) return true;
  if (card.direct_play === true) return true;
  if (card.direct_play === false) return false;
  const origin =
    card.metadata_origin?.provider_id === "iptv" ||
    isIptvProvider(card.provider_id);
  return origin && card.identity.id.startsWith("iptv:");
}
