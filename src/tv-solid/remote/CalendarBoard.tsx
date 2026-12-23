/** @jsxImportSource @solidtv/solid */
import { createMemo, For, Show } from "solid-js";
import { TvView } from "../runtime";
import { Button, icon, Label, palette } from "./visuals";
import { imageSource } from "./image-source";
import { sdfTextMetrics } from "./text-measure";
import { timeOfDay } from "./time";
import {
  CALENDAR_HEADER_CONTROLS,
  calendarDayWindow,
  calendarEntriesForDay,
  calendarEntryDate,
  calendarEpisodeCode,
  calendarMonthKey,
  calendarRemainingLabel,
  calendarSourceLabel,
  formatCalendarMonth,
  type CalendarDay,
} from "./calendar-model";
import type { CalendarEntry } from "./types";
import { LAYOUT } from "./layout";
import { Loading } from "./Skeleton";
import { calendarDaysSkeleton, calendarSkeleton } from "./skeleton-shapes";

export { calendarDayKey, calendarDays, type CalendarDay } from "./calendar-model";

const timeLabel = (date: Date) => timeOfDay(date.getTime());

const dayPillWidth = (day: CalendarDay) =>
  52 + Math.ceil(sdfTextMetrics("26px Onest700").measureText(day.label).width);

const MONTH_BUTTON_W = 56;
const MONTH_LABEL_W = 276;
const MONTH_CONTROL_GAP = 10;
const DAY_STRIP_X = LAYOUT.inset + MONTH_BUTTON_W * 2 + MONTH_LABEL_W + MONTH_CONTROL_GAP * 2 + 44;
const DAY_STRIP_MAX_W = LAYOUT.rightEdge - DAY_STRIP_X - 28;

export function CalendarBoard(props: {
  entries: CalendarEntry[];
  days: CalendarDay[];
  month: string;
  headerFocus: number;
  sources?: string[];
  day: number;
  active: number;
  dayFocused: boolean;
  listFocused: boolean;
  watchFocused: boolean;
  waiting: boolean;
  error: string;
}) {
  const visible = createMemo(() =>
    calendarEntriesForDay(props.entries, props.days[props.day]),
  );
  const start = () => Math.max(0, props.active - 2);
  const selected = () => visible()[props.active] ?? visible()[0];
  const isCurrentMonth = () => props.month === calendarMonthKey();
  const prevFocused = () => props.dayFocused && props.headerFocus === 0;
  const monthFocused = () => props.dayFocused && props.headerFocus === 1;
  const nextFocused = () => props.dayFocused && props.headerFocus === 2;
  const dayWindow = createMemo(() =>
    calendarDayWindow(
      props.days,
      props.day,
      dayPillWidth,
      DAY_STRIP_X,
      DAY_STRIP_MAX_W,
      10,
    ),
  );

  return (
    <>
      <TvView
        shape="button"
        x={LAYOUT.inset}
        y={140}
        w={MONTH_BUTTON_W}
        h={64}
        color={prevFocused() ? palette.text : "rgba(255,255,255,.10)"}
      >
        <TvView
          x={15}
          y={19}
          w={26}
          h={26}
          src={icon("back", prevFocused())}
        />
      </TvView>
      <TvView
        shape="button"
        x={LAYOUT.inset + MONTH_BUTTON_W + MONTH_CONTROL_GAP}
        y={140}
        w={MONTH_LABEL_W}
        h={64}
        color={monthFocused() ? palette.text : "rgba(255,255,255,.10)"}
      >
        <Label
          w={MONTH_LABEL_W}
          centerY={32}
          align="center"
          size={24}
          font="Onest700"
          maxwidth={MONTH_LABEL_W - 24}
          maxlines={1}
          content={formatCalendarMonth(props.month)}
          color={monthFocused() ? "#111113" : palette.text}
        />
        <Show when={!isCurrentMonth()}>
          <TvView
            x={(MONTH_LABEL_W - 48) / 2}
            y={56}
            w={48}
            h={3}
            color={monthFocused() ? "#111113" : palette.accent}
          />
        </Show>
      </TvView>
      <Show when={monthFocused() && !isCurrentMonth()}>
        <Label
          x={LAYOUT.inset + MONTH_BUTTON_W + MONTH_CONTROL_GAP}
          y={210}
          w={MONTH_LABEL_W}
          align="center"
          size={16}
          color={palette.muted}
          content="Press OK for current month"
        />
      </Show>
      <TvView
        shape="button"
        x={LAYOUT.inset + MONTH_BUTTON_W + MONTH_LABEL_W + MONTH_CONTROL_GAP * 2}
        y={140}
        w={MONTH_BUTTON_W}
        h={64}
        color={nextFocused() ? palette.text : "rgba(255,255,255,.10)"}
      >
        <TvView
          x={15}
          y={19}
          w={26}
          h={26}
          src={icon("chevron", nextFocused())}
        />
      </TvView>
      <Loading when={props.waiting} blocks={calendarDaysSkeleton(DAY_STRIP_X)}>
        <Show when={dayWindow().hasPrevious}>
          <TvView
            x={DAY_STRIP_X - 30}
            y={160}
            w={24}
            h={24}
            src={icon("back", false, 2.2, palette.muted)}
          />
        </Show>
        <For each={dayWindow().items}>
          {(slot) => {
            const isFocused = () =>
              props.dayFocused &&
              props.headerFocus === CALENDAR_HEADER_CONTROLS + slot.index;
            const isSelected = () => slot.index === props.day;
            const isToday = () => slot.day.isToday;
            return (
              <TvView
                shape="button"
                x={slot.x}
                y={140}
                w={slot.width}
                h={64}
                color={
                  isFocused()
                    ? palette.text
                    : isSelected()
                      ? "rgba(255,255,255,.20)"
                      : props.dayFocused
                        ? "rgba(255,255,255,.08)"
                        : "rgba(0,0,0,0)"
                }
              >
                <Label
                  w={slot.width}
                  centerY={32}
                  align="center"
                  size={26}
                  font="Onest700"
                  maxlines={1}
                  content={slot.day.label}
                  color={
                    isFocused()
                      ? "#111113"
                      : isToday()
                        ? palette.accent
                        : isSelected() || props.dayFocused
                          ? palette.text
                          : palette.muted
                  }
                />
                <Show when={isToday() || (isSelected() && !isFocused())}>
                  <TvView
                    x={18}
                    y={56}
                    w={Math.max(16, slot.width - 36)}
                    h={4}
                    color={
                      isToday()
                        ? isFocused()
                          ? "#111113"
                          : palette.accent
                        : palette.text
                    }
                  />
                </Show>
              </TvView>
            );
          }}
        </For>
        <Show when={dayWindow().hasNext}>
          <TvView
            x={LAYOUT.rightEdge - 20}
            y={160}
            w={24}
            h={24}
            src={icon("chevron", false, 2.2, palette.muted)}
          />
        </Show>
      </Loading>
      <Loading when={props.waiting} blocks={calendarSkeleton()}>
        <Show when={props.error}>
          <Label
            x={LAYOUT.inset}
            y={250}
            size={26}
            maxwidth={1100}
            color="#FF7A6E"
            content={props.error}
          />
        </Show>
        <Show when={!props.error && !visible().length}>
          <Label
            x={LAYOUT.inset}
            y={250}
            size={26}
            maxwidth={1100}
            color={palette.muted}
            content={
              props.days.length
                ? "Nothing airs on this day."
                : `No releases in ${formatCalendarMonth(props.month)}.`
            }
          />
        </Show>
        <For each={visible().slice(start(), start() + 5)}>
          {(entry, index) => {
            const focused = () =>
              props.listFocused && index() + start() === props.active;
            const date = calendarEntryDate(entry);
            const remaining = calendarRemainingLabel(date);
            const poster =
              entry.card.poster ??
              entry.poster ??
              entry.card.landscape ??
              entry.episode_card?.poster;
            const subtitle = [
              calendarEpisodeCode(entry),
              entry.episode_title,
              entry.card.subtitle,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <TvView
                shape="row"
                x={LAYOUT.inset}
                y={250 + index() * 128}
                w={1100}
                h={112}
                color={focused() ? palette.text : "#222222"}
              >
                <Label
                  x={24}
                  w={140}
                  align="right"
                  centerY={56}
                  size={26}
                  font="Onest700"
                  maxlines={1}
                  content={timeLabel(date)}
                  color={focused() ? "#111113" : palette.text}
                />
                <TvView
                  shape="thumbnail"
                  x={174}
                  y={14}
                  w={56}
                  h={84}
                  color={palette.surface}
                >
                  <Show when={poster}>
                    <TvView
                      shape="thumbnail"
                      w={56}
                      h={84}
                      src={imageSource(poster, 168)}
                      fit="cover"
                    />
                  </Show>
                </TvView>
                <Label
                  x={246}
                  y={16}
                  size={30}
                  font="Onest700"
                  maxwidth={620}
                  maxlines={1}
                  content={entry.card.title || entry.title || ""}
                  color={focused() ? "#111113" : palette.text}
                />
                <Label
                  x={246}
                  y={58}
                  size={22}
                  maxwidth={620}
                  maxlines={1}
                  content={subtitle}
                  color={focused() ? "#4A4945" : palette.muted}
                />
                <Label
                  x={890}
                  y={16}
                  w={186}
                  align="right"
                  size={22}
                  font="Onest700"
                  content={remaining}
                  color={
                    focused()
                      ? "#111113"
                      : remaining === "Aired"
                        ? palette.muted
                        : palette.accent
                  }
                />
                <Show when={entry.watched}>
                  <TvView
                    x={964}
                    y={61}
                    w={18}
                    h={18}
                    src={icon(
                      "check",
                      focused(),
                      2.5,
                      focused() ? "#111113" : palette.accent,
                    )}
                  />
                  <Label
                    x={986}
                    y={58}
                    w={90}
                    align="right"
                    size={20}
                    font="Onest700"
                    content="Watched"
                    color={focused() ? "#111113" : palette.accent}
                  />
                </Show>
              </TvView>
            );
          }}
        </For>
        <Show when={selected()}>
          {(entry) => {
            const date = () => calendarEntryDate(entry());
            const artwork = () =>
              entry().episode_card?.landscape ??
              entry().card.landscape ??
              entry().card.poster ??
              entry().poster ??
              entry().episode_card?.poster;
            const statusLine = () =>
              [
                calendarEpisodeCode(entry()),
                entry().watched ? "Watched" : calendarRemainingLabel(date()),
              ]
                .filter(Boolean)
                .join(" · ");
            const summary = () => {
              const currentDate = date();
              const verb = currentDate.getTime() > Date.now() ? "airs" : "aired";
              const prefix =
                entry().episode != null
                  ? `Episode ${entry().episode} ${verb} at ${timeLabel(currentDate)}.`
                  : `${verb === "airs" ? "Airs" : "Aired"} at ${timeLabel(currentDate)}.`;
              return `${prefix}${entry().episode_title ? ` ${entry().episode_title}.` : ""}`;
            };
            return (
              <>
                <TvView
                  shape="thumbnail"
                  x={1292}
                  y={250}
                  w={532}
                  h={299}
                  color={palette.surface}
                >
                  <Show when={artwork()}>
                    <TvView
                      shape="thumbnail"
                      w={532}
                      h={299}
                      src={imageSource(artwork(), 1064)}
                      fit="cover"
                    />
                  </Show>
                </TvView>
                <Label
                  x={1292}
                  y={576}
                  size={38}
                  font="Onest700"
                  maxwidth={532}
                  maxlines={2}
                  content={entry().card.title || entry().title || ""}
                />
                <Label
                  x={1292}
                  y={672}
                  size={22}
                  font="Onest700"
                  maxwidth={532}
                  maxlines={1}
                  color={entry().watched ? palette.accent : palette.muted}
                  content={statusLine()}
                />
                <Label
                  x={1292}
                  y={710}
                  size={24}
                  lineheight={1.4}
                  maxwidth={532}
                  maxlines={3}
                  color={palette.body}
                  content={summary()}
                />
                <Button
                  x={1292}
                  y={858}
                  w={320}
                  h={64}
                  icon="play"
                  iconSize={24}
                  label={
                    entry().episode != null
                      ? `Watch E${entry().episode}`
                      : "View details"
                  }
                  focused={props.watchFocused}
                />
                <Label
                  x={1292}
                  y={940}
                  size={22}
                  color={palette.muted}
                  content={calendarSourceLabel(entry(), props.sources)}
                />
              </>
            );
          }}
        </Show>
      </Loading>
    </>
  );
}
