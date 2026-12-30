/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import missingPoster from "../../../roku/pkg/assets/fallback.png";
import { TvView } from "../runtime";
import { confirmImageFailure, imageFailed, imageLoaded } from "../platform/image-texture";
import { imagePixels, imageSource, titleLogoRequest } from "./image-source";
import { sdfTextMetrics } from "./text-measure";
import { cardOutline, icon, Label, Logo, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import { cardKey, type Card } from "./types";

const isRokuUi = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";

export function MediaTile(props: {
  card: Card;
  x: number;
  y: number;
  w: number;
  h: number;
  focused: boolean;
  poster?: boolean;
  focusedCaptions?: boolean;
  focusBorder?: boolean;
  preload?: boolean;
  visible?: boolean;
  fallbackArtwork?: string | null;
}) {
  const progress = () =>
    props.card.progress ?? props.card.view?.progress ?? null;
  const source = createMemo(() =>
    props.poster
      ? (props.card.poster ?? props.card.landscape)
      : (props.card.view?.preview?.background ??
        props.card.landscape ??
        props.card.poster));
  const identity = createMemo(() => cardKey(props.card));
  const captionVisible = () => !props.poster || props.focused || !!props.focusedCaptions;
  // Only a slot previously used for landscape cards needs both caption nodes on reversal.
  const reuseCaptions = createMemo(wasWide => !isRokuUi && (wasWide || !props.poster), false);
  const [failed, setFailed] = createSignal<string[]>([]);
  const [loadedUri, setLoadedUri] = createSignal<string>();
  createEffect(() => {
    identity();
    source();
    setFailed(urls => urls.length ? [] : urls);
    setLoadedUri(undefined);
  });
  const request = createMemo(() => {
    const width = imagePixels(props.w), height = imagePixels(props.h);
    const card = props.card;
    function usable(raw?: string | null) {
      if (!raw) return;
      const url = imageSource(raw, width, height);
      if (url && !failed().includes(url) && (isRokuUi || !imageFailed(url, props.w, props.h))) return url;
    }
    const primary = source();
    const chosen = usable(primary) ||
      (props.poster && card.landscape !== primary && usable(card.landscape)) || usable(props.fallbackArtwork);
    if (chosen) return chosen;
    if (!props.poster) return "";
    const { id, ids } = card.identity;
    const imdb = /^tt[0-9]{1,16}$/.test(id) ? id :
      ids.find(value => value.namespace === "imdb" && /^tt[0-9]{1,16}$/.test(value.value))?.value;
    return (imdb && usable(`https://images.metahub.space/poster/medium/${imdb}/img`)) || missingPoster;
  });
  const ready = createMemo(() => {
    const uri = request();
    return !!uri && (loadedUri() === uri || !isRokuUi && imageLoaded(uri, props.w, props.h));
  });
  // Roku delivers a queued load status to whichever request its Poster holds, so each URI needs its own Poster.
  const imageSlot = createMemo(() =>
    isRokuUi ? request() : request() && (request().startsWith("data:image/svg+xml") ? "svg" : "bitmap"));
  const label = createMemo(() =>
    props.card.view?.tile_badge?.label ??
    props.card.badges.find((badge) => !/simkl/i.test(badge)) ??
    null);
  const badgeWidth = createMemo(() => {
    const text = label();
    if (!text) return 0;
    const context = sdfTextMetrics("18px Onest700");
    return Math.min(
      props.w - 20,
      Math.ceil(
        context.measureText(text).width,
      ) + 20,
    );
  });
  return (
    <TvView x={props.x} y={props.y} w={props.w} h={props.h + 80} alpha={props.visible === false ? 0 : 1}>
      <TvView
        w={props.w}
        h={props.h}
      >
        <Show when={!isRokuUi || !ready()}>
          <TvView shape="catalogArt" w={props.w} h={props.h} color="#1A1A1C" show={!ready()} />
        </Show>
        <Show
          when={imageSlot()}
          keyed
        >
        {slot => {
          const uri = () => isRokuUi ? slot : request();
          return <TvView shape="catalogArt"
            w={props.w}
            h={props.h}
            src={uri()}
            color={isRokuUi || ready() ? "#FFFFFF" : "rgba(255,255,255,0)"}
            preload={props.preload}
            fit="cover"
            onLoad={() => {
              const loaded = uri();
              if (request() === loaded && (isRokuUi || imageLoaded(loaded, props.w, props.h))) setLoadedUri(loaded);
            }}
            onError={(error?: unknown) => {
              const lost = uri();
              if (request() !== lost || lost === missingPoster) return;
              if (isRokuUi || confirmImageFailure(lost, props.w, props.h, error)) setFailed(urls => [...urls, lost]);
            }}
          />;
        }}
        </Show>
        <Show when={!request() && !props.poster && props.card.identity.episode}>
          <TvView x={(props.w - 48) / 2} y={(props.h - 48) / 2} w={48} h={48} alpha={.45} src={icon("episodes")} />
        </Show>
        <Show when={!props.poster && titleLogoRequest(props.card)}>
          <TvView
            x={18}
            y={props.h - 90}
            w={props.w * 0.68}
            h={76}
          >
            <Logo
              card={props.card}
              h={76}
              size={28}
              maxWidth={props.w * 0.68}
              title={props.card.title}
            />
          </TvView>
        </Show>
        <Show when={label()}>
          <TvView shape="tag"
            x={10}
            y={10}
            w={badgeWidth()}
            h={30}
            color={
              /new episode/i.test(label() ?? "")
                ? palette.text
                : label() === "LIVE"
                  ? "#E5484D"
                  : "rgba(11,11,12,.8)"
            }
          >
            <Label
              x={10}
              centerY={15}
              size={18}
              font="Onest700"
              maxwidth={props.w - 30}
              maxlines={1}
              content={label() ?? ""}
              color={
                /new episode/i.test(label() ?? "")
                  ? "#111113"
                  : palette.text
              }
            />
          </TvView>
        </Show>
        <TvView w={props.w} h={props.h} show={(progress() ?? 0) > 0}>
          <TvView
            x={5}
            y={props.h - 8}
            w={props.w - 10}
            h={5}
            color="rgba(255,255,255,.25)"
          >
            <TvView
              w={(props.w - 10) * Math.max(0, Math.min(1, progress() ?? 0))}
              h={5}
              color={palette.accent}
            />
          </TvView>
        </TvView>
        <Show when={props.focusBorder !== false}>
          <TvView w={props.w} h={props.h} show={props.focused}>
            <TvView
              w={props.w}
              h={props.h}
              focusRing src={cardOutline(props.w, props.h, true, 12)}
            />
            <Show when={!isRokuUi}><TvView shape="pill"
              x={(props.w - 72) / 2}
              y={(props.h - 72) / 2}
              w={72}
              h={72}
              color="rgba(255,255,255,.16)"
            >
              <TvView
                x={22}
                y={21}
                w={28}
                h={30}
                src={icon("play", false, 0, "#F4F2EE")}
              />
            </TvView></Show>
          </TvView>
        </Show>
      </TvView>
      <Show when={reuseCaptions() || captionVisible()}>
        <TileCaption card={props.card} x={0} w={props.w} h={props.h} focused={props.focused} visible={captionVisible()} />
      </Show>
    </TvView>
  );
}

export function TileCaption(props: { card: Card; x: number; w: number; h: number; focused: boolean; visible: boolean }) {
  // A former Continue slot can hold a poster for several pages before its captions are shown again.
  const caption = createMemo<{ w: number; h: number; title: string; meta: string }>(previous => {
    if (!props.visible && previous) return previous;
    return {
      w: props.w, h: props.h, title: props.card.title,
      meta: props.card.subtitle || props.card.view?.compact_metadata_parts?.join(" · ") || "",
    };
  });
  return (
    <TvView x={props.x} y={caption().h + 14} w={caption().w} h={66} alpha={props.visible ? 1 : 0}>
      <NameLabel
        x={0}
        y={0}
        size={24}
        lineheight={1.2}
        font="Onest600"
        maxwidth={caption().w}
        content={caption().title}
        color={palette.text}
        focused={props.focused}
      />
      <Label
        y={33}
        size={20}
        lineheight={1.3}
        maxwidth={caption().w}
        maxlines={1}
        content={caption().meta}
        color={palette.muted}
      />
    </TvView>
  );
}
