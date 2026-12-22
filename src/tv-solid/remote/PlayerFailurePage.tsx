/** @jsxImportSource @solidtv/solid */
import { For, Show, createMemo } from "solid-js";
import { TvView, measureTvText } from "../runtime";
import { Label, icon, palette } from "./visuals";
import { buttonShadow } from "./button-shadow";
import { sdfTextMetrics } from "./text-measure";

export interface FailureAction {
  id: string;
  label: string;
  icon?: string;
  width: number;
}

const FRAME = { width: 1920, height: 1080 } as const;
const COLUMN = { center: 960, width: 1400, left: 260 } as const;
const ALERT = { size: 88, icon: 44 } as const;
const GAP = 18;
const ACTION_TOP_GAP = GAP + 18;
const ACTION = { height: 72, gap: 16 } as const;
const HEADLINE = { size: 48, line: 1.15, tracking: -0.96 } as const;
const BODY = { size: 28, line: 1.45 } as const;
const LABEL = { size: 26, icon: 28, iconGap: 12 } as const;

export const NOT_READY_ACTIONS: readonly FailureAction[] = [
  { id: "retry", label: "Try again", icon: "refresh", width: 380 },
  { id: "choose", label: "Choose another source", icon: "sliders", width: 380 },
  { id: "back", label: "Back", width: 200 },
];

function wrapLines(text: string, font: string, size: number, tracking: number, maxWidth: number): string[] {
  const measure = (value: string) =>
    measureTvText({ font, size, lineheight: 1, letterspacing: tracking, content: value, maxwidth: 10_000, maxlines: 1 }).w;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines.length ? lines : [""];
}

export function PlayerFailurePage(props: {
  headline: string;
  description: string;
  actions: readonly FailureAction[];
  selected: number;
}) {
  const layout = createMemo(() => {
    const headlineLines = wrapLines(props.headline, "Onest700", HEADLINE.size, HEADLINE.tracking, COLUMN.width);
    const bodyLines = wrapLines(props.description, "Onest", BODY.size, 0, COLUMN.width);
    const headlineLine = HEADLINE.size * HEADLINE.line;
    const bodyLine = BODY.size * BODY.line;
    const headlineHeight = headlineLines.length * headlineLine;
    const bodyHeight = bodyLines.length * bodyLine;
    const total = ALERT.size + GAP + headlineHeight + GAP + bodyHeight + ACTION_TOP_GAP + ACTION.height;
    const top = Math.round((FRAME.height - total) / 2);
    const headlineY = top + ALERT.size + GAP;
    const bodyY = headlineY + headlineHeight + GAP;
    const rowWidth = props.actions.reduce((sum, action) => sum + action.width, 0) +
      ACTION.gap * Math.max(0, props.actions.length - 1);
    let x = Math.round((FRAME.width - rowWidth) / 2);
    const xs = props.actions.map(action => {
      const value = x;
      x += action.width + ACTION.gap;
      return value;
    });
    return {
      top, headlineLines, bodyLines, headlineLine, bodyLine,
      headlineY, bodyY, bodyHeight,
      actionY: bodyY + bodyHeight + ACTION_TOP_GAP, xs,
    };
  });

  return (
    <TvView w={FRAME.width} h={FRAME.height} color={palette.bg}>
      <TvView shape="pill" x={COLUMN.center - ALERT.size / 2} y={layout().top}
        w={ALERT.size} h={ALERT.size} color="rgba(255,255,255,.12)">
        <TvView x={(ALERT.size - ALERT.icon) / 2} y={(ALERT.size - ALERT.icon) / 2}
          w={ALERT.icon} h={ALERT.icon} src={icon("alert", false, 2)} />
      </TvView>
      <For each={layout().headlineLines}>
        {(line, index) => (
          <Label x={COLUMN.left} y={layout().headlineY + index() * layout().headlineLine}
            w={COLUMN.width} align="center" size={HEADLINE.size} lineheight={HEADLINE.line}
            letterspacing={HEADLINE.tracking} font="Onest700" maxlines={1} content={line} />
        )}
      </For>
      <For each={layout().bodyLines}>
        {(line, index) => (
          <Label x={COLUMN.left} y={layout().bodyY + index() * layout().bodyLine}
            w={COLUMN.width} align="center" size={BODY.size} lineheight={BODY.line}
            maxlines={1} content={line} color={palette.muted} />
        )}
      </For>
      <For each={props.actions}>
        {(action, index) => (
          <FailureActionButton action={action} x={layout().xs[index()]} y={layout().actionY}
            focused={props.selected === index()} />
        )}
      </For>
    </TvView>
  );
}

function FailureActionButton(props: { action: FailureAction; x: number; y: number; focused: boolean }) {
  const labelWidth = createMemo(() =>
    Math.ceil(sdfTextMetrics(`${LABEL.size}px Onest700`).measureText(props.action.label).width));
  const contentWidth = () =>
    (props.action.icon ? LABEL.icon + LABEL.iconGap : 0) + labelWidth();
  const contentX = () =>
    Math.max(16, Math.round((props.action.width - contentWidth()) / 2));
  const ink = () => (props.focused ? "#111113" : palette.text);
  return (
    <TvView x={props.x} y={props.y} w={props.action.width} h={ACTION.height}>
      <Show when={props.focused}>
        <TvView x={-100} y={-100} w={props.action.width + 200} h={ACTION.height + 200}
          src={buttonShadow(props.action.width, ACTION.height, 12)} />
      </Show>
      <TvView shape="thumbnail" w={props.action.width} h={ACTION.height}
        color={props.focused ? palette.text : "rgba(255,255,255,.16)"}>
        <Show when={props.action.icon}>
          <TvView x={contentX()} y={(ACTION.height - LABEL.icon) / 2}
            w={LABEL.icon} h={LABEL.icon} src={icon(props.action.icon!, props.focused)} />
        </Show>
        <Label x={contentX() + (props.action.icon ? LABEL.icon + LABEL.iconGap : 0)}
          centerY={ACTION.height / 2} size={LABEL.size} font="Onest700"
          maxwidth={props.action.width - 32} maxlines={1}
          content={props.action.label} color={ink()} />
      </TvView>
    </TvView>
  );
}
