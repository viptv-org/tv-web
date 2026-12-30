import { batch, createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";
import { HERO_SLIDE_MS, advanceHeroRotation, clampHeroRotation, restartHeroRotation, startHeroRotation } from "./heroCycle";
import { reducedMotion } from "./motion";

export function createHeroCycle(options: {count: Accessor<number>; enabled: Accessor<boolean>}) {
  const [rotation, setRotation] = createSignal(startHeroRotation(options.count()), {
    equals: (a, b) => a.slide === b.slide && a.shown === b.shown,
  });
  const [started, setStarted] = createSignal(performance.now());
  const [visible, setVisible] = createSignal(document.visibilityState === "visible");
  const [ready, setReady] = createSignal(true);
  const [movement, setMovement] = createSignal(0);
  const [motionEpoch, setMotionEpoch] = createSignal(0);
  const media = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : undefined;
  const changed = () => setMotionEpoch(value => value + 1);
  media?.addEventListener?.("change", changed);
  onCleanup(() => media?.removeEventListener?.("change", changed));
  const animated = createMemo(() => { motionEpoch(); return !reducedMotion(); });
  const eligible = createMemo(() => options.enabled() && visible() && options.count() > 1);
  const active = createMemo(() => eligible() && ready());
  const reset = () => { setStarted(performance.now()); };
  const restart = () => batch(() => { setRotation(restartHeroRotation); reset(); });
  const slide = createMemo(() => rotation().slide);
  createEffect(() => {
    if (!active()) return;
    reset();
    let stopped = false;
    function advance() {
      if (stopped || !active()) return;
      // A key can extend the deadline without rescheduling this callback.
      const remaining = HERO_SLIDE_MS - (performance.now() - started());
      if (remaining > 0) {
        timer = setTimeout(advance, remaining);
        return;
      }
      const next = advanceHeroRotation(rotation(), options.count());
      if (!next) return;
      timer = setTimeout(advance, HERO_SLIDE_MS);
      batch(() => { setRotation(next); setMovement(value => (value + 1) % 1000000); reset(); });
    }
    let timer = setTimeout(advance, HERO_SLIDE_MS);
    onCleanup(() => { stopped = true; clearTimeout(timer); });
  });
  return {
    slide, active, eligible, visible, animated, started, movement, setVisible, setReady, reset, restart,
    interrupt: (displayed?: number) => batch(() => {
      if (displayed !== undefined && displayed >= 0) setRotation(current => ({...restartHeroRotation(current), slide: Math.min(displayed, Math.max(0, options.count() - 1))}));
      reset();
    }),
    clear: () => setRotation(startHeroRotation(0)),
    clamp: (count: number) => setRotation(current => clampHeroRotation(current, count)),
  };
}
