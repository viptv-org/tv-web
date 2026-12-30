/** @jsxImportSource @solidtv/solid */
import { Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { TvView, measureTvText } from "../runtime";
import { Label } from "./visuals";
import { motionEnabled } from "./animate";
import { labelContent, labelLineheight } from "./label-text";
import { nameIsCut, nameScrollDistance, startNameScroll } from "./name-scroll";

const stationary = { width: 0, height: 0 };

/** A single-line name: ellipsized until its element is focused, then the
 * text scrolls in full inside the same box and stops on blur. */
export function NameLabel(props: {
  content: string;
  x: number;
  y?: number;
  centerY?: number;
  size: number;
  font: string;
  color: string;
  maxwidth: number;
  align?: "left" | "center" | "right";
  focused?: boolean;
  letterspacing?: number;
  lineheight?: number;
}) {
  const metrics = createMemo(() => {
    if (!props.focused || !motionEnabled()) return stationary;
    const content = String(labelContent(props.content) ?? "");
    const lineheight = labelLineheight(props.font, props.size, props.lineheight);
    const measured = measureTvText({
      content,
      font: props.font,
      size: props.size,
      ...(props.letterspacing !== undefined ? { letterspacing: props.letterspacing } : {}),
      ...(lineheight !== undefined ? { lineheight } : {}),
    });
    return { width: measured.w, height: measured.h };
  });
  const scrolling = createMemo(() => metrics() !== stationary && nameIsCut(metrics().width, props.maxwidth));
  const top = () =>
    props.centerY !== undefined
      ? props.centerY - metrics().height / 2
      : (props.y ?? 0);
  const [node, setNode] = createSignal<ElementNode>();
  createEffect(() => {
    const element = node();
    if (!element || !scrolling()) return;
    onCleanup(
      startNameScroll(
        element,
        nameScrollDistance(metrics().width, props.maxwidth),
      ),
    );
  });
  return (
    <Show
      when={scrolling()}
      fallback={
        <Label
          x={props.x}
          y={props.y}
          centerY={props.centerY}
          size={props.size}
          font={props.font}
          color={props.color}
          letterspacing={props.letterspacing}
          lineheight={props.lineheight}
          maxwidth={props.maxwidth}
          align={props.align}
          maxlines={1}
          content={props.content}
        />
      }
    >
      <TvView
        x={props.x}
        y={top()}
        w={props.maxwidth}
        h={metrics().height}
        clipping
      >
        <TvView
          nodeRef={setNode}
          x={0}
          y={0}
          w={Math.ceil(metrics().width) + 2}
          h={metrics().height}
        >
          <Label
            x={0}
            y={0}
            size={props.size}
            font={props.font}
            color={props.color}
            letterspacing={props.letterspacing}
            lineheight={props.lineheight}
            maxwidth={Math.ceil(metrics().width) + 2}
            maxlines={1}
            content={props.content}
          />
        </TvView>
      </TvView>
    </Show>
  );
}
