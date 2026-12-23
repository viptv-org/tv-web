/** @jsxImportSource @solidtv/solid */
import { Show } from "solid-js";
import { TvView } from "../runtime";
import { Label, Logo, palette } from "./visuals";
import { TitleMetadata } from "./TitleMetadata";
import { sdfTextMetrics } from "./text-measure";
import { BRANDING_MOTION, homePreviewTop } from "./hero-layout";
import { reducedMotion } from "./motion";
import type { Card } from "./types";
import { LAYOUT } from "./layout";
import { titleLogoRequest } from "./image-source";

export function BrowsePreview(props: { card: Card; summaryBottom?: number; externalLogo?: boolean }) {
  /** The summary sits in the space between the navigation and the focused
   * row's shelf, not pinned to the top of a full-screen backdrop. */
  const summaryY = () => homePreviewTop(props.summaryBottom);
  const titleY = () => {
    const width = sdfTextMetrics("48px Onest700").measureText(
      props.card.title ?? "",
    ).width;
    const lines = Math.min(2, Math.max(1, Math.ceil(width / 1000)));
    return 120 - lines * 57.6;
  };
  return (
    <TvView x={LAYOUT.inset} y={summaryY()} transition={reducedMotion() ? undefined : BRANDING_MOTION}>
      <Show
        when={titleLogoRequest(props.card)}
        fallback={
          <Label
            y={titleY()}
            size={48}
            font="Onest700"
            lineheight={1.2}
            maxwidth={1000}
            maxlines={2}
            content={props.card.title}
          />
        }
      >
        <Show when={!props.externalLogo}>
          <Logo
            card={props.card}
            w={640}
            h={120}
            title={props.card.title}
            size={48}
            boxH={120}
            label={{
              y: titleY(),
              size: 48,
              font: "Onest700",
              lineheight: 1.2,
              maxwidth: 1000,
              maxlines: 2,
            }}
          />
        </Show>
      </Show>
      <TitleMetadata card={props.card} y={144} detail />
      <Label
        y={194}
        size={26}
        lineheight={1.45}
        maxwidth={700}
        maxlines={2}
        color={palette.body}
        content={props.card.description ?? ""}
      />
    </TvView>
  );
}
