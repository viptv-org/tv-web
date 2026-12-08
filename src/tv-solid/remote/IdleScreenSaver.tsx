/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { TvView } from "../runtime";
import { animateProp, motionEnabled, type AnimationSettings, type RunningAnimation } from "./animate";
import { reducedMotion } from "./motion";
import { timeOfDay } from "./time";
import { cardKey, type Card, type Row } from "./types";
import { Label, Logo, palette } from "./visuals";

const BOX_W = 480;
const BOX_H = 220;
const MARGIN = 64;
/** The roaming box stays fully inside the panel with a fixed OLED-safe margin. */
const BOUNDS = {
  minX: MARGIN,
  maxX: 1920 - BOX_W - MARGIN,
  minY: MARGIN,
  maxY: 1080 - BOX_H - MARGIN,
};

const START = { x: BOUNDS.minX, y: BOUNDS.minY };
/** Deliberately non-harmonic speeds: the diagonal never retraces a short
 * track, so every quadrant of the 1920x1080 panel is visited. */
const VELOCITY = { vx: 73, vy: 47 };

/** Reduced motion still protects the panel: jump between distant waypoints
 * and change the showcase item at the same time. */
const WAYPOINTS = [
  { x: BOUNDS.minX, y: BOUNDS.minY },
  { x: BOUNDS.maxX, y: BOUNDS.maxY },
  { x: BOUNDS.maxX, y: BOUNDS.minY },
  { x: BOUNDS.minX, y: BOUNDS.maxY },
  { x: BOUNDS.minX, y: Math.round((BOUNDS.minY + BOUNDS.maxY) / 2) },
  { x: BOUNDS.maxX, y: Math.round((BOUNDS.minY + BOUNDS.maxY) / 2) },
];
const RELOCATE_MS = 10_000;
const CLOCK_MS = 30_000;

/** Identity matters to the renderer, so each fade is one module constant. */
const FADE_IN: AnimationSettings = { duration: 400, easing: "linear" };
const FADE_OUT: AnimationSettings = { duration: 180, easing: "linear" };
const FADE_BACK: AnimationSettings = { duration: 220, easing: "linear" };

/** The next wall collision for a box moving along `(vx, vy)`.
 *
 * The endpoint is the first wall the box reaches, the hit axis is reflected,
 * and the leg always has a positive duration so callers can schedule the next
 * leg even when the box starts exactly on a wall. */
export function nextBounceLeg(
  pos: { x: number; y: number },
  vel: { vx: number; vy: number },
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
) {
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));
  const x = clamp(pos.x, bounds.minX, bounds.maxX);
  const y = clamp(pos.y, bounds.minY, bounds.maxY);
  const timeToX = vel.vx
    ? (vel.vx > 0 ? bounds.maxX - x : x - bounds.minX) / Math.abs(vel.vx)
    : Infinity;
  const timeToY = vel.vy
    ? (vel.vy > 0 ? bounds.maxY - y : y - bounds.minY) / Math.abs(vel.vy)
    : Infinity;
  const hitX = Number.isFinite(timeToX) && timeToX <= timeToY;
  const hitY = Number.isFinite(timeToY) && timeToY <= timeToX;
  const travel = Math.min(timeToX, timeToY);
  // A stationary or wall-facing box still gets one short leg so the caller's
  // chain never stalls; normal use always supplies a diagonal velocity.
  const seconds = Number.isFinite(travel) && travel > 0 ? travel : 1;
  return {
    x: clamp(x + vel.vx * seconds, bounds.minX, bounds.maxX),
    y: clamp(y + vel.vy * seconds, bounds.minY, bounds.maxY),
    vx: hitX ? -vel.vx : vel.vx,
    vy: hitY ? -vel.vy : vel.vy,
    durationMs: Math.max(1, Math.round(seconds * 1000)),
  };
}

/** The catalogue cards a saver may show: the hero's featured cards first, then
 * the shelves, deduplicated by logical media and limited to presentable art or
 * titles (a card with neither would leave an empty box). */
export function screensaverCards(featured: Card[] = [], rows: Row[] = []) {
  const cards: Card[] = [];
  const seen = new Set<string>();
  const add = (card: Card) => {
    if (!card.logo && !card.title) return;
    const key = cardKey(card);
    if (seen.has(key)) return;
    seen.add(key);
    cards.push(card);
  };
  featured.forEach(add);
  rows.forEach((row) => row.cards.forEach(add));
  return cards;
}

function metadataLine(card: Card): string {
  if (card.subtitle) return card.subtitle;
  const parts = [card.metadata?.year, card.metadata?.genres?.[0]]
    .filter((value): value is string | number => value !== undefined && value !== null && value !== "");
  return parts.join(" · ").slice(0, 80);
}

function ShowcaseCard(props: { card: Card }) {
  const [failed, setFailed] = createSignal(false);
  return (
    <>
      <Show
        when={props.card.logo && !failed()}
        fallback={
          <Label x={4} w={420} centerY={55} align="left" font="Bricolage800" size={44}
            maxwidth={420} maxlines={2} content={props.card.title}
            color="#A1A1A6" alpha={0.62} />
        }
      >
        <TvView x={4}>
          <Logo src={props.card.logo!} w={440} h={110} maxWidth={440}
            alpha={0.62} title={props.card.title} onError={() => setFailed(true)} />
        </TvView>
      </Show>
      <Show when={metadataLine(props.card)}>
        <Label x={4} y={116} w={420} maxwidth={420} maxlines={1} size={20}
          content={metadataLine(props.card)} color="#8E8E93" alpha={0.62} />
      </Show>
    </>
  );
}

function BrandMark() {
  return (
    <>
      <TvView x={24} y={42} w={48} h={48} shape="brand" color={palette.accent} alpha={0.55}>
        <Label w={48} centerY={24} align="center" font="Bricolage800" size={32}
          content="V" color="#15130F" alpha={0.78} />
      </TvView>
      <Label x={88} centerY={66} font="Bricolage800" size={40} maxlines={1}
        content="VIPTV" color="#8F8D89" alpha={0.78} />
    </>
  );
}

/** The OLED saver.
 *
 * The whole panel is a true #000000 plane, with one small moving showcase.
 * Nothing else stays lit in place: under normal motion the box glides corner
 * to corner on a non-harmonic diagonal, and under reduced motion it jumps
 * between distant waypoints every ten seconds. */
export function IdleScreenSaver(props: {
  active: boolean;
  featured?: Card[];
  rows?: Row[];
}) {
  const cards = createMemo(() => screensaverCards(props.featured, props.rows));
  const [index, setIndex] = createSignal(0);
  const [now, setNow] = createSignal(Date.now());
  const [backdrop, setBackdrop] = createSignal<ElementNode>();
  const [box, setBox] = createSignal<ElementNode>();
  const [fade, setFade] = createSignal<ElementNode>();

  const current = createMemo(() => {
    const list = cards();
    return list.length ? list[index() % list.length] : undefined;
  });

  let generation = 0;
  let xRun: RunningAnimation | undefined;
  let yRun: RunningAnimation | undefined;
  let itemRun: RunningAnimation | undefined;
  let frame = 0;
  let glideTimer: ReturnType<typeof setInterval> | undefined;
  let cardTimer: ReturnType<typeof setInterval> | undefined;
  let clockTimer: ReturnType<typeof setInterval> | undefined;
  let relocateTimer: ReturnType<typeof setInterval> | undefined;

  function stop() {
    generation++;
    xRun?.stop();
    yRun?.stop();
    itemRun?.stop();
    xRun = yRun = itemRun = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (glideTimer) clearInterval(glideTimer);
    if (cardTimer) clearInterval(cardTimer);
    if (clockTimer) clearInterval(clockTimer);
    if (relocateTimer) clearInterval(relocateTimer);
    glideTimer = cardTimer = clockTimer = relocateTimer = undefined;
  }

  function advanceCard(gen: number) {
    const total = cards().length;
    if (total < 2) return;
    const next = (index() + 1) % total;
    const element = fade();
    if (!element || !motionEnabled()) {
      setIndex(next);
      return;
    }
    itemRun?.stop();
    const out = animateProp(element, "alpha", 0.15, FADE_OUT);
    if (!out) {
      element.alpha = 1;
      setIndex(next);
      return;
    }
    itemRun = out;
    void out.done.then(() => {
      if (gen !== generation) return;
      setIndex(next);
      const back = animateProp(element, "alpha", 1, FADE_BACK);
      if (back) itemRun = back;
      else element.alpha = 1;
    });
  }

  function glide(
    gen: number,
    element: ElementNode,
    pos: { x: number; y: number },
    vel: { vx: number; vy: number },
  ) {
    if (gen !== generation) return;
    const leg = nextBounceLeg(pos, vel, BOUNDS);
    // On Roku SceneGraph, CompositorAnimation immediately jumps the JS model
    // x/y to the leg endpoint while native layers animate independently. When
    // Logo loads or swaps mid-leg via advanceCard, its visualLayer holder reads
    // the endpoint coordinates and sits at the destination while text glides,
    // and destroying the old logo MotionGroup stalls the leg completion. Drive
    // Roku smoothly at ~30 fps so logo, metadata and clock stay locked together
    // across every swap and bounce cleanly off every wall.
    if (typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined") {
      element.x = pos.x;
      element.y = pos.y;
      stepGlide(gen, element, pos, leg);
      return;
    }
    const settings: AnimationSettings = { duration: leg.durationMs, easing: "linear" };
    const x = animateProp(element, "x", leg.x, settings);
    const y = animateProp(element, "y", leg.y, settings);
    if (!x || !y) {
      x?.stop();
      y?.stop();
      element.x = pos.x;
      element.y = pos.y;
      frameGlide(gen, element, pos, leg);
      return;
    }
    xRun = x;
    yRun = y;
    void Promise.all([x.done, y.done]).then(() => {
      if (gen !== generation) return;
      xRun = yRun = undefined;
      glide(gen, element, { x: leg.x, y: leg.y }, { vx: leg.vx, vy: leg.vy });
    });
  }

  /** Smooth ~30 fps live-coordinate glide for Roku multi-layer SceneGraph hosts. */
  function stepGlide(
    gen: number,
    element: ElementNode,
    from: { x: number; y: number },
    leg: { x: number; y: number; vx: number; vy: number; durationMs: number },
  ) {
    if (glideTimer) clearInterval(glideTimer);
    const started = performance.now();
    glideTimer = setInterval(() => {
      if (gen !== generation) {
        if (glideTimer) clearInterval(glideTimer);
        glideTimer = undefined;
        return;
      }
      const progress = Math.min(1, Math.max(0, (performance.now() - started) / leg.durationMs));
      element.x = Math.round(from.x + (leg.x - from.x) * progress);
      element.y = Math.round(from.y + (leg.y - from.y) * progress);
      if (progress >= 1) {
        if (glideTimer) clearInterval(glideTimer);
        glideTimer = undefined;
        glide(gen, element, { x: leg.x, y: leg.y }, { vx: leg.vx, vy: leg.vy });
      }
    }, 33);
  }

  /** Hosts without a renderer animation clock still get the motion. */
  function frameGlide(
    gen: number,
    element: ElementNode,
    from: { x: number; y: number },
    leg: { x: number; y: number; vx: number; vy: number; durationMs: number },
  ) {
    const started = performance.now();
    const tick = (time: number) => {
      if (gen !== generation) return;
      const progress = Math.min(1, Math.max(0, (time - started) / leg.durationMs));
      element.x = from.x + (leg.x - from.x) * progress;
      element.y = from.y + (leg.y - from.y) * progress;
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      frame = 0;
      glide(gen, element, { x: leg.x, y: leg.y }, { vx: leg.vx, vy: leg.vy });
    };
    frame = requestAnimationFrame(tick);
  }

  function start() {
    stop();
    if (!props.active) return;
    const element = box();
    if (!element) return;
    const gen = generation;
    setIndex(0);
    setNow(Date.now());
    const plane = backdrop();
    if (plane) {
      const fadeIn = animateProp(plane, "alpha", 1, FADE_IN);
      if (!fadeIn) plane.alpha = 1;
    }
    clockTimer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    if (motionEnabled()) {
      element.x = START.x;
      element.y = START.y;
      cardTimer = setInterval(() => advanceCard(gen), 8_000);
      glide(gen, element, START, VELOCITY);
      return;
    }
    let waypoint = 0;
    const place = () => {
      const point = WAYPOINTS[waypoint];
      element.x = point.x;
      element.y = point.y;
    };
    place();
    relocateTimer = setInterval(() => {
      waypoint = (waypoint + 1) % WAYPOINTS.length;
      place();
      advanceCard(gen);
    }, RELOCATE_MS);
  }

  createEffect(on(() => props.active, () => start()));
  onCleanup(stop);

  return (
    <>
      <TvView w={1920} h={1080} color="#000000" nodeRef={setBackdrop}
        alpha={reducedMotion() ? 1 : 0} />
      <TvView nodeRef={setBox} x={START.x} y={START.y} w={BOX_W} h={BOX_H}>
        <TvView nodeRef={setFade} x={20} y={8} w={440} h={150}>
          <Show when={current()} keyed fallback={<BrandMark />}>
            {(card) => <ShowcaseCard card={card} />}
          </Show>
        </TvView>
        <Label x={24} centerY={184} size={28} font="Onest700Tabular" maxlines={1}
          content={timeOfDay(now())} color="#A1A1A6" alpha={0.62} />
        <Label x={166} centerY={184} size={28} font="Onest700Tabular" maxlines={1}
          content=" · VIPTV" color="#8E8E93" alpha={0.55} />
      </TvView>
    </>
  );
}
