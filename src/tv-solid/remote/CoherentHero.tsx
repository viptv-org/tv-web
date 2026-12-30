/** @jsxImportSource @solidtv/solid */
import { batch, createEffect, createMemo, createRenderEffect, createSignal, onCleanup, untrack, Show, type Accessor } from "solid-js";
import { ArtworkGate, type ArtworkRequest } from "../platform/artwork-gate";
import { KeyedFor, TvView } from "../runtime";
import { palette } from "./visuals";
import { HeroBranding } from "./HeroBranding";
import { heroArtworkImages, heroArtworkLayout, heroBackdropDecode, shouldRetainRetiringHeroFrame, type HeroLogoBox, type HeroMode } from "./hero-layout";
import { imagePixels, imageSource, titleLogoFailed, titleLogoRequest } from "./image-source";
import { presentationCard, presentationKey } from "./presentation-card";
import { backdropScrimSource, bandScrimSource } from "./tv-artwork.generated";
import { reducedMotion } from "./motion";
import { retireAfterHeroAnimations } from "./hero-retirement";
import type { Card } from "./types";

const POSTER_BOX = { x: 1584, y: 144, width: 240, height: 360 };
const FRAME_FADE_TRANSITION = { alpha: { duration: 150, easing: "ease-out" } } as const;

type Presentation = { scope: string; card: Card; background?: string; poster?: string; kind: HeroMode; logoBox: HeroLogoBox; carouselTop: number };
export type Frame = Presentation & { id: number; failed: ReadonlySet<string>; staged?: boolean; replacesTitle?: boolean };
export type { HeroLogoBox } from "./hero-layout";

/** A Details page is about one title, whatever origin its answer names. */
const sameTitle = (one: Presentation, other: Presentation) => one.scope === other.scope &&
  (one.kind === "detail" || presentationKey(one.card) === presentationKey(other.card));
const titleStands = (displayed: Presentation | undefined, next: Presentation) =>
  !!displayed && sameTitle(displayed, next) && !titleLogoRequest(displayed.card);

export function createCoherentHero(source: Accessor<Card | undefined>, scope: Accessor<string>,
  mode: Accessor<HeroMode>, logoBox: Accessor<HeroLogoBox>, carouselTop: Accessor<number>,
  ready: Accessor<boolean>) {
  const [shown, setShown] = createSignal<Presentation>();
  const [current, setCurrent] = createSignal<Frame>();
  const [retiring, setRetiring] = createSignal<Frame>();
  const [pending, setPending] = createSignal<ArtworkRequest<Presentation>>();
  const displayed = createMemo<Presentation | undefined>(previous => {
    const ready = shown(), preparing = pending()?.value;
    if (ready || !preparing) return ready;
    return titleStands(previous, preparing) ? {...preparing, card: {...preparing.card, logo: null}} : preparing;
  });
  const replacesTitle = (next: Presentation) => titleStands(displayed(), next) && !!titleLogoRequest(next.card);
  let retireTimer: ReturnType<typeof setTimeout> | undefined;
  const retire = (id: number) => batch(() => {
    if (untrack(retiring)?.id !== id) return;
    setRetiring(undefined);
  });
  const gate = new ArtworkGate<Presentation>((value, failed) => batch(() => {
    if (!value) {
      clearTimeout(retireTimer);setShown(undefined);setCurrent(undefined);setRetiring(undefined);setPending(undefined);return;
    }
    const request=untrack(pending);
    if (request?.value === value) {
      const old=untrack(current);
      const keepRetiring = shouldRetainRetiringHeroFrame(old, value);
      setRetiring(keepRetiring ? old : undefined);
      setCurrent({...value,id:request.id,failed:new Set(failed),replacesTitle:untrack(() => replacesTitle(value))});setPending(undefined);
      clearTimeout(retireTimer);
      if (keepRetiring && typeof (globalThis as any).__SolidTVRokuRenderer === "undefined")
        retireTimer=setTimeout(() => {if (old) retire(old.id);},reducedMotion() ? 0 : 160);
    }
    setShown(previous => {
      const shownCard=presentationCard(previous?.card,value.card);
      const logo=titleLogoRequest(shownCard);
      const card=!logo || titleLogoFailed(logo) || failed.has("logo") ? {...shownCard,logo:null} : shownCard;
      return {...value,card:!failed.size ? card : {...card,landscape:failed.has("background") ? null : card.landscape,
        poster:failed.has("background") || failed.has("poster") ? null : card.poster}};
    });
  }), request => {
    if (request) {clearTimeout(retireTimer);setRetiring(undefined);}
    setPending(request);
  });
  let previousScope="";
  createRenderEffect(() => {
    const currentScope=scope();
    if (!ready()) {gate.hold(currentScope);return;}
    const next=source(), kind=mode(), box=logoBox(), top=carouselTop();
    const sameScope = currentScope === previousScope;
    const card=next ? presentationCard(sameScope ? untrack(shown)?.card : undefined, next,
      sameScope ? untrack(pending)?.value.card : undefined) : undefined;
    previousScope=currentScope;
    const logo=card ? titleLogoRequest(card) : undefined;
    const waitingLogo=!!logo && !titleLogoFailed(logo);
    const displayCard=card && !waitingLogo && card.logo ? {...card,logo:null} : card;
    const images = heroArtworkImages(displayCard, kind);
    const background = images.background;
    const poster = images.poster;
    const key = JSON.stringify([displayCard && presentationKey(displayCard),background,poster,displayCard?.logo,kind,top]);
    gate.request(currentScope,key,
      displayCard ? {scope:currentScope,card:displayCard,background:background ?? undefined,poster,kind,logoBox:box,carouselTop:top} : undefined,
      [...(background ? ["background"] : []),...(poster ? ["poster"] : []),...(waitingLogo ? ["logo"] : [])]);
  });
  onCleanup(() => {clearTimeout(retireTimer);gate.request("disposed","",undefined,[]);});
  const frames=createMemo(() => {
    const painted=current(), request=pending(), outgoing=retiring();
    if (request) return [...(painted ? [painted] : []),{...request.value,id:request.id,failed:new Set<string>(),staged:true,replacesTitle:replacesTitle(request.value)}];
    return [...(outgoing ? [outgoing] : []),...(painted ? [painted] : [])];
  });
  const displayCard = createMemo(() => displayed()?.card);
  const liveBandHeight = createMemo(() => {
    const kind = mode();
    if (kind === "detail") return 1080;
    return heroArtworkLayout(kind, carouselTop()).viewport.height;
  });
  return {card:displayCard,cardOnPage:() => displayed()?.scope === scope() ? displayCard() : undefined,frames,scope,current:() => current()?.id,mode:() => current()?.kind ?? pending()?.value.kind,
    liveBandHeight,
    retiring:() => retiring()?.id, retire,
    settled:(id:number,resource:string,failed=false) => gate.settled(id,resource,failed)};
}

type ArtworkProps = { presentation: ReturnType<typeof createCoherentHero>; logoBox: HeroLogoBox; dim: number };

/** Both halves retain their prepared nodes and share the same opacity target. */
function ArtworkFrame(props: ArtworkProps & { frame: Accessor<Frame>; foreground: boolean; scrimReady: boolean;
  register: (id: number, layer: 0 | 1 | 2, node?: any) => void }) {
  const id=props.frame().id;
  const layer = props.foreground ? 1 : 0;
  onCleanup(() => props.register(id,layer));
  const frame=props.frame;
  const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
  const layout = () => heroArtworkLayout(frame().kind, frame().carouselTop);
  const backdropDecode = () => {
    const current = layout();
    return heroBackdropDecode(imagePixels(current.decodeWidth), imagePixels(current.decodeHeight), current.blur, native);
  };
  const backdropWidth=() => backdropDecode().width;
  const backdropHeight=() => backdropDecode().height;
  const backdropBlur=() => backdropDecode().blur;
  const done=(name:string,failed=false) => {void Promise.resolve().then(() => props.presentation.settled(id,name,failed));};
  return <TvView nodeRef={(node:any) => props.register(id,layer,node)} w={1920} h={1080}
    alpha={props.presentation.current() === id && (props.foreground || props.scrimReady) ? 1 : 0}
    transition={frame().staged || reducedMotion() ? undefined : FRAME_FADE_TRANSITION}>
    {props.foreground ? <>
      <Show when={frame().poster && !frame().failed.has("poster")}>
        <TvView shape="catalogArt" x={POSTER_BOX.x} y={POSTER_BOX.y} w={POSTER_BOX.width} h={POSTER_BOX.height} fit="cover" preload src={imageSource(frame().poster,imagePixels(POSTER_BOX.width),imagePixels(POSTER_BOX.height))}
          onLoad={() => done("poster")} onError={() => done("poster",true)} />
      </Show>
    </> : <>
      <TvView x={layout().viewport.x} y={layout().viewport.y} w={layout().viewport.width} h={layout().viewport.height} clipping={true}>
        <Show when={frame().background && !frame().failed.has("background")}>
        <TvView nativePaintBand="backdrop" x={layout().image.x} y={layout().image.y} w={layout().image.width} h={layout().image.height}
          decodeWidth={backdropWidth()} decodeHeight={backdropHeight()} fit="cover" preload
          src={imageSource(frame().background,backdropWidth(),backdropHeight(),"cover",backdropBlur())}
          onLoad={() => done("background")} onError={() => done("background",true)} />
        </Show>
      </TvView>
    </>}
  </TvView>;
}

/** Prepared nodes become the visible nodes; no second fetch or decode on commit. */
export function HeroArtwork(props: ArtworkProps) {
  const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
  const detail = () => props.presentation.mode() === "detail";
  const featured = () => props.presentation.mode() === "hero";
  const currentFrame = () => {
    const id = props.presentation.current();
    return props.presentation.frames().find(frame => frame.id === id) ?? props.presentation.frames()[0];
  };
  const bandViewport = () => {
    const frame = currentFrame();
    if (!frame || frame.kind === "detail") return undefined;
    const layout = heroArtworkLayout(frame.kind, frame.carouselTop);
    if (!layout.scrim) return undefined;
    const height = Math.min(layout.viewport.height, props.presentation.liveBandHeight());
    return { ...layout.viewport, height };
  };
  const floorTop = () => {
    const vp = bandViewport();
    return vp ? Math.max(0, vp.height - 2) : 1080;
  };
  const [bandScrimReady, setBandScrimReady] = createSignal(false);
  const [detailScrimReady, setDetailScrimReady] = createSignal(false);
  const [roots,setRoots]=createSignal(new Map<number, [any?, any?, any?]>());
  const register=(id:number,layer:0|1|2,node?:any) => setRoots(previous => {
    const next=new Map(previous), pair: [any?,any?,any?]=[...(previous.get(id) ?? [])];
    pair[layer]=node;
    if (pair[0] || pair[1] || pair[2]) next.set(id,pair); else next.delete(id);
    return next;
  });
  createEffect(() => {
    if (typeof (globalThis as any).__SolidTVRokuRenderer === "undefined") return;
    const id=props.presentation.retiring();
    if (id === undefined) return;
    const pair=roots().get(id);
    if (!pair?.[0] || !pair[1] || !pair[2]) return;
    onCleanup(retireAfterHeroAnimations(pair,() => props.presentation.retire(id)));
  });
  // Keep dynamic insertion inside fixed paint bands. A frame adopted after
  // mount must never append above the scrim, and scrims stay pinned at full
  // opacity above the fading frames so non-isolated parent alpha never causes
  // a bright left-side flash during load-in or crossfades.
  return <TvView w={1920} h={1080}>
    <TvView w={1920} h={bandViewport()?.height ?? 1080} clipping={!!bandViewport()}>
      <KeyedFor each={props.presentation.frames()} keyOf={frame => frame.id}>{frame =>
        <ArtworkFrame {...props} frame={frame} foreground={false}
          scrimReady={native || frame().kind === "hero" || (frame().kind === "detail" ? detailScrimReady() : bandScrimReady())} register={register} />
      }</KeyedFor>
    </TvView>
    {native ? <>
      <TvView nativePaintBand="scrim" x={bandViewport()?.x ?? 0} y={bandViewport()?.y ?? 0}
        w={bandViewport()?.width ?? 1920} h={bandViewport()?.height ?? 690} alpha={bandViewport() && !featured() ? 1 : 0} src={bandScrimSource()} />
      <TvView nativePaintBand="scrim" x={0} y={floorTop()}
        w={1920} h={Math.max(1, 1080 - floorTop())}
        color={palette.bg} alpha={bandViewport() && (bandViewport()!.height < 1080) ? 1 : 0} />
    </>
      : <>
        <TvView x={bandViewport()?.x ?? 0} y={bandViewport()?.y ?? 0}
          w={bandViewport()?.width ?? 1920} h={bandViewport()?.height ?? 690} alpha={bandViewport() && !featured() ? 1 : 0}>
          <TvView nativePaintBand="scrim" x={0} y={0}
            w={bandViewport()?.width ?? 1920} h={bandViewport()?.height ?? 690} src={bandScrimSource()} preload
            onLoad={() => setBandScrimReady(true)} onError={() => setBandScrimReady(true)} />
        </TvView>
        <TvView nativePaintBand="scrim" x={0} y={floorTop()}
          w={1920} h={Math.max(1, 1080 - floorTop())}
          color={palette.bg} alpha={bandViewport() && (bandViewport()!.height < 1080) ? 1 : 0} />
      </>}
    <TvView w={1920} h={900} alpha={featured() ? 1 : 0}>
      <TvView nativePaintBand="scrim" x={390} w={52} h={900} color={palette.bg} />
      <TvView nativePaintBand="scrim" x={442} w={211} h={900} colorLeft={palette.bg} colorRight="rgba(11,11,12,.82)" />
      <TvView nativePaintBand="scrim" x={653} w={326} h={900} colorLeft="rgba(11,11,12,.82)" colorRight="rgba(11,11,12,.25)" />
      <TvView nativePaintBand="scrim" x={979} w={250} h={900} colorLeft="rgba(11,11,12,.25)" colorRight="rgba(11,11,12,0)" />
      <TvView nativePaintBand="scrim" y={26} w={1920} h={120} colorTop={palette.bg} colorBottom="rgba(11,11,12,0)" />
      <TvView nativePaintBand="scrim" y={475} w={1920} h={313} colorTop="rgba(11,11,12,0)" colorBottom="rgba(11,11,12,.8)" />
      <TvView nativePaintBand="scrim" y={788} w={1920} h={112} colorTop="rgba(11,11,12,.8)" colorBottom={palette.bg} />
    </TvView>
    {/* The detail backdrop stays full bleed behind its own pinned scrim. The
        scrim is mounted in every mode and only its alpha changes: a node
        adopted after mount would append above the prepared foreground. */}
    {native ? <TvView nativePaintBand="scrim" w={1920} h={1080} alpha={detail() ? 1 : 0} src={backdropScrimSource()} /> : <TvView w={1920} h={1080} alpha={detail() ? 1 : 0}>
      <TvView nativePaintBand="scrim" w={1920} h={1080} src={backdropScrimSource()} preload
        onLoad={() => setDetailScrimReady(true)} onError={() => setDetailScrimReady(true)} />
    </TvView>}
    <TvView w={1920} h={1080} color={palette.bg} alpha={props.dim} />
    <TvView w={1920} h={1080}>
      <KeyedFor each={props.presentation.frames()} keyOf={frame => frame.id}>{frame =>
        <ArtworkFrame {...props} frame={frame} foreground={true} scrimReady register={register} />
      }</KeyedFor>
      <Show when={props.presentation.scope()} keyed>{(_scope) =>
        <HeroBranding frames={props.presentation.frames()} current={props.presentation.current()} box={props.logoBox}
          settled={props.presentation.settled} register={(id, node) => register(id, 2, node)} />
      }</Show>
    </TvView>
  </TvView>;
}
