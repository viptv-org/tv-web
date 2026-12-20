/** @jsxImportSource @solidtv/solid */
import { Show } from "solid-js";
import { TvView } from "../../runtime";
import { icon, Label, palette } from "../visuals";
import { imagePixels, imageSource } from "../image-source";
import { programLine } from "./program-line";
import { liveTitle } from "./title";
import type { Channel, Program } from "../types";
import { CONTENT_WIDTH, LAYOUT } from "../layout";

/** Android TV live preview: 16:9 artwork on the left, channel and programme
 * metadata with the primary actions to its right. The guide below owns remote
 * focus, so this panel is the same at-a-glance header as KMP's LivePreview. */
export function LivePreview(props: {
  channel?: Channel;
  program?: Program;
  now: number;
}) {
  const title = () => liveTitle(props.channel?.card.title);
  const art = () =>
    props.program?.artwork ??
    props.channel?.card.landscape ??
    props.channel?.card.poster ??
    props.channel?.card.logo ??
    "";
  const channelLine = () =>
    [props.channel?.number, title(), props.channel?.favorite ? "Favourite" : undefined].filter(Boolean).join(" · ");
  const programTitle = () =>
    liveTitle(props.program?.title ?? props.channel?.card.subtitle ?? "Live");
  const sourceCount = () => props.channel?.source_count ?? 0;
  const infoX = LAYOUT.inset + 320 + 24;
  const infoWidth = CONTENT_WIDTH - 320 - 24;
  return <>
    <TvView shape="thumbnail" x={LAYOUT.inset} y={240} w={320} h={180} color={palette.surface}>
      <Show when={art()}>
        {(src) => (
          <TvView
            w={320}
            h={180}
            src={imageSource(src(), imagePixels(320), imagePixels(180), "cover")}
            fit="cover"
          />
        )}
      </Show>
      <Show when={!art()}>
        <Label
          w={320}
          centerY={90}
          align="center"
          size={64}
          font="Bricolage800"
          color={palette.muted}
          content={(title() || "TV").slice(0, 1).toUpperCase()}
        />
      </Show>
    </TvView>
    <Label
      x={infoX}
      y={240}
      size={20}
      font="Onest600"
      maxwidth={infoWidth}
      maxlines={1}
      color={palette.muted}
      content={channelLine()}
    />
    <Label
      x={infoX}
      y={268}
      size={30}
      font="Onest700"
      maxwidth={infoWidth}
      maxlines={1}
      content={programTitle()}
    />
    <Show when={props.program}>
      {(program) => (
        <Label
          x={infoX}
          y={310}
          size={18}
          font="Onest500"
          maxwidth={infoWidth}
          maxlines={1}
          color={palette.body}
          content={programLine(program().start_millis, program().end_millis, props.now)}
        />
      )}
    </Show>
    <Show when={props.program?.description}>
      <Label
        x={infoX}
        y={338}
        size={18}
        font="Onest500"
        maxwidth={infoWidth}
        maxlines={2}
        lineheight={1.3}
        color={palette.body}
        content={props.program!.description!}
      />
    </Show>
    <TvView shape="pill" x={infoX} y={396} w={156} h={44} color={palette.text}>
      <TvView x={20} y={13} w={18} h={18} src={icon("play", true, 0, "#111113")} />
      <Label x={48} centerY={22} size={18} font="Onest700" color="#111113" content="Watch" />
    </TvView>
    <Show when={sourceCount() > 1}>
      <TvView shape="pill" x={infoX + 168} y={396} w={210} h={44} color="#212124">
        <Label
          x={20}
          centerY={22}
          size={18}
          font="Onest600"
          content={`Sources (${sourceCount()})`}
        />
      </TvView>
    </Show>
  </>;
}
