import type { Item } from "../app-types";

export const TRACK_PANEL = { x: 96, y: 540, w: 1728, h: 486 };
export const TRACK_COLUMN = { x: 32, y: 112, w: 538, gap: 24, listHeight: 248 };
export const TRACK_CLOSE = { x: 1640, y: 18, w: 56, h: 56 };
export const TRACK_FOOTER = { x: 32, y: 401, w: 538, h: 64, gap: 24 };

export function trackRowHeight(item: Item) { return item.heading ? 36 : item.passive ? 54 : 80; }

export function visibleTrackRows(items: Item[], selected: number) {
  let first = Math.min(items.length, Math.max(0, selected));
  let height = items[first] ? trackRowHeight(items[first]) : 0;
  while (first > 0 && height + trackRowHeight(items[first - 1]) <= TRACK_COLUMN.listHeight) {
    height += trackRowHeight(items[--first]);
  }
  let y = 0;
  const rows: { item: Item; index: number; y: number; h: number }[] = [];
  for (let index = first; index < items.length; index++) {
    const item = items[index];
    const h = trackRowHeight(item);
    if (y + h > TRACK_COLUMN.listHeight) break;
    rows.push({ item, index, y, h });
    y += h;
  }
  return rows;
}
