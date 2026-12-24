import { cardKey, type Card, type Row } from "./types";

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
