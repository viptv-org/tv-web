import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";
import { deviceTitleKey } from "./device-playback";
import { presentationKey } from "./presentation-card";
import type { Card, Home } from "./types";

type Artwork = Pick<Card, "logo" | "landscape" | "description">;

function decorate(card: Card, art?: Artwork): Card {
  if (!art) return card;
  return {
    ...card, logo: card.logo?.trim() || art.logo,
    landscape: card.landscape?.trim() || art.landscape,
    description: card.description?.trim() || art.description,
  };
}

function withHomeArt(items: readonly Card[], home?: Home) {
  if (!items.length || !home) return items;
  const wanted = new Set(items.map(item => deviceTitleKey("", item)));
  const matches = new Map<string, Artwork>();
  function consider(card: Card) {
    if (card.identity.episode || (!card.logo && !card.landscape)) return;
    const key = deviceTitleKey("", card);
    if (!wanted.has(key)) return;
    const previous = matches.get(key);
    const found = previous ? decorate(card, previous) : card;
    matches.set(key, found);
    if (found.logo && found.landscape) wanted.delete(key);
  }
  for (const card of home.featured ?? []) consider(card);
  if (home.hero) consider(home.hero);
  for (const row of home.rows) {
    if (!wanted.size) break;
    for (const card of row.cards) consider(card);
  }
  return items.map(card => decorate(card, matches.get(deviceTitleKey("", card))));
}

export function collectionArtwork(
  items: Accessor<readonly Card[]>, selection: Accessor<number>, visible: Accessor<boolean>,
  options: {
    home: Accessor<Home | undefined>;
    scope: Accessor<string>;
    fetchArt: (card: Card, signal: AbortSignal) => Promise<Card | undefined>;
  },
) {
  const initial = createMemo(() => items().length ? withHomeArt(items(), options.home()) : []);
  const scope = createMemo(() => {
    items();
    return options.scope();
  });
  const cache = createMemo(() => {
    scope();
    const [revision, changed] = createSignal(0);
    return { images: new Map<string, Card>(), revision, changed };
  });
  createEffect(() => {
    if (!visible()) return;
    const card = initial()[selection()];
    if (!card || (card.logo && card.landscape && card.description)) return;
    const key = presentationKey(card), current = cache();
    if (current.images.has(key)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const detail = await options.fetchArt(card, controller.signal).catch(() => undefined);
      if (controller.signal.aborted || !detail || deviceTitleKey("", detail) !== deviceTitleKey("", card)) return;
      if (current.images.size >= 15) current.images.delete(current.images.keys().next().value!);
      current.images.set(key, detail);
      current.changed(n => n + 1);
    }, 120);
    onCleanup(() => { clearTimeout(timer); controller.abort(); });
  });
  const cards = createMemo(() => {
    const current = cache();
    current.revision();
    return initial().map(card => decorate(card, current.images.get(presentationKey(card))));
  });
  function details(card: Card) {
    const resolved = cache().images.get(presentationKey(card));
    if (!resolved || card.provider_id !== "simkl" || card.identity.episode || card.parent_identity ||
      !card.identity.id.startsWith("simkl:") || !/^tt\d+$/.test(resolved.identity.id)) return card;
    return resolved;
  }
  return { cards, details };
}
