/** @jsxImportSource @solidtv/solid */
import { TvView } from "../../runtime";
import { icon, Label, palette } from "../visuals";
import { sdfTextMetrics } from "../text-measure";
import type { LivePage } from "../types";
import { LAYOUT } from "../layout";

const TITLE = "Group:";
const titleWidth = Math.ceil(sdfTextMetrics("22px Onest600").measureText(TITLE).width);

export function LiveGroupSelector(props: { groups: LivePage["groups"]; group?: string; focused: boolean }) {
  return <>
    {(() => {
      const groupList = () => [
        { id: "all", label: "All" },
        ...props.groups,
      ];
      const label = () => {
        const index = props.group
          ? groupList().findIndex((group) => group.id === props.group)
          : 0;
        return groupList()[Math.max(0, index)]?.label ?? "All";
      };
      const width = () => {
        const valueWidth = Math.ceil(sdfTextMetrics("22px Onest600").measureText(label()).width);
        return Math.min(520, 24 + titleWidth + 8 + valueWidth + 10 + 22 + 20) + 8;
      };
      return (
        <TvView shape="pill"
          x={LAYOUT.inset}
          y={160}
          w={width()}
          h={56}
          color={props.focused ? palette.text : "#2A2A2E"}
        >
          <Label
            x={24}
            centerY={28}
            size={22}
            font="Onest600"
            content={TITLE}
            color={props.focused ? "#4A4945" : palette.muted}
          />
          <Label
            x={24 + titleWidth + 8}
            centerY={28}
            size={22}
            font="Onest600"
            maxwidth={width() - (24 + titleWidth + 8) - 56}
            maxlines={1}
            content={label()}
            color={props.focused ? "#111113" : palette.text}
          />
          <TvView
            x={width() - 44}
            y={17}
            w={22}
            h={22}
            src={icon("down", props.focused)}
          />
        </TvView>
      );
    })()}
  </>;
}
