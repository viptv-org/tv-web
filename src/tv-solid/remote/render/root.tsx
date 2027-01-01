/** @jsxImportSource @solidtv/solid */
import type { TvState } from "../state";
import type { AppModel } from "../app/model";
import type { AppScenes } from "../app/scenes";
import type { SetupScene } from "../setup/setup-scene";
import { createMemo, Show } from "solid-js";
import { TvView } from "../../runtime";
import { HeroArtwork } from "../CoherentHero";
import { TopNavigation } from "../TopNavigation";
import { SettingsView } from "../SettingsView";
import { AppOverlays, IdleSaver } from "./overlays";
import { BrowseScreen } from "./browse";
import { CalendarView } from "./calendar";
import { DetailView } from "./detail";
import { EntryScreensView } from "./entry";
import { HomeView } from "./home";
import { LiveScreen } from "./live";
import { PlayerChrome } from "./player";
import { PlaybackPreparation, playbackParent } from "../PlaybackPreparation";
import { ProfilesView } from "./profiles";
import { SetupScreen } from "../setup/SetupScreen";

/** Everything the screen draws with.
 *
 * This is a projection, not a decision: each field is built by the shell and the
 * scenes in `App.tsx`, and this module only arranges them. Listing every field
 * (rather than indexing a bag) is what makes a forgotten value a compile error
 * instead of an `undefined` at runtime.
 */

/** The screen's view, assembled from the three objects that own its state.
 *
 * `tv` is the shell's signals, `model` what is loaded, `scenes` the pages and the
 * player; the rest is this component's own furniture. Naming each field is what
 * keeps a forgotten value a compile error rather than an `undefined` inside a
 * `Show`.
 */
export function appView(input: {
  tv: TvState;
  model: AppModel;
  scenes: AppScenes;
  extras: Pick<AppView,
    "entering" | "screenSaver" | "profileEditor" | "overlay" | "api" | "available" | "palette" | "key" |
    "edgeRequest" | "settingsTabs" | "settingsTab" | "settingsItems" | "overlayEntered" |
    "overlayClosing" | "reportOverlaySettled" | "text" | "keyboard" | "searchMediaFocus" | "searchChannelFocus" | "setup" | "serverConfigurable">;
}): AppView {
  const { tv, model, scenes, extras } = input;
  return {
    screen: tv.screen,
    zone: tv.zone,
    heroPresentation: scenes.heroPresentation,
    heroLogoBox: scenes.heroLogoBox,
    navs: model.navs,
    column: tv.column,
    management: model.management,
    fontsReady: scenes.fontsReady,
    loading: tv.loading,
    waiting: scenes.landing.waiting,
    error: tv.error,
    errorCode: tv.errorCode,
    pairing: tv.pairing,
    qr: tv.qr,
    pairingDeadline: tv.pairingDeadline,
    pairingFocused: tv.pairingFocused,
    signedIn: tv.signedIn,
    finishSignIn: scenes.finishSignIn,
    canManageProfiles: model.canManageProfiles,
    calendar: scenes.calendar,
    calendarMonth: scenes.calendarMonth,
    calendarHeaderFocus: scenes.calendarHeaderFocus,
    calendarDaysList: scenes.calendarDaysList,
    calendarDay: scenes.calendarDay,
    calendarEntry: scenes.calendarEntry,
    home: model.home,
    hero: scenes.hero,
    displayHero: scenes.displayHero,
    row: tv.row,
    heroAction: tv.heroAction,
    displayedFeatured: scenes.displayedFeatured,
    heroCycle: scenes.heroCycle,
    shelfTitleY: scenes.shelfTitleY,
    homeRowFocus: model.homeRowFocus,
    isSaved: scenes.isSaved,
    heroSlide: scenes.heroSlide,
    detailForDisplay: scenes.detailForDisplay,
    detailShowsEpisodes: scenes.detailShowsEpisodes,
    detail: scenes.detail,
    askedSeason: scenes.askedSeason,
    detailEpisodes: scenes.detailEpisodes,
    seasonIndex: scenes.chosenSeason,
    detailColumn: scenes.detailColumn,
    detailActionLabel: scenes.detailActionLabel,
    detailPlayProgress: scenes.detailPlayProgress,
    search: scenes.search,
    searchCapabilities: model.searchCapabilities,
    searchResults: scenes.searchResults,
    searchError: scenes.searchError,
    library: model.library,
    libraryQuery: scenes.libraryQuery,
    libraryType: scenes.libraryType,
    librarySort: scenes.librarySort,
    libraryFilters: scenes.libraryFilters,
    catalog: tv.catalog,
    discoverControls: scenes.discoverControls,
    page: tv.page,
    collection: scenes.collection,
    gridStart: scenes.gridStart,
    gridCount: scenes.gridCount,
    gridColumns: scenes.gridColumns,
    gridOffset: scenes.gridOffset,
    searchMediaPending: scenes.searchMediaPending,
    searchNeedsRetry: scenes.searchNeedsRetry,
    searchRowIndex: scenes.searchRowIndex,
    searchRowPositions: scenes.searchRowPositions,
    searchChannels: scenes.searchChannels,
    searchChannelPages: scenes.searchChannelPages,
    searchChannelsPending: scenes.searchChannelsPending,
    searchChannelPaging: scenes.searchChannelPaging,
    searchChannelError: scenes.searchChannelError,
    liveSpread: scenes.liveSpread,
    liveViewer: scenes.liveViewer,
    liveEmptyFocus: scenes.liveEmptyFocus,
    livePages: scenes.livePages,
    liveRecovery: scenes.liveRecovery,
    liveFailure: scenes.liveFailure,
    channels: scenes.channels,
    liveChannelIndex: scenes.liveChannelIndex,
    currentProgram: scenes.currentProgram,
    groups: scenes.groups,
    liveGroup: scenes.chosenGroup,
    programs: scenes.programs,
    guideRowStart: scenes.guideRowStart,
    guideStart: scenes.guideStart,
    guideWindow: scenes.guideWindow,
    advancing: tv.advancing,
    openingSource: tv.openingSource,
    notReady: tv.notReady,
    hasPresentedFrame: tv.hasPresentedFrame,
    startupProgress: scenes.startupProgress,
    preparationParent: scenes.detail,
    initialBuffering: scenes.initialBuffering,
    soundRecovery: scenes.soundRecovery,
    showControls: tv.showControls,
    seeking: tv.seeking,
    snapshot: tv.snapshot,
    skipStage: scenes.skipStage,
    activeSegment: scenes.activeSegment,
    playbackSegments: scenes.segments.segments,
    subtitleCue: scenes.subtitleCue,
    subtitleAppearance: scenes.subtitleAppearance,
    subtitleSyncStatus: scenes.subtitleSyncStatus,
    profilePreferences: model.preferences,
    deliveryBadge: scenes.deliveryBadge,
    playerSoundOnly: scenes.playerSoundOnly,
    activeAction: tv.activeAction,
    activeChannel: tv.activeChannel,
    playerLive: scenes.livePlayback,
    playerActions: scenes.playerActions,
    playerTools: scenes.playerTools,
    choice: tv.choice,
    timelineFocused: scenes.timelineFocused,
    seek: tv.seek,
    sourceLoading: scenes.sourceLoading,
    pickerCard: scenes.pickerCard,
    sources: scenes.sources,
    visibleSources: scenes.visibleSources,
    sourcePage: scenes.sourcePage,
    sourceAddonCount: scenes.sourceAddonCount,
    sourceMenu: scenes.sourceMenu,
    sourceMenuOptions: scenes.sourceMenuOptions,
    sourceMenuChoice: scenes.sourceMenuChoice,
    picker: scenes.picker,
    sourceProviderFilter: scenes.sourceProviderFilter,
    sourceActions: scenes.sourceActions,
    sourceActionChoice: scenes.sourceActionChoice,
    focusedSource: scenes.focusedSource,
    sourceFilterFocus: scenes.sourceFilterFocus,
    sourceFacet: scenes.sourceFacet,
    sourceSpread: scenes.sourceSpread,
    sourceQualityValue: scenes.sourceQualityValue,
    sourceProviderValue: scenes.sourceProviderValue,
    failedSources: scenes.failedSources,
    trackColumn: tv.trackColumn,
    episodeState: tv.episodeState,
    countdownState: tv.countdownState,
    calibrationValue: tv.calibrationValue,
    notice: tv.notice,
    pending: tv.pending,
    ...extras,
  };
}

export interface AppView {
  screen: any; screenSaver: any; profileEditor: any; overlay: any; zone: any;
  heroPresentation: any; heroLogoBox: any; navs: any; column: any; management: any; api: any;
  fontsReady: any; loading: any; waiting: () => boolean; entering: () => string | undefined; error: any; errorCode: any; pairing: any; qr: any; pairingDeadline: any;
  pairingFocused: any; signedIn: any; finishSignIn: any; available: any; canManageProfiles: any;
  calendar: any; calendarMonth: any; calendarHeaderFocus: any; calendarDaysList: any; calendarDay: any; calendarEntry: any;
  home: any; hero: any; displayHero: any; row: any; heroAction: any; displayedFeatured: any;
  heroCycle: any; shelfTitleY: any; homeRowFocus: any; isSaved: any; heroSlide: any; palette: any;
  detail: any; askedSeason: any; detailForDisplay: any; detailShowsEpisodes: any; detailEpisodes: any; seasonIndex: any;
  detailColumn: any; detailActionLabel: any; detailPlayProgress: any;
  key: any; search: any; searchCapabilities: any; searchResults: any; searchError: any;
  library: any; libraryQuery: any; libraryType: any; librarySort: any; libraryFilters: any; catalog: any; discoverControls: any; page: any;
  collection: AppScenes["collection"]; gridStart: any; gridCount: any; gridColumns: any; gridOffset: any; searchMediaPending: any;
  searchNeedsRetry: any; searchRowIndex: any; searchMediaFocus: () => number; searchRowPositions: any;
  searchChannels: any; edgeRequest: any; searchChannelPages: any; searchChannelFocus: () => number;
  searchChannelsPending: any; searchChannelPaging: any; searchChannelError: any;
  liveSpread: any; liveViewer: any; liveEmptyFocus: any; livePages: any; liveRecovery: any; notReady: any;
  liveFailure: any; channels: any; liveChannelIndex: any; currentProgram: any; groups: any;
  liveGroup: any; programs: any; guideRowStart: any; guideStart: any; guideWindow: any;
  settingsTabs: any; settingsTab: any; settingsItems: any;
  advancing: any; openingSource: any; hasPresentedFrame: any; startupProgress: any; preparationParent: any; initialBuffering: any; soundRecovery: any; showControls: any; seeking: any; snapshot: any;
  skipStage: any; activeSegment: any; playbackSegments: any; subtitleCue: any; subtitleAppearance: any; subtitleSyncStatus: any; profilePreferences: any; deliveryBadge: any; playerSoundOnly: any; activeAction: any; activeChannel: any; playerActions: any; playerTools: any;
  choice: any; timelineFocused: any; seek: any; playerLive: () => boolean;
  overlayEntered: any; overlayClosing: any; reportOverlaySettled: any;
  sourceLoading: any; pickerCard: any; sources: any; visibleSources: any; sourcePage: any;
  sourceAddonCount: any; sourceMenu: any; sourceMenuOptions: any; sourceMenuChoice: any;
  picker: any; sourceProviderFilter: any; sourceActions: any; sourceActionChoice: any;
  focusedSource: any; sourceFilterFocus: any; sourceFacet: any; sourceSpread: any;
  sourceQualityValue: any; sourceProviderValue: any; failedSources: any;
  trackColumn: any; text: any; keyboard: any; episodeState: any; countdownState: any;
  calibrationValue: any; notice: any; pending: any; setup: SetupScene; serverConfigurable?: boolean;
}

export function RootScreen(props: { view: AppView }) {
  const {
    screen, screenSaver, profileEditor, overlay, zone, heroPresentation, heroLogoBox, navs, column,
    management, api, fontsReady, loading, waiting, entering, error, pairing, qr, pairingDeadline, pairingFocused,
    signedIn, finishSignIn, available, canManageProfiles, calendar, calendarMonth, calendarHeaderFocus, calendarDaysList, calendarDay,
    calendarEntry, home, hero, displayHero, row, heroAction, displayedFeatured, heroCycle,
    shelfTitleY, homeRowFocus, isSaved, palette, detail, askedSeason, detailForDisplay, detailShowsEpisodes,
    detailEpisodes, seasonIndex, detailColumn, detailActionLabel, detailPlayProgress, key, search,
    searchCapabilities, searchResults, searchError, library, libraryQuery, libraryType, librarySort, libraryFilters,
    catalog, discoverControls, page, collection, gridStart, gridCount, gridColumns, gridOffset, searchMediaPending, searchNeedsRetry,
    searchRowIndex, searchMediaFocus, searchRowPositions, searchChannels, edgeRequest,
    searchChannelPages, searchChannelFocus, searchChannelsPending, searchChannelPaging,
    searchChannelError, liveSpread, liveViewer, liveEmptyFocus, livePages, liveRecovery, liveFailure,
    channels, liveChannelIndex, currentProgram, groups, liveGroup, programs, guideRowStart, guideStart,
    guideWindow, settingsTabs, settingsTab, settingsItems, advancing, openingSource, hasPresentedFrame,
    startupProgress, preparationParent, initialBuffering, soundRecovery, showControls,
    seeking, snapshot, skipStage, activeSegment, playbackSegments, subtitleCue, subtitleAppearance, subtitleSyncStatus, profilePreferences, deliveryBadge, playerSoundOnly, activeAction, activeChannel, playerActions, playerTools, choice,
    timelineFocused, seek, playerLive, overlayEntered, overlayClosing, reportOverlaySettled, sourceLoading, notReady,
    pickerCard, sources, visibleSources, sourcePage, sourceAddonCount, sourceMenu, sourceMenuOptions,
    sourceMenuChoice, picker, sourceProviderFilter, sourceActions, sourceActionChoice, focusedSource,
    sourceFilterFocus, sourceFacet, sourceSpread, sourceQualityValue, sourceProviderValue, failedSources,
    trackColumn, text, keyboard, episodeState, countdownState, calibrationValue, notice, pending, setup, serverConfigurable,
  } = props.view;
  const preparingTitle = createMemo(() => playbackParent(pickerCard() ?? activeAction()?.card,
    preparationParent()?.item, home()));
  const playingTitle = createMemo(() => playbackParent(activeAction()?.card,
    preparationParent()?.item, home(), pickerCard()));
  const playingLiveChannel = createMemo(() => {
    const id = activeChannel();
    if (!id) return undefined;
    return channels().find((ch: any) => ch.id === id) ?? searchChannels().find((ch: any) => ch.id === id);
  });
  const playingLiveProgram = createMemo(() => {
    const id = activeChannel();
    if (!id) return undefined;
    const list = programs()[id];
    if (!list?.length) return undefined;
    const now = guideWindow().now;
    return list.find((p: any) => now >= p.start_millis && now < p.end_millis);
  });
  const focusCovered = createMemo(() => !!overlay() || overlayClosing() || !!profileEditor() || screenSaver() ||
    !!error() || !!pending() || loading() || sourceLoading() || !!openingSource() || initialBuffering());
  // Reading one field must not subscribe every Home tile to the active row and hero.
  const homeContent = {
    get covered() { return focusCovered(); },
    get home() { return home(); },
    get hasHero() { return !!hero(); },
    presentation: { card: displayHero, mode: heroPresentation.mode, current: heroPresentation.current },
    focus: { zone, row, column, action: heroAction },
    billboard: {
      slide: () => Math.max(0, displayedFeatured()),
      started: heroCycle.started,
      active: () => !screenSaver() && !profileEditor() && !overlayClosing() && heroCycle.active() && heroCycle.animated(),
    },
    get shelfTop() { return shelfTitleY(); },
    columnForRow: (shelf) => homeRowFocus.resolve(shelf),
    isSaved,
    get waiting() { return waiting(); },
  } satisfies Parameters<typeof HomeView>[0]["content"];
  const welcomeChoiceCount = () => 1 + (setup.registration() ? 1 : 0) + (serverConfigurable ? 1 : 0);
  return (
    <>
      <TvView
        w={1920}
        h={1080}
        color={["player", "home", "detail"].includes(screen()) ? "rgba(0,0,0,0)" : palette.bg}
      >
        <TvView w={1920} h={1080} show={!screenSaver()}>
          <TvView w={1920} h={1080} show={!profileEditor() && overlay()?.kind !== "text" && overlay()?.kind !== "avatar"}>
            {/* The player is a native SceneGraph Video plane under the app's
                native text/visual layers. Hide the page behind it so stale
                artwork cannot cover the video. */}
            <TvView w={1920} h={1080} show={screen() !== "player" && !screenSaver()}>
              <HeroArtwork presentation={heroPresentation}
                logoBox={heroLogoBox()}
                dim={screen() === "detail" && ["episodes", "seasons", "recommendations"].includes(zone())
                  ? typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined" ? .35 : .5 : 0} />
              <Show when={!["welcome", "pairing", "signed-in", "profiles", "setup", "player", "settings"].includes(screen()) &&
                screen() !== "detail"}>
                <TopNavigation items={navs()} screen={screen()} selected={zone() === "nav" ? column() : undefined}
                  covered={focusCovered()}
                  profile={management()?.profiles.find((profile: any) => profile.id === (entering() ?? api.profile))} fontReady={fontsReady()} />
              </Show>
              <EntryScreensView screen={screen()} entry={{ loading: loading(), focused: !loading() && !error(),
                create: setup.registration(), changeServer: serverConfigurable, serverOrigin: api.origin,
                choice: Math.max(0, Math.min(column(), welcomeChoiceCount() - 1)) }}
                pairing={pairing()} pairingQr={qr()} pairingDeadline={pairingDeadline()}
                pairingFocused={pairingFocused() && !loading() && !error()}
                pairingChangeServer={serverConfigurable}
                pairingAction={serverConfigurable && column() === 1 ? 1 : 0}
                signedIn={signedIn()} onSignedIn={finishSignIn} />
              <Show when={screen() === "setup"}>
                <SetupScreen setup={setup} />
              </Show>
              <ProfilesView screen={screen()} profiles={management()?.profiles ?? []}
                create={available(management()?.capabilities.create)} manage={canManageProfiles()}
                index={column()} zone={zone()} loading={loading() || waiting()} />
              <CalendarView screen={screen()} board={{ entries: calendar()?.entries ?? [], days: calendarDaysList(),
                month: calendarMonth(), headerFocus: calendarHeaderFocus(), sources: calendar()?.sources,
                day: calendarDay(), active: calendarEntry(), dayFocused: zone() === "calendar-days",
                listFocused: zone() === "calendar-list", watchFocused: zone() === "calendar-watch",
                waiting: waiting() && !calendar(), error: error() }} />
              <HomeView screen={screen()} content={homeContent} />
              <DetailView screen={screen()} content={{ detail: detailForDisplay(),
                loaded: !!detail(), waiting: waiting(), choosing: askedSeason() !== undefined,
                hasEpisodes: detailShowsEpisodes(), episodes: detailEpisodes(), zone: zone(), column: column(),
                heroAction: heroAction(), seasonIndex: seasonIndex(), episodeColumn: detailColumn("episodes"),
                recommendationColumn: detailColumn("recommendations"), actionLabel: detailActionLabel(),
                progress: detailPlayProgress(),
                saved: !!detailForDisplay() && isSaved(detailForDisplay()!.item) }} />
              <BrowseScreen collection={collection} screen={screen()} zone={zone} column={column} key={key} search={search}
                searchCapabilities={searchCapabilities()} searchResults={searchResults()} searchError={searchError}
                library={library()} libraryQuery={libraryQuery()} libraryType={libraryType()} librarySort={librarySort()} libraryFilters={libraryFilters()}
                catalog={catalog()} discoverControls={discoverControls()} page={page()} loading={loading} waiting={waiting}
                grid={{ start: gridStart, count: gridCount, columns: gridColumns, offset: gridOffset }}
                gridFocus={{ active: () => zone() === "content", index: column }}
                gridSearch={{ channels: () => searchCapabilities().channels, pending: searchMediaPending, retry: searchNeedsRetry, query: search }}
                searchRowIndex={searchRowIndex()} searchMediaFocus={searchMediaFocus} searchMediaPending={searchMediaPending}
                searchNeedsRetry={searchNeedsRetry}
                searchRemembered={(id: string) => searchRowPositions.resolve(searchResults().rows.find((shelf: any) => shelf.id === id))}
                searchChannels={searchChannels()} hasPreviousChannelPage={!!edgeRequest(searchChannelPages(), "previous")}
                searchChannelFocus={searchChannelFocus}
                searchChannelsPending={searchChannelsPending()} searchChannelPaging={searchChannelPaging()}
                searchChannelError={searchChannelError()} />
              <Show when={screen() === "live"}>
                <LiveScreen spread={liveSpread()} viewer={liveViewer()} emptyFocus={liveEmptyFocus()}
                  pages={livePages()} recovery={liveRecovery()} failure={liveFailure()}
                  channels={channels()} channelIndex={liveChannelIndex()} program={currentProgram()}
                  groups={groups()} group={liveGroup()} zone={zone()} column={column} programs={programs()}
                  guideRowStart={guideRowStart()} guideStart={guideStart()} guideNow={guideWindow().now} waiting={waiting()} />
              </Show>
              <Show when={screen() === "settings"}>
                <SettingsView tabs={settingsTabs} tab={settingsTab()} items={settingsItems()}
                  zone={zone()} column={column()} waiting={waiting()} preferences={profilePreferences()?.preferences} />
              </Show>
            </TvView>
            <Show when={screen() === "player" && playerSoundOnly() && hasPresentedFrame()}>
              <PlaybackPreparation card={pickerCard() ?? activeAction()?.card} parentCard={preparingTitle()}
                fill={1} status="" soundOnly />
            </Show>
            <PlayerChrome screen={screen()} overlay={!!overlay()} overlayKind={overlay()?.kind} advancing={advancing()}
              openingSource={!!openingSource() && soundRecovery() === "idle"} initialBuffering={initialBuffering()} hasPresentedFrame={hasPresentedFrame()}
              fixingSound={soundRecovery() === "fixing"}
              live={playerLive()}
              liveChannel={playingLiveChannel()}
              liveProgram={playingLiveProgram()}
              liveNow={guideWindow().now}
              showControls={showControls() && !screenSaver() && !error()} loading={loading()}
              seeking={seeking()} buffering={snapshot()?.state === "buffering"} skipStage={skipStage()}
              segment={activeSegment()} segments={playbackSegments} subtitleCue={subtitleCue()}
              subtitleAppearance={subtitleAppearance()} subtitleSyncStatus={subtitleSyncStatus()}
              deliveryBadge={deliveryBadge()}
              snapshot={snapshot} action={activeAction()} parentCard={playingTitle()} canSeek={() => playerActions().seek}
              tools={playerTools} choice={choice} timelineFocused={timelineFocused} preview={seek}
              notReady={notReady()} />
          </TvView>
          <AppOverlays screen={screen()} openingSource={!!openingSource() && soundRecovery() === "idle"} initialBuffering={initialBuffering()} overlay={overlay()}
            entered={overlayEntered()} closing={overlayClosing()} settled={reportOverlaySettled}
            loading={loading()} hasPresentedFrame={hasPresentedFrame()}
            startupProgress={startupProgress()} parentCard={preparingTitle()}
            sourceLoading={sourceLoading()} pickerCard={pickerCard()} sources={sources()} visibleSources={visibleSources()}
            sourcePage={sourcePage()} sourceAddonCount={sourceAddonCount()} sourceMenu={sourceMenu()}
            sourceMenuOptions={sourceMenuOptions()} sourceMenuChoice={sourceMenuChoice()} sourceHeight={picker.height()}
            sourceProviderFilter={sourceProviderFilter()} sourceActions={sourceActions()} sourceActionChoice={sourceActionChoice()}
            focusedSource={focusedSource()} sourceFilterFocus={sourceFilterFocus()} sourceFacet={sourceFacet()}
            sourceFailure={picker.failure()} sourceSpread={sourceSpread()} sourceQualityValue={sourceQualityValue()}
            sourceProviderValue={sourceProviderValue()} failedSources={failedSources()} choice={choice()}
            profileEditor={profileEditor()} management={management()} trackColumn={trackColumn()} text={text()}
            keyboard={keyboard} activeAction={activeAction()} episode={episodeState().item} countdown={countdownState()}
            calibration={calibrationValue()} error={error()} errorCode={props.view.errorCode()} notice={notice()} pending={pending() && !waiting()}
            paletteBg={palette.bg} />
        </TvView>
        <IdleSaver active={screenSaver()} featured={home()?.featured} rows={home()?.rows} />
      </TvView>
    </>
  );
}
