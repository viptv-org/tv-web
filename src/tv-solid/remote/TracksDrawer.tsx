/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, For, onCleanup, Show, type Accessor } from "solid-js";
import { KeyedFor, TvView } from "../runtime";
import { icon, Label, palette } from "./visuals";
import type { Item, Overlay } from "./app-types";
import { TRACK_CLOSE, TRACK_COLUMN, TRACK_FOOTER, TRACK_PANEL, visibleTrackRows } from "./player/track-panel-layout";
import { isRokuRuntime } from "./roku-runtime";

const STAGE_CHROME = 1;
const STAGE_FIRST_COLUMN = 2;
const STAGE_FOOTER = 5;
const COLUMN_SLOTS = [0, 1, 2] as const;
const revealQueue: Array<() => void> = [];
let revealTimer: ReturnType<typeof setTimeout> | undefined;
function enqueueReveal(step: () => void) {
  revealQueue.push(step);
  if (revealTimer !== undefined) return;
  revealTimer = setTimeout(function pump() {
    revealTimer = undefined;
    const next = revealQueue.shift();
    if (!next) return;
    next();
    if (revealQueue.length) revealTimer = setTimeout(pump, 0);
  }, 0);
}
function useRevealBudget(total: Accessor<number>) {
  const [budget, setBudget] = createSignal(isRokuRuntime ? 0 : Number.MAX_SAFE_INTEGER);
  if (isRokuRuntime) {
    let disposed = false;
    createEffect(() => {
      const count = total();
      const shown = budget();
      if (shown >= count) return;
      enqueueReveal(() => {
        if (!disposed) setBudget(value => Math.min(total(), value + 1));
      });
    });
    onCleanup(() => { disposed = true; });
  }
  return budget;
}

function revealRows<T>(list: T[], budget: number, include: (item: T, index: number) => boolean): T[] {
  if (!isRokuRuntime || budget >= list.length) return list;
  return list.filter((item, index) => index < budget || include(item, index));
}

type TrackColumnData = Extract<Overlay, { kind: "tracks" }>["columns"][number];

function TrackColumnView(props: {
  column: () => TrackColumnData;
  index: () => number;
  active: () => boolean;
  selected: () => number;
}) {
  const rows = createMemo(() => visibleTrackRows(props.column().items, props.active() ? props.selected() : 0));
  const rowBudget = useRevealBudget(() => rows().length);
  const shownRows = createMemo(() => revealRows(rows(), rowBudget(),
    row => props.active() && row.index === props.selected()));
  const groupAbove = () => {
    const first = rows()[0]?.index ?? 0;
    if (!first || props.column().items[first]?.heading) return undefined;
    return props.column().items.slice(0, first).reverse().find(item => item.heading)?.label;
  };
  return <TvView x={TRACK_COLUMN.x + props.index() * (TRACK_COLUMN.w + TRACK_COLUMN.gap)}>
    <Label y={80} size={21} font="Onest700" color={palette.muted} content={props.column().title} />
    <Show when={groupAbove()}>
      <Label x={336} y={83} w={202} align="right" size={16} color={palette.muted} content={groupAbove()!} />
    </Show>
    <Show when={props.index() > 0}>
      <TvView x={-12} y={105} w={1} h={TRACK_COLUMN.listHeight} color="#383638" />
    </Show>
    <KeyedFor each={shownRows()} keyOf={row => row.item.id}>
      {row => <TrackPanelRow item={row().item} x={0} y={TRACK_COLUMN.y + row().y} w={TRACK_COLUMN.w} h={row().h}
        focused={props.active() && row().index === props.selected()} />}
    </KeyedFor>
    <Show when={(rows()[0]?.index ?? 0) > 0 || (rows().at(-1)?.index ?? -1) < props.column().items.length - 1}>
      <TvView x={TRACK_COLUMN.w - 3} y={TRACK_COLUMN.y} h={TRACK_COLUMN.listHeight} w={3} color="#383638" />
      <TvView x={TRACK_COLUMN.w - 3} y={TRACK_COLUMN.y + (rows()[0]?.index ?? 0) * TRACK_COLUMN.listHeight / props.column().items.length}
        h={Math.max(24, rows().length * TRACK_COLUMN.listHeight / props.column().items.length)}
        w={3} color="#8A8789" />
    </Show>
  </TvView>;
}

function TracksFooter(props: { footer: () => Item[]; selected: () => number; column: () => number }) {
  const rows = createMemo(() => props.footer().map((item, index) => ({ item, index })));
  const rowBudget = useRevealBudget(() => rows().length);
  const shownRows = createMemo(() => revealRows(rows(), rowBudget(),
    row => props.column() === 3 && row.index === props.selected()));
  return <KeyedFor each={shownRows()} keyOf={row => row.item.id}>
    {(row) => <TrackPanelRow item={row().item} x={TRACK_FOOTER.x + row().index * (TRACK_FOOTER.w + TRACK_FOOTER.gap)}
      y={TRACK_FOOTER.y} w={TRACK_FOOTER.w} h={TRACK_FOOTER.h} focused={props.column() === 3 && row().index === props.selected()} footer />}
  </KeyedFor>;
}

export function TracksDrawer(props: { dialog: Extract<Overlay, { kind: "tracks" }>; column: number; selected: number }) {
  const [stage, setStage] = createSignal(isRokuRuntime ? 0 : STAGE_FOOTER);
  if (isRokuRuntime) {
    let disposed = false;
    createEffect(() => {
      const current = stage();
      if (current >= STAGE_FOOTER) return;
      enqueueReveal(() => { if (!disposed) setStage(current + 1); });
    });
    onCleanup(() => { disposed = true; });
  }
  const columns = createMemo((): TrackColumnData[] => stage() >= STAGE_FIRST_COLUMN ? props.dialog.columns : []);
  const footer = createMemo((): Item[] => stage() >= STAGE_FOOTER ? props.dialog.footer : []);
  return (
    <TvView {...TRACK_PANEL} shape="row" color={palette.surface}>
      <Show when={stage() >= STAGE_CHROME}>
        <Label x={32} y={22} size={34} font="Onest700" content="Audio & subtitles" />
        <ClosePanel {...TRACK_CLOSE} focused={props.column === 4} />
        <TvView x={32} y={75} w={1664} h={1} color="#383638" />
      </Show>
      <For each={COLUMN_SLOTS}>
        {(slot) => (
          <Show when={stage() >= STAGE_FIRST_COLUMN + slot && columns()[slot]}>
            <TrackColumnView column={() => columns()[slot]} index={() => slot}
              active={() => props.column === slot} selected={() => props.selected} />
          </Show>
        )}
      </For>
      <Show when={stage() >= STAGE_FOOTER}>
        <TvView x={32} y={349} w={1664} h={1} color="#383638" />
        <Label x={32} y={354} size={19} font="Onest700" color={palette.muted} content="Synchronization" />
        <TracksFooter footer={() => footer()} selected={() => props.selected} column={() => props.column} />
      </Show>
    </TvView>
  );
}

export function ClosePanel(props: { x: number; y: number; w: number; h: number; focused: boolean }) {
  return <TvView x={props.x} y={props.y} w={props.w} h={props.h} shape="row" color={props.focused ? palette.text : "#29272A"}>
    <Label x={0} centerY={props.h / 2} w={props.w} align="center" size={32} color={props.focused ? "#111113" : palette.text} content="×" />
  </TvView>;
}

function TrackPanelRow(props: { item: Item; x: number; y: number; w: number; h: number; focused: boolean; footer?: boolean }) {
  const detail = () => props.item.error ?? props.item.description;
  const secondary = () => props.focused ? "#444146" : props.item.error ? "#FFB2A8" : palette.muted;
  const ink = () => props.focused ? "#111113" : props.item.disabled || props.item.passive || props.item.heading ? palette.muted : palette.text;
  const trailing = () => props.item.value && props.item.value !== "✓";
  const left = () => props.footer || props.item.heading || props.item.passive ? 14 : props.item.indent ? 74 : 62;
  const width = () => props.w - left() - (trailing() ? 146 : props.item.chevron || props.item.pending ? 52 : 18);
  return (
    <TvView x={props.x} y={props.y} w={props.w} h={props.h - 4} shape="row"
      color={props.focused ? palette.text : props.footer ? "#242226" : props.item.value === "✓" ? "#29272A" : "rgba(0,0,0,0)"}>
      <Show when={props.item.value === "✓"}>
        <TvView x={19} y={props.h / 2 - 14} w={24} h={24} src={icon("check", props.focused)} />
      </Show>
      <Label x={left()} centerY={detail() ? props.h / 2 - 13 : props.h / 2 - 2} size={props.item.heading ? 19 : 23}
        maxwidth={width()} maxlines={1} font={props.item.heading || props.focused ? "Onest700" : "Onest500"}
        color={ink()} content={props.item.label} />
      <Show when={detail()}>
        <Label x={left()} centerY={props.h / 2 + 13} size={18} maxlines={1} maxwidth={props.w - left() - 18}
          color={secondary()} content={detail()!} />
      </Show>
      <Show when={trailing()}>
        <Label x={props.w - 150} centerY={props.h / 2 - 2} w={114} size={19} maxlines={1} align="right"
          color={secondary()} content={props.item.value!} />
      </Show>
      <Show when={props.item.pending || props.item.chevron}>
        <Label x={props.w - 31} centerY={props.h / 2 - 1} size={25} color={secondary()} content={props.item.pending ? "…" : "›"} />
      </Show>
    </TvView>
  );
}
