/** @jsxImportSource @solidtv/solid */
import { createMemo, Show, type Accessor } from "solid-js";
import { TvView } from "../runtime";
import { MediaTile as Tile } from "./MediaTile";
import { Label, palette } from "./visuals";
import type { Card } from "./types";
import { PosterWindow } from "./PosterWindow";
import type { Screen } from "./app-types";

interface GridWindow { start: Accessor<number>; count: Accessor<number>; columns: Accessor<number>; offset: Accessor<number> }
interface GridFocus { active: Accessor<boolean>; index: Accessor<number> }
interface GridSearch { channels: Accessor<boolean>; pending: Accessor<boolean>; retry: Accessor<boolean>; query: Accessor<string> }
import { uniqueCards } from "./card-collection";
import { CONTENT_WIDTH, LAYOUT } from "./layout";

export function CatalogGrid(props: { screen: Screen; cards: readonly Card[]; window: GridWindow; focus: GridFocus; search: GridSearch; loading: boolean }) {
  const cards = createMemo(() => uniqueCards(props.cards));
  const start = createMemo(() => props.window.start());
  return <>
    <TvView
      x={props.screen === "search" ? 700 : LAYOUT.inset}
      y={
        props.screen === "search"
          ? 196
          : props.screen === "library"
            ? 208
            : 212
      }
      w={props.screen === "search" ? 1124 : CONTENT_WIDTH - 8}
      h={
        props.screen === "search"
          ? props.search.channels()
            ? 406
            : 800
          : 852
      }
      clipping={true}
      atlasGroup={`grid:${props.screen}`}
    >
      <PosterWindow cards={cards()} start={start()} count={props.window.count()}>
        {(card, i) => (
          <Tile
            card={card()}
            x={
              (i() % props.window.columns()) *
              (props.screen === "search" ? 228 : 248)
            }
            y={
              Math.floor(i() / props.window.columns()) *
                (props.screen === "search"
                  ? 388
                  : props.screen === "library"
                    ? 418
                    : 424) - props.window.offset()
            }
            w={props.screen === "search" ? 212 : 232}
            h={props.screen === "search" ? 318 : 324}
            focused={
              props.focus.active() && i() + start() === props.focus.index()
            }
            poster
            focusedCaptions={props.screen === "search"}
          />
        )}
      </PosterWindow>
      <Show
        when={
          !props.loading &&
          !props.cards.length &&
          !(
            props.screen === "search" &&
            (props.search.retry() || props.search.pending())
          )
        }
      >
        <Label
          y={100}
          size={32}
          font="Onest600"
          content={
            props.screen === "search" && !props.search.query()
              ? "Find something to watch"
              : props.screen === "library"
                ? "Your list is empty"
                : "Nothing matches"
          }
        />
        <Label
          y={160}
          size={26}
          color={palette.muted}
          content={
            props.screen === "library"
              ? "Add a title to find it here."
              : props.screen === "search"
                ? "Try a different search or filter."
                : "Try a different type, catalog, or genre."
          }
        />
      </Show>
    </TvView>
  </>;
}
