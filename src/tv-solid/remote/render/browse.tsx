/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, onCleanup, Show, type Accessor } from "solid-js";
import { TvView } from "../../runtime";
import { DoubleFeature, Filmstrip, Lineup } from "../CatalogCarousels";
import type { CatalogCollection } from "../catalog-carousel";
import { reducedMotion } from "../motion";
import { BrowseControls } from "../BrowseControls";
import { CatalogGrid } from "../CatalogGrid";
import { LibraryToolbar } from "../LibraryToolbar";
import { SearchChannels } from "../SearchChannels";
import { SearchHeader } from "../SearchHeader";
import { SearchRows } from "../SearchRows";
import type { Catalog, Control, LibraryPage, Page, SearchRow } from "../types";
import { isCatalogScreen, type Screen } from "../app-types";
import type { DiscoverToolbarItem } from "../discovery-types";
import { Loading } from "../Skeleton";
import { catalogTop, collectionHeight } from "../layout";
import { gridSkeleton } from "../skeleton-shapes";

type GridProps = Parameters<typeof CatalogGrid>[0];
type RowsProps = Parameters<typeof SearchRows>[0];
type ChannelsProps = Parameters<typeof SearchChannels>[0];

/** The four catalog-shaped screens: a catalog, the library and search.
 *
 * They share one grid window and one focus index, so they are one screen with
 * three toolbars rather than three screens. Search adds its own header, its
 * per-provider rows and an optional channel column; a catalog that reports no
 * media search never grows the search parts at all.
 */
export function BrowseScreen(props: {
  screen: Screen;
  collection: CatalogCollection;
  zone: Accessor<string>;
  column: Accessor<number>;
  key: Accessor<number>;
  search: Accessor<string>;
  searchCapabilities: { media: boolean; channels: boolean };
  searchResults: { rows: SearchRow[] };
  searchError: Accessor<string>;
  library: LibraryPage | undefined;
  libraryQuery: LibraryPage["query"];
  libraryType: Control | undefined;
  librarySort: Control | undefined;
  libraryFilters: unknown[];
  catalog: Catalog | undefined;
  discoverControls: readonly DiscoverToolbarItem[];
  page: Page;
  loading: Accessor<boolean>;
  waiting: Accessor<boolean>;
  grid: GridProps["window"];
  gridFocus: GridProps["focus"];
  gridSearch: GridProps["search"];
  searchRowIndex: number;
  searchMediaFocus: Accessor<number>;
  searchMediaPending: Accessor<boolean>;
  searchNeedsRetry: Accessor<boolean>;
  searchRemembered: RowsProps["remembered"];
  searchChannels: ChannelsProps["channels"];
  hasPreviousChannelPage: boolean;
  searchChannelFocus: Accessor<number>;
  searchChannelsPending: boolean;
  searchChannelPaging: boolean;
  searchChannelError: string;
}) {
  // Channels follow the media shelves in the same order as D-pad navigation.
  const showChannels = () => props.searchCapabilities.channels && (
    !props.searchCapabilities.media ||
    props.searchRowIndex >= props.searchResults.rows.length - 1 ||
    props.zone() === "search-channels" || props.zone() === "search-channel-retry"
  );
  const isCatalog = () => isCatalogScreen(props.screen);
  return (
    <Show when={isCatalog() || props.screen === "library" || props.screen === "search"}>
      <Show when={props.screen === "library"}>
        <LibraryToolbar
          type={props.libraryType}
          sort={props.librarySort}
          filters={props.libraryFilters.length > 0}
          query={props.libraryQuery}
          defaultQuery={props.library?.default_query}
          focused={props.zone() === "library-controls"}
          index={props.column()}
          waiting={props.waiting()}
        />
      </Show>
      <Show when={isCatalog()}>
        <BrowseControls
          items={props.discoverControls}
          focused={props.zone() === "filters"}
          index={props.column()}
          waiting={props.waiting()}
        />
      </Show>
      <Show when={props.screen === "search"}>
        <SearchHeader
          query={props.search()}
          selected={props.key()}
          keyboardFocused={props.zone() === "keyboard"}
          media={props.searchCapabilities.media && !props.searchResults.rows.length && !props.searchMediaPending()}
          retry={!!props.searchError() && !props.searchResults.rows.length}
          resultCount={props.page.cards.length}
          error={props.searchError()}
          retryFocused={props.zone() === "search-retry"}
        />
      </Show>
      <Show when={(isCatalog() || props.screen === "library") && (props.screen !== "search" || props.searchCapabilities.media)}>
        <Loading when={props.waiting()} blocks={gridSkeleton(props.screen === "library", props.collection.layout())}>
          <CollectionAndGrid screen={props.screen} cards={props.page.cards} collection={props.collection}
            window={props.grid} focus={props.gridFocus} loading={props.loading()} search={props.gridSearch} />
        </Loading>
      </Show>
      <Show when={props.screen === "search" && props.searchCapabilities.media}>
        <SearchRows
          rows={props.searchResults.rows}
          row={props.searchRowIndex}
          column={props.zone() === "content" ? props.column() : props.searchMediaFocus()}
          focused={props.zone() === "content"}
          retryFocused={props.zone() === "search-retry"}
          pending={props.searchMediaPending()}
          error={props.searchError()}
          query={props.search()}
          channels={showChannels()}
          remembered={props.searchRemembered}
        />
      </Show>
      <Show when={props.screen === "search" && showChannels() && props.search()}>
        <SearchChannels
          channels={props.searchChannels}
          hasPrevious={props.hasPreviousChannelPage}
          index={props.zone() === "search-channels" ? props.column() : props.searchChannelFocus()}
          focused={props.zone() === "search-channels"}
          y={props.searchCapabilities.media ? 650 : 140}
          pending={props.searchChannelsPending || props.searchChannelPaging}
          error={props.searchChannelError}
          retryFocused={props.zone() === "search-channel-retry"}
        />
      </Show>
    </Show>
  );
}

const duration = 205;
const travel = { y: { duration, easing: "cubic-bezier(.2,0,0,1)" } } as const;

function CollectionAndGrid(props: GridProps & { collection: CatalogCollection }) {
  const collection = props.collection;
  const open = createMemo(collection.visible);
  const height = () => collectionHeight(collection.layout());
  const top = () => catalogTop(props.screen === "library");
  const [mounted, setMounted] = createSignal(open());
  createEffect(() => {
    if (open() || reducedMotion() || !collection.available()) {
      setMounted(open());
      return;
    }
    const timer = setTimeout(() => setMounted(false), duration + 30);
    onCleanup(() => clearTimeout(timer));
  });
  const grid = {
    start: () => open() ? 0 : props.window.start(),
    count: () => open() ? props.window.columns() : props.window.count(),
    columns: props.window.columns, offset: props.window.offset,
  };
  return <Show when={collection.available()} fallback={<CatalogGrid {...props} />}>
    <TvView y={top()} w={1920} h={1080 - top()} clipping>
      <TvView y={open() ? 0 : -height()} w={1920} h={height() + 872} transition={reducedMotion() ? undefined : travel}>
        <Show when={mounted()}>
          <Show when={collection.layout() === "double"}><DoubleFeature carousel={collection.row} /></Show>
          <Show when={collection.layout() === "lineup"}><Lineup carousel={collection.row} heading="Series" /></Show>
          <Show when={collection.layout() === "filmstrip"}><Filmstrip carousel={collection.row} /></Show>
        </Show>
        <TvView y={height() - top()} w={1920} h={1080}>
          <CatalogGrid {...props} window={grid} />
        </TvView>
      </TvView>
    </TvView>
  </Show>;
}
