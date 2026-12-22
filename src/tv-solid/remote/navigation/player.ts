import type { Accessor, Setter } from "solid-js";
import { createHeldSeek } from "../input/held-seek";
import { CONTENT_WIDTH, LAYOUT } from "../layout";

interface PlayerSelection {
  index: Accessor<number>;
  set: Setter<number>;
  timeline: Accessor<boolean>;
  setTimeline: Setter<boolean>;
}
interface PlayerTimeline {
  seeking: Accessor<boolean>;
  allowed: Accessor<boolean>;
  duration: Accessor<number | null | undefined>;
  position: Accessor<number>;
  preview: Accessor<number | undefined>;
  setPreview: Setter<number | undefined>;
}
interface ButtonBound {
  x: number;
  width: number;
}

/** Pick the control button horizontally aligned with the current timeline thumb. */
export function spatialControlIndex(
  thumbX: number,
  bounds: readonly ButtonBound[],
): number {
  if (!bounds.length) return 0;
  for (let index = 0; index < bounds.length; index += 1) {
    const rect = bounds[index];
    if (thumbX >= rect.x && thumbX <= rect.x + rect.width) return index;
  }
  let best = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < bounds.length; index += 1) {
    const rect = bounds[index];
    const center = rect.x + rect.width / 2;
    const distance = Math.abs(thumbX - center);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

export function createPlayerNavigation(options: {
  selection: PlayerSelection;
  timeline: PlayerTimeline;
  controls: {
    count: Accessor<number>;
    bounds?: Accessor<readonly ButtonBound[]>;
    ids?: Accessor<readonly string[]>;
    show: () => void;
    activity: () => void;
  };
  scope: Accessor<unknown | undefined>;
}) {
  const { selection, timeline, controls } = options;
  let lastTool = 0;
  let returnTool: { index: number; id?: string; x?: number } | undefined;
  const held = createHeldSeek({
    scope: () => selection.timeline() && timeline.allowed() && !timeline.seeking() ? options.scope() : undefined,
    step: seconds => {
      controls.show(); controls.activity();
      const duration = Number(timeline.duration());
      const target = (timeline.preview() ?? timeline.position()) + seconds;
      timeline.setPreview(Math.max(0, Number.isFinite(duration) && duration > 0 ? Math.min(duration, target) : target));
    },
  });
  function rememberControl(): void {
    const count = controls.count();
    if (count <= 0) { returnTool = { index: 0 }; return; }
    const index = Math.max(0, Math.min(count - 1, selection.index()));
    const id = controls.ids?.()[index];
    const rect = controls.bounds?.()[index];
    returnTool = { index, id, x: rect ? rect.x + rect.width / 2 : undefined };
  }
  function targetControlIndex(): number {
    const count = controls.count();
    if (count <= 0) return 0;
    if (returnTool) {
      const ids = controls.ids?.();
      if (returnTool.id !== undefined && ids) {
        const same = ids.indexOf(returnTool.id);
        if (same >= 0) return Math.min(same, count - 1);
      }
      const bounds = controls.bounds?.();
      if (returnTool.x !== undefined && bounds?.length)
        return Math.min(spatialControlIndex(returnTool.x, bounds), count - 1);
      return Math.min(returnTool.index, count - 1);
    }
    const bounds = controls.bounds?.();
    const duration = Number(timeline.duration());
    if (bounds?.length && Number.isFinite(duration) && duration > 0) {
      const current = timeline.preview() ?? timeline.position();
      const fraction = Math.max(0, Math.min(1, current / duration));
      const thumbX = LAYOUT.inset + CONTENT_WIDTH * fraction;
      return Math.min(spatialControlIndex(thumbX, bounds), count - 1);
    }
    return Math.min(lastTool, count - 1);
  }
  function move(dx: number, dy: number) {
    held.cancel();
    if (timeline.seeking()) return;
    controls.show(); controls.activity();
    if (dx && !selection.timeline()) {
      selection.set(index => Math.max(0, Math.min(controls.count() - 1, index + dx)));
      lastTool = selection.index();
    } else if (dx && timeline.allowed()) {
      return held.press(dx);
    }
    if (dy < 0 && selection.timeline()) {
      const next = targetControlIndex();
      returnTool = undefined;
      timeline.setPreview(undefined); selection.setTimeline(false);
      selection.set(next);
      lastTool = next;
    }
    if (dy > 0 && !selection.timeline() && timeline.allowed()) {
      rememberControl();
      lastTool = selection.index();
      selection.setTimeline(true); selection.set(0);
    }
  }
  return { move, cancel: held.cancel, reset: () => { held.cancel(); lastTool = 0; returnTool = undefined; } };
}
