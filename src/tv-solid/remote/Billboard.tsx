/** @jsxImportSource @solidtv/solid */
import { createEffect, createSignal, onCleanup, onMount } from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { TvView } from "../runtime";
import { palette } from "./visuals";
import { heroProgressLayer } from "./hero-progress-layer";
import { HERO_SLIDE_MS } from "./heroCycle";
import { animateProp, type RunningAnimation } from "./animate";

/** The bar's full width, and the width it empties to. */
const FULL = 150;
const EMPTY = 6;
const HEIGHT = 5;

/** Let the browser animate the fill once the preview has settled. Use the
 * renderer during the entrance and on hosts without composited animations. */
export function HeroProgress(props: { started: number; running: boolean }) {
  const [node, setNode] = createSignal<ElementNode>();
  // The node exists before it is rendered; the renderer only owns it once the
  // tree is on screen, so the fill starts from the mounted node.
  const [armed, setArmed] = createSignal(false);
  let run: RunningAnimation | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const [settled, setSettled] = createSignal(false);
  let layer: ReturnType<typeof heroProgressLayer>;
  const retire = () => { layer?.dispose(); layer = undefined; };
  onMount(() => {
    setArmed(true);
    if (typeof document === "undefined" || !document.documentElement.dataset.rendererBackend) return;
    // During the 220 ms entrance the fill must travel with its parent.
    const handoff = setTimeout(() => setSettled(true), 250);
    onCleanup(() => clearTimeout(handoff));
  });

  createEffect(() => {
    const ready = armed();
    const started = props.started;
    const running = props.running;
    const element = node();
    if (!ready || !element || !element.rendered) return;
    run?.stop();
    run = undefined;
    clearInterval(timer);
    timer = undefined;
    if (!running) {
      retire();
      element.w = FULL;
      return;
    }
    const elapsed = Math.max(0, Math.min(HERO_SLIDE_MS, performance.now() - started));
    const remaining = HERO_SLIDE_MS - elapsed;
    if (remaining <= 0) {
      retire();
      element.w = EMPTY;
      return;
    }
    const width = Math.max(EMPTY, FULL * (1 - elapsed / HERO_SLIDE_MS));
    if (settled()) {
      const anchor = element.lng as { absX: number; absY: number };
      try {
        layer ??= heroProgressLayer(anchor.absX, anchor.absY, FULL, HEIGHT);
        if (layer) {
          layer.play(width, EMPTY, remaining, palette.accent);
          element.w = 0;
          return;
        }
      } catch {
        // Some embedded hosts expose animate() but reject transform keyframes.
        retire();
      }
    }
    const isCanvas =
      typeof document !== "undefined" &&
      document.documentElement.dataset.rendererBackend === "canvas";
    // Start where the countdown actually is, not where it began.
    element.w = width;
    const animation = isCanvas
      ? undefined
      : animateProp(element, "w", EMPTY, {
          duration: remaining,
          easing: "linear",
        });
    if (animation) {
      run = animation;
      return;
    }
    const tick = () => {
      const left = Math.max(EMPTY, FULL * (1 - (performance.now() - started) / HERO_SLIDE_MS));
      element.w = left;
      if (left <= EMPTY) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    tick();
    timer = setInterval(tick, isCanvas ? 350 : 150);
  });

  onCleanup(() => {
    retire();
    run?.stop();
    clearInterval(timer);
  });

  return (
    <TvView w={FULL} h={HEIGHT} color="rgba(244,242,238,.3)">
      <TvView nodeRef={setNode} w={FULL} h={HEIGHT} color={palette.accent} />
    </TvView>
  );
}
