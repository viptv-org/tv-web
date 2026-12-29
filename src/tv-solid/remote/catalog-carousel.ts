import { createMemo, createSignal, type Accessor } from "solid-js";
import type { Card } from "./types";

export type CatalogAction = "play" | "save" | "details";

export function createCatalogCarousel(options: {
  cards: Accessor<readonly Card[]>;
  selected: Accessor<number>;
  focused: Accessor<boolean>;
  isSaved: (card: Card) => boolean;
  onSelect: (index: number, card: Card) => void;
  onFocus?: (action: CatalogAction) => void;
  onActivate: (card: Card, action: CatalogAction) => void;
}) {
  const index = createMemo(() => Math.max(0, Math.min(options.selected(), options.cards().length - 1)));
  const current = createMemo(() => options.cards()[index()]);
  const first = createMemo(() => Math.max(0, Math.min(index() - 2, options.cards().length - 5)));
  const visible = createMemo(() => options.cards().slice(first(), first() + 5));
  const [action, setAction] = createSignal<CatalogAction>("play");
  function focus(next: CatalogAction) {
    setAction(next);
    options.onFocus?.(next);
    return true;
  }
  // Left/right browse titles. Down opens the secondary actions. Let the host handle row exits.
  function move(dx: number, dy: number): boolean {
    if (!options.focused() || !current()) return false;
    if (action() !== "play") {
      if (dy < 0 || (dx < 0 && action() === "save")) return focus("play");
      if (dx < 0) return focus("save");
      if (dx > 0) return focus("details");
      return false;
    }
    if (dy > 0) return focus("save");
    const count = options.cards().length;
    if (!dx || count < 2) return false;
    const next = (index() + Math.sign(dx) + count) % count;
    const card = options.cards()[next];
    if (!card) return false;
    options.onSelect(next, card);
    return true;
  }
  function activate() {
    const card = current();
    if (!options.focused() || !card) return false;
    options.onActivate(card, action());
    return true;
  }
  return {
    cards: options.cards, index, current, first, visible, move, focus, activate,
    focusedAction: () => options.focused() ? action() : undefined,
    saved: () => {
      const card = current();
      return !!card && options.isSaved(card);
    },
  };
}

export type CatalogCarousel = ReturnType<typeof createCatalogCarousel>;
