import { batch, createMemo, createSignal } from "solid-js";
import {
  CALENDAR_HEADER_CONTROLS,
  calendarDays,
  calendarEntriesForDay,
  calendarMonthKey,
  initialCalendarDayIndex,
} from "./calendar-model";
import type { CalendarSnapshot } from "./types";

export function createCalendarScene() {
  const [snapshot, setSnapshot] = createSignal<CalendarSnapshot>();
  const [month, setMonth] = createSignal<string>(calendarMonthKey());
  const [day, setDay] = createSignal(0);
  const [headerFocus, setHeaderFocus] = createSignal(1);
  const [entry, setEntry] = createSignal(0);
  const days = createMemo(() => calendarDays(snapshot()?.entries ?? []));
  const entries = createMemo(() =>
    calendarEntriesForDay(snapshot()?.entries ?? [], days()[day()]),
  );

  function adopt(
    next: CalendarSnapshot | undefined,
    targetMonth: string,
    options?: { preserveFocus?: boolean; headerSlot?: number },
  ) {
    const prevDayKey = options?.preserveFocus ? days()[day()]?.key : undefined;
    const prevEntryId = options?.preserveFocus ? entries()[entry()]?.id : undefined;
    const nextDays = calendarDays(next?.entries ?? []);
    let nextDay = initialCalendarDayIndex(nextDays, targetMonth);
    if (options?.preserveFocus) {
      if (prevDayKey) {
        const matchedDay = nextDays.findIndex((item) => item.key === prevDayKey);
        nextDay =
          matchedDay >= 0
            ? matchedDay
            : Math.max(0, Math.min(day(), Math.max(0, nextDays.length - 1)));
      } else {
        nextDay = Math.max(0, Math.min(day(), Math.max(0, nextDays.length - 1)));
      }
    }
    const nextDayEntries = calendarEntriesForDay(next?.entries ?? [], nextDays[nextDay]);
    let nextEntry = 0;
    if (options?.preserveFocus) {
      if (prevEntryId) {
        const matchedEntry = nextDayEntries.findIndex((item) => item.id === prevEntryId);
        nextEntry =
          matchedEntry >= 0
            ? matchedEntry
            : Math.max(0, Math.min(entry(), Math.max(0, nextDayEntries.length - 1)));
      } else {
        nextEntry = Math.max(0, Math.min(entry(), Math.max(0, nextDayEntries.length - 1)));
      }
    }
    const nextHeader =
      options?.headerSlot !== undefined
        ? options.headerSlot
        : options?.preserveFocus
          ? headerFocus() < CALENDAR_HEADER_CONTROLS
            ? headerFocus()
            : nextDays.length > 0
              ? CALENDAR_HEADER_CONTROLS + nextDay
              : 1
          : nextDays.length > 0
            ? CALENDAR_HEADER_CONTROLS + nextDay
            : 1;
    batch(() => {
      setMonth(targetMonth);
      setSnapshot(next);
      setDay(nextDay);
      setEntry(nextEntry);
      setHeaderFocus(nextHeader);
    });
  }

  function reset() {
    batch(() => {
      setSnapshot(undefined);
      setMonth(calendarMonthKey());
      setDay(0);
      setHeaderFocus(1);
      setEntry(0);
    });
  }

  return {
    snapshot,
    setSnapshot,
    month,
    setMonth,
    day,
    setDay,
    headerFocus,
    setHeaderFocus,
    entry,
    setEntry,
    days,
    entries,
    adopt,
    reset,
  };
}
