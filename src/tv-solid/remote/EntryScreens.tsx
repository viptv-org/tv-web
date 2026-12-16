/** @jsxImportSource @solidtv/solid */
import {
  createEffect,
  createMemo,
  createSignal,
  Index,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import type { ElementNode } from "@solidtv/solid";
import { TvView, fontEpochSignal } from "../runtime";
import { sdfFontFamily, sdfLineHeight } from "../fonts";
import { getRenderer } from "@solidtv/solid";
import type { RendererMain } from "@solidtv/renderer";
import { PosterWall } from "./PosterWall";
import { buttonShadow } from "./button-shadow";
import { Label, palette } from "./visuals";
import { animateProp, type AnimationSettings, type RunningAnimation } from "./animate";

/** The splash's two runs, on the renderer's clock.
 *
 * The curves are the CSS cubic-beziers the frame loop used, written the way
 * the renderer resolves them. The sweep loops: it jumps back to its start
 * every cycle, as it did.
 */
const FADE: AnimationSettings = { duration: 600, easing: "cubic-bezier(0,0,0.58,1)" };
const SWEEP: AnimationSettings = { duration: 1200, easing: "cubic-bezier(0.4,0,0.2,1)", loop: true };
const SWEEP_START = -96;
const SWEEP_END = SWEEP_START + 345.6;

function Brand(props: { splash: boolean }) {
  const size = () => (props.splash ? 104 : 92),
    mark = () => (props.splash ? 88 : 80),
    gap = () => (props.splash ? 22 : 20);
  const width = createMemo(() => {
    // Re-measure when the host publishes the native face. The first frame can
    // report zero before Bricolage is loaded, and a fallback frozen forever
    // leaves the brand group visibly off-centre.
    fontEpochSignal();
    // The logo is SDF text now: measure the layout the renderer will draw,
    // with the same family, size and letter spacing the label passes.
    const family = sdfFontFamily("Bricolage800", size());
    const measured =
      (getRenderer() as RendererMain).measureText({
        text: "VIPTV",
        fontFamily: family,
        fontSize: size(),
        lineHeight: sdfLineHeight(family, size()),
        letterSpacing: -0.04 * size(),
      })?.w ?? 0;
    // Native font measurement can return 0 until the face publishes. Keep the
    // brand group centered with the same estimate the native text uses.
    return measured > 1 ? measured : size() * 5 * 0.55;
  });
  return (
    <TvView
      x={(1920 - mark() - gap() - width()) / 2}
      y={props.splash ? 440 : 330}
      w={mark() + gap() + width()}
      h={size()}
    >
      <TvView shape="brand"
        y={(size() - mark()) / 2}
        w={mark()}
        h={mark()}
        color={palette.accent}
      >
        <Label
          w={mark()}
          centerY={mark() / 2}
          align="center"
          font="Bricolage800"
          size={props.splash ? 55 : 50}
          content="V"
          color="#15130F"
        />
      </TvView>
      <Label
        x={mark() + gap()}
        centerY={size() / 2}
        size={size()}
        lineheight={1}
        font="Bricolage800"
        letterspacing={-0.04 * size()}
        content="VIPTV"
      />
    </TvView>
  );
}
export function EntryScreen(props: {
  loading: boolean;
  focused: boolean;
  create?: boolean;
  changeServer?: boolean;
  serverOrigin?: string;
  choice?: number;
}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [brand, setBrand] = createSignal<ElementNode>();
  const [bar, setBar] = createSignal<ElementNode>();
  const [armed, setArmed] = createSignal(false);
  const actions = createMemo(() => [
    "Sign in",
    ...(props.create ? ["Create account"] : []),
    ...(props.changeServer ? ["Change server"] : []),
  ]);
  let fade: RunningAnimation | undefined;
  let sweep: RunningAnimation | undefined;
  onMount(() => setArmed(true));
  // The splash runs on the renderer's clock: the brand fades in and the
  // indicator sweeps on the renderer's own timeline, so no JavaScript runs
  // per frame. The curves are the same ones the frame loop used, written as
  // the CSS cubic-bezier the renderer resolves.
  createEffect(() => {
    const ready = armed();
    const loading = props.loading;
    const brandNode = brand();
    const barNode = bar();
    fade?.stop();
    fade = undefined;
    sweep?.stop();
    sweep = undefined;
    if (!ready || !loading || reduced || !brandNode?.rendered || !barNode?.rendered) return;
    fade = animateProp(brandNode, "alpha", 1, FADE);
    sweep = animateProp(barNode, "x", SWEEP_END, SWEEP);
  });
  onCleanup(() => {
    fade?.stop();
    sweep?.stop();
  });
  return (
    <Show
      when={props.loading}
      fallback={
        <>
          <PosterWall />
          <Brand splash={false} />
          <Label
            y={470}
            w={1920}
            align="center"
            size={34}
            lineheight={1.45}
            content="Your shows, channels and progress. All in one place."
          />
          <TvView x={680} y={484 + (props.choice ?? 0) * 92} w={560} h={272} src={buttonShadow(360, 72, 36)} />
          <Index each={actions()}>
            {(label, i) => {
              const focused = () => props.focused && (props.choice ?? 0) === i;
              return (
                <TvView shape="pill" x={780} y={584 + i * 92} w={360} h={72}
                  color={focused() ? palette.text : "rgba(255,255,255,.16)"}>
                  <Label w={360} centerY={36} align="center" size={26} font="Onest700" content={label()}
                    color={focused() ? "#111113" : palette.text} />
                </TvView>
              );
            }}
          </Index>
          <Show when={props.changeServer && props.serverOrigin}>
            <Label
              y={920}
              w={1920}
              align="center"
              size={22}
              color={palette.muted}
              content={`Server: ${props.serverOrigin!.replace(/^https:\/\//, "")}`}
            />
          </Show>
        </>
      }
    >
      <TvView nodeRef={setBrand} alpha={reduced ? 1 : 0}>
        <Brand splash />
      </TvView>
      <TvView
        x={840}
        y={600}
        w={240}
        h={4}
        clipping
        color="rgba(255,255,255,.12)"
      >
        <TvView
          nodeRef={setBar}
          x={reduced ? 0 : SWEEP_START}
          w={96}
          h={4}
          color={palette.text}
        />
      </TvView>
    </Show>
  );
}
