/** @jsxImportSource @solidtv/solid */
import { createMemo, For, type Accessor, type JSX } from "solid-js";
import { KeyedFor } from "../runtime";
import { mountWindow } from "./search/mount-window";
import { cardKey, type Card } from "./types";

export function PosterWindow(props: {
  cards: readonly Card[];
  start: number;
  count: number;
  incrementalOnRoku?: boolean;
  children: (card: Accessor<Card>, position: Accessor<number>) => JSX.Element;
}) {
  if (typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined") {
    const visible = () => props.cards.slice(props.start, props.start + props.count);
    if (props.incrementalOnRoku) {
      const cards = mountWindow(visible, true);
      return <For each={cards()}>{(card, position) => props.children(() => card, position)}</For>;
    }
    return <KeyedFor each={visible()} keyOf={cardKey}>{props.children}</KeyedFor>;
  }

  const indices = createMemo(() => {
    const first = props.start;
    const length = Math.max(0, Math.min(props.count, props.cards.length - first));
    return Array.from({ length }, (_, index) => first + index);
  });
  // Absolute positions keep overlapping posters in their slots when the window advances.
  return <KeyedFor each={indices()} keyOf={index => index % props.count}>
    {(index, position) => props.children(() => props.cards[index()], position)}
  </KeyedFor>;
}
