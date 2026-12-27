/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, For, Index, Show } from "solid-js";
import { TvView } from "../runtime";
import { icon, Label, navIcon, outline, palette } from "./visuals";
import { NameLabel } from "./NameLabel";
import { LAYOUT } from "./layout";
import { SETTINGS_RAIL, settingsRailLayout } from "./settings/groups";
import { tokens } from "../../theme/viptv-tokens.generated";
import { Loading } from "./Skeleton";
import { SubtitleSettingsContent } from "./SubtitleSettingsView";
import type { Item } from "./app-types";
import type { Preferences } from "./types";
import { settingsSkeleton } from "./skeleton-shapes";
import { isRokuRuntime } from "./roku-runtime";

type SettingsViewProps = {
  tabs: readonly string[];
  tab: number;
  items: readonly Omit<Item, "run">[];
  preferences?: Preferences["preferences"];
  zone: string;
  column: number;
  waiting: boolean;
};

type GenericSettingsContentProps = {
  items: readonly Omit<Item, "run">[];
  zone: string;
  column: number;
  waiting: boolean;
};

function GenericSettingsContent(props: GenericSettingsContentProps) {
  const windowStart = () =>
    props.zone === "settings-content" ? Math.max(0, props.column - 5) : 0;
  return (
    <Loading when={props.waiting} blocks={settingsSkeleton()}>
      <Index each={props.items.slice(windowStart(), windowStart() + 7)}>
        {(item, i) => {
          const focused = () =>
            props.zone === "settings-content" &&
            props.column === i + windowStart();
          return (
          <TvView shape="settingsRow"
            x={640}
            y={220 + i * 108}
            w={1184}
            h={96}
            color={focused() ? palette.text : palette.surface}
          >
            <NameLabel
              x={28}
              centerY={item().description ? 32 : 48}
              size={26}
              font="Onest600"
              maxwidth={730}
              content={item().label}
              color={focused() ? "#111113" : palette.text}
              focused={focused()}
            />
            <Label
              x={28}
              y={57}
              size={20}
              maxwidth={900}
              maxlines={1}
              content={(item().description ?? "").replace(
                /^★\s*/,
                "e.g. ",
              )}
              color={focused() ? "#4A4945" : palette.muted}
            />
            <Show when={item().toggle !== undefined}>
              <TvView shape="pill"
                x={1088}
                centerY={48}
                w={68}
                h={38}
                color={item().toggle ? palette.accent : "#494949"}
              >
                <TvView shape="pill"
                  x={item().toggle ? 34 : 4}
                  y={4}
                  w={30}
                  h={30}
                  color={item().toggle ? palette.bg : palette.text}
                />
              </TvView>
            </Show>
            <Show when={item().swatches}>
              {(colors: () => string[]) => (
                <For each={colors()}>
                  {(swatch, index) => (
                    <TvView shape="pill"
                      x={926 + index() * 62}
                      centerY={48}
                      w={44}
                      h={44}
                      color={swatch}
                    >
                      <Show when={swatch === item().value && focused()}>
                        <TvView
                          x={-6}
                          y={-6}
                          w={56}
                          h={56}
                          src={outline(56, 56, 28, 3, "#F4F2EE")}
                        />
                        <TvView
                          x={-3}
                          y={-3}
                          w={50}
                          h={50}
                          src={outline(50, 50, 25, 3, "#0B0B0C")}
                        />
                      </Show>
                    </TvView>
                  )}
                </For>
              )}
            </Show>
            <Show when={item().toggle === undefined && !item().swatches}>
              <Label
                x={760}
                centerY={48}
                w={item().chevron ? 360 : 390}
                align="right"
                size={24}
                maxlines={1}
                content={item().value ?? (item().chevron ? "" : "›")}
                color={focused() ? "#111113" : palette.muted}
              />
              <Show when={item().chevron}>
                <TvView
                  x={1128}
                  centerY={48}
                  w={24}
                  h={24}
                  src={icon(
                    "chevron",
                    focused(),
                    2.2,
                    focused() ? "#4A4945" : "#B6B4AF",
                  )}
                />
              </Show>
            </Show>
          </TvView>
          );
        }}
      </Index>
    </Loading>
  );
}

export function SettingsView(props: SettingsViewProps) {
  const rail = createMemo(() => settingsRailLayout(props.tabs));
  const subtitleActive = () => props.tabs[props.tab] === "Subtitles & audio";
  const [subtitleMounted, setSubtitleMounted] = createSignal(subtitleActive());
  createEffect(() => {
    if (subtitleActive()) setSubtitleMounted(true);
  });
  const genericItems = createMemo<readonly Omit<Item, "run">[]>(
    (previous) => (subtitleActive() ? previous : props.items),
    props.items,
  );
  const genericColumn = createMemo<number>(
    (previous) => (subtitleActive() ? previous : props.column),
    props.column,
  );
  const subtitleItems = createMemo<readonly Omit<Item, "run">[]>(
    (previous) => (subtitleActive() ? props.items : previous),
    props.items,
  );
  const subtitleColumn = createMemo<number>(
    (previous) => (subtitleActive() ? props.column : previous),
    props.column,
  );
  return <>
    <TvView shape="drawerLeft" w={560} h={1080} color={palette.surface} />
    <Label
      x={LAYOUT.inset}
      y={96}
      size={44}
      font="Onest700"
      content="Settings"
    />
    <For each={rail().labels}>
      {(group) => (
        <Label
          x={96}
          y={group.y}
          size={18}
          font="Onest700"
          letterspacing={1.44}
          content={group.text}
          color={tokens["color.text.tertiary"]}
        />
      )}
    </For>
    <For each={props.tabs}>
      {(tab, i) => (
        <TvView shape="row"
          x={72}
          y={rail().rows[i()]}
          w={440}
          h={SETTINGS_RAIL.rowHeight}
          color={
            props.tab === i() && props.zone === "settings-nav"
              ? palette.text
              : props.tab === i()
                ? "#333333"
                : "rgba(0,0,0,0)"
          }
        >
          <TvView
            x={24}
            centerY={SETTINGS_RAIL.rowHeight / 2}
            w={28}
            h={28}
            src={navIcon(
              tab,
              props.tab === i() && props.zone === "settings-nav",
              props.tab === i(),
            )}
          />
          <Label
            x={70}
            centerY={SETTINGS_RAIL.rowHeight / 2 + 2}
            size={26}
            font={props.tab === i() ? "Onest700" : "Onest500"}
            content={tab}
            color={
              props.tab === i() && props.zone === "settings-nav"
                ? "#111113"
                : props.tab === i()
                  ? palette.text
                  : palette.muted
            }
          />
        </TvView>
      )}
    </For>
    <Label
      x={640}
      y={96}
      maxwidth={1184}
      maxlines={1}
      size={40}
      font="Onest700"
      content={props.tabs[props.tab]}
    />
    <Show when={isRokuRuntime}
      fallback={
        <Show when={subtitleActive()} fallback={
          <GenericSettingsContent items={props.items} zone={props.zone} column={props.column} waiting={props.waiting} />
        }>
          <SubtitleSettingsContent items={props.items} selected={props.column} focused={props.zone === "settings-content"}
            preferences={props.preferences} />
        </Show>
      }
    >
      <TvView show={true} alpha={subtitleActive() ? 0 : 1}>
        <GenericSettingsContent items={genericItems()} zone={subtitleActive() ? "hidden" : props.zone}
          column={genericColumn()} waiting={subtitleActive() ? false : props.waiting} />
      </TvView>
      <Show when={subtitleMounted()}>
        <TvView show={true} alpha={subtitleActive() ? 1 : 0}>
          <SubtitleSettingsContent items={subtitleItems()} selected={subtitleColumn()}
            focused={subtitleActive() && props.zone === "settings-content"}
            active={subtitleActive()} preferences={props.preferences} />
        </TvView>
      </Show>
    </Show>
  </>;
}
