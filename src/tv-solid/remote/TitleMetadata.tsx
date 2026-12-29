/** @jsxImportSource @solidtv/solid */
import { createMemo, Index, Show } from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, outline, palette } from "./visuals";
import { letterSpacingSupported, sdfTextMetrics } from "./text-measure";
import type { Card } from "./types";

/** Lay out the producer's ordered display parts; no metadata/quality policy. */
export function TitleMetadata(props: {
  card: Card;
  y: number;
  detail?: boolean;
  featured?: boolean;
}) {
  const layout = createMemo(() => {
    let context = sdfTextMetrics("24px Onest500");
    const parts = props.detail
      ? props.card.view?.metadata_parts
      : props.card.view?.hero_metadata_parts;
    let x = 0;
    const text: { value: string; x: number; separator: boolean }[] = [];
    const genres = props.card.metadata?.genres ?? [];
    const rating = props.featured && parts?.find(part => part.startsWith("★"));
    const values = props.featured ? [
      ...(parts ?? []).filter(part => part !== rating && !genres.includes(part)),
      ...((parts ?? []).some(part => genres.includes(part)) ? [genres.slice(0, 3).join(" / ")] : []),
    ] : parts ?? [];
    for (const [i, value] of values.entries()) {
      if (i) {
        text.push({ value: "·", x, separator: true });
        x += context.measureText("·").width + 12;
      }
      text.push({ value, x, separator: false });
      x += context.measureText(value).width + 12;
    }
    if (rating && text.length) {
      text.push({ value: "·", x, separator: true });
      x += context.measureText("·").width + 12;
    }
    const score = rating ? { x, value: rating.slice(1).trim() } : undefined;
    const star = typeof (globalThis as any).__SolidTVRokuRenderer === "undefined";
    if (score) x += (star ? 30 : 0) + context.measureText(score.value).width + 12;
    if (text.length) x += 18; // 6px spacer and the second flex gap before badges.
    // One shared context: retarget it to the badge font and its CSS spacing
    // before the badge pass, exactly as the per-component canvas did.
    context = sdfTextMetrics("18px Onest700", 0.36);
    const native = letterSpacingSupported();
    const badges = (props.card.view?.hero_badges ?? []).map((badge) => {
      const width =
        context.measureText(badge.label).width +
        (native ? 0 : Array.from(badge.label).length * 0.36) +
        16;
      const value = { ...badge, x, width };
      x += width + 12;
      return value;
    });
    return { text, badges, score, star };
  });
  return (
    <TvView y={props.y} w={1100} h={30}>
      <Index each={layout().text}>
        {(part) => (
          <Label
            x={part().x}
            centerY={15}
            size={24}
            font="Onest500"
            maxlines={1} maxwidth={1100}
            color={part().separator ? "#8F8D89" : palette.body}
            content={part().value}
          />
        )}
      </Index>
      <Show when={layout().score}>{score => (
        <TvView x={score().x} h={30}>
          <Show when={layout().star}>
            <TvView y={3} w={24} h={24} src={icon("star", false, 0, palette.accent)} />
          </Show>
          <Label x={layout().star ? 30 : 0} centerY={15} font="Onest500" size={24} maxlines={1} maxwidth={95} color={palette.body} content={score().value} />
        </TvView>
      )}</Show>
      <Index each={layout().badges}>
        {(badge) => (
          <TvView x={badge().x} w={badge().width} h={30}>
            <TvView
              w={badge().width}
              h={30}
              src={outline(badge().width, 30, 5, 1.5, "#F4F2EE", 0.55)}
            />
            <Label
              x={8}
              centerY={15}
              size={18}
              font="Onest700"
              letterspacing={0.36}
              color={palette.body}
              content={badge().label}
            />
          </TvView>
        )}
      </Index>
    </TvView>
  );
}
