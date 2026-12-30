/** @jsxImportSource @solidtv/solid */
import { createMemo, createSelector, For, Show } from "solid-js";
import { textScale, tvColor, TvView } from "../runtime";
import type { ElementNode } from "@solidtv/solid";
import type { Node } from "@solidtv/renderer";
import { createFocusLayer } from "../platform/navigation-layer";
import { icon, Label, outline, palette, topBarGradient } from "./visuals";
import { profileAvatar as resolveAvatar } from "./setup/avatar-catalog";
import { imagePixels, imageSource } from "./image-source";
import { sdfTextMetrics } from "./text-measure";
import type { NavigationItem } from "./navigation-model";
import { FRAME, LAYOUT } from "./layout";
import type { Profile } from "./types";
import type { Screen } from "./app-types";

const navFocus = "#212124";
const navMark = { x: 18, y: 49, h: 3 };
const navTop = 38;
const navHeight = 56;

export function TopNavigation(props: { items: readonly NavigationItem[]; screen: Screen; selected?: number; profile?: Profile; fontReady: boolean; covered?: boolean }) {
  const labels = new WeakMap<NavigationItem, ElementNode>();
  const borders = new WeakMap<NavigationItem, ElementNode>();
  const profileAvatar = createMemo(() => props.profile ? resolveAvatar(props.profile) : undefined);
  const layout = createMemo(() => {
    props.fontReady;
    let x = 300;
    return props.items.map((nav) => {
      if (nav.id === "profiles") return { x: 1768, w: 56, text: 0 };
      if (nav.id === "search") {
        const box = { x, w: 56, text: 0 };
        x += 56 + 8;
        return box;
      }
      const context = sdfTextMetrics("26px Onest500");
      context.font = `26px ${props.screen === nav.id ? "Onest700" : "Onest500"}`;
      const text = Math.ceil(context.measureText(nav.label).width);
      const box = { x, w: text + navMark.x * 2, text };
      x += box.w + 8;
      return box;
    });
  });
  const { projected } = createFocusLayer("tv-nav-layer", navTop, navHeight, () => props.selected, () => !!props.covered, () => {
    const boxes = layout(), items = props.items, screen = props.screen;
    textScale();
    return () => items.map((item, i) => ({
      x: boxes[i].x, w: boxes[i].w, ink: tvColor(palette.text),
      underline: item.id === screen ? { ...navMark, w: boxes[i].text } : undefined,
      background: boxes[i].text ? tvColor(navFocus) : undefined, text: labels.get(item),
      texture: (borders.get(item)!.lng as Node).texture!,
    }));
  });
  const focused = createSelector(() => projected() ? undefined : props.selected);
  return <TvView w={FRAME.width} h={LAYOUT.topBand} atlasGroup="chrome">
    <TvView w={FRAME.width} h={LAYOUT.topBand} src={topBarGradient()} fit="cover" />
    <TvView shape="brand"
      x={LAYOUT.inset}
      y={44}
      w={44}
      h={44}
      color={palette.accent}
    >
      <Label
        w={44}
        centerY={22}
        align="center"
        size={28}
        font="Bricolage800"
        content="V"
        color="#15130F"
      />
    </TvView>
    <Label
      x={152}
      centerY={66}
      font="Bricolage800"
      size={32}
      letterspacing={-0.96}
      content="VIPTV"
    />
    <For each={props.items}>
      {(nav, index) => (
        <TvView shape={nav.id === "search" || nav.id === "profiles" ? "pill" : "dense"}
          x={layout()[index()].x}
          y={navTop}
          w={layout()[index()].w}
          h={navHeight}
          color={
            focused(index()) &&
            nav.id !== "search" &&
            nav.id !== "profiles"
              ? navFocus
              : "rgba(0,0,0,0)"
          }
        >
          <Show when={nav.id === "search"}>
            <TvView
              x={13}
              y={13}
              w={30}
              h={30}
              src={icon(
                "search",
                false,
                2.2,
                palette.text,
              )}
            />
          </Show>
          <Show when={nav.id === "profiles"}>
            <TvView shape="pill"
              x={-2}
              y={-2}
              w={60}
              h={60}
              color="#212124"
            />
            <TvView w={56} h={navHeight}>
              <Show when={profileAvatar()} fallback={<Label
                w={56}
                centerY={28}
                align="center"
                size={26}
                font="Onest700"
                content={
                  (
                    props.profile?.name ?? "?"
                  )
                    .slice(0, 1)
                    .toUpperCase()
                }
              />}>
                {(src) => (
                  <TvView shape="pill"
                    w={56}
                    h={navHeight}
                    src={imageSource(src(), imagePixels(56), imagePixels(56))}
                    fit="cover"
                  />
                )}
              </Show>
            </TvView>
          </Show>
          <Show when={nav.id !== "search" && nav.id !== "profiles"}>
            <Label
              x={navMark.x}
              centerY={28}
              size={26}
              nodeRef={(node: ElementNode) => labels.set(nav, node)}
              font={props.screen === nav.id ? "Onest700" : "Onest500"}
              maxwidth={layout()[index()].text}
              maxlines={1}
              content={nav.label}
              color={
                props.screen === nav.id ||
                (focused(index()))
                  ? palette.text
                  : palette.body
              }
            />
            <TvView
              show={props.screen === nav.id}
              x={navMark.x}
              y={navMark.y}
              w={layout()[index()].text}
              h={navMark.h}
              color={palette.text}
            />
          </Show>
          <TvView
            show={focused(index())}
            nodeRef={(node: ElementNode) => borders.set(nav, node)}
            w={layout()[index()].w}
            h={navHeight}
            src={outline(layout()[index()].w, navHeight, nav.id === "search" || nav.id === "profiles" ? navHeight / 2 : 8, 3, palette.text)}
          />
        </TvView>
      )}
    </For>

  </TvView>;
}
