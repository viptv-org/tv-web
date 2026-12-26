import type { Accessor, Setter } from "solid-js";
import { EPISODE_CLOSE, EPISODE_HEADER_CLOSE, EPISODE_HEADER_SEASON, EPISODE_PANEL, EPISODE_ROW_HEIGHT, EPISODE_WINDOW } from "./episode-picker";
import type { Item, Overlay } from "../app-types";
import { itemCanFocus, TIMING_ACTIONS, TIMING_PANEL, timingActionEnabled } from "./timing-overlay";
import { TRACK_CLOSE, TRACK_COLUMN, TRACK_FOOTER, TRACK_PANEL, visibleTrackRows } from "./track-panel-layout";

type Rect = { x: number; y: number; w: number; h: number };
const contains = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;

export function createPlayerPanelInput(options: {
  overlay: Accessor<Overlay | undefined>;
  choice: Accessor<number>;
  select: Setter<number>;
  trackColumn: Accessor<number>;
  selectTrackColumn: Setter<number>;
  fail: (error: unknown) => void;
}) {
  function activate(item: Item) {
    if (!item.disabled && !item.pending && itemCanFocus(item)) void Promise.resolve(item.run()).catch(options.fail);
  }
  function select(column: number, index: number) {
    options.selectTrackColumn(column);
    options.select(index);
  }
  function pointer(x: number, y: number) {
    const modal = options.overlay();
    if (modal?.kind === "subtitle-timing") {
      if (!contains(TIMING_PANEL, x, y)) { modal.close(); return; }
      const index = TIMING_ACTIONS.findIndex(rect => contains(rect, x - TIMING_PANEL.x, y - TIMING_PANEL.y));
      if (index >= 0 && timingActionEnabled(modal.state, index)) {
        options.select(index);
        return modal.press(index);
      }
    }
    if (modal?.kind === "episodes") {
      if (!contains(EPISODE_PANEL, x, y)) { modal.close(); return; }
      const panelX = x - EPISODE_PANEL.x, panelY = y - EPISODE_PANEL.y;
      if (contains(EPISODE_CLOSE, panelX, panelY)) { modal.close(); return; }
      if (modal.hasSeasons && panelY >= 145 && panelY < 201 && panelX >= 32 && panelX < 274) {
        options.select(EPISODE_HEADER_SEASON);
        modal.move(panelX < 153 ? -1 : 1, 0);
        return;
      }
      const top = modal.hasSeasons ? 220 : 158;
      if (panelY < top || panelX < 32 || panelX >= 688) return;
      if (modal.loadStatus === "failed" && panelY < top + 124) {
        options.select(0);
        void modal.activate().catch(options.fail);
      } else {
        const first = Math.max(0, Math.min(modal.rows.length - EPISODE_WINDOW, options.choice() - EPISODE_WINDOW + 1));
        const index = first + Math.floor((panelY - top) / EPISODE_ROW_HEIGHT);
        if (index < modal.rows.length && index < first + EPISODE_WINDOW) {
          options.select(index);
          void modal.activate().catch(options.fail);
        }
      }
      return;
    }
    if (modal?.kind !== "tracks") return;
    if (!contains(TRACK_PANEL, x, y)) { modal.close(); return; }
    const panelX = x - TRACK_PANEL.x, panelY = y - TRACK_PANEL.y;
    if (contains(TRACK_CLOSE, panelX, panelY)) { modal.close(); return; }
    const column = Math.floor((panelX - TRACK_COLUMN.x) / (TRACK_COLUMN.w + TRACK_COLUMN.gap));
    if (column < 0 || column > 2 || (panelX - TRACK_COLUMN.x) % (TRACK_COLUMN.w + TRACK_COLUMN.gap) >= TRACK_COLUMN.w) return;
    if (panelY >= TRACK_FOOTER.y && panelY < TRACK_FOOTER.y + TRACK_FOOTER.h) {
      select(3, column);
      const item = modal.footer[column];
      if (item) activate(item);
      return;
    }
    const rows = visibleTrackRows(modal.columns[column].items, options.trackColumn() === column ? options.choice() : 0);
    const row = rows.find(row => panelY >= TRACK_COLUMN.y + row.y && panelY < TRACK_COLUMN.y + row.y + row.h);
    if (row && itemCanFocus(row.item)) { select(column, row.index); activate(row.item); }
  }
  let releaseSpace: (() => void) | undefined;
  const release = (event: KeyboardEvent) => {
    if (event.key === " " || event.keyCode === 32) { releaseSpace?.(); releaseSpace = undefined; }
  };
  const cancel = () => {
    releaseSpace?.(); releaseSpace = undefined;
    const modal = options.overlay();
    if (modal?.kind === "subtitle-timing") modal.cancel();
  };
  function key(event: KeyboardEvent) {
    const modal = options.overlay();
    if (modal?.kind !== "tracks" && modal?.kind !== "subtitle-timing" && modal?.kind !== "episodes") return false;
    if (event.key === " " || event.keyCode === 32) {
      if (!event.repeat) {
        if (modal.kind === "subtitle-timing") {
          const done = modal.press(options.choice());
          releaseSpace = typeof done === "function" ? done : undefined;
        } else if (modal.kind === "episodes") {
          void modal.activate().catch(options.fail);
        } else {
          const column = options.trackColumn();
          if (column === 4) modal.close();
          else {
            const item = column === 3 ? modal.footer[options.choice()] : modal.columns[column]?.items[options.choice()];
            if (item) activate(item);
          }
        }
      }
      return true;
    }
    if (event.key !== "Tab") return false;
    const step = event.shiftKey ? -1 : 1;
    if (modal.kind === "episodes") {
      const first = modal.hasSeasons ? EPISODE_HEADER_SEASON : 0;
      const last = modal.loadStatus === "failed" ? 0 : modal.rows.length - 1;
      const current = options.choice();
      options.select(step > 0 ? current >= last ? EPISODE_HEADER_CLOSE : current === EPISODE_HEADER_CLOSE ? first : current + 1
        : current === EPISODE_HEADER_CLOSE ? Math.max(first, last) : current === first ? EPISODE_HEADER_CLOSE : current - 1);
    } else if (modal.kind === "subtitle-timing") {
      modal.cancel();
      const order = TIMING_ACTIONS.map((_, index) => index).filter(index => timingActionEnabled(modal.state, index));
      options.select(order[(order.indexOf(options.choice()) + step + order.length) % order.length]);
    } else {
      const slots = modal.columns.flatMap((column, index) => column.items.flatMap((item, row) =>
        itemCanFocus(item) ? [{ column: index, row }] : []));
      slots.push(...modal.footer.map((_, row) => ({ column: 3, row })), { column: 4, row: 0 });
      const at = slots.findIndex(slot => slot.column === options.trackColumn() && slot.row === options.choice());
      const next = slots[(at + step + slots.length) % slots.length];
      select(next.column, next.row);
    }
    return true;
  }
  return { pointer, key, release, cancel };
}
