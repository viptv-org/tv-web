import { batch, createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { cardKey, type Card, type Home } from "./types";
import { collectionArtwork } from "./collection-artwork";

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
  const visible = createMemo(() => {
    const list = options.cards();
    return list.length <= 5 ? list : list.slice(first(), first() + 5);
  });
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

export function createCatalogCollection(options: {
  screen: Accessor<string>;
  home: Accessor<Home | undefined>;
  scope: Accessor<string>;
  fetchArt: (card: Card, signal: AbortSignal) => Promise<Card | undefined>;
  cards: Accessor<readonly Card[]>;
  zone: Accessor<string>;
  column: Accessor<number>;
  setZone: (zone: string) => void;
  setColumn: (index: number) => void;
  saved: (card: Card) => boolean;
  activate: (card: Card, action: CatalogAction) => void;
}) {
  const layout = createMemo(() => {
    if (typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined") return;
    switch (options.screen()) {
      case "movie": case "movies": return "double";
      case "series": return "lineup";
      case "library": return "filmstrip";
    }
  });
  const cards = createMemo(() => {
    if (!layout()) return [];
    const list = options.cards();
    return list.length > 1 ? list.slice(0, 5) : [];
  });
  const active = () => options.zone() === "collection";
  const gridScreen = createMemo<string | undefined>(previous => {
    if (!layout()) return;
    const zone = options.zone(), screen = options.screen();
    if (zone === "content" || (zone === "nav" && previous === screen)) return screen;
  });
  const visible = () => cards().length > 0 && !gridScreen();
  const [selection, setSelection] = createSignal<{ scope: string; screen: string; key: string }>();
  const remembered = createMemo(() => {
    const value = selection();
    if (!value || value.screen !== options.screen() || value.scope !== options.scope()) return 0;
    return Math.max(0, cards().findIndex(item => cardKey(item) === value.key));
  });
  const selected = createMemo(() => active() ? options.column() : remembered());
  const artwork = collectionArtwork(cards, selected, visible, options);
  const row = createCatalogCarousel({
    cards: artwork.cards, selected, focused: active,
    isSaved: options.saved,
    onActivate: (card, action) => options.activate(action === "details" ? artwork.details(card) : card, action),
    onSelect: (index, card) => {
      options.setColumn(index);
      setSelection({ scope: options.scope(), screen: options.screen(), key: cardKey(card) });
    },
  });
  function enter() {
    if (!cards().length || (options.zone() === "nav" && gridScreen())) return false;
    batch(() => {
      row.focus("play");
      options.setColumn(remembered());
      options.setZone("collection");
    });
    return true;
  }
  createEffect(() => {
    if (!active() || !layout()) return;
    if (!cards().length) {
      options.setColumn(0);
      options.setZone("content");
    } else if (options.column() !== row.index()) options.setColumn(row.index());
  });
  return { row, layout, enter, visible, available: () => cards().length > 0 };
}
export type CatalogCollection = ReturnType<typeof createCatalogCollection>;
