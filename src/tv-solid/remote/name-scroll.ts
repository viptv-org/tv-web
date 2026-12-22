import type { ElementNode } from "@solidtv/solid";
import {
  animateProp,
  motionEnabled,
  type AnimationSettings,
  type RunningAnimation,
} from "./animate";

/** Compose's basicMarquee in the KMP app: 1.2 s between passes and 30 dp per
 * second. A TV frame is 960 dp wide drawn at 1920 px, so 30 dp is 60 px here. */
export const NAME_SCROLL = { delay: 1200, speed: 60 } as const;

export function nameIsCut(naturalWidth: number, boxWidth: number): boolean {
  return naturalWidth > boxWidth + 0.5;
}

export function nameScrollDistance(naturalWidth: number, boxWidth: number): number {
  return Math.max(0, Math.ceil(naturalWidth - boxWidth));
}

export function nameScrollDuration(distance: number): number {
  return Math.max(1, Math.round((distance / NAME_SCROLL.speed) * 1000));
}

export interface NameScrollClock {
  after(ms: number, run: () => void): () => void;
}

export const nameScrollClock: NameScrollClock = {
  after(ms, run) {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  },
};

let running: (() => void) | undefined;

/** At most one name scrolls at a time. */
export function stopNameScroll(): void {
  running?.();
}

export function startNameScroll(
  node: ElementNode | undefined,
  distance: number,
  clock: NameScrollClock = nameScrollClock,
): () => void {
  if (!node || distance <= 0) return () => {};
  const target = node;
  const settings: AnimationSettings = {
    duration: nameScrollDuration(distance),
    easing: "linear",
  };
  let stopped = false;
  let cancelTimer: (() => void) | undefined;
  let animation: RunningAnimation | undefined;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelTimer?.();
    cancelTimer = undefined;
    animation?.stop();
    animation = undefined;
    target.x = 0;
    if (running === stop) running = undefined;
  };
  if (running && running !== stop) running();
  running = stop;
  const hold = (ms: number, next: () => void) => {
    cancelTimer = clock.after(ms, () => {
      cancelTimer = undefined;
      if (!stopped) next();
    });
  };
  function leg() {
    if (stopped) return;
    if (!motionEnabled()) {
      stop();
      return;
    }
    animation = animateProp(target, "x", -distance, settings);
    if (!animation) {
      stop();
      return;
    }
    void animation.done.then(() => {
      animation = undefined;
      if (stopped) return;
      hold(NAME_SCROLL.delay, pass);
    });
  }
  function pass() {
    target.x = 0;
    hold(NAME_SCROLL.delay, leg);
  }
  pass();
  return stop;
}
