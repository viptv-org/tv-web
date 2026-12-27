/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { KeyedFor, TvView, measureTvText } from "../runtime";
import type { Item, Overlay } from "./app-types";
import type { Preferences } from "./types";
import { icon, Label, palette } from "./visuals";
import { captionCssColor, overlayCaptionStyle, resolveCaptionAppearance } from "./player/caption-backing";
import { isRokuRuntime } from "./roku-runtime";

const DETAIL_X = 640;
const DETAIL_TOP = 178;
const DETAIL_WIDTH = 650;
const DETAIL_HEIGHT = 848;
const ROW_HEIGHT = 76;
const GROUP_HEIGHT = 44;
const SAMPLE = { x: 1344, y: DETAIL_TOP + 46, w: 480, h: 270 };
const caption = "This is how your subtitles look.";
type SettingsPresentation = Omit<Item, "run">;

export function SubtitleSample(props: { preferences?: Preferences["preferences"] }) {
  const style = createMemo(() => {
    const resolved = resolveCaptionAppearance(undefined, props.preferences ?? {});
    return overlayCaptionStyle({
      fontScale: resolved.fontScale * 0.85,
      textColor: captionCssColor(resolved.textColor),
      backgroundColor: resolved.backing.kind === "box" ? captionCssColor(resolved.backing.color) : undefined,
      edgeStyle: resolved.edge, lift: resolved.lift,
    });
  });
  const measurement = createMemo(() => measureTvText({ content: caption, size: style().fontSize, font: "Onest600",
    maxwidth: 428, maxlines: 2, lineheight: 1.2 }));
  const boxHeight = () => Math.min(SAMPLE.h - 24, measurement().h + 24);
  const center = () => Math.max(boxHeight() / 2 + 12, Math.min(214 - SAMPLE.h * style().lift, SAMPLE.h - boxHeight() / 2 - 12));
  const backingWidth = () => Math.min(456, measurement().w + 28);
  return <>
    <Label x={SAMPLE.x} y={DETAIL_TOP} size={21} font="Onest700" color={palette.muted} content="Preview" />
    <TvView {...SAMPLE} shape="row" color="#53525B">
      <TvView x={3} y={3} w={474} h={132} color="#63616D" />
      <TvView x={3} y={135} w={474} h={132} color="#44434D" />
      <Show when={style().boxColor}>
        <TvView x={(SAMPLE.w - backingWidth()) / 2} y={center() - boxHeight() / 2}
          w={backingWidth()} h={boxHeight()} color={style().boxColor!} />
      </Show>
      <For each={style().layers}>
        {layer => <Label x={16 + layer.x * style().fontSize} centerY={center() + layer.y * style().fontSize}
          w={448} size={style().fontSize} maxwidth={428} maxlines={2} lineheight={1.2} align="center" font="Onest600"
          color={layer.kind === "text" ? style().textColor : "#000000"} content={caption} />}
      </For>
    </TvView>
  </>;
}

function visibleSettingsRows(items: readonly SettingsPresentation[], focus: number) {
  let first = Math.max(0, Math.min(focus, items.length - 1));
  let pixels = items.length ? ROW_HEIGHT + (items[first].section ? GROUP_HEIGHT : 0) : 0;
  while (first > 0) {
    const previous = items[first - 1];
    const add = (previous.passive ? 52 : ROW_HEIGHT) +
      (previous.section === items[first].section ? 0 : previous.section ? GROUP_HEIGHT : 0);
    if (pixels + add > DETAIL_HEIGHT) break;
    pixels += add;
    first--;
  }
  let y = 0;
  const rows: { item: SettingsPresentation; index: number; y: number; section?: string }[] = [];
  for (let index = first; index < items.length; index++) {
    const item = items[index];
    const section = item.section !== items[index - 1]?.section || index === first ? item.section : undefined;
    if (section) y += GROUP_HEIGHT;
    const height = item.passive ? 52 : ROW_HEIGHT;
    if (y + height > DETAIL_HEIGHT) break;
    rows.push({ item, index, y, section });
    y += height;
  }
  return rows;
}

export function SubtitleSettingsContent(props: {
  items: readonly SettingsPresentation[];
  focused: boolean;
  selected: number;
  preferences?: Preferences["preferences"];
  active?: boolean;
}) {
  const rows = createMemo(() => visibleSettingsRows(props.items, props.focused ? props.selected : 0));
  const [rowBudget, setRowBudget] = createSignal(isRokuRuntime ? 0 : Number.MAX_SAFE_INTEGER);
  const [previewReady, setPreviewReady] = createSignal(!isRokuRuntime);
  if (isRokuRuntime) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    createEffect(() => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (props.active === false) return;
      const total = rows().length;
      const budget = rowBudget();
      const preview = previewReady();
      if (budget >= total && preview) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (!previewReady() && rowBudget() >= 2) {
          setPreviewReady(true);
          return;
        }
        if (rowBudget() < total) {
          setRowBudget(value => Math.min(total, value + 1));
          return;
        }
        if (!previewReady()) setPreviewReady(true);
      }, 0);
    });
    onCleanup(() => {
      if (timer !== undefined) clearTimeout(timer);
    });
  }
  const visibleRows = createMemo(() => {
    const list = rows();
    if (!isRokuRuntime || rowBudget() >= list.length) return list;
    return list.filter((row, index) =>
      index < rowBudget() || (props.focused && row.index === props.selected));
  });
  return <>
    <KeyedFor each={visibleRows()} keyOf={row => row.item.id}>
      {row => <>
        <Show when={row().section}>
          <Label x={DETAIL_X} y={DETAIL_TOP + row().y - GROUP_HEIGHT + 8} size={23} font="Onest700"
            color={palette.muted} content={row().section!} />
        </Show>
        <SettingsRow x={DETAIL_X} y={DETAIL_TOP + row().y} item={row().item} focused={props.focused && row().index === props.selected} />
      </>}
    </KeyedFor>
    <Show when={previewReady()}>
      <SubtitleSample preferences={props.preferences} />
    </Show>
  </>;
}

function SettingsRow(props: { x: number; y: number; item: SettingsPresentation; focused: boolean }) {
  const detail = () => props.item.error ?? props.item.description;
  const selected = () => props.item.value === "✓";
  const top = () => props.item.passive ? 26 : detail() ? 25 : 35;
  const labelLeft = () => selected() ? 54 : 20;
  const controlRight = () => props.item.chevron ? 45 : 24;
  const cell = createMemo(() => {
    const available = DETAIL_WIDTH - labelLeft() - controlRight();
    if (!props.item.pending && (!props.item.value || selected())) return { label: available, value: 0 };
    const width = (content: string, size: number, font: string) => measureTvText({ content, size, font, maxlines: 1 }).w;
    const label = width(props.item.label, 24, "Onest600");
    const value = width(props.item.pending ? "…" : props.item.value ?? "", 22, "Onest");
    const gap = 20;
    const target = Math.min(available * 0.6, Math.max(118, value + 4), Math.max(118, available - label - gap));
    return { label: available - gap - target, value: target };
  });
  return <TvView x={props.x} y={props.y} w={DETAIL_WIDTH} h={props.item.passive ? 48 : 70} shape="settingsRow"
    color={props.focused ? palette.text : props.item.passive ? "rgba(0,0,0,0)" : palette.surface}>
    <Show when={selected()}>
      <TvView x={16} centerY={35} w={24} h={24} src={icon("check", props.focused)} />
    </Show>
    <Label x={labelLeft()} centerY={top()} size={props.item.passive ? 20 : 24} font="Onest600"
      maxwidth={cell().label} maxlines={1} content={props.item.label}
      color={props.focused ? "#111113" : props.item.disabled || props.item.passive ? palette.muted : palette.text} />
    <Show when={detail()}>
      <Label x={selected() ? 54 : 20} centerY={50} size={17} maxlines={1} maxwidth={DETAIL_WIDTH - 42}
        content={detail()!} color={props.focused ? "#4A4945" : props.item.error ? "#FFB2A8" : palette.muted} />
    </Show>
    <Show when={props.item.pending || (props.item.value && !selected())}>
      <Label x={DETAIL_WIDTH - controlRight() - cell().value} centerY={top()} w={cell().value} align="right" size={22} maxlines={1}
        content={props.item.pending ? "…" : props.item.value!} color={props.focused ? "#111113" : palette.muted} />
    </Show>
    <Show when={props.item.chevron}>
      <TvView x={616} centerY={top()} w={18} h={18} src={icon("chevron", props.focused)} />
    </Show>
  </TvView>;
}

export function SubtitleSettingsChoices(props: { dialog: Extract<Overlay, { kind: "choices" | "confirm" }>; selected: number }) {
  const first = () => Math.max(0, props.selected - 8);
  return <TvView x={614} y={168} w={704} h={864} shape="row" color={palette.bg}>
    <Label x={26} y={16} size={31} font="Onest700" maxwidth={650} maxlines={1} content={props.dialog.title} />
    <For each={props.dialog.items.slice(first(), first() + 9)}>
      {(item, index) => <SettingsRow x={26} y={72 + index() * ROW_HEIGHT} item={item} focused={index() + first() === props.selected} />}
    </For>
  </TvView>;
}
