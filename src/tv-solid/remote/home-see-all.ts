import { isCatalogScreen } from "./app-types";
import { uniqueCards } from "./card-collection";
import { ROW_END } from "./row-focus";
import { cardKey, type Card, type Home, type Row } from "./types";

export const HOME_ROW_LIMIT = 60;

export interface CatalogList {
  type: string;
  catalog: string;
  addon_id?: number;
  connection_id?: string;
  values: { id: string; values: string[] }[];
}

const IDENTITY = new Set(["type", "catalog", "connection_id", "addon_id"]);

export function catalogList(row: Row | undefined): CatalogList | undefined {
  if (row?.browse?.target !== "Discover") return undefined;
  const { query } = row.browse;
  const first = (id: string) => query.find((field) => field.id === id)?.values[0];
  const type = first("type"), catalog = first("catalog"), addon = first("addon_id"), connection = first("connection_id");
  if (!type || !catalog) return undefined;
  return {
    type,
    catalog,
    ...(addon ? { addon_id: Number(addon) } : {}),
    ...(connection ? { connection_id: connection } : {}),
    values: query.filter((field) => !IDENTITY.has(field.id)),
  };
}

export const endsInSeeAll = (row: Row | undefined): boolean =>
  !!row?.cards.length && row.state !== "Failed" && !row.next_cursor && row.paged !== "whole" &&
  isCatalogScreen(catalogList(row)?.type ?? "");

export const rowStops = (row: Row | undefined): number =>
  row ? row.cards.length + (endsInSeeAll(row) ? 1 : 0) : 0;

export function stopKey(row: Row | undefined, column: number): string | undefined {
  const card = row?.cards[column];
  if (card) return cardKey(card);
  return column === row?.cards.length && endsInSeeAll(row) ? ROW_END : undefined;
}

export function stopIndex(row: Row | undefined, key: string | undefined, fallback: number): number {
  const cards = row?.cards ?? [];
  if (key === ROW_END) return Math.max(0, rowStops(row) - 1);
  const index = key === undefined ? -1 : cards.findIndex((card) => cardKey(card) === key);
  return index >= 0 ? index : Math.max(0, Math.min(fallback, cards.length - 1));
}

export const shelfPreview = (row: Row | undefined, column: number): Card | undefined =>
  row?.cards[column] ?? (stopKey(row, column) === ROW_END ? row!.cards[row!.cards.length - 1] : undefined);

function held(row: Row, cards: Card[], before: number, next: string | null | undefined, whole: boolean): Row {
  const limit = Math.max(HOME_ROW_LIMIT, before);
  return {
    ...row,
    cards: cards.slice(0, limit),
    next_cursor: cards.length < limit ? next ?? null : null,
    paged: whole && cards.length <= limit ? "whole" : "more",
  };
}

export function withPage(row: Row, page: { cards: readonly Card[]; next_cursor?: string | null }): Row {
  const cards = uniqueCards([...row.cards, ...page.cards]);
  const next = cards.length > row.cards.length ? page.next_cursor : null;
  return held(row, cards, row.cards.length, next, !page.next_cursor);
}

export function keepPagedRows(
  shown: Home | undefined,
  fresh: Home | undefined,
  options: { partial: boolean; saved: (card: Card) => boolean },
): Home | undefined {
  if (!shown || !fresh) return fresh;
  const marked = (card: Card): Card => {
    const saved = options.saved(card);
    return card.view && card.view.saved !== saved ? { ...card, view: { ...card.view, saved } } : card;
  };
  const before = new Map(shown.rows.map((row) => [row.id, row]));
  const rows = fresh.rows.map((row) => {
    const old = before.get(row.id);
    before.delete(row.id);
    if (!old?.paged || row.state !== "Ready" || old.cards.length < row.cards.length ||
      JSON.stringify(old.browse) !== JSON.stringify(row.browse)) return row;
    const cards = uniqueCards([...row.cards, ...old.cards.map(marked)]);
    return held(row, cards, old.cards.length, old.next_cursor, old.paged === "whole");
  });
  const rest = options.partial
    ? [...before.values()].filter(catalogList).map((row) => ({ ...row, cards: row.cards.map(marked) }))
    : [];
  return { ...fresh, rows: [...rows, ...rest] };
}
