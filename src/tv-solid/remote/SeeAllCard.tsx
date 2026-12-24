/** @jsxImportSource @solidtv/solid */
import { TvView } from "../runtime";
import { NameLabel } from "./NameLabel";
import { icon, Label, palette } from "./visuals";

const CIRCLE = 72;
const ARROW = 30;
const GAP = 14;
const LINE = 32;

export function SeeAllCard(props: { title: string; x: number; w: number; h: number; focused: boolean }) {
  const top = () => (props.h - CIRCLE - GAP - LINE) / 2;
  return (
    <TvView x={props.x} w={props.w} h={props.h + 80}>
      <TvView shape="catalogArt" w={props.w} h={props.h} color={palette.surface} />
      <TvView shape="pill" x={(props.w - CIRCLE) / 2} y={top()} w={CIRCLE} h={CIRCLE} color="rgba(244,242,238,.12)">
        <TvView x={(CIRCLE - ARROW) / 2} y={(CIRCLE - ARROW) / 2} w={ARROW} h={ARROW} src={icon("arrow")} />
      </TvView>
      <Label w={props.w} y={top() + CIRCLE + GAP} size={26} lineheight={LINE / 26} font="Onest600"
        maxlines={1} align="center" content="See all" />
      <TvView y={props.h + 14} w={props.w} h={66}>
        <NameLabel x={0} y={0} size={24} lineheight={1.2} font="Onest600" maxwidth={props.w}
          content={props.title} color={props.focused ? palette.text : palette.body} focused={props.focused} />
        <Label y={33} size={20} lineheight={1.3} maxwidth={props.w} maxlines={1} content="Browse and filter" color={palette.muted} />
      </TvView>
    </TvView>
  );
}
