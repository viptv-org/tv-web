/** @jsxImportSource @solidtv/solid */
import { createMemo, createSignal, Show } from "solid-js";
import { TvView } from "../runtime";
import { confirmImageFailure, imageFailed } from "../platform/image-texture";
import { imageFailureRemembered, imagePixels, imageSource, rememberImageFailure } from "./image-source";
import { Label, palette } from "./visuals";
import { liveChannelMonogram } from "./live/monogram";
import { liveTitle } from "./live/title";
import type { Card } from "./types";

const native = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";

/** The channel's emblem artwork, most identifying first: the channel logo, its
 * 16:9 still, its poster. A failed or absent emblem draws the monogram in the
 * same box, so no surface ever shows an empty frame. */
export function channelEmblemSources(card?: Pick<Card, "logo" | "landscape" | "poster">) {
  return [card?.logo, card?.landscape, card?.poster]
    .map(url => url?.trim())
    .filter((url): url is string => !!url);
}

export function ChannelEmblem(props: {
  card?: Pick<Card, "logo" | "landscape" | "poster" | "title">;
  artwork?: string;
  x?: number;
  y?: number;
  w: number;
  h: number;
  shape?: string;
  size?: number;
  alpha?: number;
}) {
  const [revision, setRevision] = createSignal(0);
  const sources = createMemo(() => {
    const urls = [props.artwork?.trim(), ...channelEmblemSources(props.card)];
    return urls
      .filter((url, index): url is string => !!url && urls.indexOf(url) === index)
      .map(url => imageSource(url, imagePixels(props.w), imagePixels(props.h), "inside"))
      .filter(Boolean);
  });
  const request = createMemo(() => {
    revision();
    return sources().find(url => !imageFailureRemembered(url) && (native || !imageFailed(url, props.w, props.h)));
  });
  const monogram = () => liveChannelMonogram(liveTitle(props.card?.title)) ?? "TV";
  return (
    <TvView shape={props.shape ?? "dense"} x={props.x} y={props.y} w={props.w} h={props.h}
      color={palette.surface2} alpha={props.alpha ?? 1}>
      <Show when={request()} keyed>
        {(uri) => (
          <TvView w={props.w} h={props.h} src={uri} fit="contain" color="#FFFFFF"
            onError={(error?: unknown) => {
              if (!native && !confirmImageFailure(uri, props.w, props.h, error)) return;
              rememberImageFailure(uri);
              setRevision(value => value + 1);
            }}
          />
        )}
      </Show>
      <Show when={!request()}>
        <Label w={props.w} centerY={props.h / 2} align="center" maxlines={1}
          size={props.size ?? Math.max(12, Math.round(props.h * 0.42))}
          font="Bricolage800" color={palette.muted} content={monogram()} />
      </Show>
    </TvView>
  );
}
