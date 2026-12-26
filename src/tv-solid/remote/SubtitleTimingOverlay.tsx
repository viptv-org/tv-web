/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../runtime";
import { Label, palette } from "./visuals";
import { ClosePanel } from "./TracksDrawer";
import type { Overlay } from "./app-types";
import { TIMING_ACTIONS, TIMING_PANEL, timingActionEnabled } from "./player/timing-overlay";
import { formatSubtitleOffset } from "./player/subtitle-timing";

export function SubtitleTimingOverlay(props: { dialog: Extract<Overlay, { kind: "subtitle-timing" }>; selected: number }) {
  const state = () => props.dialog.state;
  const applied = () => {
    const current = state();
    if (!current || current.effectiveDelaySeconds === null || current.status === "manual" ||
        (current.status === "applied" && current.label.startsWith("Synced "))) return "";
    return `Applied: ${formatSubtitleOffset(current.effectiveDelaySeconds)}`;
  };
  const detail = () => [applied(), state()?.reason].filter(Boolean).join("  ·  ");
  return <TvView {...TIMING_PANEL} shape="sheetBottom" color={palette.surface}>
    <Label x={32} y={24} size={34} font="Onest700" content="Subtitle sync" />
    <ClosePanel {...TIMING_ACTIONS[5]} focused={props.selected === 5} />
    <Label x={32} y={75} maxwidth={576} maxlines={1} size={25} font="Onest600"
      content={state()?.label ?? "Subtitle timing unavailable for this track"} color={state()?.status === "failed" ? "#FFB2A8" : palette.text} />
    <Show when={detail()}>
      <Label x={32} y={108} maxwidth={state()?.status === "failed" ? 404 : 576} maxlines={1} size={18}
        color={palette.muted} content={detail()} />
    </Show>
    <Label x={32} y={134} maxwidth={576} maxlines={1} size={18} color={palette.muted}
      content="100 ms per press · Hold to adjust faster" />
    <For each={TIMING_ACTIONS}>
      {(action, index) => {
        const enabled = () => timingActionEnabled(state(), index());
        const focused = () => props.selected === index();
        return <Show when={action.id !== "close" && (action.id !== "retry" || enabled())}>
          <TvView x={action.x} y={action.y} w={action.w} h={action.h} shape="row" color={focused() ? palette.text : enabled() ? "#2D2A2D" : "#201E21"}>
            <Label x={0} centerY={action.h / 2} w={action.w} align="center" size={action.id === "retry" ? 20 : 24}
              font="Onest600" color={focused() ? "#111113" : enabled() ? palette.text : "#8B878B"} content={action.label} />
          </TvView>
        </Show>;
      }}
    </For>
    <Show when={state()?.experimental}>
      <Label x={32} y={315} size={18} color={palette.muted} content="Auto-sync is experimental." />
    </Show>
  </TvView>;
}
