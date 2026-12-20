/** @jsxImportSource @solidtv/solid */
import { createMemo, createSelector, Index, Show, type Accessor } from "solid-js";
import { TvView } from "../../runtime";
import { Label, outline, palette } from "../visuals";
import { timeOfDay } from "../time";
import { imagePixels, imageSource } from "../image-source";
import { liveTitle } from "./title";
import type { Channel, Program } from "../types";
import { CONTENT_WIDTH, LAYOUT } from "../layout";

interface GuideWindow { row: Accessor<number>; start: Accessor<number>; now: Accessor<number> }
interface GuideSelection { index: Accessor<number>; active: Accessor<boolean>; program: Accessor<string | undefined> }

/** Android TV guide geometry (KMP LiveGuideCells.kt / TvLiveGrid.kt). */
export const LIVE_GUIDE_ROWS = 8;
export const LIVE_GUIDE_TOP = 478;
export const LIVE_GUIDE_CHANNEL_WIDTH = 276;
export const LIVE_GUIDE_COLUMN_GAP = 8;
export const LIVE_GUIDE_ROW_HEIGHT = 60;
export const LIVE_GUIDE_ROW_GAP = 6;
export const LIVE_GUIDE_SPAN_MILLIS = 150 * 60_000;
const GUIDE_PITCH = LIVE_GUIDE_ROW_HEIGHT + LIVE_GUIDE_ROW_GAP;
const WINDOW_WIDTH = CONTENT_WIDTH - LIVE_GUIDE_CHANNEL_WIDTH - LIVE_GUIDE_COLUMN_GAP;
const TIMELINE_X = LAYOUT.inset + LIVE_GUIDE_CHANNEL_WIDTH + LIVE_GUIDE_COLUMN_GAP;
const HEADER_Y = 450;

export function LiveGuideGrid(props: { channels: readonly Channel[]; programs: Record<string, Program[]>; window: GuideWindow; selection: GuideSelection }) {
  const isRowSelected = createSelector(() => (props.selection.active() ? props.selection.index() : -1));
  const isProgramSelected = createSelector(() =>
    props.selection.active() ? `${props.selection.index()}:${props.selection.program() ?? ""}` : "",
  );
  const rowStart = () => Math.max(0, props.window.row());
  const visibleChannels = createMemo(() => {
    const start = rowStart();
    return props.channels.slice(start, start + LIVE_GUIDE_ROWS);
  });
  const rowOffset = () => (rowStart() - props.window.row()) * GUIDE_PITCH;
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
      {/* Fixed slots, keyed by row position rather than channel identity: fast
          D-pad scrolling updates slot contents in place. Moving keyed channel
          nodes on every scroll thrashed the renderer (and left native text
          nodes overlapping on Roku). */}
      <Index each={visibleChannels()}>
        {(channelItem, i) => {
          const channel = () => channelItem()!;
          const rowIndex = () => rowStart() + i;
          const focusedRow = () => isRowSelected(rowIndex());
          const visiblePrograms = createMemo(() => {
            const winStart = props.window.start();
            const winEnd = winStart + LIVE_GUIDE_SPAN_MILLIS;
            return (props.programs[channel().id] ?? [])
              .filter((p) => p.end_millis > winStart && p.start_millis < winEnd)
              .slice(0, 12);
          });
          const logo = () =>
            channel().card.logo ?? channel().card.landscape ?? channel().card.poster ?? "";
          const channelTitle = () => liveTitle(channel().card.title);
          return (
          <TvView y={rowOffset() + i * GUIDE_PITCH}>
            <TvView shape="dense" w={LIVE_GUIDE_CHANNEL_WIDTH} h={LIVE_GUIDE_ROW_HEIGHT} color={focusedRow() ? "#2A2A2E" : palette.surface}>
              <Show when={focusedRow()}>
                <TvView w={LIVE_GUIDE_CHANNEL_WIDTH} h={LIVE_GUIDE_ROW_HEIGHT} src={outline(LIVE_GUIDE_CHANNEL_WIDTH, LIVE_GUIDE_ROW_HEIGHT, 10, 2, palette.text)} />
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
              <Show when={logo()} fallback={
                <TvView shape="dense" x={channel().number ? 48 : 10} y={14} w={44} h={32} color="#26262A">
                  <Label w={44} centerY={16} align="center" size={16} font="Onest700" color={palette.muted}
                    content={(channelTitle() || "TV").slice(0, 1).toUpperCase()} />
                </TvView>
              }>
                {(art) => (
                  <TvView shape="dense"
                    x={channel().number ? 48 : 10}
                    y={14}
                    w={44}
                    h={32}
                    src={imageSource(art(), imagePixels(44), imagePixels(32), "cover")}
                    fit="cover"
                  />
                )}
              </Show>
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
                when={props.programs[channel().id]?.length}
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
                <Index each={visiblePrograms()}>
                  {(programItem) => {
                    const program = () => programItem()!;
                    const selectedCell = () => isProgramSelected(`${rowIndex()}:${program().id}`);
                    const winStart = () => props.window.start();
                    const begin = () => Math.max(winStart(), program().start_millis);
                    const end = () => Math.min(winStart() + LIVE_GUIDE_SPAN_MILLIS, program().end_millis);
                    const width = () => Math.max(12, ((end() - begin()) / LIVE_GUIDE_SPAN_MILLIS) * WINDOW_WIDTH - 4);
                    const onNow = () => props.window.now() >= program().start_millis && props.window.now() < program().end_millis;
                    return (
                    <TvView shape="dense"
                      x={Math.max(0, ((begin() - winStart()) / LIVE_GUIDE_SPAN_MILLIS) * WINDOW_WIDTH)}
                      w={width()}
                      h={LIVE_GUIDE_ROW_HEIGHT}
                      color={selectedCell() ? palette.text : onNow() ? palette.surface : "#212124"}
                    >
                      <Label
                        x={12}
                        y={5}
                        size={20}
                        font={selectedCell() ? "Onest700" : "Onest600"}
                        maxwidth={Math.max(0, width() - 24)}
                        maxlines={1}
                        content={program().title}
                        color={selectedCell() ? "#111113" : palette.text}
                      />
                      <Label
                        x={12}
                        y={32}
                        size={14}
                        font="Onest500"
                        maxwidth={Math.max(0, width() - 24)}
                        maxlines={1}
                        content={timeOfDay(program().start_millis).replace(/\s?(AM|PM)/i, "")}
                        color={selectedCell() ? "#4A4945" : palette.muted}
                      />
                    </TvView>
                    );
                  }}
                </Index>
              </Show>
            </TvView>
          </TvView>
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
