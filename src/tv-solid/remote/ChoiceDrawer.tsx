/** @jsxImportSource @solidtv/solid */
import { createMemo, For, Show } from "solid-js";
import { TvView, measureTvText, textScale } from "../runtime";
import { SlidingDrawer, type DrawerState } from "./SlidingDrawer";
import { icon, Label, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import type { Overlay } from "./app-types";
import {
  CHOICE_PANEL,
  choicePanelLayout,
  choiceTitleMaxLines,
} from "./choice-panel-layout";

export function ChoiceDrawer(props: { dialog: Extract<Overlay, { kind: "choices" | "confirm" }>; selected: number; entered: boolean; closing: boolean; onSettled?: (state: DrawerState) => void }) {
  const descriptionHeight = createMemo(() =>
    props.dialog.description
      ? measureTvText({
          font: "Onest",
          size: CHOICE_PANEL.descriptionSize,
          content: props.dialog.description,
          maxwidth: CHOICE_PANEL.titleWidth,
          maxlines: 2,
        }).h
      : 0,
  );
  const titleMaxLines = createMemo(() =>
    choiceTitleMaxLines({
      descriptionHeight: descriptionHeight(),
      scale: textScale(),
    }),
  );
  const layout = createMemo(() =>
    choicePanelLayout({
      titleHeight: measureTvText({
        font: "Onest700",
        size: CHOICE_PANEL.titleSize,
        content: props.dialog.title,
        maxwidth: CHOICE_PANEL.titleWidth,
        maxlines: titleMaxLines(),
        lineheight: 1.15,
      }).h,
      descriptionHeight: descriptionHeight(),
      scale: textScale(),
    }),
  );
  const windowStart = createMemo(() =>
    Math.max(0, props.selected - Math.max(0, layout().visibleRows - 2)),
  );
  const focused = (index: number) => index + windowStart() === props.selected;
  return <>
    <SlidingDrawer width={820} entered={props.entered} closing={props.closing} onSettled={props.onSettled}>
      <Label
        x={64}
        y={CHOICE_PANEL.titleY}
        size={CHOICE_PANEL.titleSize}
        font="Onest700"
        maxwidth={CHOICE_PANEL.titleWidth}
        maxlines={titleMaxLines()}
        content={props.dialog.title}
      />
      <Label
        x={64}
        y={layout().descriptionY}
        size={CHOICE_PANEL.descriptionSize}
        maxwidth={CHOICE_PANEL.titleWidth}
        maxlines={2}
        color={palette.muted}
        content={
          props.dialog.description ?? ""
        }
      />
      <For
        each={props.dialog.items.slice(
          windowStart(),
          windowStart() + Math.max(1, layout().visibleRows),
        )}
      >
        {(item, i) => (
          <TvView shape="row"
            x={64}
            y={layout().listTop + i() * CHOICE_PANEL.rowPitch}
            w={692}
            h={CHOICE_PANEL.rowHeight}
            color={
              focused(i())
                ? palette.text
                : "#212124"
            }
          >
            <NameLabel
              x={24}
              centerY={item.description ? 30 : 44}
              size={26}
              font="Onest600"
              maxwidth={item.value ? 400 : 644}
              content={item.label}
              color={
                focused(i())
                  ? "#111113"
                  : palette.text
              }
              focused={focused(i())}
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
                  focused(i())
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
                  focused(i()),
                  2.4,
                  focused(i()) ? "#111113" : "#7EE787",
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
                focused(i())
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
