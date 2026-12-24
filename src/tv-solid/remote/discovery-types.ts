import { isCatalogScreen } from "./app-types";
import { stremioCatalogs } from "./stremio-home";
import type { CatalogList } from "./home-see-all";
import type { Catalog, Control, Controls } from "./types";

export interface DiscoveryTypeOption {
  value: string;
  label: string;
}

export interface DiscoverToolbarItem {
  id: "type" | "catalog" | "genre";
  title: string;
  value: string;
  label: string;
}

/** Human-readable label for a dynamic catalog type without hardcoding any type list. */
export function formatDiscoveryTypeLabel(
  type: string,
  labels?: ReadonlyMap<string, string>,
): string {
  const normalized = type.trim();
  if (!normalized) return "";
  const provided = labels?.get(normalized)?.trim();
  if (provided) return provided;
  return normalized
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Stable identity for a catalog across addons and media types. */
export function catalogIdentityKey(
  catalog: Pick<Catalog, "id" | "type" | "addon_id" | "connection_id">,
): string {
  return `${catalog.type}\u0000${catalog.connection_id ?? catalog.addon_id ?? ""}\u0000${catalog.id}`;
}

/** Valid catalogs scoped by type (when given), deduplicated by explicit identity. */
export function discoveryCatalogs(
  catalogs: readonly Catalog[] | undefined,
  type?: string,
): Catalog[] {
  const target = type?.trim();
  const valid = (catalogs ?? []).filter(
    (catalog) => Boolean(catalog.id?.trim() && catalog.type?.trim()),
  );
  const typed = target ? valid.filter((catalog) => catalog.type.trim() === target) : valid;
  const addonScoped = stremioCatalogs(typed);
  const source = addonScoped.length > 0 ? addonScoped : typed;
  const seen = new Set<string>();
  const result: Catalog[] = [];
  for (const catalog of source) {
    const key = catalogIdentityKey(catalog);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(catalog);
  }
  return result;
}

/**
 * Derive available catalog types dynamically from `/api/discovery-controls`
 * (`media_types`, `type` control choices, and `catalogs` by `id` and `type`).
 *
 * Returns `undefined` when the payload neither declares `media_types` nor
 * carries any typed catalogs/type choices (e.g. a legacy response), and `[]`
 * when discovery is explicitly unavailable or empty.
 */
export function extractDiscoveryTypes(
  controls: Controls | undefined,
): DiscoveryTypeOption[] | undefined {
  if (!controls) return undefined;
  if (controls.discovery && controls.discovery.availability !== "Available") {
    return [];
  }
  const typeControl = controls.controls?.find((control) => control.id === "type");
  const labels = new Map<string, string>();
  for (const choice of typeControl?.choices ?? []) {
    const value = choice.value.trim();
    const label = choice.label.trim();
    if (value && label) labels.set(value, label);
  }
  const seen = new Set<string>();
  const result: DiscoveryTypeOption[] = [];
  const add = (raw: string | null | undefined) => {
    const value = raw?.trim() ?? "";
    if (!value || !isCatalogScreen(value) || seen.has(value)) return;
    seen.add(value);
    result.push({
      value,
      label: formatDiscoveryTypeLabel(value, labels),
    });
  };
  for (const type of controls.media_types ?? []) add(type);
  for (const choice of typeControl?.choices ?? []) add(choice.value);
  for (const catalog of discoveryCatalogs(controls.catalogs)) add(catalog.type);
  if (
    result.length === 0 &&
    !Array.isArray(controls.media_types) &&
    !typeControl
  ) {
    return undefined;
  }
  return result;
}

/** Merge newly observed discovery types into an existing dynamic type list. */
export function mergeDiscoveryTypes(
  existing: readonly DiscoveryTypeOption[] | undefined,
  incoming: readonly DiscoveryTypeOption[] | undefined,
): DiscoveryTypeOption[] | undefined {
  if (incoming === undefined) return existing ? [...existing] : undefined;
  if (!existing?.length) return [...incoming];
  const merged = new Map<string, DiscoveryTypeOption>();
  for (const item of existing) merged.set(item.value, item);
  for (const item of incoming) {
    const previous = merged.get(item.value);
    merged.set(item.value, {
      value: item.value,
      label: item.label || previous?.label || formatDiscoveryTypeLabel(item.value),
    });
  }
  return [...merged.values()];
}

export function hasDiscoveryType(
  types: readonly DiscoveryTypeOption[] | undefined,
  type: string,
): boolean {
  return types?.some((item) => item.value === type) ?? false;
}

/**
 * Discover only exposes Type, Catalog, and Genre (never Search or other text
 * filters). Returns the choice-based genre control for the active catalog, if
 * any.
 */
export function genreControlForCatalog(
  catalog: Catalog | undefined,
  controls?: Controls | undefined,
): Control | undefined {
  const isGenreChoice = (control: Control) =>
    control.id.trim().toLowerCase() === "genre" &&
    control.kind.trim().toLowerCase() !== "text" &&
    control.choices.length > 0;
  return (
    catalog?.controls?.find(isGenreChoice) ??
    controls?.controls?.find(isGenreChoice)
  );
}

export function defaultFiltersForCatalog(
  catalog: Catalog | undefined,
  controls?: Controls | undefined,
): Record<string, string[]> {
  const genre = genreControlForCatalog(catalog, controls);
  if (genre?.required === true && genre.choices.length > 0) {
    return { genre: [genre.choices[0].value] };
  }
  return {};
}

export const selections = (filters: Record<string, string[]>) =>
  Object.entries(filters)
    .map(([id, values]) => ({ id, values: values.filter(Boolean) }))
    .filter(({ values }) => values.length > 0);

export function openingList(
  controls: Controls,
  type: string,
  list?: CatalogList & { name: string },
): { catalog?: Catalog; filters: Record<string, string[]> } {
  const catalogs = discoveryCatalogs(controls.catalogs, type);
  if (!list) return { catalog: catalogs[0], filters: defaultFiltersForCatalog(catalogs[0], controls) };
  const catalog = catalogs.find((item) =>
    item.id === list.catalog &&
    (list.addon_id === undefined || item.addon_id === list.addon_id) &&
    (list.connection_id === undefined || item.connection_id === list.connection_id),
  ) ?? { id: list.catalog, name: list.name, type, addon_id: list.addon_id, connection_id: list.connection_id, controls: [] };
  return {
    catalog,
    filters: {
      ...defaultFiltersForCatalog(catalog, controls),
      ...Object.fromEntries(list.values.map((field) => [field.id, field.values])),
    },
  };
}

/** Build the ordered Discover toolbar controls: Type, Catalog, and optional Genre. */
export function discoverToolbarItems(options: {
  typeLabel: string;
  catalogName: string;
  genreControl?: Control;
  selectedGenres?: readonly string[];
}): DiscoverToolbarItem[] {
  const typeValue = options.typeLabel.trim() || "Type";
  const catalogValue = options.catalogName.trim() || "Choose a catalog";
  const items: DiscoverToolbarItem[] = [
    {
      id: "type",
      title: "Type",
      value: typeValue,
      label: `Type: ${typeValue}`,
    },
    {
      id: "catalog",
      title: "Catalog",
      value: catalogValue,
      label: `Catalog: ${catalogValue}`,
    },
  ];
  if (options.genreControl && options.genreControl.choices.length > 0) {
    const selected = (options.selectedGenres ?? [])
      .map(
        (value) =>
          options.genreControl!.choices.find((choice) => choice.value === value)
            ?.label ?? value,
      )
      .filter(Boolean)
      .join(", ");
    const genreValue = selected || "All";
    items.push({
      id: "genre",
      title: "Genre",
      value: genreValue,
      label: `Genre: ${genreValue}`,
    });
  }
  return items;
}
