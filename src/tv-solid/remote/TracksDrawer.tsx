/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, palette } from "./visuals";
import type { Item, Overlay } from "./app-types";
import { TRACK_CLOSE, TRACK_COLUMN, TRACK_FOOTER, TRACK_PANEL, visibleTrackRows } from "./player/track-panel-layout";

export function TracksDrawer(props: { dialog: Extract<Overlay, { kind: "tracks" }>; column: number; selected: number }) {
  return (
    <TvView {...TRACK_PANEL} shape="row" color={palette.surface}>
      <Label x={32} y={22} size={34} font="Onest700" content="Audio & subtitles" />
      <ClosePanel {...TRACK_CLOSE} focused={props.column === 4} />
      <TvView x={32} y={86} w={1664} h={1} color="#383638" />
      <For each={props.dialog.columns}>
        {(column, index) => {
          const active = () => index() === props.column;
          const rows = () => visibleTrackRows(column.items, active() ? props.selected : 0);
          const groupAbove = () => {
            const first = rows()[0]?.index ?? 0;
            if (!first || column.items[first]?.heading) return undefined;
            return column.items.slice(0, first).reverse().find(item => item.heading)?.label;
          };
          return <TvView x={TRACK_COLUMN.x + index() * (TRACK_COLUMN.w + TRACK_COLUMN.gap)}>
            <Label y={92} size={21} font="Onest700" color={palette.muted} content={column.title} />
            <Show when={groupAbove()}>
              <Label x={336} y={94} w={202} align="right" size={16} color={palette.muted} content={groupAbove()!} />
            </Show>
            <Show when={index() > 0}>
              <TvView x={-12} y={102} w={1} h={TRACK_COLUMN.listHeight} color="#383638" />
            </Show>
            <For each={rows()}>
              {row => <TrackPanelRow item={row.item} x={0} y={TRACK_COLUMN.y + row.y} w={TRACK_COLUMN.w} h={row.h}
                focused={active() && row.index === props.selected} />}
            </For>
            <Show when={(rows()[0]?.index ?? 0) > 0 || (rows().at(-1)?.index ?? -1) < column.items.length - 1}>
              <TvView x={TRACK_COLUMN.w - 3} y={TRACK_COLUMN.y} h={TRACK_COLUMN.listHeight} w={3} color="#383638" />
              <TvView x={TRACK_COLUMN.w - 3} y={TRACK_COLUMN.y + (rows()[0]?.index ?? 0) * TRACK_COLUMN.listHeight / column.items.length}
                h={Math.max(24, rows().length * TRACK_COLUMN.listHeight / column.items.length)}
                w={3} color="#8A8789" />
            </Show>
          </TvView>;
        }}
      </For>
      <TvView x={32} y={363} w={1664} h={1} color="#383638" />
      <Label x={32} y={371} size={19} font="Onest700" color={palette.muted} content="Synchronization" />
      <For each={props.dialog.footer}>
        {(item, index) => <TrackPanelRow item={item} x={TRACK_FOOTER.x + index() * (TRACK_FOOTER.w + TRACK_FOOTER.gap)}
          y={TRACK_FOOTER.y} w={TRACK_FOOTER.w} h={TRACK_FOOTER.h} focused={props.column === 3 && index() === props.selected} footer />}
      </For>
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
