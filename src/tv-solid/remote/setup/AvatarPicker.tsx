/** @jsxImportSource @solidtv/solid */
import { createMemo, For, Index, Show } from "solid-js";
import { TvView } from "../../runtime";
import { icon, Label, outline, palette } from "../visuals";
import { sdfTextMetrics } from "../text-measure";
import { LAYOUT } from "../layout";
import { avatarSource, avatarWorlds } from "./avatar-catalog";
import {
  cellChoice, chipWindow, pagerLabel, pageSize, pickerHeader, PICKER_COLUMNS, type PagerAction, type PickerState,
} from "./avatar-picker";

const TILE = 176;
const GAP = 24;
const GRID_X = (1920 - (PICKER_COLUMNS * TILE + (PICKER_COLUMNS - 1) * GAP)) / 2;
const GRID_Y = 336;
const CHIP_Y = 244;
const CHIP_H = 60;
const CHIP_GAP = 12;
const CHIP_VIEW = LAYOUT.rightEdge - LAYOUT.inset;
const PAGER_Y = 932;
const PAGER_H = 64;
const LABELS: Record<PagerAction, string> = { previous: "Previous", next: "Next", skip: "Skip", done: "Done" };

let fades: [ImageData, ImageData] | undefined;
const isRokuHost = () => typeof (globalThis as { __SolidTVRokuRenderer?: unknown }).__SolidTVRokuRenderer !== "undefined";
function chipFade(left: boolean) {
  if (isRokuHost()) return "pkg:/assets/gradient-alpha-h.png";
  if (!fades) {
    const make = (fromLeft: boolean) => {
      const image = new ImageData(96, CHIP_H);
      for (let y = 0; y < CHIP_H; y++)
        for (let x = 0; x < 96; x++) {
          const i = (y * 96 + x) * 4;
          image.data[i] = 11; image.data[i + 1] = 11; image.data[i + 2] = 12;
          image.data[i + 3] = Math.round((fromLeft ? 1 - x / 95 : x / 95) * 255);
        }
      return image;
    };
    fades = [make(true), make(false)];
  }
  return fades[left ? 0 : 1];
}

const chipWidth = (name: string) => Math.ceil(sdfTextMetrics("24px Onest600").measureText(name).width) + 48;
const pagerWidth = (action: PagerAction) => Math.ceil(sdfTextMetrics("24px Onest700").measureText(LABELS[action]).width) + (action === "previous" || action === "next" ? 92 : 64);

export function AvatarPicker(props: { state: PickerState; title?: string }) {
  const widths = createMemo(() => avatarWorlds.map((world) => chipWidth(world.name)));
  const chips = createMemo(() => chipWindow(widths(), props.state.world, CHIP_VIEW, CHIP_GAP));
  const cells = createMemo(() => Array.from({ length: pageSize(props.state.world, props.state.page) }, (_, i) => i));
  const marked = (cell: number) => {
    const choice = cellChoice(props.state, cell);
    return choice.style === props.state.marked.style && choice.choice === props.state.marked.choice;
  };
  const nav = createMemo(() => props.state.actions.filter((action) => action === "previous" || action === "next"));
  const finish = createMemo(() => props.state.actions.filter((action) => action === "skip" || action === "done"));
  const label = () => pagerLabel(props.state);
  const labelWidth = () => Math.ceil(sdfTextMetrics("24px Onest600").measureText(label()).width);
  const navLayout = createMemo(() => {
    const previous = pagerWidth("previous"), next = pagerWidth("next");
    const total = previous + 32 + labelWidth() + 32 + next;
    const left = finish().length ? LAYOUT.inset : (1920 - total) / 2;
    return { previous: left, label: left + previous + 32, next: left + previous + 32 + labelWidth() + 32 };
  });
  const finishX = (index: number) => {
    const list = finish();
    let x = LAYOUT.rightEdge;
    for (let i = list.length - 1; i >= index; i--) x -= pagerWidth(list[i]!) + (i < list.length - 1 ? 16 : 0);
    return x;
  };
  const pagerFocused = (action: PagerAction) =>
    props.state.region === "pager" && props.state.actions[props.state.pager] === action;
  function PagerButton(button: { action: PagerAction; x: number; primary?: boolean }) {
    const focused = () => pagerFocused(button.action);
    const glyph = button.action === "previous" ? "back" : button.action === "next" ? "chevron" : undefined;
    return (
      <TvView shape="pill" x={button.x} y={PAGER_Y} w={pagerWidth(button.action)} h={PAGER_H}
        color={focused() ? palette.text : button.primary ? "rgba(255,255,255,.24)" : "rgba(255,255,255,.12)"}>
        <Show when={glyph === "back"}>
          <TvView x={24} y={20} w={24} h={24} src={icon("back", focused(), 2.4)} />
        </Show>
        <Label x={glyph === "back" ? 60 : 32} centerY={PAGER_H / 2} size={24} font="Onest700"
          color={focused() ? "#111113" : palette.text} content={LABELS[button.action]} />
        <Show when={glyph === "chevron"}>
          <TvView x={pagerWidth(button.action) - 48} y={20} w={24} h={24} src={icon("chevron", focused(), 2.4)} />
        </Show>
      </TvView>
    );
  }
  return (
    <TvView w={1920} h={1080} color={palette.bg}>
      <Label x={LAYOUT.inset} y={96} size={56} font="Onest700" letterspacing={-1.12} content={props.title ?? "Choose an avatar"} />
      <Label x={LAYOUT.inset} y={176} size={26} lineheight={1.45} color={palette.muted} content={pickerHeader()} />
      <TvView x={LAYOUT.inset} y={CHIP_Y} w={CHIP_VIEW} h={CHIP_H} clipping>
        <TvView x={-chips().offset}>
          <Index each={avatarWorlds}>
            {(world, i) => {
              const focused = () => props.state.region === "chips" && props.state.world === i;
              const current = () => props.state.world === i;
              return (
                <TvView shape="pill" x={chips().offsets[i] ?? 0} w={widths()[i] ?? 0} h={CHIP_H}
                  color={focused() ? palette.text : current() ? "rgba(255,255,255,.24)" : "rgba(255,255,255,.08)"}>
                  <Label w={widths()[i] ?? 0} centerY={CHIP_H / 2} align="center" size={24} font="Onest600"
                    color={focused() ? "#111113" : current() ? palette.text : palette.muted} content={world().name} />
                </TvView>
              );
            }}
          </Index>
        </TvView>
        <Show when={chips().fadeLeft}>
          <TvView w={96} h={CHIP_H} src={chipFade(true)} tint={palette.bg} rotation={isRokuHost() ? Math.PI : 0} />
        </Show>
        <Show when={chips().fadeRight}>
          <TvView x={CHIP_VIEW - 96} w={96} h={CHIP_H} src={chipFade(false)} tint={palette.bg} />
        </Show>
      </TvView>
      <For each={cells()}>
        {(cell) => {
          const x = GRID_X + (cell % PICKER_COLUMNS) * (TILE + GAP);
          const y = GRID_Y + Math.floor(cell / PICKER_COLUMNS) * (TILE + GAP);
          const focused = () => props.state.region === "grid" && props.state.cell === cell;
          return (
            <TvView x={x} y={y}>
              <TvView shape="avatar" w={TILE} h={TILE} color={palette.surface} clipping>
                <TvView shape="avatar" w={TILE} h={TILE} fit="cover" src={avatarSource(cellChoice(props.state, cell))} />
              </TvView>
              <Show when={focused()}>
                <TvView x={-8} y={-8} w={TILE + 16} h={TILE + 16} src={outline(TILE + 16, TILE + 16, 48, 4, "#FFFFFF")} />
              </Show>
              <Show when={marked(cell)}>
                <TvView shape="pill" x={TILE - 44} y={-4} w={48} h={48} color={palette.accent}>
                  <TvView x={12} y={12} w={24} h={24} src={icon("check", true, 3)} />
                </TvView>
              </Show>
            </TvView>
          );
        }}
      </For>
      <Show when={nav().includes("previous")}>
        <PagerButton action="previous" x={navLayout().previous} />
      </Show>
      <Label x={navLayout().label} centerY={PAGER_Y + PAGER_H / 2} size={24} font="Onest600" color={palette.muted} content={label()} />
      <Show when={nav().includes("next")}>
        <PagerButton action="next" x={navLayout().next} />
      </Show>
      <Index each={finish()}>
        {(action, i) => <PagerButton action={action()} x={finishX(i)} primary={action() === "done"} />}
      </Index>
    </TvView>
  );
}
