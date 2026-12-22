/** @jsxImportSource @solidtv/solid */
import { createMemo, Show, type JSX } from "solid-js";
import { TvView, measureTvText } from "../../runtime";
import { Label } from "../visuals";
import { OverlayViewport } from "../OverlayViewport";
import { PlaybackPreparation } from "../PlaybackPreparation";
import { StatusDialog } from "../StatusDialog";
import { IdleScreenSaver } from "../IdleScreenSaver";
import { SlidingDrawer } from "../SlidingDrawer";
import { SourceActionsPanel } from "../source-picker/SourceActionsPanel";
import { SourceFilters } from "../source-picker/SourceFilters";
import { SourceFooter } from "../source-picker/SourceFooter";
import { SourceHeading } from "../source-picker/SourceHeading";
import { SourceList } from "../source-picker/SourceList";
import { SourceOptionsMenu } from "../source-picker/SourceOptionsMenu";
import { ChoiceDrawer } from "../ChoiceDrawer";
import { ProfileEditorView } from "../ProfileEditorView";
import { TracksDrawer } from "../TracksDrawer";
import { TextEntryPanel } from "../TextEntryPanel";
import { AvatarPicker } from "../setup/AvatarPicker";
import { NextEpisodePanel } from "../NextEpisodePanel";
import { CalibrationPanel } from "../CalibrationPanel";
import { sourceEmptyCopy, sourceStatusCopy } from "../sourceStatus";
import type { Overlay } from "../app-types";
import type { Card, Management, Row, Source, SourcePage } from "../types";
import type { SourceMenuOption } from "../source-picker/options";
import type { SourcePickerSpread } from "../sourceStatus";
import type { StartupProgress } from "../startup-progress";
import { NOTICE_BOTTOM, NOTICE_FONT, NOTICE_LINE_HEIGHT, NOTICE_MAX_WIDTH, NOTICE_MIN_WIDTH, NOTICE_PADDING_X, NOTICE_PADDING_Y, NOTICE_SETTINGS_MAX_WIDTH, NOTICE_SIZE, noticePillLayout, noticePillX } from "../notice-pill-layout";

/** Everything above the app chrome: the modal drawer, the preparation screen,
 * the error card, the toast, and the idle saver.
 *
 * They are one component because they share a single rule — exactly one of them
 * may be the thing the viewer is looking at — and because the drawer needs the
 * same source picker state the app's input handler owns. Nothing here decides
 * anything; it draws what the state already says. */
export function AppOverlays(props: {
  screen: string;
  openingSource: boolean;
  initialBuffering?: boolean;
  overlay: Overlay | undefined;
  entered: boolean;
  closing: boolean;
  settled: (state: "open" | "closed") => void;
  loading: boolean;
  hasPresentedFrame: boolean;
  startupProgress: StartupProgress;
  parentCard: Card | undefined;
  sourceLoading: boolean;
  pickerCard: Card | undefined;
  sources: Source[];
  visibleSources: Source[];
  sourcePage: SourcePage | undefined;
  sourceAddonCount: number;
  sourceMenu: "quality" | "provider" | undefined;
  sourceMenuOptions: SourceMenuOption[];
  sourceMenuChoice: number;
  sourceHeight: number | undefined;
  sourceProviderFilter: string | undefined;
  sourceActions: boolean;
  sourceActionChoice: number;
  focusedSource: Source | undefined;
  sourceFilterFocus: boolean;
  sourceFacet: number;
  sourceFailure: string;
  sourceSpread: SourcePickerSpread;
  sourceQualityValue: string;
  sourceProviderValue: string;
  failedSources: ReadonlySet<string>;
  choice: number;
  profileEditor: Extract<Overlay, { kind: "choices" | "confirm" }> | undefined;
  management: Management | undefined;
  trackColumn: number;
  text: string;
  keyboard: (modal: boolean) => JSX.Element;
  activeAction?: { card?: Card };
  episode: Parameters<typeof NextEpisodePanel>[0]["episode"];
  countdown: Parameters<typeof NextEpisodePanel>[0]["countdown"];
  calibration: Parameters<typeof CalibrationPanel>[0]["value"];
  error: string;
  errorCode?: string;
  notice: string;
  pending: boolean;
  paletteBg: string;
}) {
  const editor = () => props.profileEditor;
  const noticeMessage = () => props.pending ? (props.screen === "settings" || editor() ? "Saving…" : "Loading…") : props.notice;
  const textPrompt = () => props.overlay?.kind === "text" ? props.overlay as Extract<Overlay, { kind: "text" }> : undefined;
  const avatarPrompt = createMemo<Extract<Overlay, { kind: "avatar" }> | undefined>((last) =>
    props.overlay?.kind === "avatar" ? props.overlay as Extract<Overlay, { kind: "avatar" }> : last);
  return <>
    <Show when={!props.openingSource ? props.overlay : undefined}>
      {(modal) => (
        <OverlayViewport order={10} shade={modal().kind !== "next" ? "rgba(0,0,0,.6)" : undefined} shadeWidth={1920}>
          <Show when={modal().kind === "next"}>
            <NextEpisodePanel episode={props.episode}
              countdown={props.countdown} selected={props.choice} entered={props.entered} />
          </Show>
          <Show when={modal().kind === "calibration"}>
            <CalibrationPanel title={modal().title} value={props.calibration} />
          </Show>
          <Show when={modal().kind === "sources"}>
            <SlidingDrawer width={960} entered={props.entered} closing={props.closing} onSettled={props.settled}>
              <SourceHeading title={props.pickerCard?.title ?? ""} checking={props.sourceLoading && !props.sources.length}
                count={props.sourcePage?.total ?? props.sources.length} addons={props.sourceAddonCount} />
              <Show when={!props.sourceMenu && !props.sourceActions}>
                <SourceFilters quality={props.sourceQualityValue} provider={props.sourceProviderValue}
                  focused={props.sourceFilterFocus ? props.sourceFacet : undefined} />
                <SourceList sources={props.visibleSources} selected={props.choice} focused={!props.sourceFilterFocus}
                  bestMatch={props.sourcePage?.best_match_id ?? undefined} failed={props.failedSources} />
              </Show>
              <Show when={props.sourceMenu}>
                <SourceOptionsMenu kind={props.sourceMenu!} options={props.sourceMenuOptions} selected={props.sourceMenuChoice}
                  matches={option => props.sourceMenu === "quality" ? option.height === props.sourceHeight : option.provider === props.sourceProviderFilter} />
              </Show>
              <Show when={props.sourceActions}>
                <SourceActionsPanel source={props.focusedSource} selected={props.sourceActionChoice} />
              </Show>
              <SourceFooter empty={sourceEmptyCopy(props.sourceSpread)} status={sourceStatusCopy(props.sourceSpread)}
                failure={props.sourceFailure}
                filtered={!sourceEmptyCopy(props.sourceSpread) && props.sources.length > 0 && props.visibleSources.length === 0} />
            </SlidingDrawer>
          </Show>
          <Show when={(modal().kind === "choices" || modal().kind === "confirm") && !editor()}>
            <ChoiceDrawer dialog={modal() as Extract<Overlay, { kind: "choices" | "confirm" }>} selected={props.choice}
              entered={props.entered} closing={props.closing} onSettled={props.settled} />
          </Show>
          <Show when={editor()}>
            {(value) => (
              <ProfileEditorView profile={props.management?.profiles.find(profile => profile.id === value().profile!.id) ?? value().profile!}
                items={value().items} selected={props.choice} />
            )}
          </Show>
          <Show when={modal().kind === "avatar"}>
            <AvatarPicker state={avatarPrompt()!.state} title={avatarPrompt()!.title} />
          </Show>
          <Show when={modal().kind === "tracks"}>
            <TracksDrawer columns={(modal() as Extract<Overlay, { kind: "tracks" }>).columns}
              column={props.trackColumn} selected={props.choice} />
          </Show>
          <Show when={modal().kind === "text"}>
            <TextEntryPanel title={textPrompt()?.title ?? ""} numeric={!!textPrompt()?.numeric}
              secret={!!textPrompt()?.secret} text={props.text}>
              {props.keyboard(true)}
            </TextEntryPanel>
          </Show>
        </OverlayViewport>
      )}
    </Show>
    <Show when={(props.openingSource ||
      (props.sourceLoading && !props.overlay && props.screen !== "player") ||
      props.initialBuffering ||
      (props.screen === "player" && !props.hasPresentedFrame && !props.error && !props.overlay && props.loading)) && !props.error}>
      <OverlayViewport order={15} shade={props.paletteBg} shadeWidth={1920}>
        <PlaybackPreparation card={props.pickerCard ?? props.activeAction?.card} parentCard={props.parentCard}
          fill={props.startupProgress.fill} status={props.startupProgress.status} />
      </OverlayViewport>
    </Show>
    <Show when={props.error}>
      <OverlayViewport order={20} shade="rgba(0,0,0,.55)">
        <StatusDialog title="Couldn’t continue" message={props.error}
          action={props.errorCode === "metadata_not_found" ? props.screen === "search" ? "Back to search" : "Back" : props.screen === "player" ? "Choose a source" : "Try again"} />
      </OverlayViewport>
    </Show>
    <Show when={props.notice || props.pending}>
      <NoticePill message={noticeMessage()} screen={props.screen} editing={!!editor()} />
    </Show>
  </>;
}

function NoticePill(props: { message: string; screen: string; editing: boolean }) {
  const settings = () => props.screen === "settings" && !props.editing;
  const layout = createMemo(() => {
    const base = noticePillLayout(props.message, settings());
    if (!props.message) return base;
    const maxWidth = settings() ? NOTICE_SETTINGS_MAX_WIDTH : NOTICE_MAX_WIDTH;
    const maxTextWidth = maxWidth - NOTICE_PADDING_X * 2;
    const natural = measureTvText({ font: NOTICE_FONT, size: NOTICE_SIZE, content: props.message,
      maxwidth: 100_000, maxlines: 1 });
    const single = !props.message.includes("\n") && natural.w <= maxTextWidth;
    const width = single
      ? Math.min(maxWidth, Math.max(NOTICE_MIN_WIDTH, Math.ceil(natural.w + 2 + NOTICE_PADDING_X * 2)))
      : base.width;
    const textWidth = width - NOTICE_PADDING_X * 2;
    const measured = measureTvText({ font: NOTICE_FONT, size: NOTICE_SIZE, content: props.message,
      w: textWidth, maxlines: 0 });
    const textHeight = single ? Math.max(NOTICE_LINE_HEIGHT, measured.h) : Math.max(base.textHeight, measured.h);
    const height = textHeight + NOTICE_PADDING_Y * 2;
    return { ...base, width, textWidth, textHeight, height, centerY: height / 2 };
  });
  return <TvView shape="pill"
    x={noticePillX(settings(), layout().width)}
    y={NOTICE_BOTTOM - layout().height}
    w={layout().width}
    h={layout().height}
    color="#26262B"
  >
    <Label x={layout().textX} w={layout().textWidth} centerY={layout().centerY}
      align="center" size={NOTICE_SIZE} font={NOTICE_FONT} maxlines={0}
      content={props.message} />
  </TvView>;
}

/** The idle saver: one moving showcase over a pure-black panel. It sits
 * outside the page's own visibility toggle, so nothing else lights the screen
 * while it runs. */
export function IdleSaver(props: { active: boolean; featured?: Card[]; rows?: Row[] }) {
  return (
    <Show when={props.active}>
      <OverlayViewport order={40}>
        <IdleScreenSaver active={props.active} featured={props.featured} rows={props.rows} />
      </OverlayViewport>
    </Show>
  );
}
