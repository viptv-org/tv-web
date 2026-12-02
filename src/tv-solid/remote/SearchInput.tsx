/** @jsxImportSource @solidtv/solid */
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, palette } from "./visuals";
import { sdfTextMetrics } from "./text-measure";
import { LAYOUT } from "./layout";

export const searchLetters = "abcdefghijklmnopqrstuvwxyz1234567890".split("");

export function SearchInput(props: {
  value: string;
  index: number;
  focused: boolean;
}) {
  const [pulse, setPulse] = createSignal(false);
  createEffect(() => {
    if (
      !props.focused ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPulse(false);
      return;
    }
    const timer = setInterval(() => setPulse((value) => !value), 500);
    onCleanup(() => clearInterval(timer));
  });
  // Only the visible tail needs a glyph texture. The submitted query is intact.
  const tail = () => {
    const characters = Array.from(props.value);
    const context = sdfTextMetrics("32px Onest500");
    let start = 0;
    while (
      start < characters.length &&
      context.measureText(characters.slice(start).join("")).width > 426
    )
      start++;
    return characters.slice(start).join("");
  };
  const width = createMemo(() => {
    const context = sdfTextMetrics("32px Onest500");
    return context.measureText(tail()).width;
  });
  return (
    <>
      <TvView shape="field"
        x={LAYOUT.inset}
        y={140}
        w={520}
        h={72}
        color="#212124"
      >
        <TvView x={20} y={22} w={28} h={28} src={icon("search", false, 2.2)} />
        <TvView x={62} w={438} h={72} clipping>
          <Label
            x={Math.min(0, 430 - width())}
            centerY={36}
            size={32}
            font="Onest500"
            maxwidth={438}
            maxlines={1}
            content={props.value ? tail() : "Search…"}
            color={props.value ? palette.text : palette.muted}
          />
          <Show when={props.focused}>
            <TvView
              x={props.value ? Math.min(432, width() + 4) : 0}
              y={17}
              w={3}
              h={38}
              alpha={pulse() ? 0.35 : 1}
              scale={pulse() ? 0.8 : 1}
              color={palette.accent}
            />
          </Show>
        </TvView>
      </TvView>
      <TvView x={LAYOUT.inset} y={236}>
        <For each={["space", "delete", ...searchLetters]}>
          {(value, index) => {
            const selected = () => props.focused && props.index === index();
            return (
              <TvView shape="dense"
                x={index() < 2 ? index() * 264 : ((index() - 2) % 6) * 88}
                y={index() < 2 ? 0 : (1 + Math.floor((index() - 2) / 6)) * 76}
                w={index() < 2 ? 254 : 80}
                h={68}
                color={selected() ? palette.text : "#212124"}
              >
                <Show
                  when={index() < 2}
                  fallback={
                    <Label
                      w={80}
                      centerY={34}
                      align="center"
                      size={28}
                      font="Onest600"
                      content={value}
                      color={selected() ? "#111113" : palette.text}
                    />
                  }
                >
                  <Show
                    when={value === "space"}
                    fallback={<TvView x={113} y={20} w={28} h={28} src={icon(value, selected(), 2.2)} />}
                  >
                    {/* The space glyph is a two-pixel line, which reads as an
                        empty key at TV distance; the word does not. */}
                    <Label
                      w={254}
                      centerY={34}
                      align="center"
                      size={22}
                      font="Onest600"
                      content="Space"
                      color={selected() ? "#111113" : palette.text}
                    />
                  </Show>
                </Show>
              </TvView>
            );
          }}
        </For>
      </TvView>
    </>
  );
}
