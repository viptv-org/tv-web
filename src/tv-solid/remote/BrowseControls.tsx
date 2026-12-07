/** @jsxImportSource @solidtv/solid */
import { createMemo, For } from "solid-js";
import { TvView } from "../runtime";
import { LAYOUT } from "./layout";
import { Label, palette } from "./visuals";
import type { DiscoverToolbarItem } from "./discovery-types";

const widthFor = (id: DiscoverToolbarItem["id"]) =>
  id === "catalog" ? 360 : 260;

export function BrowseControls(props: {
  items: readonly DiscoverToolbarItem[];
  focused: boolean;
  index: number;
}) {
  const layout = createMemo(() => {
    let x = LAYOUT.inset;
    return props.items.map((item) => {
      const w = widthFor(item.id);
      const box = { x, w };
      x += w + LAYOUT.controlGap;
      return box;
    });
  });

  return (
    <>
      <For each={props.items}>
        {(control, index) => (
          <TvView
            shape="pill"
            x={layout()[index()].x}
            y={140}
            w={layout()[index()].w}
            h={64}
            color={
              props.focused && props.index === index()
                ? palette.text
                : "rgba(255,255,255,.12)"
            }
          >
            <Label
              x={22}
              centerY={32}
              size={23}
              maxwidth={layout()[index()].w - 44}
              maxlines={1}
              content={control.label}
              color={
                props.focused && props.index === index()
                  ? "#111113"
                  : palette.text
              }
            />
          </TvView>
        )}
      </For>
    </>
  );
}
