import { lookupSelector } from "./api";
import type { Card } from "./types";

/** Presentation identity includes the metadata authority, not just a shared IMDb ID. */
export function presentationKey(card: Card): string {
  const origin = card.metadata_origin;
  const episode = card.identity.episode;
  return JSON.stringify([origin?.provider_id ?? card.provider_id, origin?.connection_id, origin?.incarnation,
    card.identity.kind, card.identity.id, episode?.order, episode?.season, episode?.episode]);
}

function seriesParentKey(card: Card): string | undefined {
  const origin = card.metadata_origin;
  const target = card.identity.episode ? card.parent_identity ?? card.identity : card.identity;
  if (!target.id) return undefined;
  return JSON.stringify([origin?.provider_id ?? card.provider_id, origin?.connection_id, origin?.incarnation,
    target.kind, target.id]);
}

/** What is already known of the title a card leads to: an episode may carry its own name, so a card of its series comes first. */
export function titleCard(card: Card, known: readonly (Card | undefined)[] = []): Card {
  const parent = card.parent_identity;
  if (!parent) return card;
  const series = known.find(item => item && !item.identity.episode &&
    item.identity.kind === parent.kind && item.identity.id === parent.id);
  return series ?? {
    ...lookupSelector(card), identity: parent, parent_identity: null,
    logo: card.logo, landscape: card.landscape, poster: card.poster,
    ...(card.view ? { view: { saved: card.view.saved } } : {}),
  };
}

/** Partial refreshes retain visual facts for the displayed or preparing selection. */
export function presentationCard(previous: Card | undefined, next: Card, pending?: Card): Card {
  if (pending && presentationKey(pending) === presentationKey(next))
    previous = presentationCard(previous, pending);
  const value = (next: string | null | undefined, prior: string | null | undefined) => next?.trim() ? next : prior;
  if (!previous) return next;
  if (presentationKey(previous) === presentationKey(next)) {
    return { ...next, description: value(next.description,previous.description),
      logo: value(next.logo,previous.logo), landscape: value(next.landscape,previous.landscape),
      poster: value(next.poster,previous.poster) };
  }
  // When a series card resolves to one of its episodes for playback preparation,
  // retain the show's clearlogo and fallback landscape if the episode omits them.
  if (!previous.identity.episode && next.identity.episode) {
    const prevSeries = seriesParentKey(previous);
    const nextSeries = seriesParentKey(next);
    if (prevSeries && prevSeries === nextSeries) {
      return { ...next, logo: value(next.logo, previous.logo), landscape: value(next.landscape, previous.landscape) };
    }
  }
  return next;
}
