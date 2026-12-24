import type { Accessor, Setter } from "solid-js";
import type { RemoteTvApi } from "./api";
import { isCatalogScreen } from "./app-types";
import {
  catalogIdentityKey,
  defaultFiltersForCatalog,
  discoveryCatalogs,
  genreControlForCatalog,
} from "./discovery-types";
import { stremioHome } from "./stremio-home";
import type { Bootstrap, Card, Catalog, Controls, Page } from "./types";

/** A server revision landed while a screen was open.
 *
 * The order is the design: navigation is adopted first, because the screen may
 * have *stopped existing* and everything below would then be re-requesting a
 * route that cannot be reached; then the focused route is re-found by identity;
 * then the open view re-reads its own data. `commit` fires only after those
 * reads succeed, so a failed refresh never marks the revision applied.
 */
export function createRevisionApply(options: {
  api: RemoteTvApi;
  screen: Accessor<string>;
  zone: Accessor<string>;
  column: Accessor<number>;
  setColumn: Setter<number>;
  navs: Accessor<readonly { id: string }[]>;
  navIndex: (id: string) => number;
  setNavigation: (value: Bootstrap["navigation"]) => void;
  adoptDiscoveryControls?: (controls: Controls, replace?: boolean) => void;
  setControls?: (value: Controls | undefined) => void;
  catalog?: Accessor<Catalog | undefined>;
  setCatalog?: (value: Catalog | undefined) => void;
  filters?: Accessor<Record<string, string[]>>;
  setFilters?: (value: Record<string, string[]>) => void;
  selected: Accessor<Card | undefined>;
  search: Accessor<string>;
  updateSearch: (value: string, immediate?: boolean) => void;
  resetScope: () => AbortSignal;
  applyBootstrap: (value: Bootstrap) => void;
  restartPaging: () => AbortSignal;
  invalidateHistory: () => void;
  setManagement: (value: Bootstrap["profile_management"]) => void;
  setPreferences: (value: Bootstrap["preferences"] | null | undefined) => void;
  setSaved: (value: Map<string, boolean>) => void;
  replaceHome: (value: Bootstrap["home"] | null | undefined, keepTitles: boolean) => void;
  onlyLibraryMoved?: (fresh: Bootstrap) => boolean;
  replacePage: (value: Page) => void;
  browseQuery: () => unknown;
  loadLibrary: (cursor: string, signal: AbortSignal) => Promise<Page>;
  loadSettings: (tab: number, signal: AbortSignal) => Promise<void>;
  settingsTab: Accessor<number>;
  refreshDetail: (signal: AbortSignal, profile: string, commit: () => void) => Promise<unknown>;
  refreshLive: (signal: AbortSignal, commit: () => void) => Promise<unknown>;
  refreshCalendar?: (signal: AbortSignal) => Promise<void>;
  fail: (error: unknown) => void;
}) {
  async function applyRevision(
    fresh: Bootstrap,
    signal: AbortSignal,
    profile: string,
    commit: () => void,
  ): Promise<void> {
    const focusedNav = options.zone() === "nav" ? options.navs()[options.column()]?.id : undefined;
    options.setNavigation(fresh.navigation);
    if (profile && options.adoptDiscoveryControls) {
      try {
        const freshControls = await options.api.controls(undefined, signal);
        if (signal.aborted) return;
        options.adoptDiscoveryControls(freshControls, true);
      } catch {
        if (signal.aborted) return;
      }
    }
    // The screen itself may be gone from the new navigation: adopt the
    // bootstrap (which picks a reachable screen) instead of refreshing a route
    // the viewer can no longer reach.
    if (
      (isCatalogScreen(options.screen()) || ["search", "live", "calendar", "library"].includes(options.screen())) &&
      !options.navs().some(item => item.id === options.screen())
    ) {
      options.resetScope();
      options.applyBootstrap(fresh);
      return;
    }
    if (focusedNav)
      options.setColumn(options.navIndex(options.navs().some(item => item.id === focusedNav) ? focusedNav : "home"));
    options.restartPaging();
    options.invalidateHistory();
    options.setManagement(fresh.profile_management);
    options.setPreferences(fresh.preferences ?? undefined);
    options.replaceHome(stremioHome(fresh.home ?? undefined), options.onlyLibraryMoved?.(fresh) ?? false);
    options.setSaved(new Map());
    const view = options.screen();
    if (view === "library") options.replacePage(await options.loadLibrary("0", signal));
    else if (isCatalogScreen(view)) {
      if (options.setControls && options.setCatalog) {
        try {
          const nextControls = await options.api.controls(view, signal);
          if (signal.aborted) return;
          options.setControls(nextControls);
          options.adoptDiscoveryControls?.(nextControls, false);
          const catalogs = discoveryCatalogs(nextControls.catalogs, view);
          const currentKey = options.catalog?.() ? catalogIdentityKey(options.catalog()!) : "";
          const matched = catalogs.find((item) => catalogIdentityKey(item) === currentKey);
          const nextCatalog = matched ?? catalogs[0];
          const nextKey = nextCatalog ? catalogIdentityKey(nextCatalog) : "";
          const catalogChanged = nextKey !== currentKey;
          options.setCatalog(nextCatalog);
          if (options.setFilters) {
            const genreControl = genreControlForCatalog(nextCatalog, nextControls);
            const activeGenres = (options.filters?.().genre ?? []).filter(Boolean);
            const validRequiredGenres =
              !genreControl?.required ||
              (activeGenres.length > 0 &&
                activeGenres.every((value) =>
                  genreControl.choices.some((choice) => choice.value === value),
                ));
            if (catalogChanged || !validRequiredGenres) {
              options.setFilters(defaultFiltersForCatalog(nextCatalog, nextControls));
            }
          }
        } catch {
          if (signal.aborted) return;
        }
      }
      options.replacePage(await options.api.discover(options.browseQuery() as never, signal));
    }
    else if (view === "search" && options.search()) options.updateSearch(options.search(), true);
    else if (view === "detail" && options.selected()) {
      await options.refreshDetail(signal, profile, commit);
      return;
    } else if (view === "settings") await options.loadSettings(options.settingsTab(), signal);
    else if (view === "live") {
      await options.refreshLive(signal, commit);
      return;
    } else if (view === "calendar" && options.refreshCalendar) {
      await options.refreshCalendar(signal);
    }
    // Commit only after the dependent feature reads succeeded, before yielding.
    commit();
  }
  return { applyRevision };
}
