import { isCatalogScreen } from "./app-types";
import type { DiscoveryTypeOption } from "./discovery-types";
import type { Bootstrap } from "./types";

const leadingFixedTemplates = [
  { id: "search", label: "" },
  { id: "home", label: "Home" },
] as const;

const trailingFixedTemplates = [
  { id: "live", label: "Live" },
  { id: "calendar", label: "Calendar" },
  { id: "library", label: "My List" },
  { id: "profiles", label: "Profile" },
] as const;

const fixedNavIds = new Set<string>([
  ...leadingFixedTemplates.map((item) => item.id),
  ...trailingFixedTemplates.map((item) => item.id),
]);

export type FixedNavId =
  | (typeof leadingFixedTemplates)[number]["id"]
  | (typeof trailingFixedTemplates)[number]["id"];
export type NavId = FixedNavId | (string & {});

export type NavigationItem = {
  id: NavId;
  label: string;
  media_search?: boolean;
  channel_search?: boolean;
};

/**
 * Derive top-level navigation destinations dynamically.
 *
 * Non-catalog destinations come from bootstrap `navigation` in canonical order.
 * Catalog destinations (including Anime when an installed addon provides the
 * `anime` type, and hidden otherwise) are derived dynamically from
 * `discovery-controls` (`media_types` and `catalogs` by `id` and `type`) with
 * no hardcoded catalog type list.
 */
export function availableNavigation(
  navigation: Bootstrap["navigation"],
  discoveryTypes?: readonly DiscoveryTypeOption[],
  calendarAvailable?: boolean,
): NavigationItem[] {
  const source =
    navigation ??
    [
      { id: "home", label: "Home" },
      { id: "profiles", label: "Profile" },
    ];
  const byId = new Map(source.map((item) => [item.id, item]));

  const leading: NavigationItem[] = leadingFixedTemplates.flatMap((template) => {
    const item = byId.get(template.id);
    return item ? [{ ...item, id: template.id }] : [];
  });

  const catalogItems: NavigationItem[] = [];
  if (byId.has("home")) {
    const seenCatalogs = new Set<string>();
    if (discoveryTypes !== undefined) {
      for (const type of discoveryTypes) {
        if (
          fixedNavIds.has(type.value) ||
          !isCatalogScreen(type.value) ||
          seenCatalogs.has(type.value)
        ) {
          continue;
        }
        seenCatalogs.add(type.value);
        const navItem = byId.get(type.value);
        catalogItems.push({
          ...(navItem ?? {}),
          id: type.value,
          label: navItem?.label?.trim() || type.label,
        });
      }
    } else {
      for (const item of source) {
        if (
          fixedNavIds.has(item.id) ||
          !isCatalogScreen(item.id) ||
          seenCatalogs.has(item.id)
        ) {
          continue;
        }
        const label = item.label?.trim();
        if (!label) continue;
        seenCatalogs.add(item.id);
        catalogItems.push({ ...item, id: item.id, label });
      }
    }
  }

  const trailing: NavigationItem[] = trailingFixedTemplates.flatMap((template): NavigationItem[] => {
    if (template.id === "calendar") {
      if (calendarAvailable === false) return [];
      const item = byId.get("calendar");
      if (item) return [{ ...item, id: "calendar" }];
      if (calendarAvailable === true && byId.has("home")) {
        return [{ id: "calendar", label: template.label }];
      }
      return [];
    }
    const item = byId.get(template.id);
    return item ? [{ ...item, id: template.id }] : [];
  });

  return [...leading, ...catalogItems, ...trailing];
}
