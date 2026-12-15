/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { SlidingDrawer, type DrawerState } from "./SlidingDrawer";
import { icon, Label, palette } from "./visuals";
import type { Overlay } from "./app-types";

export function ChoiceDrawer(props: { dialog: Extract<Overlay, { kind: "choices" | "confirm" }>; selected: number; entered: boolean; closing: boolean; onSettled?: (state: DrawerState) => void }) {
  return <>
    <SlidingDrawer width={820} entered={props.entered} closing={props.closing} onSettled={props.onSettled}>
      <Label
        x={64}
        y={72}
        size={44}
        font="Onest700"
        maxwidth={692}
        maxlines={2}
        content={props.dialog.title}
      />
      <Label
        x={64}
        y={150}
        size={22}
        maxwidth={692}
        maxlines={2}
        color={palette.muted}
        content={
          props.dialog.description ?? ""
        }
      />
      <For
        each={props.dialog.items.slice(
          Math.max(0, props.selected - 5),
          Math.max(0, props.selected - 5) + 7,
        )}
      >
        {(item, i) => (
          <TvView shape="row"
            x={64}
            y={230 + i() * 104}
            w={692}
            h={88}
            color={
              i() + Math.max(0, props.selected - 5) === props.selected
                ? palette.text
                : "#212124"
            }
          >
            <Label
              x={24}
              centerY={item.description ? 30 : 44}
              size={26}
              font="Onest600"
              maxwidth={item.value ? 400 : 644}
              maxlines={1}
              content={item.label}
              color={
                i() + Math.max(0, props.selected - 5) === props.selected
                  ? "#111113"
                  : palette.text
              }
            />
            <Show when={item.description}>
              <Label
                x={24}
                centerY={62}
                size={20}
                font="Onest500"
                maxwidth={item.value ? 400 : 644}
                maxlines={1}
                content={item.description!}
                color={
                  i() + Math.max(0, props.selected - 5) === props.selected
                    ? "#5A5854"
                    : palette.muted
                }
              />
            </Show>
            <Show when={item.value?.startsWith("✓")}>
              <TvView
                x={item.value === "✓" ? 644 : 552}
                centerY={44}
                w={24}
                h={24}
                src={icon(
                  "check",
                  i() + Math.max(0, props.selected - 5) === props.selected,
                  2.4,
                  i() + Math.max(0, props.selected - 5) === props.selected ? "#111113" : "#7EE787",
                )}
              />
            </Show>
            <Label
              x={448}
              centerY={44}
              size={22}
              font={item.value?.startsWith("✓") ? "Onest700" : "Onest500"}
              maxwidth={220}
              maxlines={1}
              align="right"
              content={item.value ? item.value.replace(/^✓\s*/, "") : ""}
              color={
                i() + Math.max(0, props.selected - 5) === props.selected
                  ? item.value === "Off"
                    ? "#5A5854"
                    : "#111113"
                  : item.value?.startsWith("✓")
                    ? "#7EE787"
                    : item.value === "Off"
                      ? palette.muted
                      : palette.text
              }
            />
          </TvView>
        )}
      </For>
    </SlidingDrawer>
  </>;
}
