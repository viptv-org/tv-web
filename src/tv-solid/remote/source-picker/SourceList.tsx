/** @jsxImportSource @solidtv/solid */
import { For, Show } from "solid-js";
import { TvView } from "../../runtime";
import { icon, Label, palette } from "../visuals";
import { NameLabel } from "../NameLabel";
import { sdfTextMetrics } from "../text-measure";
import {
  sourceAudioSubs,
  sourceDeliveryBadge,
  sourceFacts,
  sourceQuality,
  sourceReleaseGroup,
  sourceReleaseType,
  sourceWarningBadge,
  type SourceBadge,
} from "../source-presentation";
import type { Source } from "../types";

function badgeColors(tone: SourceBadge["tone"], focused: boolean): { bg: string; fg: string } {
  if (tone === "good") {
    return focused
      ? { bg: "#1B4332", fg: palette.text }
      : { bg: "rgba(140,224,168,.18)", fg: palette.segmentCredits };
  }
  if (tone === "warn") {
    return focused
      ? { bg: "#7A2E1D", fg: palette.text }
      : { bg: "rgba(255,122,110,.20)", fg: "#FF9A8B" };
  }
  return focused
    ? { bg: "#2C2C30", fg: palette.text }
    : { bg: "rgba(244,242,238,.14)", fg: palette.body };
}

function measurePillWidth(label: string): number {
  const width = Math.ceil(sdfTextMetrics("16px Onest700").measureText(label).width) + 22;
  return Math.max(72, Math.min(168, width));
}

export function SourceList(props: { sources: readonly Source[]; selected: number; focused: boolean; bestMatch?: string; failed: ReadonlySet<string> }) {
  return <>
    <Label
      x={64}
      y={288}
      size={22}
      font="Onest700"
      letterspacing={1.4}
      maxwidth={800}
      maxlines={1}
      color={palette.muted}
      content="BEST MATCHES"
    />
    <For
      each={props.sources.slice(
        Math.max(0, props.selected - 4),
        Math.max(0, props.selected - 4) + 5,
      )}
    >
      {(source, i) => {
        const rowFocused = () =>
          i() + Math.max(0, props.selected - 4) === props.selected &&
          props.focused;
        const title = () => sourceReleaseGroup(source);
        const isBest = () => source.id === props.bestMatch;
        const delivery = () => sourceDeliveryBadge(source);
        const warning = () => sourceWarningBadge(source);
        const deliveryWidth = () => (delivery() ? measurePillWidth(delivery()!.label) : 0);
        const warningWidth = () => (warning() ? measurePillWidth(warning()!.label) : 0);
        const maxTitleWidth = () => {
          const rightReserve = delivery() ? deliveryWidth() + 24 : 0;
          const bestReserve = isBest() ? 152 : 0;
          return Math.max(160, Math.min(420, 608 - rightReserve - bestReserve));
        };
        const titleWidth = () =>
          Math.min(
            maxTitleWidth(),
            Math.ceil(
              sdfTextMetrics("26px Onest600").measureText(
                title(),
              ).width,
            ),
          );
        const failed = () => props.failed.has(source.id);
        return (
          <TvView shape="settingsRow"
            x={64}
            y={320 + i() * 120}
            w={800}
            h={120}
            color={rowFocused() ? palette.text : "#222222"}
          >
            <Label
              x={28}
              y={16}
              size={30}
              font="Onest700"
              maxwidth={116}
              maxlines={1}
              content={sourceQuality(source)}
              color={
                rowFocused() ? "#111113" : palette.text
              }
            />
            <Label
              x={28}
              y={54}
              size={18}
              font="Onest600"
              maxwidth={116}
              maxlines={1}
              content={sourceReleaseType(source) ?? ""}
              color={
                rowFocused() ? "#444444" : palette.muted
              }
            />
            <NameLabel
              x={164}
              y={14}
              size={26}
              font="Onest600"
              maxwidth={maxTitleWidth()}
              content={title()}
              color={
                rowFocused() ? "#111113" : palette.text
              }
              focused={rowFocused()}
            />
            <Show when={isBest()}>
              <TvView shape="bestMatch"
                x={180 + titleWidth()}
                y={14}
                w={136}
                h={30}
                color={
                  rowFocused()
                    ? "#111113"
                    : "rgba(244,242,238,.16)"
                }
              >
                <Label
                  w={136}
                  centerY={15}
                  align="center"
                  size={18}
                  font="Onest700"
                  content="Best match"
                  color={
                    rowFocused()
                      ? palette.text
                      : palette.accent
                  }
                />
              </TvView>
            </Show>
            <Show when={delivery()}>
              {(badge) => {
                const colors = () => badgeColors(badge().tone, rowFocused());
                const w = () => deliveryWidth();
                return (
                  <TvView shape="bestMatch"
                    x={772 - w()}
                    y={14}
                    w={w()}
                    h={28}
                    color={colors().bg}
                  >
                    <Label
                      w={w()}
                      centerY={14}
                      align="center"
                      size={16}
                      font="Onest700"
                      content={badge().label}
                      color={colors().fg}
                    />
                  </TvView>
                );
              }}
            </Show>
            <Show when={!failed() ? warning() : null}>
              {(badge) => {
                const colors = () => badgeColors(badge().tone, rowFocused());
                const w = () => warningWidth();
                const rightEdge = () => (rowFocused() ? 732 : 772);
                return (
                  <TvView shape="bestMatch"
                    x={rightEdge() - w()}
                    y={48}
                    w={w()}
                    h={26}
                    color={colors().bg}
                  >
                    <Label
                      w={w()}
                      centerY={13}
                      align="center"
                      size={15}
                      font="Onest700"
                      content={badge().label}
                      color={colors().fg}
                    />
                  </TvView>
                );
              }}
            </Show>
            <Show when={failed()}>
              <Label
                x={600}
                y={80}
                w={172}
                align="right"
                size={18}
                font="Onest700"
                content="Didn't start"
                color={
                  rowFocused() ? "#8F2B22" : "#FF7A6E"
                }
              />
            </Show>
            <Label
              x={164}
              y={52}
              size={18}
              font="Onest600"
              maxwidth={warning() && !failed() ? Math.max(240, (rowFocused() ? 720 : 760) - 164 - warningWidth()) : 420}
              maxlines={1}
              content={sourceAudioSubs(source)}
              color={
                rowFocused() ? "#4A4945" : palette.muted
              }
            />
            <Label
              x={164}
              y={80}
              size={18}
              maxwidth={failed() ? 420 : 560}
              maxlines={1}
              content={sourceFacts(source).join(" · ")}
              color={
                rowFocused() ? "#4A4945" : palette.muted
              }
            />
            <Show when={rowFocused()}>
              <TvView shape="pill"
                x={744}
                y={42}
                w={28}
                h={28}
                color="#111113"
              >
                <TvView
                  x={4}
                  y={4}
                  w={20}
                  h={20}
                  src={icon(
                    "check",
                    false,
                    2.4,
                    "#F4F2EE",
                  )}
                />
              </TvView>
            </Show>
          </TvView>
        );
      }}
    </For>
  </>;
}
