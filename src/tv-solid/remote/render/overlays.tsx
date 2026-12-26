/** @jsxImportSource @solidtv/solid */
import { createMemo, Show, type JSX } from "solid-js";
import { TvView, measureTvText } from "../../runtime";
import { Label } from "../visuals";
import { OverlayViewport } from "../OverlayViewport";
import { PlaybackPreparation } from "../PlaybackPreparation";
import { SOUND_RECOVERY_APPLIED } from "../playback";
import { StatusDialog } from "../StatusDialog";
import { IdleScreenSaver } from "../IdleScreenSaver";
import { SlidingDrawer } from "../SlidingDrawer";
import { SourcePicker } from "../source-picker/SourcePicker";
import { ChoiceDrawer } from "../ChoiceDrawer";
import { ProfileEditorView } from "../ProfileEditorView";
import { EpisodesDrawer } from "../EpisodesDrawer";
import { TracksDrawer } from "../TracksDrawer";
import { SubtitleSettingsChoices } from "../SubtitleSettingsView";
import { SUBTITLE_SETTINGS_CHOICE } from "../settings/subtitle-settings";
import { SubtitleTimingOverlay } from "../SubtitleTimingOverlay";
import { TextEntryPanel } from "../TextEntryPanel";
import { AvatarPicker } from "../setup/AvatarPicker";
import { NextEpisodePanel } from "../NextEpisodePanel";
import { CalibrationPanel } from "../CalibrationPanel";
import type { Overlay } from "../app-types";
import type { Card, Management, Row, Source, SourcePage } from "../types";
import type { SourceMenuOption } from "../source-picker/options";
import type { SourcePickerSpread } from "../sourceStatus";
import type { StartupProgress } from "../startup-progress";
import { NOTICE_BOTTOM, NOTICE_FONT, NOTICE_PADDING_Y, NOTICE_SIZE, noticePillLayout, noticePillX } from "../notice-pill-layout";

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
  const subtitleChoice = () => props.overlay?.kind === "choices" && props.overlay.id === SUBTITLE_SETTINGS_CHOICE;
  const noticeMessage = () => props.pending ? (props.screen === "settings" || editor() ? "Saving…" : "Loading…") : props.notice;
  const textPrompt = () => props.overlay?.kind === "text" ? props.overlay as Extract<Overlay, { kind: "text" }> : undefined;
  const avatarPrompt = createMemo<Extract<Overlay, { kind: "avatar" }> | undefined>((last) =>
    props.overlay?.kind === "avatar" ? props.overlay as Extract<Overlay, { kind: "avatar" }> : last);
  return <>
    <Show when={!props.openingSource ? props.overlay : undefined}>
      {(modal) => (
        <OverlayViewport order={10} shade={subtitleChoice() || modal().kind === "next" ? undefined :
          modal().kind === "subtitle-timing" || modal().kind === "episodes" ? "rgba(0,0,0,.06)" :
          modal().kind === "tracks" ? "rgba(0,0,0,.24)" : "rgba(0,0,0,.6)"} shadeWidth={1920}>
          <Show when={modal().kind === "next"}>
            <NextEpisodePanel episode={props.episode}
              countdown={props.countdown} selected={props.choice} entered={props.entered} />
          </Show>
          <Show when={modal().kind === "calibration"}>
            <CalibrationPanel title={modal().title} value={props.calibration} />
          </Show>
          <Show when={modal().kind === "sources"}>
            <SlidingDrawer width={960} entered={props.entered} closing={props.closing} onSettled={props.settled}>
              <SourcePicker
                title={props.pickerCard?.title ?? ""}
                loading={props.sourceLoading}
                sources={props.sources}
                visibleSources={props.visibleSources}
                page={props.sourcePage}
                addonCount={props.sourceAddonCount}
                quality={props.sourceQualityValue}
                provider={props.sourceProviderValue}
                filterFocus={props.sourceFilterFocus}
                facet={props.sourceFacet}
                selected={props.choice}
                bestMatch={props.sourcePage?.best_match_id ?? undefined}
                failed={props.failedSources}
                menu={props.sourceMenu}
                menuOptions={props.sourceMenuOptions}
                menuChoice={props.sourceMenuChoice}
                matches={option => props.sourceMenu === "quality" ? option.height === props.sourceHeight : option.provider === props.sourceProviderFilter}
                actions={props.sourceActions}
                focusedSource={props.focusedSource}
                actionChoice={props.sourceActionChoice}
                spread={props.sourceSpread}
                failure={props.sourceFailure}
              />
            </SlidingDrawer>
          </Show>
          <Show when={subtitleChoice()}>
            <SubtitleSettingsChoices dialog={modal() as Extract<Overlay, { kind: "choices" | "confirm" }>} selected={props.choice} />
          </Show>
          <Show when={(modal().kind === "choices" || modal().kind === "confirm") && !editor() && !subtitleChoice()}>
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
          <Show when={modal().kind === "episodes"}>
            <EpisodesDrawer dialog={modal() as Extract<Overlay, { kind: "episodes" }>} selected={props.choice} />
          </Show>
          <Show when={modal().kind === "tracks"}>
            <TracksDrawer dialog={modal() as Extract<Overlay, { kind: "tracks" }>}
              column={props.trackColumn} selected={props.choice} />
          </Show>
          <Show when={modal().kind === "subtitle-timing"}>
            <SubtitleTimingOverlay dialog={modal() as Extract<Overlay, { kind: "subtitle-timing" }>} selected={props.choice} />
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
    <Show when={props.notice === SOUND_RECOVERY_APPLIED && props.screen === "player"}>
      <OverlayViewport order={25}>
        <NoticePill message={props.notice} screen={props.screen} editing={false}
          bottom={props.overlay?.kind === "tracks" ? 516 : undefined} />
      </OverlayViewport>
    </Show>
    <Show when={props.notice !== SOUND_RECOVERY_APPLIED && (props.notice || props.pending)}>
      <NoticePill message={noticeMessage()} screen={props.screen} editing={!!editor()} />
    </Show>
  </>;
}

function NoticePill(props: { message: string; screen: string; editing: boolean; bottom?: number }) {
  const settings = () => props.screen === "settings" && !props.editing;
  const layout = createMemo(() => {
    const measure = (value: string) =>
      measureTvText({ font: NOTICE_FONT, size: NOTICE_SIZE, content: value, maxwidth: 100_000, maxlines: 1 }).w;
    const base = noticePillLayout(props.message, settings(), measure);
    if (!props.message) return base;
    const measured = measureTvText({ font: NOTICE_FONT, size: NOTICE_SIZE, content: props.message,
      w: base.textWidth, maxlines: 0 });
    const textHeight = Math.max(base.textHeight, measured.h);
    if (textHeight === base.textHeight) return base;
    const height = textHeight + NOTICE_PADDING_Y * 2;
    return { ...base, textHeight, height, centerY: height / 2 };
  });
  return <TvView shape="pill"
    x={noticePillX(settings(), layout().width)}
    y={(props.bottom ?? NOTICE_BOTTOM) - layout().height}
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
