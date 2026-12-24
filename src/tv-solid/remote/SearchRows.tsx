/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { mountWindow } from "./search/mount-window";
import { MediaTile } from "./MediaTile";
import { Button, Label, palette } from "./visuals";
import type { SearchRow } from "./types";
import { Loading, Skeleton } from "./Skeleton";
import { searchCardsSkeleton, searchRowSkeleton } from "./skeleton-shapes";

const onItsWay = (shelf: SearchRow | undefined) => !!shelf && !shelf.cards.length && (shelf.state === "Loading" || shelf.state === "Pending");
const rowHeight = (shelf: SearchRow | undefined) => shelf?.cards.length || onItsWay(shelf) ? 500 : 180;

export function SearchRows(props: {
  rows: SearchRow[]; row: number; column: number; focused: boolean; retryFocused: boolean;
  pending: boolean; error: string; query: string; channels: boolean; remembered: (id: string) => number;
}) {
  const visible = () => props.rows.slice(props.row, props.row + (props.channels ? 1 : 2));
  return <TvView x={700} y={128} w={1128} h={props.channels ? 514 : 940} clipping>
    <Loading when={props.pending && !props.rows.length} blocks={searchRowSkeleton()}>
      <Show when={!props.rows.length && !props.error && !props.pending}>
        <Label y={110} size={28} color={palette.muted}
          content={props.query ? "No matching titles" : "Find something to watch"} />
      </Show>
      <For each={visible()}>{(shelf, index) => {
        const selected = () => index() === 0 ? props.column : props.remembered(shelf.id);
        const start = () => Math.max(0, selected() - 4);
        const cards = mountWindow(() => shelf.cards.slice(start(), start() + 5),
          typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined");
        const retry = () => shelf.state === "Failed" || !!shelf.message || (index() === 0 && !!props.error);
        return <TvView y={index() ? rowHeight(props.rows[props.row]) : 0} w={1128} h={rowHeight(shelf)}>
          <Label y={12} size={30} font="Onest600" maxwidth={retry() ? 900 : 1124} maxlines={1} content={shelf.title} />
          <Show when={retry()}>
            <Button x={924} y={0} w={200} h={56} label="Try again" focused={index() === 0 && props.retryFocused} />
            <Label y={shelf.cards.length ? 470 : 86} size={22} maxwidth={1100} maxlines={1}
              content={(index() === 0 && props.error) || shelf.message || "This search provider could not respond. Try again."} />
          </Show>
          <Show when={!shelf.cards.length && !retry()}>
            <Show when={onItsWay(shelf)} fallback={<Label y={86} size={26} color={palette.muted} content="No matching titles" />}>
              <Skeleton blocks={searchCardsSkeleton()} />
            </Show>
          </Show>
          <For each={cards()}>{(card, cardIndex) =>
            <MediaTile card={card} x={cardIndex() * 228} y={68} w={212} h={318}
              focused={props.focused && index() === 0 && cardIndex() + start() === props.column} poster focusedCaptions />
          }</For>
        </TvView>;
      }}</For>
    </Loading>
  </TvView>;
}
