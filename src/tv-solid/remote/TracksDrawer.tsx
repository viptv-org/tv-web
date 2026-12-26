/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import type { Overlay } from "./app-types";

export function TracksDrawer(props: { columns: Extract<Overlay, { kind: "tracks" }>["columns"]; column: number; selected: number }) {
  const recovery = () => props.columns.some(column => column.items.some(item => item.id === "fix-sound"));
  const visibleRows = () => recovery() ? 6 : 7;
  const rowHeight = () => recovery() ? 72 : 56;
  const firstRow = () => Math.max(0, props.selected - visibleRows() + 1);
  return <>
    <TvView shape="sheetBottom"
      y={540}
      w={1920}
      h={540}
      color={palette.surface}
    >
      <For
        each={
          props.columns
        }
      >
        {(column, c) => (
          <TvView x={96 + c() * 600}>
            <Label
              y={48}
              size={24}
              font="Onest600"
              color={palette.muted}
              content={column.title}
            />
            <For
              each={column.items.slice(
                c() === props.column
                  ? firstRow()
                  : 0,
                (c() === props.column
                  ? firstRow()
                  : 0) + visibleRows(),
              )}
            >
              {(item, i) => {
                const focused = () =>
                  c() === props.column &&
                  i() + firstRow() === props.selected;
                const badgeText = () => (item.value && item.value !== "✓" ? item.value : "");
                return (
                  <TvView shape="row"
                    x={-20}
                    y={88 + i() * (rowHeight() + (recovery() ? 2 : 6))}
                    w={540}
                    h={rowHeight()}
                    color={focused() ? palette.text : "rgba(0,0,0,0)"}
                  >
                    <Show when={item.value === "✓"}>
                      <TvView x={20} y={rowHeight() / 2 - 12} w={24} h={24} src={icon("check", focused())} />
                    </Show>
                    <NameLabel
                      x={item.value === "✓" ? 60 : 24}
                      centerY={rowHeight() / 2}
                      size={24}
                      font={focused() ? "Onest600" : "Onest500"}
                      maxwidth={badgeText() ? 310 : item.value === "✓" ? 456 : 492}
                      content={item.label}
                      color={focused() ? "#111113" : palette.text}
                      focused={focused()}
                    />
                    <Show when={badgeText()}>
                      <Label
                        x={344}
                        centerY={rowHeight() / 2}
                        w={172}
                        align="right"
                        size={21}
                        font="Onest600"
                        maxlines={1}
                        content={badgeText()}
                        color={focused() ? "#4A4945" : palette.muted}
                      />
                    </Show>
                  </TvView>
                );
              }}
            </For>
          </TvView>
        )}
      </For>
    </TvView>
  </>;
}
