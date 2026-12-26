import type { Item, Overlay } from "../app-types";
import type { SubtitleSyncUiState, SubtitleTimingAction } from "./subtitle-timing";

export const TIMING_PANEL = { x: 1184, y: 682, w: 640, h: 344 };
export const TIMING_ACTIONS = [
  { id: "earlier", label: "Earlier", x: 32, y: 166, w: 280, h: 64 },
  { id: "later", label: "Later", x: 328, y: 166, w: 280, h: 64 },
  { id: "auto", label: "Auto", x: 32, y: 246, w: 181, h: 64 },
  { id: "reset", label: "Reset", x: 229, y: 246, w: 182, h: 64 },
  { id: "undo", label: "Undo", x: 427, y: 246, w: 181, h: 64 },
  { id: "close", label: "Close subtitle sync", x: 552, y: 18, w: 56, h: 56 },
  { id: "retry", label: "Try again", x: 452, y: 101, w: 156, h: 48 },
] as const;

export function timingActionEnabled(state: SubtitleSyncUiState | undefined, index: number) {
  return index === 5 || Boolean(state && (index === 2 ? state.autoAvailable :
    index === 4 ? state.canUndo : index === 6 ? state.status === "failed" : TIMING_ACTIONS[index]));
}

export function timingSelection(index: number, dx: number, dy: number, state: SubtitleSyncUiState | undefined) {
  if (dy < 0) return index < 2 ? 5 : index === 5 ? 5 : index <= 3 ? 0 : 1;
  if (dy > 0) return index === 5 ? 0 : index === 0 ? (timingActionEnabled(state, 2) ? 2 : 3) : index === 1 ? (state?.canUndo ? 4 : 3) : index;
  if (dx && index >= 2 && index <= 4) {
    const next = index + dx;
    if (next >= 2 && next <= 4 && timingActionEnabled(state, next)) return next;
  }
  if (dx > 0 && index === 5 && timingActionEnabled(state, 6)) return 6;
  if (dx < 0 && index === 6) return 5;
  return index;
}

export function createTimingOverlay(options: {
  state: () => SubtitleSyncUiState | undefined;
  run: (action: SubtitleTimingAction, step?: number) => void;
  close: () => void;
}): Extract<Overlay, { kind: "subtitle-timing" }> {
  let repeat: ReturnType<typeof setTimeout> | undefined;
  let held: { start: number; action: "earlier" | "later" } | undefined;
  function cancel() {
    clearTimeout(repeat);
    if (!held) return;
    held = undefined;
    options.run("end");
  }
  function press(index: number, direction?: number) {
    if (!timingActionEnabled(options.state(), index)) return;
    if (index === 5) { cancel(); options.close(); return; }
    const id = direction ? (direction < 0 ? "earlier" : "later") : TIMING_ACTIONS[index].id;
    if (id === "close") return;
    cancel();
    if (id !== "earlier" && id !== "later") { options.run(id); return; }
    const gesture = held = { action: id, start: performance.now() };
    options.run("begin");
    options.run(id, 0.1);
    const tick = () => {
      if (held !== gesture) return;
      if (!options.state()) { cancel(); return; }
      const elapsed = performance.now() - gesture.start;
      options.run(gesture.action, elapsed >= 1500 ? 0.5 : 0.1);
      repeat = setTimeout(tick, 100);
    };
    repeat = setTimeout(tick, 400);
    return () => { if (held === gesture) cancel(); };
  }
  return {
    kind: "subtitle-timing", title: "Subtitle sync", get state() { return options.state(); },
    press, cancel, close: () => { cancel(); options.close(); },
  };
}

export function itemCanFocus(item: Item | undefined) { return Boolean(item && !item.passive && !item.heading); }
