import type { Accessor } from "solid-js";
import { CALENDAR_HEADER_CONTROLS } from "../calendar-model";
import type { IndexedFocus, NavigationFocus } from "./focus";

export function createCalendarNavigation(options: {
  focus: NavigationFocus;
  header: IndexedFocus;
  days: IndexedFocus;
  entries: IndexedFocus;
  navIndex: Accessor<number>;
}) {
  const { focus, header, days, entries } = options;
  return (dx: number, dy: number) => {
    if (focus.zone() === "calendar-days") {
      const total = CALENDAR_HEADER_CONTROLS + days.count();
      if (dx) {
        const next = Math.max(0, Math.min(total - 1, header.index() + dx));
        header.set(next);
        if (next >= CALENDAR_HEADER_CONTROLS) {
          days.set(next - CALENDAR_HEADER_CONTROLS);
          entries.set(0);
        }
      }
      if (dy > 0 && entries.count()) {
        focus.setZone("calendar-list");
        entries.set(0);
      }
      if (dy < 0) {
        focus.setZone("nav");
        focus.setColumn(options.navIndex());
      }
    } else if (focus.zone() === "calendar-list") {
      if (dy < 0 && entries.index() === 0) {
        focus.setZone("calendar-days");
        header.set(days.count() > 0 ? CALENDAR_HEADER_CONTROLS + days.index() : 1);
      } else if (dy) {
        entries.set((index) => Math.max(0, Math.min(entries.count() - 1, index + dy)));
      } else if (dx > 0) {
        focus.setZone("calendar-watch");
      }
    } else if (focus.zone() === "calendar-watch" && (dx < 0 || dy < 0)) {
      focus.setZone("calendar-list");
    }
  };
}
