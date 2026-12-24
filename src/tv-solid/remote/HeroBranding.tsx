/** @jsxImportSource @solidtv/solid */
import { Show, createSignal, onCleanup, type Accessor } from 'solid-js';
import { KeyedFor, TvView } from '../runtime';
import { Logo } from './visuals';
import { titleLogoRequest } from './image-source';
import { BRANDING_MOTION, logoScale, type HeroLogoBox } from './hero-layout';
import { reducedMotion } from './motion';
import type { Frame } from './CoherentHero';

interface BrandingProps {
  frames: Frame[];
  current?: number;
  box: HeroLogoBox;
  settled: (id: number, resource: string, failed?: boolean) => void;
  register: (id: number, node?: any) => void;
}
const BRANDING_FADE_ONLY = {
  alpha: { duration: 150, easing: 'ease-out' as const },
} as const;
const BRANDING_SCALE_ONLY = { scale: BRANDING_MOTION.scale } as const;
const BRANDING_FADE_AND_SCALE = {
  alpha: { duration: 150, easing: 'ease-out' as const },
  scale: BRANDING_MOTION.scale,
} as const;

function BrandingFrame(props: Pick<BrandingProps, 'current' | 'settled' | 'register' | 'box'> & {
  frame: Accessor<Frame>;
}) {
  const id = props.frame().id;
  const height = props.frame().logoBox.rasterHeight ?? props.frame().logoBox.height;
  const [pixels, setPixels] = createSignal<{width:number;height:number}>();
  const scale = () => logoScale(props.box, pixels()?.width ?? 640, pixels()?.height ?? height);
  const done = (failed = false) => { void Promise.resolve().then(() => props.settled(id, 'logo', failed)); };
  const transition = () => {
    const frame = props.frame();
    if (reducedMotion() || (frame.staged && frame.replacesTitle)) return undefined;
    const fades = !frame.replacesTitle || props.current !== id;
    if (frame.kind === 'hero') return fades ? BRANDING_FADE_ONLY : undefined;
    return fades ? BRANDING_FADE_AND_SCALE : BRANDING_SCALE_ONLY;
  };
  onCleanup(() => props.register(id));
  return <TvView nodeRef={(node: any) => props.register(id, node)} w={640} h={height}
    scale={scale()} pivotX={0} pivotY={1} mountX={0} mountY={1}
    alpha={props.current === id ? 1 : 0}
    transition={transition()}>
    <Show when={titleLogoRequest(props.frame().card) && !props.frame().failed.has('logo')}>
      <Logo card={props.frame().card} h={height} maxWidth={640} boxH={height} fade={false} fallback={false}
        onReady={geometry => { if (geometry) setPixels(geometry); done(); }} onError={() => done(true)} />
    </Show>
  </TvView>;
}
/** All fading logos inherit one actual motion phase and keep their prepared pixels. */
export function HeroBranding(props: BrandingProps) {
  return <TvView x={props.box.x} y={props.box.y + props.box.height}
    transition={reducedMotion() ? undefined : BRANDING_MOTION}>
    <KeyedFor each={props.frames} keyOf={frame => frame.id}>{frame =>
      <BrandingFrame frame={frame} current={props.current} box={props.box}
        settled={props.settled} register={props.register} />
    }</KeyedFor>
  </TvView>;
}
