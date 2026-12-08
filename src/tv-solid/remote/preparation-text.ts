import type { Card } from "./types";

/** Always format the episode label (season/episode + episode title) when playing an episode. */
export function preparationEpisodeText(card?: Card, parentCard?: Card): string {
  if (!card?.identity?.episode) return "";
  const title = card.title?.trim() ?? "";
  const subtitle = card.subtitle?.trim() ?? "";
  const parentTitle = parentCard?.title?.trim() ?? "";
  if (subtitle && title) {
    if (subtitle.toLowerCase().includes(title.toLowerCase())) return subtitle;
    if (subtitle.includes("·")) return subtitle;
    if (parentTitle && title.toLowerCase() === parentTitle.toLowerCase()) return subtitle;
    return `${subtitle} · ${title}`;
  }
  return subtitle || title;
}
