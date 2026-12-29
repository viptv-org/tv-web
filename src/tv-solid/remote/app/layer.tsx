/** @jsxImportSource @solidtv/solid */
import { createEpisodePicker } from "../player/episode-picker";
import { createPlayerPanelAnnouncements } from "../player/panel-announcements";
import { createPlayerPanelInput } from "../player/panel-input";
import { batch, createEffect, on, onCleanup, type Accessor, type Setter } from "solid-js";
import { RemoteTvApi } from "../api";
import { KeyboardView } from "../KeyboardView";
import { createBackScene } from "../back-scene";
import { createHeldSelect } from "../held-select";
import { createActivateScene } from "../activate-scene";
import { createCardMenu } from "../menus/card";
import { createLiveMenu } from "../menus/live";
import { createMenuScene } from "../menu-scene";
import { createPlayerActivation } from "../activation/player";
import { createSeasonPicker } from "../activation/seasons";
import { createProfilesNavigation } from "../navigation/profiles";
import { createCalendarNavigation } from "../navigation/calendar";
import {
  CALENDAR_HEADER_CONTROLS,
  calendarMonthKey,
  initialCalendarDayIndex,
  shiftCalendarMonth,
} from "../calendar-model";
import { createDetailNavigation } from "../navigation/detail";
import { createPlayerNavigation } from "../navigation/player";
import { createHeroNavigation } from "../navigation/hero";
import { createHomeRowsNavigation } from "../navigation/home";
import { createSourceNavigation } from "../navigation/sources";
import { createOverlayNavigation } from "../navigation/overlays";
import { createSearchNavigation } from "../navigation/search";
import { createLiveNavigation } from "../navigation/live";
import { createContentNavigation } from "../navigation/content";
import { sourceActionOptions } from "../source-picker/options";
import { searchLetters } from "../SearchInput";
import { liveNoSourceActions } from "../liveEmpty";
import { createKeyboardScene, createMoveScene } from "../input-scene";
import { createSourcePlayScene } from "../source-play-scene";
import { createKeyboardInput } from "../input/keyboard";
import { createPlayerMediaKeys } from "../input/player-media";
import { installWindowInputs } from "../input/window-bindings";
import { installWebosLifecycle } from "../../webos";
import { installTizenLifecycle } from "../../platform/tizen-host";
import { installVisibilityLifecycle } from "../../platform/host-lifecycle";
import { createTextEntry } from "../text-entry";
import { publishTestSurface } from "../debug-surface";
import type { AppModel } from "./model";
import type { AppScenes } from "./scenes";
import { cardKey } from "../types";
import { deviceTitleKey } from "../device-playback";
import { applyScreenInset } from "../display";
import { createProfileEntry } from "../profile-entry";
import { createSettingsScene } from "../settings-scene";
import { createSetupScene, setupPlan } from "../setup/setup-scene";
import { activatePicker, movePicker } from "../setup/avatar-picker";
import type { Bootstrap } from "../types";
import type { StandInRefusal } from "../stand-in-clip";
import type { TvState } from "../state";
import type { Overlay } from "../app-types";
import type { createOverlayController } from "../overlay-controller";

/** The input layer: everything a key press can reach.
 *
 * Back, Select, the menu key, the navigation controllers, the text paths and the
 * raw window bindings are one module because they are one decision tree seen from
 * different keys: a press is routed by (screen, zone) exactly once. It is built
 * after the scenes and takes them whole, so it reads any page's state without a
 * bag of accessors.
 */
export function createScreenLayer(options: {
  api: RemoteTvApi;
  platform: string;
  tv: TvState;
  model: AppModel;
  scenes: AppScenes;
  overlays: ReturnType<typeof createOverlayController>;
  keyboardText: {
    text: Accessor<string>; setText: Setter<string>;
    key: Accessor<number>; setKey: Setter<number>;
    keyboardUpper: Accessor<boolean>; setKeyboardUpper: Setter<boolean>;
    keyboardSymbols: Accessor<boolean>; setKeyboardSymbols: Setter<boolean>;
    keyboardCharacters: Accessor<readonly string[]>;
  };
  screenSaver: Accessor<boolean>;
  handleIdleInput: () => boolean;
  reloadIdleImages: () => void;
  applyRevision: never;
  more: () => Promise<void>;
  onChangeServer?: () => Promise<void> | void;
}) {
  const { api, platform, tv, model, scenes, overlays, screenSaver, handleIdleInput, reloadIdleImages, more } = options;
  const retryNow = () => scenes.retry();
  const setRetry = (work: () => void) => scenes.setRetry(work);
  const searchMediaFocus = scenes.searchFocus.media.get;
  const searchChannelFocus = scenes.searchFocus.channel.get;
  const available = (value?: { availability: string }) => value?.availability === "Available";
  const {
    text, setText, key, setKey, keyboardUpper, setKeyboardUpper, keyboardSymbols, setKeyboardSymbols, keyboardCharacters,
  } = options.keyboardText;
  const {
    loading, setLoading, error, setError, playbackError, setPlaybackError, busy, screen, setScreen, zone, setZone,
    column, setColumn, row, setRow, heroAction, setHeroAction, choice, setChoice, page, setPage, 
    selected, 
    setPairingFocused, accountEmail, canManageAccount,
    setCanManageAccount, snapshot, showControls, setShowControls, setPauseRequested, seek, setSeek,
    seeking, setSeeking, trackColumn, setTrackColumn, activeAction, setActiveAction, activeChannel, setActiveChannel,
    activeSource, setActiveSource, openingSource, setOpeningSource, notReady, setNotReady,
    episodeState, countdownState, setAdvancing, 
    calibrationValue, setCalibrationValue,
  } = tv;
  const {
    home, setHome, management, setManagement, library, preferences, setPreferences, navs, navIndex,
    canManageProfiles, homeRowFocus, contentFocus,
  } = model;
  const {
    channels, groups, programs, liveSpread, liveViewer, liveRecovery, 
    picker, player, playerScene, playerTransport,
    playerActions, playerButtons, playerTools, timelineFocused, setTimelineFocused, chrome, segments, activeSegment,
    skipEnabled, refreshPlaybackSegments, activeSearchRow, search, searchResults, searchError,
    searchChannels, searchChannelsPending, searchMediaPending, searchNeedsRetry, 
    searchChannelError, detail, setPrograms, calendarDay, setCalendarDay, calendarDaysList, calendarEntry, setCalendarEntry, calendarDayEntries,
    calendarMonth, calendarHeaderFocus, setCalendarHeaderFocus, loadCalendarMonth,
    moveToItem, moveSearchRow, rememberSearchRow, setProgramIndex, contentRow, paging, liveScene, restartHeroCycling, openTracks,
    scopeSignal, restartPaging, shell, focusedCard, calendar, setHeroVisible, revisions, controlsTimer, updateSearch, closeOverlay,
    dismissOverlay, confirmExit, finishSignIn, start, resetScope, hidePlayerControls, liveIdentity, setLiveIdentity, applyBootstrap, clearProfileView,
    beginPairing, detailEpisodes, detailHasEpisodes, detailCursor, detailTarget, detailRow, detailFocus, seasonIndex, setSeasonIndex, askedSeason, setAskedSeason,
    setDetail, searchScene, heroCycle, heroIntentCard,
    isSaved, savedList, call, fail, notify, run, devicePlayback, deviceScope,
    session, history, navigate, openDetail, releaseTitle, restorePrevious, rememberHomeRow, rememberContentFocus, rememberDetailFocus,
    libraryType, librarySort, libraryDefaultQuery, load,
    libraryControlCount, applyLibrary, chooseLibrary, moreChannels, moveChannel, loadHomePage,
    activateCatalog, catalogControlCount, activateSources, sourceProviders, visibleSources, focusedSource, sourceSpread,
    sources, sourcePage, sourceActions, sourceMenu, sourceMenuChoice, sourceMenuOptions, sourceFilterFocus, sourceFacet, sourceProviderFilter,
    sourceLoading, sourceChannel, setSourceActionChoice, setSourceActions, setSourceFacet, setSourceFilterFocus, setSourceMenu,
    setSourceMenuChoice, countdown, dismissNext, advanceEpisode, revealEndedControls, livePlayback,
  } = scenes;
  const overlay = overlays.current;
  const overlayClosing = overlays.closing;
  createPlayerPanelAnnouncements({ overlay, choice, column: trackColumn });
  const openOverlay = overlays.open;
  const leavePage = () => {
    if (!loading()) return;
    if (!releaseTitle()) {
      if (!tv.replacing()) return;
      restartPaging();
    }
    setLoading(false);
  };
  const liveGroupChip = () => Math.max(0, groups().findIndex((value) => value.id === liveScene.group()) + 1);
    const heldSelect = createHeldSelect({
      target: () => menuScene.pressTarget(), layer: overlays.front,
      allowed: () => !overlays.front() || ["sources", "next"].includes(overlays.front()!.kind),
      blocked: () => activateScene.blocked() && (tv.pending() || screen() !== "player" || !!overlay()),
      onTimer: () => { (window as any).__holdPending = tv.pending(); (window as any).__holdLoading = loading(); },
      hold: () => {
        // On the player, long hold always asks for the active title's sources;
        // never route an active live channel through the home/detail hero card.
        if (screen() === "player" && !overlay()) { menu(); return; }
        const playCard = screen() === "detail" ? detailTarget()?.card ?? heroIntentCard() : heroIntentCard();
        if (!overlay() && zone() === "hero" && heroAction() === 0 && playCard) void playIntent(playCard, true).catch(fail);
        else menu();
      },
      activate: () => { void activate().catch(fail); },
    });
    const sourcePlay = createSourcePlayScene({
      api, picker, player, playerScene, transport: playerTransport,
      segments: { clear: segments.clear, refresh: refreshPlaybackSegments },
      screen, setScreen, zone, setZone, column, setColumn, row, setRow,
      setPlaybackError, setError, setLoading, activeAction, setActiveAction,
      activeChannel, setActiveChannel, activeSource, setActiveSource,
      openingSource: () => openingSource(), setOpeningSource, setNotReady, leavePage,
      overlays: { captureOrigin: () => overlays.captureOrigin(), hide: () => overlays.hide(), origin: () => overlays.origin() },
      overlay: () => overlay(), notify: message => notify(message), fail: error => fail(error),
      retry: work => { setRetry(work); },
      searchRequests: searchScene.requests,
      playerNavigation: { reset: () => playerNavigation.reset() }, setTimelineFocused, setShowControls, setChoice,
      hideControls: () => hideControls(), chrome, countdown, snapshot,
      deviceScope, deviceTitleKey, sourceHealth: scenes.sourceHealth,
      onFallbackSuccess: (card, source) => {
        if (preferences()?.preferences.remembered_source_reuse === false || !source.source_addon_id) return;
        const scope = deviceScope();
        const declaredAudio = (source.audio_languages?.length ?? 0) > 0;
        const language = declaredAudio
          ? player.tracks.audio.find(track => track.selected && track.language)?.language
          : undefined;
        // Save per-media override only so global defaults stay intact for other titles.
        void devicePlayback.rememberSource(scope, deviceTitleKey(scope, card), source, language, true).catch(() => {});
      },
      sourceChannel, signal: () => scopeSignal(),
    });
    const playIntent = sourcePlay.playIntent, playSource = sourcePlay.playSource;
    const resumeAutomaticStandIn = (refusal: StandInRefusal) => sourcePlay.resumeAutomaticStandIn(refusal);
    async function retryNotReady() {
      const value = notReady();
      if (!value) return;
      setNotReady(undefined);
      setChoice(0);
      if (value.action) picker.setAction(value.action);
      picker.startPosition.begin(value.card, false, value.positionMillis / 1000);
      await playSource(value.source, undefined, true, false);
    }
    function chooseAnotherNotReadySource() {
      const value = notReady();
      if (!value) return;
      if (value.action) picker.setAction(value.action);
      picker.startPosition.begin(value.card, false, value.positionMillis / 1000);
      const opening = playIntent(value.card, true, false, undefined, false, value.positionMillis / 1000);
      picker.setFailed(previous => new Set(previous).add(value.source.id));
      void opening.catch(fail);
    }
    async function activateNotReady(index: number) {
      if (index === 0) { await retryNotReady(); return; }
      if (index === 1) { chooseAnotherNotReadySource(); return; }
      await leavePlayer();
    }
    const backScene = createBackScene({
      platform, screen, zone, setZone, setColumn, history,
      restorePrevious, navigate, navs, error, setError, loading, setLoading,
      overlay: overlays.front,
      overlays: { close: focus => overlays.close(focus), restoreParent: () => overlays.restoreParent() },
      picker, sourceLoading, sourceActions, setSourceActions, sourceMenu, setSourceMenu,
      openingSource: () => openingSource(), setOpeningSource: value => setOpeningSource(value),
      notReady: () => !!notReady(), clearNotReady: () => setNotReady(undefined), sourcePlay,
      player: { stop: () => player.stop(), cancelPendingStart: () => player.cancelPendingStart(),
        get leaseId() { return player.leaseId; }, flushProgress: () => player.flushProgress() },
      transport: { retire: () => playerTransport.retire() },
      playerScene, playerNavigation: { cancel: () => playerNavigation.cancel() },
      segments: { clear: segments.clear },
      seeking, setSeeking, seek, setSeek, showControls, setShowControls, snapshot,
      countdown, setAdvancing, progressRefresh: shell.progressRefresh,
      setPlaybackError, setScreen, setRow,
      rememberHomeRow: () => rememberHomeRow(), rememberContentFocus: () => rememberContentFocus(),
      rememberDetailFocus: () => rememberDetailFocus(),
      search, updateSearch, searchMediaPending, searchChannelsPending,
      closeOverlay: () => closeOverlay(), dismissOverlay: () => dismissOverlay(),
      confirmExit: () => confirmExit(),
      finishSignIn: () => finishSignIn(), start: () => start(),
      startupAuthorityKnown: session.authorityKnown,
      serverConfigurable: Boolean(options.onChangeServer),
      applyScreenInset: value => applyScreenInset(value),
      resetScope: () => resetScope(), navIndex, hasProfile: () => !!api.profile,
      setupBack: () => setup.back(), closeSubtitleSettings: () => scenes.returnSubtitleSettings(),
      live: { channels: () => channels().length, groupChip: liveGroupChip },
    });
    const back = backScene.back, leavePlayer = backScene.leavePlayer;
    createEffect(() => {
      if (screen() !== "player" || ["paused", "ended", "error"].includes(snapshot()?.state ?? "")) setPauseRequested(false);
    });
    const hideControls = hidePlayerControls;
    const toggleSaved = savedList.toggleSaved;
    /**
     * LIVE-EMPTY-001 reads the account identity only when its empty or failed
     * form appears, so a working Live page never pays for it. Until it answers
     * the block holds its height and draws neither actions nor a who line.
     */
    createEffect(() => {
      const spread = liveSpread();
      if (
        screen() !== "live" ||
        !["no-source", "no-channels", "failed"].includes(spread) ||
        liveIdentity() !== undefined
      )
        return;
      void api.accountIdentity().then((value) => {
        setLiveIdentity(value);
      });
    });
    const profileEntry = createProfileEntry({
      api, call, management, available, run, refreshProfiles: () => refreshProfiles(),
      closeOverlay: () => closeOverlay(), openOverlay: value => {
        const parent = overlay();
        const editing = parent?.kind === "choices" && !!parent.profile;
        openOverlay(value, editing, editing);
      },
      clear: {
        stopPlayer: () => player.stop(), resetScope: () => resetScope(), history,
        setHome: value => setHome(value), setPage: value => setPage(value), setDetail: value => setDetail(value),
        setPrograms: value => setPrograms(value),
      },
      showHome: signal => batch(() => {
        setScreen("home"); setZone("hero"); setColumn(0); setRow(0); setHeroAction(0);
        return scenes.landing.begin(signal);
      }),
      showProfiles: index => batch(() => { setScreen("profiles"); setZone("profiles"); setColumn(index); }),
      applyBootstrap: (value, landed) => applyBootstrap(value as never, landed),
      addProfile: () => setup.beginProfile("add"),
    });
    const edit = profileEntry.edit, selectProfile = profileEntry.selectProfile;
    const settings = createSettingsScene({
      api, call, run, fail, retry: work => { setRetry(work); }, dialogs: { open: openOverlay, update: overlays.update, close: closeOverlay, dismiss: dismissOverlay },
      prompt: edit, notify, screen, setScreen, loading: setLoading,
      preferences, adoptPreferences: setPreferences, accountEmail,
      management, setManagement, canManageAccount, setCanManageAccount,
      devicePlayback, deviceScope, scope: () => scopeSignal(),
      stopPlayer: () => player.stop(), resetScope, landing: scenes.landing, clearProfileView, calibrate: setCalibrationValue,
      navigation: { zone, column, setZone, setColumn },
      manageProfile: index => settings.manageProfile(index),
      subtitlePlayback: scenes.subtitleSettingsPlayback, withSessionAuthority: shell.withSessionAuthority, subtitleStyleChanged: scenes.subtitleStyleChanged,
      onChangeServer: options.onChangeServer,
    });
    const setup = createSetupScene({
      api, call: (path, method, body) => call(path, method, body, scopeSignal()), prompt: edit,
      closePrompt: () => closeOverlay(), run: work => run(work), fail: error => fail(error),
      setRetry: work => { setRetry(() => void work()); },
      enter: () => {
        const signal = resetScope();
        setScreen("setup"); setZone("setup"); setColumn(0);
        return signal;
      },
      leave: to => {
        resetScope();
        setScreen(to); setZone(to);
        setColumn(to === "profiles" ? Math.max(0, (management()?.profiles.length ?? 1) - 1) : 0);
        if (to === "welcome") void setup.refreshRegistration();
      },
      signedIn: value => applyBootstrap(value as never),
      refreshProfiles: async () => { await refreshProfiles(); return management(); },
      copy: platform === "web" && typeof navigator !== "undefined" && navigator.clipboard
        ? value => navigator.clipboard.writeText(value) : undefined,
    });
    createEffect(on(() => screen() === "welcome", (welcome) => { if (welcome) setColumn(0); }));
    createEffect(() => {
      if (screen() === "welcome" && !loading()) void setup.refreshRegistration();
    });
    async function profileSetup(value: Bootstrap) {
      const plan = setupPlan(await api.freshIdentity(), value.profile_management, String(value.identity.profile_id ?? ""));
      if (!plan) return undefined;
      const suggested = value.identity.account?.name || value.identity.account?.username || "";
      return () => setup.beginProfile("required", plan.profile, suggested);
    }
    const welcomeActions = () => [
      "signin",
      ...(setup.registration() ? ["create"] : []),
      ...(options.onChangeServer ? ["change-server"] : []),
    ] as const;
    async function requestChangeServer() {
      if (!options.onChangeServer) return;
      await player.stop();
      await api.clearSession();
      resetScope();
      clearProfileView();
      await options.onChangeServer();
    }
    function activateWelcome() {
      const selectedAction = welcomeActions()[Math.max(0, Math.min(column(), welcomeActions().length - 1))] ?? "signin";
      if (selectedAction === "create") setup.beginCreate();
      else if (selectedAction === "change-server") void requestChangeServer().catch(fail);
      else void beginPairing();
    }
    async function activatePairing() {
      if (options.onChangeServer && tv.pairingFocused() && column() === 1) {
        await requestChangeServer();
        return;
      }
      await beginPairing();
    }
    async function activateAvatar(value: Extract<Overlay, { kind: "avatar" }>) {
      const result = activatePicker(value.state);
      overlays.update({ ...value, state: result.state });
      if (result.kind === "picked") await run(async () => { await value.pick(result.state); });
    }
    const settingsTabs = settings.tabs;
    const settingsTab = settings.tab;
    const settingsItems = settings.items;
    const settingsTabIndex = settings.tabIndex;
    const loadSettings = settings.load;
    const refreshProfiles = settings.refreshProfiles;
    const manageProfile = settings.manageProfile;
    const navigateSettings = settings.navigate;
    const settingsAbort = settings.abort;
    const navigationFocus = { zone, column, setZone, setColumn };
    const navigateProfiles = createProfilesNavigation({ focus: navigationFocus,
      count: () => management()?.profiles.length ?? 0, canCreate: () => available(management()?.capabilities.create), canManage: canManageProfiles });
    const navigateCalendar = createCalendarNavigation({ focus: navigationFocus,
      header: {index: calendarHeaderFocus, set: setCalendarHeaderFocus, count: () => CALENDAR_HEADER_CONTROLS + calendarDaysList().length},
      days: {index: calendarDay, set: setCalendarDay, count: () => calendarDaysList().length},
      entries: {index: calendarEntry, set: setCalendarEntry, count: () => calendarDayEntries().length}, navIndex: () => navIndex("calendar") });
    async function activateCalendarHeader() {
      const slot = calendarHeaderFocus();
      if (slot === 0) {
        await loadCalendarMonth(shiftCalendarMonth(calendarMonth(), -1), { headerSlot: 0 });
      } else if (slot === 2) {
        await loadCalendarMonth(shiftCalendarMonth(calendarMonth(), 1), { headerSlot: 2 });
      } else if (slot === 1) {
        const currentMonth = calendarMonthKey();
        if (calendarMonth() !== currentMonth) {
          await loadCalendarMonth(currentMonth);
        } else {
          const days = calendarDaysList();
          const targetDay = initialCalendarDayIndex(days, currentMonth);
          setCalendarDay(targetDay);
          setCalendarEntry(0);
          if (days.length > 0) setCalendarHeaderFocus(CALENDAR_HEADER_CONTROLS + targetDay);
        }
      }
    }
    const navigateDetail = createDetailNavigation({ focus: navigationFocus,
      season: {index: seasonIndex, count: () => detail()?.seasons.length ?? 0},
      episodes: {enabled: detailHasEpisodes, count: () => detailEpisodes().length, cursor: detailCursor},
      recommendations: () => detail()?.recommendations.length ?? 0, remembered: region => detailFocus.resolve(detailRow(region)),
      paging: {move: moveToItem, more: () => { void more(); }} });
    const playerNavigation = createPlayerNavigation({
      scope: () => screen() === "player" && !overlay() && !loading() && !error() && !notReady() &&
        ["ready", "playing", "paused"].includes(snapshot()?.state ?? "") ? snapshot()?.sessionId : undefined,
      selection: {index: choice, set: setChoice, timeline: timelineFocused, setTimeline: setTimelineFocused},
      timeline: {seeking, allowed: () => playerActions().seek, duration: () => snapshot()?.time.durationSeconds,
        position: () => snapshot()?.time.positionSeconds ?? 0, preview: seek, setPreview: setSeek},
      controls: {count: () => playerButtons().length, bounds: scenes.playerButtonBounds, ids: () => playerButtons().map(button => button.id), show: () => { setShowControls(true); }, activity: hideControls} });
    createEffect(() => {
      if (screen() !== "player" || overlay() || loading() || error() || seeking() || !timelineFocused()) playerNavigation.cancel();
    });
    const navigateHero = createHeroNavigation({focus: navigationFocus, action: setHeroAction, row: setRow, homeNavIndex: () => navIndex("home"),
      home: {rows: () => home()?.rows ?? [], resolve: index => homeRowFocus.resolve(home()?.rows[index]), remember: rememberHomeRow},
      detail: {hasEpisodes: detailHasEpisodes, recommendations: () => detail()?.recommendations.length ?? 0, seasons: () => detail()?.seasons.length ?? 0, remembered: region => detailFocus.resolve(detailRow(region))}});
    const navigateHomeRows = createHomeRowsNavigation({focus: navigationFocus, row: {index: row, set: setRow},
      rows: () => home()?.rows ?? [], resolve: shelf => homeRowFocus.resolve(shelf), remember: rememberHomeRow, load: loadHomePage, move: moveToItem});
    const navigateSources = createSourceNavigation({manual: () => { picker.manual.set(true); },
      actions: {open: () => !!sourceActions(), set: setSourceActionChoice, count: () => sourceActionOptions.length},
      menu: {open: () => !!sourceMenu(), set: setSourceMenuChoice, count: () => sourceMenuOptions().length},
      filters: {focused: sourceFilterFocus, focus: setSourceFilterFocus, facet: setSourceFacet},
      rows: {index: choice, set: setChoice, count: () => visibleSources().length}});
    const navigateOverlay = createOverlayNavigation({selection: {index: choice, set: setChoice}, tracks: {index: trackColumn, set: setTrackColumn},
      closeChoice: () => closeOverlay(),
      avatar: (value, dx, dy) => { overlays.update({ ...value, state: movePicker(value.state, dx, dy) }); },
      calibration: {value: calibrationValue, set: setCalibrationValue, preview: applyScreenInset}, keyboard: setKey, sources: navigateSources});
    const navigateSearch = createSearchNavigation({focus: navigationFocus, keyboard: {index: key, set: setKey}, navIndex: () => navIndex("search"),
      media: {count: () => page().cards.length, available: () => searchResults().rows.length > 0, moveRow: moveSearchRow, error: () => searchError() || activeSearchRow()?.message || (activeSearchRow()?.state === "Failed" ? "This search provider could not respond. Try again." : ""), needsRetry: searchNeedsRetry,
        remembered: searchMediaFocus, remember: rememberSearchRow, move: index => {setColumn(Math.max(0, Math.min(index, page().cards.length - 1))); rememberSearchRow(column());}},
      channels: {count: () => searchChannels().length, error: searchChannelError,
        remembered: searchChannelFocus, remember: index => {scenes.searchFocus.channel.set(index);}, move: step => moveChannel(step, true)}});
    const navigateLive = createLiveNavigation({focus: navigationFocus,
      emptyActions: () => liveSpread() === "no-source" ? liveNoSourceActions(liveViewer()).length : liveRecovery().length,
      navIndex: () => navIndex("live"), channels: () => channels().length, groups: () => groups().length,
      rememberedChannel: () => liveScene.channelIndex(), groupChip: liveGroupChip,
      programs: {set: setProgramIndex, count: () => programs()[channels()[column()]?.id]?.length ?? 1}, moveChannel: step => moveChannel(step, false),
      recenterProgram: () => liveScene.focusGuideProgram()});
    const navigateContent = createContentNavigation({screen, focus: navigationFocus, navIndex, libraryControls: libraryControlCount,
      catalogControls: catalogControlCount, collection: scenes.collection,
      content: {count: () => screen() === "detail" ? detailHasEpisodes() ? detailEpisodes().length : detail()?.recommendations.length ?? 0 : page().cards.length,
        columns: () => screen() === "live" ? 1 : screen() === "search" ? 5 : screen() === "detail" ? 4 : 7,
        cursor: () => page().next_cursor, remembered: () => contentFocus.resolve(contentRow())},
      search: {needsRetry: searchNeedsRetry, remember: index => {scenes.searchFocus.media.set(index);}},
      paging: {move: moveToItem, more: () => {void more();}}, loadGuide: index => {void liveScene.guides.load(index);}});
    const inputScene = createMoveScene({
      screen, zone, setZone, setColumn, overlay: overlays.front, openingSource: () => openingSource(),
      notReady: () => !!notReady(), choice, setChoice,
      error, loading, countdown, paging, landing: scenes.landing, liveScene, restartHeroCycling: () => restartHeroCycling(),
      revealEndedControls: () => revealEndedControls(),
      rememberContentFocus: () => rememberContentFocus(), rememberDetailFocus: () => rememberDetailFocus(),
      setPairingFocused: value => setPairingFocused(value),
      pairingChoices: () => options.onChangeServer ? 2 : 1,
      navs,
      contentFocus: { resolve: row => contentFocus.resolve(row as never) }, contentRow: () => contentRow() as never,
      libraryControlCount, navigateOverlay: (modal, dx, dy) => navigateOverlay(modal, dx, dy),
      playerNavigation: { move: (dx, dy) => playerNavigation.move(dx, dy) },
      navigateProfiles: (dx, dy) => navigateProfiles(dx, dy),
      navigateSetup: (dx, dy) => setup.move(dx, dy),
      welcomeChoices: () => welcomeActions().length,
      navigateSettings: (dx, dy) => navigateSettings(dx, dy),
      navigateDetail: (dx, dy) => navigateDetail(dx, dy),
      navigateCalendar: (dx, dy) => navigateCalendar(dx, dy),
      navigateHero: (dx, dy, at) => navigateHero(dx, dy, at as never),
      navigateHomeRows: (dx, dy) => navigateHomeRows(dx, dy),
      navigateSearch: (dx, dy) => navigateSearch(dx, dy),
      navigateLive: (dx, dy) => navigateLive(dx, dy),
      enterCollection: scenes.collection.enter,
      navigateContent: (dx, dy) => navigateContent(dx, dy),
    });
    const keyboardScene = createKeyboardScene({
      overlay: () => overlay(), text, setText: value => setText(value as never), key, search, updateSearch,
      keyboardCharacters, setKeyboardUpper: value => setKeyboardUpper(value), setKeyboardSymbols: value => setKeyboardSymbols(value),
      setZone: value => setZone(value), setColumn: value => setColumn(value), run: work => run(work),
      dismissOverlay: () => dismissOverlay(),
    });
    const move = inputScene.move, completeTextInput = keyboardScene.completeTextInput,
      keyboardActivate = keyboardScene.keyboardActivate;
    const episodes = createEpisodePicker({
      card: () => activeAction()?.card, lease: () => player.leaseId, selected: choice, select: setChoice,
      current: overlay, open: openOverlay, close: () => closeOverlay(),
      detail: (card, cursor, signal) => api.detail(card, cursor, signal),
      play: sourcePlay.playPickedEpisode, now: () => api.serverNow,
    });
    const activatePlayer = createPlayerActivation({player, snapshot, setPlaying: playerTransport.setPlaying, actions: playerActions, action: activeAction, channel: activeChannel, choice, buttons: playerButtons,
      live: livePlayback,
      timeline: {value: seek, set: setSeek, seeking: setSeeking}, chrome: {visible: showControls, set: setShowControls, hide: hideControls},
      segments: {active: activeSegment, clear: segments.clear, refresh: refreshPlaybackSegments},
      skipEnabled: () => preferences()?.preferences.skip_intros !== false, next: advanceEpisode, tracks: openTracks, play: playIntent,
      toggleAspect: () => { player.toggleAspectMode(); },
      episodes: episodes.open});
    const chooseSeason = createSeasonPicker({current: detail, adopt: setDetail, season: {current: seasonIndex, set: setSeasonIndex, asked: {current: askedSeason, set: setAskedSeason}},
      focus: navigationFocus, choice: setChoice, loading: setLoading, rememberedEpisode: () => detailFocus.resolve(detailRow("episodes")), restart: restartPaging, landing: scenes.landing,
      request: (card, cursor, signal) => api.detail(card, cursor, signal), open: openOverlay, close: closeOverlay});
    const activateScene = createActivateScene({
      api, signal: () => scopeSignal(), screen, zone, column, row, choice, key, heroAction,
      notReady: () => !!notReady(), activateNotReady,
      overlay: overlays.front, overlayClosing: overlays.lingering, pending: tv.pending, loading, replacing: tv.replacing, error, unavailable: () => tv.errorCode() === "metadata_not_found", setError: value => setError(value),
      setZone: value => setZone(value), setColumn: value => setColumn(value), setChoice: value => setChoice(value), setHome: value => setHome(value),
      home, page, detail, management, navs, groups, channels, searchChannels, search,
      searchChannelFocus, settingsItems: () => settingsItems(),
      libraryType, librarySort, calendarDayEntries, calendarEntry, activateCalendarHeader, detailTarget, heroIntentCard,
      detailHasEpisodes, detailEpisodes, trackColumn, calibrationValue, searchLetters,
      countdown, revealEndedControls: () => revealEndedControls(), restartHeroCycling: () => restartHeroCycling(),
      retry: () => retryNow(), run: work => run(work), load: work => load(work), paging, liveScene,
      closeOverlay: (restoreFocus?: boolean) => closeOverlay(restoreFocus), openOverlay: value => openOverlay(value),
      navigate: target => navigate(target), openDetail: card => openDetail(card), openCatalog: row => scenes.navigationScene.openCatalog(row),
      beginPairing: () => beginPairing(), activatePairing: () => activatePairing(), finishSignIn: () => finishSignIn(),
      activateWelcome: () => activateWelcome(), activateSetup: () => setup.activate(),
      activateAvatar: value => activateAvatar(value),
      manageProfile: index => manageProfile(index), selectProfile: index => selectProfile(index),
      chooseSeason: () => chooseSeason(), advanceEpisode: () => advanceEpisode(),
      dismissNext: () => dismissNext(), activateSources: () => activateSources(),
      activatePlayer: () => activatePlayer(), playIntent, toggleSaved: card => toggleSaved(card),
      updateSearch: (value, immediate) => updateSearch(value, immediate),
      moreChannels: direction => moreChannels(direction),
      chooseLibrary: control => chooseLibrary(control as never),
      applyLibrary: query => applyLibrary(query as never),
      libraryDefaultQuery: () => libraryDefaultQuery() as unknown as Record<string, unknown>,
      activateCollection: scenes.collection.row.activate,
      activateCatalog: index => activateCatalog(index),
      keyboardActivate: overlay => keyboardActivate(overlay),
      nativeTextTarget: () => nativeTextTarget() as unknown,
      nativeTextPort: () => textEntry.editing ? (globalThis as { __viptvNativeTextEntry?: { ownsInput: () => boolean } }).__viptvNativeTextEntry : undefined,
      nativeTextEditing: () => textEntry.editing ? { open: (target: unknown) => textEntry.editing!.open(target as never) } : undefined,
      chrome,
    });
    const activate = activateScene.activate;
    const showLiveMenu = createLiveMenu({request: call, path: path => api.scoped(path),
      dialogs: {open: openOverlay, close: closeOverlay}, play: playIntent,
      favoriteChanged: (id, favorite) => liveScene.setChannelFavorite(id, favorite)});
    const showCardMenu = createCardMenu({dialogs: {open: openOverlay, close: closeOverlay}, details: openDetail,
      play: playIntent, saved: isSaved, toggleSaved});
    const menuScene = createMenuScene({
      screen, zone, column, row, choice, key, heroAction, overlay: overlays.front, focusedSource,
      sourceFilterFocus, sourceFacet, sourcePage, selected, focusedCard, heroIntentCard, isSaved, cardKey,
      channels, searchChannels, settingsItems: () => settingsItems(), visibleSources, sourceActions, sourceMenu,
      setSourceActions: value => setSourceActions(value), setSourceActionChoice: value => setSourceActionChoice(value),
      preferDirect: () => platform === "roku" || devicePlayback.preferDirectPlay,
      picker, player, playerScene, chrome, activeAction, activeChannel, playIntent, advanceEpisode, countdown,
      showLiveMenu: channel => showLiveMenu(channel), showCardMenu: card => showCardMenu(card),
      manageProfile: index => manageProfile(index), canManageProfiles: () => canManageProfiles(),
      fail: error => fail(error),
    });
    const menu = menuScene.menu;
    createEffect(() => publishTestSurface(() => {
      const state = screen();
      return {
        screen: state, zone: zone(), column: column(), row: row(), heroAction: heroAction(), choice: choice(),
        navs: navs(), overlayKind: overlay()?.kind, sources: sources().length,
        sourceProviders: sourceProviders().map(([label]) => label).join(","),
        playerState: String(snapshot()?.state ?? ""), playbackError: playbackError(),
        notReady: notReady()?.source.id ?? "",
        showControls: showControls(), heroStarted: heroCycle.active() ? heroCycle.started() : undefined,
        seeking: seeking(), snapshot: snapshot(), timelineFocused: timelineFocused(), playerLive: livePlayback(),
        playerTools: playerTools().map(tool => tool.id).join(","),
        playerAspect: tv.aspectMode(),
        sourcePhase: sourcePage()?.discovery_phase ?? "",
        sourcePreparing: sourceLoading() && !overlay(),
        busy: loading() || seeking() || snapshot()?.state === "buffering",
        sourceIdentity: focusedSource()?.id ?? "",
        episode: activeAction()?.card.identity.episode?.episode,
        nextStatus: episodeState().status, nextPrepared: !!episodeState().prepared,
        countdownRemaining: countdownState().remaining,
        sourceMenu: sourceMenu(), sourceFilterFocus: sourceFilterFocus(), sourceFacet: sourceFacet(),
        sourceMenuChoice: sourceMenuChoice(), sourceFilter: sourceProviderFilter(), sourceFailure: picker.failure(),
        librarySort: String(library()?.query?.sort ?? ""), calendarEntries: calendar()?.entries.length ?? 0,
        calendarMonth: screen() === "calendar" ? calendarMonth() : "",
        sourceStatus: String(sourceSpread()), ready: !loading() && !busy(),
        channelId: (state === "live" && zone() === "content" ? channels()[column()]
          : state === "search" && zone() === "search-channels" ? searchChannels()[column()] : undefined)?.id ?? "",
        searchRow: state === "search" ? activeSearchRow()?.id ?? "" : "",
        searchRows: state === "search" ? searchResults().rows.length : 0,
        saver: screenSaver(), liveSpread: String(state === "live" ? liveSpread() : ""),
      };
    }));
    const textEntry = createTextEntry({
      api, screen, overlay: () => overlay(), overlayClosing, screenSaver, zone,
      text, setText: value => setText(value), search, updateSearch,
      complete: isOverlay => completeTextInput(isOverlay), dismissOverlay: () => dismissOverlay(),
      handleIdleInput: () => handleIdleInput(), notify: message => notify(message),
    });
    const textInput = textEntry.textInput, nativeTextTarget = textEntry.nativeTarget;
    let inputRequested = false;
    let mediaKeys: ReturnType<typeof createPlayerMediaKeys> | undefined;
    createEffect(() => {
      if (screen() !== "player") mediaKeys?.cancel();
    });
    const suspendPlayback = async () => {
      heldSelect.cancel();
      playerNavigation.cancel();
      countdown.cancel();
      mediaKeys?.cancel();
      if (screen() !== "player") return;
      playerTransport.retire();
      await player.suspend();
    };
    const resumePlayback = async () => {
      if (screen() !== "player" || !player.hasSuspended) return;
      try { await player.restoreSuspended(); } catch (error) { fail(error); }
    };
    createEffect(() => {
      if (inputRequested) return;
      inputRequested = true;
      mediaKeys = createPlayerMediaKeys({player, snapshot, setPlaying: playerTransport.setPlaying, actions: playerActions, active: activeAction,
        seeking: {current: seeking, set: setSeeking}, preview: {current: seek, set: setSeek},
        revealEnded: revealEndedControls, play: playIntent, chrome: {show: setShowControls, hide: hideControls},
        segments: {clear: segments.clear, refresh: refreshPlaybackSegments,
          active: activeSegment, skipEnabled: skipEnabled}, fail});
      const panelInput = createPlayerPanelInput({ overlay, choice, select: setChoice, trackColumn, selectTrackColumn: setTrackColumn, fail });
      window.addEventListener("keyup", panelInput.release, true);
      onCleanup(() => window.removeEventListener("keyup", panelInput.release, true));
      const input = createKeyboardInput({screen, overlay, zone, playerPanel: panelInput.key, cancelCountdown: () => countdown.cancel(), hideControls,
        handleIdleInput: () => handleIdleInput(),
        pair: async () => { activateWelcome(); }, stop: leavePlayer, text: setText, query: search, search: updateSearch, fail,
        media: mediaKeys});
      onCleanup(installWindowInputs({keyboard: input, screen, overlay, loading, error, pair: beginPairing,
        create: () => { if (setup.registration()) setup.beginCreate(); },
        hasCreate: () => setup.registration(),
        changeServer: options.onChangeServer ? () => { void requestChangeServer().catch(fail); } : undefined,
        handleIdleInput: () => handleIdleInput(),
        textInput, playerPanel: panelInput.pointer,
        next: {advance: advanceEpisode, dismiss: dismissNext}, cancelHold: () => {heldSelect.cancel(); playerNavigation.cancel(); panelInput.cancel();}, cancelCountdown: () => countdown.cancel(),
        visible: setHeroVisible, wake: reloadIdleImages, fail}));
      const lifecycle = { suspend: suspendPlayback, resume: resumePlayback };
      onCleanup(platform === "webos"
        ? installWebosLifecycle(lifecycle)
        : platform === "tizen"
          ? installTizenLifecycle(lifecycle)
          : installVisibilityLifecycle(lifecycle));
    });
    onCleanup(() => {
      mediaKeys?.cancel();
      shell.dispose();
      playerTransport.retire();
      heldSelect.cancel();
      playerNavigation.cancel();
      overlays.dispose();
      shell.abort();
      settingsAbort();
      picker.operation.get()?.abort();
      revisions.stop();
      clearTimeout(searchScene.requests.timer);
      clearTimeout(controlsTimer);
      void player.dispose();
    });
    function keyboard(isModal = false) {
      return <KeyboardView numeric={!!(isModal && overlay()?.kind === "text" && (overlay() as Extract<Overlay, { kind: "text" }>).numeric)}
        modal={isModal} letters={keyboardCharacters()} upper={keyboardUpper()} symbols={keyboardSymbols()} selected={key()} />;
    }

  return {
    fail, updateSearch,
    playSource, resumeAutomaticStandIn, settingsTabIndex,
    cancelPlay: () => sourcePlay.intents.next(),
    activate, activatePlayer, activateScene, back, backScene, chooseSeason, edit, heldSelect, hideControls,
    inputRequested, inputScene, keyboard, keyboardScene, loadSettings, manageProfile, menu, menuScene, move,
    navigateCalendar, navigateContent, navigateDetail, navigateHero, navigateHomeRows, navigateLive, navigateOverlay, navigateProfiles, navigateSearch,
    navigateSettings, navigateSources, navigationFocus, playIntent, playerNavigation, profileEntry, refreshProfiles, settings, settingsAbort, sourcePlay,
    settingsItems, settingsTab, settingsTabs, showCardMenu, showLiveMenu, textEntry, textInput,
    toggleSaved, setup, profileSetup,
  };
}

export type ScreenLayer = ReturnType<typeof createScreenLayer>;
