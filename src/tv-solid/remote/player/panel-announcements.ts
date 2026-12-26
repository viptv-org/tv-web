import { createEffect, onCleanup, type Accessor } from "solid-js";
import type { Overlay } from "../app-types";
import { TIMING_ACTIONS } from "./timing-overlay";
import { EPISODE_HEADER_CLOSE, EPISODE_HEADER_SEASON } from "./episode-picker";

export function createPlayerPanelAnnouncements(options: {
  overlay: Accessor<Overlay | undefined>;
  choice: Accessor<number>;
  column: Accessor<number>;
}) {
  if (typeof document === "undefined" || !document.body?.append || (globalThis as any).__SolidTVRokuRenderer) return;
  const region = document.createElement("div");
  region.setAttribute("role", "status");
  region.setAttribute("aria-atomic", "true");
  region.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  document.body.append(region);
  createEffect(() => {
    const modal = options.overlay(), index = options.choice();
    let message = "";
    if (modal?.kind === "tracks") {
      const column = options.column();
      const item = column === 3 ? modal.footer[index] : modal.columns[column]?.items[index];
      message = column === 4 ? "Close track selection" : [item?.label, item?.description, item?.value === "✓" ? "Selected" : item?.value,
        item?.pending ? "Applying selection" : undefined, item?.error].filter(Boolean).join(". ");
    } else if (modal?.kind === "subtitle-timing") {
      message = [TIMING_ACTIONS[index]?.label, modal.state?.label, modal.state?.reason].filter(Boolean).join(". ");
    } else if (modal?.kind === "episodes") {
      const row = modal.rows[index];
      if (index === EPISODE_HEADER_CLOSE) message = "Close episodes";
      else if (index === EPISODE_HEADER_SEASON) message = modal.season === 0 ? "Specials" : `Season ${modal.season}`;
      else if (row) message = [row.coordinates, row.card.title, row.playing ? "Playing" : undefined, row.watched ? "Watched" : undefined,
        row.progress === null ? undefined : `${Math.round(row.progress * 100)} percent played`,
        row.upcoming ? "Upcoming" : undefined, row.pending ? "Opening episode" : undefined, row.error].filter(Boolean).join(". ");
      else if (modal.loadStatus === "failed") message = "Couldn't load episodes. Try again.";
    }
    const settle = () => { if (region.textContent !== message) region.textContent = message; };
    if (modal?.kind === "subtitle-timing") {
      const timer = setTimeout(settle, 180);
      onCleanup(() => clearTimeout(timer));
    } else settle();
  });
  onCleanup(() => region.remove());
}
