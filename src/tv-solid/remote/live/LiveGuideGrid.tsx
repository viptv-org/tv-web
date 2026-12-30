/** @jsxImportSource @solidtv/solid */
import { createMemo, createSelector, Index, Show, type Accessor } from "solid-js";
import { textScale, TvView } from "../../runtime";
import { Label, outline, palette } from "../visuals";
import { timeOfDay } from "../time";
import { ChannelEmblem } from "../ChannelEmblem";
import { liveTitle } from "./title";
import {
  LIVE_GUIDE_CHANNEL_WIDTH, LIVE_GUIDE_COLUMN_GAP, LIVE_GUIDE_ROW_GAP, LIVE_GUIDE_ROW_HEIGHT,
  LIVE_GUIDE_ROWS, LIVE_GUIDE_SPAN_MILLIS, LIVE_GUIDE_TOP,
} from "./guide-geometry";
import type { Channel, Program } from "../types";
import { CONTENT_WIDTH, LAYOUT } from "../layout";

interface GuideWindow { row: Accessor<number>; start: Accessor<number>; now: Accessor<number> }
interface GuideSelection { index: Accessor<number>; active: Accessor<boolean>; program: Accessor<string | undefined> }

const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
const GUIDE_PITCH = LIVE_GUIDE_ROW_HEIGHT + LIVE_GUIDE_ROW_GAP;
const WINDOW_WIDTH = CONTENT_WIDTH - LIVE_GUIDE_CHANNEL_WIDTH - LIVE_GUIDE_COLUMN_GAP;
const TIMELINE_X = LAYOUT.inset + LIVE_GUIDE_CHANNEL_WIDTH + LIVE_GUIDE_COLUMN_GAP;
const HEADER_Y = 450;
const TIME_SIZE = 14;

function layoutPrograms(programs: readonly Program[], start: number) {
  const end = start + LIVE_GUIDE_SPAN_MILLIS;
  return programs.filter(p => p.end_millis > start && p.start_millis < end).slice(0, 12).map(program => {
    const begin = Math.max(start, program.start_millis);
    const duration = Math.min(end, program.end_millis) - begin;
    const width = Math.max(12, (duration / LIVE_GUIDE_SPAN_MILLIS) * WINDOW_WIDTH - 4);
    return {
      program,
      x: Math.max(0, ((begin - start) / LIVE_GUIDE_SPAN_MILLIS) * WINDOW_WIDTH),
      width,
      textWidth: Math.max(0, width - 24),
      time: timeOfDay(program.start_millis).replace(/\s?(AM|PM)/i, ""),
    };
  });
}

type GuideCell = ReturnType<typeof layoutPrograms>[number];

function canBatchTimes(cells: readonly GuideCell[]) {
  if (native || cells.length < 2) return false;
  const em = TIME_SIZE * textScale();
  return cells.every((cell, i) => {
    const previous = cells[i - 1];
    // A zero maxwidth is unbounded, so a clipped time can paint into the next cell.
    return cell.textWidth >= cell.time.length * em && (!previous ||
      (previous.program.end_millis <= cell.program.start_millis && previous.x + previous.width <= cell.x));
  });
}

export function LiveGuideGrid(props: { channels: readonly Channel[]; programs: Record<string, Program[]>; window: GuideWindow; selection: GuideSelection }) {
  const isRowSelected = createSelector(() => (props.selection.active() ? props.selection.index() : -1));
  const rowStart = createMemo(() => Math.max(0, props.window.row()));
  const visibleRows = createMemo(() => {
    const first = rowStart();
    const rows: number[] = [];
    for (let i = 0; i < LIVE_GUIDE_ROWS; i++) {
      const index = first + i;
      rows[native ? i : index % LIVE_GUIDE_ROWS] = index;
    }
    return rows;
  });
  const headerTimes = createMemo(() => Array.from({ length: 5 }, (_, i) => props.window.start() + i * 1_800_000));
  const nowX = () =>
    TIMELINE_X +
    Math.max(0, Math.min(WINDOW_WIDTH, ((props.window.now() - props.window.start()) / LIVE_GUIDE_SPAN_MILLIS) * WINDOW_WIDTH));
  return <>
    <Show when={props.channels.length}>
      <Label
        x={LAYOUT.inset + 12}
        y={HEADER_Y}
        size={16}
        font="Onest600"
        color={palette.muted}
        content="Channel"
      />
      <Index each={headerTimes()}>
        {(at, i) => (
          <Label
            x={TIMELINE_X + (i * WINDOW_WIDTH) / 5}
            y={HEADER_Y}
            size={16}
            font="Onest600"
            color={palette.muted}
            content={i === 0 ? timeOfDay(at()) : timeOfDay(at()).replace(/\s?(AM|PM)/i, "")}
          />
        )}
      </Index>
    </Show>
    <TvView x={LAYOUT.inset} y={LIVE_GUIDE_TOP} w={CONTENT_WIDTH} h={LIVE_GUIDE_ROWS * GUIDE_PITCH - LIVE_GUIDE_ROW_GAP} clipping={true}>
      {/* Roku keeps fixed screen positions to avoid overlapping native labels. */}
      <Index each={visibleRows()}>
        {(rowIndex, slot) => {
          const channel = createMemo(() => props.channels[rowIndex()]);
          const focusedRow = createMemo(() => isRowSelected(rowIndex()));
          const selected = createSelector(() => focusedRow() ? props.selection.program() ?? "" : undefined);
          const programs = createMemo(() => channel() && props.programs[channel().id]);
          const cells = createMemo(() => layoutPrograms(programs() ?? [], props.window.start()));
          const batchTimes = createMemo(() => canBatchTimes(cells()));
          const timeLabel = (cell: Accessor<GuideCell>) => (
            <Label
              x={batchTimes() ? cell().x + 12 : 12}
              y={32}
              size={TIME_SIZE}
              font="Onest500"
              maxwidth={cell().textWidth}
              maxlines={1}
              content={cell().time}
              color={selected(cell().program.id) ? "#4A4945" : palette.muted}
            />
          );
          const channelTitle = () => liveTitle(channel().card.title);
          return (
          <Show when={channel()}>
          <TvView y={(native ? slot : rowIndex() - rowStart()) * GUIDE_PITCH}>
            <TvView shape="dense" w={LIVE_GUIDE_CHANNEL_WIDTH} h={LIVE_GUIDE_ROW_HEIGHT} color={focusedRow() ? "#2A2A2E" : palette.surface}>
              <Show when={!native || focusedRow()}>
                <TvView show={focusedRow()} w={LIVE_GUIDE_CHANNEL_WIDTH} h={LIVE_GUIDE_ROW_HEIGHT} src={outline(LIVE_GUIDE_CHANNEL_WIDTH, LIVE_GUIDE_ROW_HEIGHT, 10, 2, palette.text)} />
              </Show>
              <Show when={channel().number}>
                <Label
                  x={10}
                  centerY={30}
                  size={18}
                  font="Onest600"
                  maxwidth={36}
                  maxlines={1}
                  content={channel().number ?? ""}
                  color={palette.muted}
                />
              </Show>
              <ChannelEmblem card={channel().card} x={channel().number ? 48 : 10} y={14} w={44} h={32}
                size={16} />
              <Label
                x={channel().number ? 100 : 62}
                centerY={30}
                size={20}
                font="Onest600"
                maxwidth={LIVE_GUIDE_CHANNEL_WIDTH - (channel().number ? 110 : 72)}
                maxlines={1}
                content={channelTitle()}
                color={palette.text}
              />
            </TvView>
            <TvView x={LIVE_GUIDE_CHANNEL_WIDTH + LIVE_GUIDE_COLUMN_GAP} w={WINDOW_WIDTH} h={LIVE_GUIDE_ROW_HEIGHT} clipping={true}>
              <Show
                when={programs()?.length}
                fallback={
                  <TvView shape="dense"
                    w={WINDOW_WIDTH}
                    h={LIVE_GUIDE_ROW_HEIGHT}
                    color={focusedRow() ? palette.text : palette.surface}
                  >
                    <Label
                      x={14}
                      centerY={30}
                      size={18}
                      content="Programme information unavailable"
                      color={focusedRow() ? "#111113" : palette.muted}
                    />
                  </TvView>
                }
              >
                <Index each={cells()}>
                  {cell => {
                    const onNow = () => props.window.now() >= cell().program.start_millis &&
                      props.window.now() < cell().program.end_millis;
                    return (
                      <TvView shape="dense"
                        x={cell().x}
                        w={cell().width}
                        h={LIVE_GUIDE_ROW_HEIGHT}
                        color={selected(cell().program.id) ? palette.text : onNow() ? palette.surface : "#212124"}
                      >
                        <Label
                          x={12}
                          y={5}
                          size={20}
                          font={selected(cell().program.id) ? "Onest700" : "Onest600"}
                          maxwidth={cell().textWidth}
                          maxlines={1}
                          content={cell().program.title}
                          color={selected(cell().program.id) ? "#111113" : palette.text}
                        />
                        {!batchTimes() && timeLabel(cell)}
                      </TvView>
                    );
                  }}
                </Index>
                {/* Adjacent times share a font atlas and one draw per row. */}
                {batchTimes() && <Index each={cells()}>{timeLabel}</Index>}
              </Show>
            </TvView>
          </TvView>
          </Show>
          );
        }}
      </Index>
      <Show when={props.channels.length}>
        <TvView
          x={nowX() - LAYOUT.inset}
          zIndex={1}
          nativePaintBand="chrome"
          w={2}
          h={LIVE_GUIDE_ROWS * GUIDE_PITCH - LIVE_GUIDE_ROW_GAP}
          color="#FF5A4E"
        />
      </Show>
    </TvView>
  </>;
}
