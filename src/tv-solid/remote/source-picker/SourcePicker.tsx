/** @jsxImportSource @solidtv/solid */
import { createMemo, Show } from "solid-js";
import { TvView } from "../../runtime";
import { SourceActionsPanel } from "./SourceActionsPanel";
import { SourceFilters } from "./SourceFilters";
import { SourceFooter } from "./SourceFooter";
import { SourceHeading, sourceHeadingShift } from "./SourceHeading";
import { SourceList } from "./SourceList";
import { SourceOptionsMenu } from "./SourceOptionsMenu";
import { sourceEmptyCopy, sourceStatusCopy, type SourcePickerSpread } from "../sourceStatus";
import type { Source, SourcePage } from "../types";
import type { SourceMenuOption } from "./options";

/** The picker's heading and everything under it. The heading line takes two
 * lines when the title is long, and the panel content moves down with it. */
export function SourcePicker(props: {
  title: string;
  loading: boolean;
  sources: readonly Source[];
  visibleSources: readonly Source[];
  page: SourcePage | undefined;
  addonCount: number;
  quality: string;
  provider: string;
  filterFocus: boolean;
  facet: number;
  selected: number;
  bestMatch: string | undefined;
  failed: ReadonlySet<string>;
  menu: "quality" | "provider" | undefined;
  menuOptions: readonly SourceMenuOption[];
  menuChoice: number;
  matches: (option: SourceMenuOption) => boolean;
  actions: boolean;
  focusedSource: Source | undefined;
  actionChoice: number;
  spread: SourcePickerSpread;
  failure: string;
}) {
  const checking = () => props.loading && !props.sources.length;
  const count = () => props.page?.total ?? props.sources.length;
  const shift = createMemo(() =>
    sourceHeadingShift({
      title: props.title,
      checking: checking(),
      count: count(),
      addons: props.addonCount,
    }),
  );
  return <>
    <SourceHeading title={props.title} checking={checking()} count={count()} addons={props.addonCount} />
    <Show when={!props.menu && !props.actions}>
      <TvView y={shift()}>
        <SourceFilters quality={props.quality} provider={props.provider}
          focused={props.filterFocus ? props.facet : undefined} />
        <SourceList sources={props.visibleSources} selected={props.selected} focused={!props.filterFocus}
          bestMatch={props.bestMatch} failed={props.failed} />
      </TvView>
    </Show>
    <Show when={props.menu}>
      <SourceOptionsMenu kind={props.menu!} options={props.menuOptions} selected={props.menuChoice}
        offset={shift()} matches={props.matches} />
    </Show>
    <Show when={props.actions}>
      <SourceActionsPanel source={props.focusedSource} selected={props.actionChoice} offset={shift()} />
    </Show>
    <TvView y={shift()}>
      <SourceFooter empty={sourceEmptyCopy(props.spread)} status={sourceStatusCopy(props.spread)}
        failure={props.failure}
        filtered={!sourceEmptyCopy(props.spread) && props.sources.length > 0 && props.visibleSources.length === 0} />
    </TvView>
  </>;
}
