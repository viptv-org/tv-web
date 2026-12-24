/** @jsxImportSource @solidtv/solid */
import { createMemo, For, type Accessor } from "solid-js";
import { TvView } from "../runtime";
import { Loading } from "./Skeleton";
import type { SkeletonBlock } from "./skeleton-shapes";
import { LAYOUT } from "./layout";
import { Label, palette } from "./visuals";
import type { DiscoverToolbarItem } from "./discovery-types";

const widthFor = (id: DiscoverToolbarItem["id"]) =>
  id === "catalog" ? 360 : 260;

const pillsAfterType: SkeletonBlock[] = (["catalog", "genre"] as const).map((id, index) => ({
  x: LAYOUT.inset + widthFor("type") + LAYOUT.controlGap + index * (widthFor("catalog") + LAYOUT.controlGap),
  y: 128, w: widthFor(id), h: 60, shape: "pill",
}));

export function BrowseControls(props: {
  items: readonly DiscoverToolbarItem[];
  focused: boolean;
  index: number;
  waiting: boolean;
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

  const pill = (control: DiscoverToolbarItem, index: Accessor<number>) => (
    <TvView
      shape="pill"
      x={layout()[index()].x}
      y={128}
      w={layout()[index()].w}
      h={60}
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
  );

  return (
    <>
      <For each={props.items.slice(0, 1)}>{pill}</For>
      <Loading when={props.waiting && props.items.length < 2} blocks={pillsAfterType}>
        <For each={props.items.slice(1)}>{(control, index) => pill(control, () => index() + 1)}</For>
      </Loading>
    </>
  );
}
