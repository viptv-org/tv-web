import type { Accessor, Setter } from "solid-js";
import type { Catalog, Control, Controls, Page } from "./types";
import type { Screen } from "./app-types";
import type { DialogActions } from "./feature-ports";
import type { RemoteTvApi } from "./api";
import type { LandingScene } from "./landing-scene";
import {
  catalogIdentityKey,
  defaultFiltersForCatalog,
  discoveryCatalogs,
  discoverToolbarItems,
  extractDiscoveryTypes,
  formatDiscoveryTypeLabel,
  genreControlForCatalog,
  type DiscoveryTypeOption,
} from "./discovery-types";

export function createCatalogControls(options: {
  screen: Accessor<Screen>;
  catalog: Accessor<Catalog | undefined>;
  controls: Accessor<Controls | undefined>;
  discoveryTypes: Accessor<readonly DiscoveryTypeOption[] | undefined>;
  selectType: (type: string) => Promise<void>;
  selectCatalog: Setter<Catalog | undefined>;
  filters: { current: Accessor<Record<string, string[]>>; set: Setter<Record<string, string[]>> };
  page: Setter<Page>;
  loading: Setter<boolean>;
  column: Setter<number>;
  restart: () => AbortSignal;
  landing: Pick<LandingScene, "begin">;
  forgetCard: () => void;
  discover: RemoteTvApi["discover"];
  dialogs: Pick<DialogActions, "open" | "close">;
}) {
  const { catalog, page: setPage, loading: setLoading, column: setColumn, restart: restartPaging } = options;
  const { current: filters, set: setFilters } = options.filters;
  const { open: openOverlay, close: closeOverlay } = options.dialogs;

  function types(): DiscoveryTypeOption[] {
    const derived = options.discoveryTypes() ?? extractDiscoveryTypes(options.controls()) ?? [];
    const active = options.screen();
    if (derived.some((item) => item.value === active)) return [...derived];
    return active
      ? [...derived, { value: active, label: formatDiscoveryTypeLabel(active) }]
      : [...derived];
  }

  function catalogs(): Catalog[] {
    return discoveryCatalogs(options.controls()?.catalogs, options.screen());
  }

  function genreControl(): Control | undefined {
    return genreControlForCatalog(catalog(), options.controls());
  }

  function activeTypeLabel(): string {
    const active = options.screen();
    return types().find((item) => item.value === active)?.label ?? formatDiscoveryTypeLabel(active);
  }

  function toolbarItems() {
    const items = discoverToolbarItems({
      typeLabel: activeTypeLabel(),
      catalogName: catalog()?.name || catalog()?.id || "Choose a catalog",
      genreControl: genreControl(),
      selectedGenres: filters().genre,
    });
    return options.controls() ? items : items.slice(0, 1);
  }

  function controlCount(): number {
    return toolbarItems().length;
  }

  function browseQuery(skip = "0") {
    const current = catalog();
    const genre = (filters().genre ?? []).filter(Boolean);
    return {
      type: options.screen(),
      ...(current ? { catalog: current.id, addon_id: current.addon_id } : {}),
      skip,
      values: genre.length ? [{ id: "genre", values: genre }] : [],
    };
  }

  async function loadBrowse() {
    const signal = restartPaging();
    setLoading(true);
    setPage({ cards: [], complete: true });
    options.forgetCard();
    const arrival = options.landing.begin(signal);
    try {
      setPage(await options.discover(browseQuery(), signal));
      arrival.land(() => { setColumn(0); });
    } finally {
      arrival.end();
      if (!signal.aborted) setLoading(false);
    }
  }

  function genreOverlay(control: Control) {
    const chosen = filters().genre ?? [];
    openOverlay({
      kind: "choices",
      title: control.label || "Genre",
      items: [
        ...(control.required
          ? []
          : [
              {
                id: "clear",
                label: "All",
                value: chosen.length === 0 ? "✓" : "",
                loads: true,
                run: async () => {
                  setFilters({});
                  closeOverlay();
                  await loadBrowse();
                },
              },
            ]),
        ...control.choices.map((item) => ({
          id: item.value,
          label: item.label,
          value: chosen.includes(item.value) ? "✓" : "",
          loads: true,
          run: async () => {
            const values = filters().genre ?? [];
            let next: string[];
            if (control.maximum_selections && control.maximum_selections > 1) {
              if (values.includes(item.value)) {
                const remaining = values.filter((v) => v !== item.value);
                next = control.required && remaining.length === 0 ? values : remaining;
              } else {
                next = [...values, item.value].slice(-control.maximum_selections);
              }
            } else {
              next = [item.value];
            }
            setFilters(next.length ? { genre: next } : {});
            closeOverlay();
            await loadBrowse();
          },
        })),
      ],
    });
  }

  function activate(column: number) {
    const item = toolbarItems()[column];
    if (!item) return;
    if (item.id === "type") {
      const active = options.screen();
      openOverlay({
        kind: "choices",
        title: "Type",
        items: types().map((option) => ({
          id: option.value,
          label: option.label,
          value: option.value === active ? "✓" : "",
          loads: true,
          run: () => {
            closeOverlay();
            if (option.value !== active) void options.selectType(option.value);
          },
        })),
      });
      return;
    }
    if (item.id === "catalog") {
      const currentKey = catalog() ? catalogIdentityKey(catalog()!) : "";
      openOverlay({
        kind: "choices",
        title: "Choose a catalog",
        items: catalogs().map((c) => {
          const key = catalogIdentityKey(c);
          return {
            id: key,
            label: c.name || c.id,
            description: c.connection_name,
            value: key === currentKey ? "✓" : "",
            loads: true,
            run: async () => {
              options.selectCatalog(c);
              setFilters(defaultFiltersForCatalog(c, options.controls()));
              closeOverlay();
              await loadBrowse();
            },
          };
        }),
      });
      return;
    }
    if (item.id === "genre") {
      const control = genreControl();
      if (control) genreOverlay(control);
    }
  }

  return {
    activate,
    query: browseQuery,
    load: loadBrowse,
    choose: genreOverlay,
    types,
    catalogs,
    genreControl,
    toolbarItems,
    controlCount,
  };
}
