import type { CalendarEntry, Card } from "./types";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const CALENDAR_HEADER_CONTROLS = 3;

export type CalendarDay = {
  key: string;
  label: string;
  date: Date;
  isToday: boolean;
};

export interface CalendarDaySlot {
  day: CalendarDay;
  index: number;
  x: number;
  width: number;
}

export interface CalendarDayWindow {
  start: number;
  end: number;
  hasPrevious: boolean;
  hasNext: boolean;
  items: CalendarDaySlot[];
}

export function calendarMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function parseCalendarMonth(
  month: string,
): { year: number; month: number } | undefined {
  const match = /^(\d{4})-(\d{2})$/.exec(month.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (!Number.isFinite(year) || monthNumber < 1 || monthNumber > 12) return undefined;
  return { year, month: monthNumber };
}

export function shiftCalendarMonth(month: string, delta: number): string {
  const parsed = parseCalendarMonth(month);
  if (!parsed) return calendarMonthKey();
  return calendarMonthKey(new Date(parsed.year, parsed.month - 1 + delta, 1));
}

export function formatCalendarMonth(month: string): string {
  const parsed = parseCalendarMonth(month);
  if (!parsed) return month;
  return `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

export function calendarEntryDate(
  entry: Pick<CalendarEntry, "date" | "released">,
): Date {
  const primary = new Date(entry.date);
  if (!Number.isNaN(primary.getTime())) return primary;
  return entry.released ? new Date(entry.released) : primary;
}

export const calendarDayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

export function calendarDays(
  entries: readonly CalendarEntry[],
  now: Date = new Date(),
): CalendarDay[] {
  const unique = new Map<string, Date>();
  for (const entry of entries) {
    const date = calendarEntryDate(entry);
    if (!Number.isNaN(date.getTime())) {
      const key = calendarDayKey(date);
      if (!unique.has(key)) {
        unique.set(key, new Date(date.getFullYear(), date.getMonth(), date.getDate()));
      }
    }
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const todayKey = calendarDayKey(today);
  const tomorrowKey = calendarDayKey(tomorrow);
  const yesterdayKey = calendarDayKey(yesterday);

  return [...unique.entries()]
    .sort(([, left], [, right]) => left.getTime() - right.getTime())
    .map(([key, date]) => {
      const isToday = key === todayKey;
      const label = isToday
        ? "Today"
        : key === tomorrowKey
          ? "Tomorrow"
          : key === yesterdayKey
            ? "Yesterday"
            : `${WEEKDAY_NAMES[date.getDay()]} ${date.getDate()}`;
      return { key, label, date, isToday };
    });
}

export function calendarEntriesForDay(
  entries: readonly CalendarEntry[],
  day: CalendarDay | undefined,
): CalendarEntry[] {
  if (!day) return [];
  return entries
    .filter((entry) => {
      const date = calendarEntryDate(entry);
      return !Number.isNaN(date.getTime()) && calendarDayKey(date) === day.key;
    })
    .sort((left, right) => calendarEntryDate(left).getTime() - calendarEntryDate(right).getTime());
}

export function initialCalendarDayIndex(
  days: readonly CalendarDay[],
  month?: string,
  now: Date = new Date(),
): number {
  if (!days.length) return 0;
  const todayIndex = days.findIndex((day) => day.isToday);
  if (todayIndex >= 0) return todayIndex;
  if (!month || month === calendarMonthKey(now)) {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const upcomingIndex = days.findIndex((day) => day.date.getTime() >= todayStart);
    if (upcomingIndex >= 0) return upcomingIndex;
    return days.length - 1;
  }
  return 0;
}

export function calendarDayWindow(
  days: readonly CalendarDay[],
  activeIndex: number,
  measureWidth: (day: CalendarDay) => number,
  startX: number,
  maxWidth: number,
  gap = 10,
): CalendarDayWindow {
  if (!days.length) {
    return { start: 0, end: 0, hasPrevious: false, hasNext: false, items: [] };
  }
  const widths = days.map(measureWidth);
  const clamped = Math.max(0, Math.min(days.length - 1, activeIndex));
  let start = clamped;
  let end = clamped + 1;
  let used = widths[clamped];

  while (start > 0 || end < days.length) {
    let grew = false;
    if (end < days.length && used + gap + widths[end] <= maxWidth) {
      used += gap + widths[end];
      end++;
      grew = true;
    }
    if (start > 0 && used + gap + widths[start - 1] <= maxWidth) {
      used += gap + widths[start - 1];
      start--;
      grew = true;
    }
    if (!grew) break;
  }

  let x = startX;
  const items: CalendarDaySlot[] = [];
  for (let i = start; i < end; i++) {
    items.push({ day: days[i], index: i, x, width: widths[i] });
    x += widths[i] + gap;
  }
  return {
    start,
    end,
    hasPrevious: start > 0,
    hasNext: end < days.length,
    items,
  };
}

export function calendarRemainingLabel(
  date: Date,
  nowMs: number = Date.now(),
): string {
  const minutes = Math.round((date.getTime() - nowMs) / 60000);
  if (minutes <= 0) return "Aired";
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours ? `in ${days}d ${remHours}h` : `in ${days}d`;
  }
  const rest = minutes % 60;
  return `in ${hours}h${rest ? ` ${rest}m` : ""}`;
}

export function calendarEpisodeCode(
  entry: Pick<CalendarEntry, "season" | "episode">,
): string {
  if (entry.season === 0) return `Special ${entry.episode ?? 1}`;
  if (entry.season != null && entry.episode != null) {
    return `S${entry.season} E${entry.episode}`;
  }
  if (entry.episode != null) return `E${entry.episode}`;
  if (entry.season != null) return `S${entry.season}`;
  return "";
}

export function calendarSourceLabel(
  entry: Pick<CalendarEntry, "source" | "card">,
  sources?: readonly string[],
): string {
  const source = entry.source?.trim().toLowerCase();
  if (source === "library") return "Data from your library";
  if (source === "public") {
    if (entry.card.provider_id === "simkl" || sources?.includes("simkl")) {
      return "Data from Simkl";
    }
    if (entry.card.provider_id === "stremio" || entry.card.provider_id.startsWith("addon:")) {
      return "Data from your add-ons";
    }
    return "Data from Simkl";
  }
  if (source) {
    if (source === "simkl") return "Data from Simkl";
    if (source === "stremio") return "Data from your add-ons";
    return `Data from ${source.charAt(0).toUpperCase()}${source.slice(1)}`;
  }
  if (
    sources?.includes("library") &&
    !sources.includes("public") &&
    !sources.includes("simkl")
  ) {
    return "Data from your library";
  }
  if (entry.card.provider_id === "stremio" || entry.card.provider_id.startsWith("addon:")) {
    return "Data from your library";
  }
  return "Data from Simkl";
}

export function calendarDetailCard(
  entry: Pick<CalendarEntry, "card" | "episode_card">,
): Card {
  return entry.episode_card ?? entry.card;
}
