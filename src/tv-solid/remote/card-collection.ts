import { cardKey, type Card, type Home, type Row } from "./types";

export const uniqueCards = (cards: readonly Card[]) => {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = cardKey(card);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const uniqueRow = (row: Row): Row =>
  row.browse?.target === "Discover" ? { ...row, cards: uniqueCards(row.cards) } : row;

export interface LowerRows { rows: Row[]; complete: boolean }

export function withLowerRows(home: Home, lower: LowerRows): Home {
  const known = new Set(home.rows.map((row) => row.id));
  const added = lower.rows.filter((row) => !known.has(row.id)).map(uniqueRow);
  return added.length ? { ...home, rows: [...home.rows, ...added], complete: lower.complete } : home;
}
