/** @jsxImportSource @solidtv/solid */
import { createMemo, createRenderEffect, createSignal, Index, on, onCleanup, onMount, Show, untrack, type JSX } from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { tokens } from "../../theme/viptv-tokens.generated";
import { TvView } from "../runtime";
import { animateProp, motionEnabled, type AnimationSettings, type RunningAnimation } from "./animate";
import type { SkeletonBlock } from "./skeleton-shapes";

const REVEAL: AnimationSettings = { duration: 200, easing: "cubic-bezier(0,0,0.58,1)" };
const SWEEP: AnimationSettings = { duration: parseFloat(tokens["motion.shimmer"]), loop: true, easing: "linear" };
const BAND = 1200;
const SHIMMER_MIN_HEIGHT = 60;
const FILLS = { ground: tokens["color.skeleton.ground"], card: tokens["color.skeleton.card"], surface: tokens["color.surface.1"] };
const CLEAR = "rgba(255,255,255,0)";

/** The native host holds a still skeleton and swaps it at once: its frame budget has no room for either run. */
const still = () => typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined" || !motionEnabled();

function Shimmer(props: { left: number; w: number; h: number }) {
  let band: ElementNode | undefined;
  let sweep: RunningAnimation | undefined;
  onMount(() => { if (band?.rendered) sweep = animateProp(band, "x", 1920 - props.left, SWEEP); });
  onCleanup(() => sweep?.stop());
  return <TvView w={props.w} h={props.h} clipping>
    <TvView nodeRef={(node: ElementNode) => { band = node; }} x={-BAND - props.left} w={BAND} h={props.h}>
      <TvView w={BAND / 2} h={props.h} colorLeft={CLEAR} colorRight={tokens["color.skeleton.shimmer"]} />
      <TvView x={BAND / 2} w={BAND / 2} h={props.h} colorLeft={tokens["color.skeleton.shimmer"]} colorRight={CLEAR} />
    </TvView>
  </TvView>;
}

export function Skeleton(props: { blocks: readonly SkeletonBlock[] }) {
  return <Index each={props.blocks}>{block =>
    <TvView shape={block().shape} x={block().x} y={block().y} w={block().w} h={block().h} color={FILLS[block().fill ?? "ground"]}>
      <Show when={!still() && block().shape !== "pill" && block().h >= SHIMMER_MIN_HEIGHT}>
        <Shimmer left={block().x} w={block().w} h={block().h} />
      </Show>
    </TvView>
  }</Index>;
}

/** Content that is on its way: its skeleton from the first frame, then a crossfade in place. */
export function Loading(props: { when: boolean; blocks: readonly SkeletonBlock[]; children?: JSX.Element }) {
  const loading = createMemo(() => props.when);
  const waiting = untrack(loading);
  const [drawn, setDrawn] = createSignal(waiting);
  let content: ElementNode | undefined, skeleton: ElementNode | undefined;
  let fades: RunningAnimation[] = [];
  const settle = () => { fades.splice(0).forEach(fade => fade.stop()); };
  const show = () => {
    settle();
    if (content) content.alpha = 1;
    setDrawn(false);
  };
  const reveal = () => {
    const fadeIn = content?.rendered && skeleton?.rendered && !still() ? animateProp(content, "alpha", 1, REVEAL) : undefined;
    const fadeOut = fadeIn && animateProp(skeleton, "alpha", 0, REVEAL);
    if (!fadeOut) { fadeIn?.stop(); show(); return; }
    fades = [fadeIn!, fadeOut];
    void fadeOut.done.then(() => { if (fades.includes(fadeOut)) show(); });
  };
  createRenderEffect(on(loading, now => {
    settle();
    if (!now) { reveal(); return; }
    if (content) content.alpha = 0;
    if (skeleton) skeleton.alpha = 1;
    setDrawn(true);
  }, { defer: true }));
  onCleanup(settle);
  return <>
    <TvView nodeRef={(node: ElementNode) => { content = node; }} alpha={waiting ? 0 : 1}>{props.children}</TvView>
    <Show when={drawn()}>
      <TvView nodeRef={(node: ElementNode) => { skeleton = node; }}><Skeleton blocks={props.blocks} /></TvView>
    </Show>
  </>;
}
