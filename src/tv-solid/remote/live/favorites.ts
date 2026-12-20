import type { LivePage } from "../types";

export const LIVE_FAVORITES_GROUP = "__favorites__";

export function withLiveFavorites(groups: LivePage["groups"]): LivePage["groups"] {
  return groups.some((group) => group.id === LIVE_FAVORITES_GROUP)
    ? groups
    : [{ id: LIVE_FAVORITES_GROUP, label: "Favourites" }, ...groups];
}
