/** @jsxImportSource @solidtv/solid */
import { Show, type Accessor } from "solid-js";
import { HomeShelves } from "./HomeShelves";
import { BrowsePreview } from "./BrowsePreview";
import { MediaTile as Tile } from "./MediaTile";
import { PremiereHero } from "./PremiereHero";
import { homeCardSize } from "./focus-frame";
import { LAYOUT } from "./layout";
import { Button, Label, palette } from "./visuals";
import type { Card, Home, Row } from "./types";
import { Loading } from "./Skeleton";
import { homeSkeleton } from "./skeleton-shapes";

interface HomeFocus { zone: Accessor<string>; row: Accessor<number>; column: Accessor<number>; action: Accessor<number> }

interface HomePresentation { current: Accessor<number | undefined>; card: Accessor<Card | undefined>; mode: Accessor<string | undefined> }
interface Billboard { slide: Accessor<number>; started: Accessor<number>; active: Accessor<boolean> }

type HomeContentProps = {
  home?: Home;
  hasHero: boolean;
  covered?: boolean;
  presentation: HomePresentation;
  focus: HomeFocus;
  billboard: Billboard;
  shelfTop: number;
  columnForRow: (row: Row) => number;
  isSaved: (card: Card) => boolean;
  waiting: boolean;
};

export function HomeContent(props: HomeContentProps) {
  return <Loading when={props.waiting && !props.home} blocks={homeSkeleton(props.shelfTop)}>
    <Show when={props.home?.complete && !props.hasHero}>
      <Label
        x={LAYOUT.inset}
        y={300}
        size={44}
        font="Onest700"
        content="Nothing here yet"
      />
      <Label
        x={LAYOUT.inset}
        y={375}
        size={28}
        color={palette.muted}
        maxwidth={1000}
        content="Add an add-on in Settings to find something to watch."
      />
      <Button
        x={LAYOUT.inset}
        y={480}
        w={320}
        label="Open Settings"
        focused={props.focus.zone() === "hero"}
      />
    </Show>
    <Show when={props.presentation.mode() === "hero" ? props.presentation.card() : undefined}>
      {(card) => (
        <PremiereHero covered={props.covered} card={card()} featured={props.home?.featured ?? []}
          ready={props.presentation.current() !== undefined} visible={props.focus.zone() !== "rows"}
          action={props.focus.zone() === "hero" ? props.focus.action() : -1}
          saved={props.isSaved(card())} slide={props.billboard.slide()}
          started={props.billboard.started()} running={props.billboard.active()} />
      )}
    </Show>
    <Show when={props.focus.zone() === "rows" && props.presentation.mode() !== "hero" && props.presentation.card()}>
      {(card) => (
        <BrowsePreview
          card={card()}
          externalLogo
          summaryBottom={props.shelfTop}
        />
      )}
    </Show>
    <Show when={props.home?.rows?.length}>
      <HomeShelves rows={props.home!.rows} row={props.focus.row()} column={props.focus.column()}
        focused={props.focus.zone() === "rows"} columnForRow={shelf => props.columnForRow(shelf)} top={props.shelfTop}
        renderTile={(card, _index, x, focused, portrait, preload) => (
          <Tile card={card()} x={x()} y={0}
            w={homeCardSize(portrait()).width} h={homeCardSize(portrait()).height}
            poster={portrait()} focused={focused()} focusBorder={false} preload={preload()} />
        )} />
    </Show>
  </Loading>;
}
