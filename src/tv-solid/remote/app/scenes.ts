import type { Accessor } from "solid-js";
import { batch, createEffect, createMemo, createSignal, on, onMount } from "solid-js";
import { runtimeObserver } from "../../platform/runtime-observation";
import { RemoteTvApi } from "../api";
import { isCatalogScreen } from "../app-types";
import { SOUND_RECOVERY_APPLIED, SOUND_RECOVERY_FAILED } from "../playback";
import { cardKey, type Bootstrap, type Card, type LivePage, type Preferences, type Source } from "../types";
import { AutoplayCountdown } from "../autoplay-countdown";
import { createCatalogCollection } from "../catalog-carousel";
import { createCalendarScene } from "../calendar-scene";
import { CALENDAR_HEADER_CONTROLS, calendarDetailCard } from "../calendar-model";
import { edgeRequest } from "../channelWindow";
import { deviceTitleKey } from "../device-playback";
import { episodeKey } from "../episode-preparation";
import { createHeroScene } from "../hero-scene";
import { rowStops, shelfPreview, stopKey } from "../home-see-all";
import { createLandingScene } from "../landing-scene";
import { createLibraryControls } from "../library/controls";
import { createListLifecycle } from "../list-lifecycle";
import { createChannelRefresh } from "../paging/channel-refresh";
import { createChannelMovement } from "../paging/channel-movement";
import { createChannelPager } from "../paging/channel-pages";
import { createCatalogPager } from "../paging/catalog";
import { createDetailPager } from "../paging/detail";
import { createHomePager } from "../paging/home";
import { createCatalogControls } from "../catalog-controls";
import { createPagingScene } from "../paging-scene";
import { createPlayerChrome, isLivePlayback } from "../player-chrome";
import { createPlaybackSegments } from "../player/segments";
import { type SubtitleSyncUiState } from "../player/provider-subtitles";
import { captionCssColor, resolveCaptionAppearance } from "../player/caption-backing";
import { createTrackPicker } from "../player/tracks";
import { tracksRevisionKey } from "../player/track-revision";
import { SourceHealth } from "../source-health";
import { createPlayerScene } from "../player-scene";
import { createSearchScene } from "../search-scene";
import { createSessionScene } from "../session-scene";
import { createDetailScene } from "../detail-scene";
import type { createOverlayController } from "../overlay-controller";
import type { PlayIntent } from "../source-picker/intent-types";
import { createShell } from "../shell";
import type { StandInRefusal } from "../stand-in-clip";
import { createSourcePickerScene } from "../source-picker-scene";
import { createLiveScene } from "../live-scene";
import { liveKeepsToday } from "../liveEmpty";
import { createNavigationScene } from "../navigation-scene";
import { createSavedList } from "../saved-list";
import { createStartupProgress } from "../startup-progress";
import { presentationKey } from "../presentation-card";
import { skipLabel } from "../player/skip-intro";
import type { AppModel } from "./model";
import type { TvState } from "../state";

/** The app's scenes: everything that owns a page's data or the player.
 *
 * Constructed once, in dependency order, from the network, the screen's own
 * signals (`tv`), the loaded model, the overlays and the shell. Cross-references
 * that point *forward* are lazy arrows — the same way the closure always worked —
 * so nothing here is read before the first frame.
 */
export function createAppScenes(options: {
  api: RemoteTvApi;
  platform: string;
  initialLoading: boolean | undefined;
  tv: TvState;
  model: AppModel;
  overlays: ReturnType<typeof createOverlayController>;
  screenSaver: Accessor<boolean>;
  /** The hold's cancel, wired by the input layer (which owns the hold). */
  cancelHold: () => void;
  /** The picker's answer: starting a chosen stream. */
  play: (source: Source, direct?: boolean, manual?: boolean, forceGateway?: boolean) => Promise<boolean>;
  /** The revision that landed while a screen was open (the shell owns it). */
  applyRevision: (fresh: never, signal: AbortSignal, profile: string, commit: () => void) => Promise<void>;
  // Created later in the closure; every use is at runtime, never at setup.
  settingsTabIndex: (label: string) => number;
  loadSettings: (tab: number, signal: AbortSignal) => Promise<void>;
  settingsCount: () => number;
  keyboardKey: Accessor<number>;
  route: (dx: number, dy: number) => void;
  hideControls: () => void;
  playIntent: PlayIntent;
  resetSettings: () => void;
  cancelPlay: () => void;
  exitApp: () => void;
  more: () => Promise<void>;
  adoptChannelWindow: (pages: LivePage[], searching?: boolean, replace?: boolean) => void;
  profileSetup: (value: Bootstrap) => Promise<(() => void) | undefined>;
  onAutomaticStandIn?: (refusal: StandInRefusal) => void;
}) {
  const {
    api, platform, tv, model, screenSaver, cancelHold, play, applyRevision, settingsTabIndex, loadSettings,
    hideControls, playIntent, resetSettings, more, adoptChannelWindow, cancelPlay, exitApp,
  } = options;
  const overlays = options.overlays;
  const overlay = overlays.current;
  const overlayClosing = overlays.closing;
  const openOverlay = overlays.open;
  const available = (value?: { availability: string }) => value?.availability === "Available";
  const isRokuUi = typeof (globalThis as any).__SolidTVRokuRenderer !== "undefined";
  const {
    loading, setLoading, error, setError, setPlaybackError, pending, busy,
    screen, setScreen, zone, setZone, column, setColumn, row, setRow, heroAction, setHeroAction, choice, setChoice,
    page, setPage, controls, setControls, catalog, setCatalog, filters, setFilters, selected, setSelected,
    setPairing, setPairingDeadline, setPairingFocused,
    signedIn, setSignedIn, setQr, setAccountEmail, setCanManageAccount,
    snapshot, setSnapshot, showControls, setShowControls, aspectMode, setAspectMode, pauseRequested, setPauseRequested,
    seek, setSeek, seeking, trackColumn, setTrackColumn,
    activeAction, setActiveAction, activeChannel, setActiveChannel, activeSource, setActiveSource,
    openingSource, notReady, setNotReady, hasPresentedFrame, setHasPresentedFrame, setCaptionOverride, saved, setSaved,
    episodeState, setEpisodeState, setCountdownState, advancing, setAdvancing,
    playbackRevision, setPlaybackRevision, deviceRevision,
    sourceMemoryPending, setSourceMemoryPending,
  } = tv;
  const {
    home, setHome, management, setManagement, setNavigation,
    discoveryTypes, setDiscoveryTypes, setCalendarAvailable, adoptDiscoveryControls,
    library, setLibrary,
    preferences, setPreferences, navs, navIndex, canManageProfiles, searchCapabilities,
    homeRowFocus, contentFocus,
  } = model;
    const landing = createLandingScene({
      screen, zone, setZone, column, setColumn,
      // Every position an arrow can change: one left out makes a press the page already answered play twice.
      position: () => [screen(), zone(), column(), row(), heroAction(), options.keyboardKey(), searchRowIndex(),
        calendarHeaderFocus(), calendarDay(), calendarEntry(), liveScene.programIndex()].join(),
      count: region => {
        if (region === "rows") return home()?.rows.length ?? 0;
        if (region === "episodes") return detailHasEpisodes() ? detailEpisodes().length : detail()?.recommendations.length ?? 0;
        if (region === "recommendations") return detail()?.recommendations.length ?? 0;
        if (region === "calendar-list" || region === "calendar-watch") return calendarDayEntries().length;
        if (region === "search-channels") return searchChannels().length;
        if (region === "settings-content") return options.settingsCount();
        if (region === "filters") return catalogControlCount();
        if (region === "collection") return Math.min(5, page().cards.length);
        if (region === "content") return screen() === "live" ? channels().length : page().cards.length;
        return 0;
      },
      drawn: control =>
        control === "filters" ? column() < catalogControlCount()
          : control === "library-controls" ? !!libraryType()
          : control === "live-groups" ? liveChipDrawn()
            : control === "seasons" ? !!detail()?.seasons.length
              : control !== "calendar-days" || calendarHeaderFocus() < CALENDAR_HEADER_CONTROLS + calendarDaysList().length,
      pageControl: () => {
        const control = { home: "hero", calendar: "calendar-days", search: "keyboard", settings: "settings-nav" }[screen() as string];
        if (control) return { zone: control, column: 0 };
        if (screen() === "detail") return detail()?.seasons.length ? { zone: "seasons", column: seasonIndex() } : { zone: "hero", column: 0 };
        if (screen() === "live" && liveChipDrawn()) return { zone: "live-groups", column: liveGroupChip() };
        if (screen() === "library" && libraryType()) return { zone: "library-controls", column: 0 };
        if (isCatalogScreen(screen()) && catalogControlCount()) return { zone: "filters", column: 0 };
        return { zone: "nav", column: navIndex(screen()) };
      },
      paging: () => paging.waiting(),
      covered: () => (!!overlay() && !overlayClosing()) || !!error() || !!openingSource(),
      route: (dx, dy) => options.route(dx, dy),
    });
    const liveScene = createLiveScene({
      api, scope: () => shell.controller(), screen, setScreen, setRow, zone, column, setZone, setColumn,
      loading, setLoading, navIndex, landing,
      call: (path, method, body, signal) => call(path, method, body, signal),
      fail: error => fail(error), notify: message => notify(message),
      settingsTabIndex: label => settingsTabIndex(label),
      loadSettings: (tab, signal) => loadSettings(tab, signal),
      remember: () => remember(), history: () => history,
      resetScope: () => resetScope(), setPage,
      adoptChannelWindow: (pages, searching, replace) => adoptChannelWindow(pages, searching, replace),
      restartPaging: () => restartPaging(),
      edgeRequest: (pages, direction) => edgeRequest(pages, direction),
      refreshChannelPage: (searching, signal) => refreshChannelPage(searching, signal as AbortSignal),
    });
    const { pages: livePages, channels, groups, group: liveGroup, chosenGroup, programs, failure: liveFailure, identity: liveIdentity,
      guideInfo, spread: liveSpread, viewer: liveViewer, emptyFocus: liveEmptyFocus, recovery: liveRecovery,
      channelIndex: liveChannelIndex, rowStart: guideRowStart, currentProgram, guideWindow, guideStart } = liveScene;
    const setLivePages = liveScene.setPages, setPrograms = liveScene.setPrograms,
      setGuideInfo = liveScene.setGuideInfo, setProgramIndex = liveScene.setProgramIndex,
      setLiveIdentity = liveScene.setIdentity;
    const [, setPresentationRevision] = createSignal(0);
    const countdown = new AutoplayCountdown(setCountdownState);
    const calendarScene = createCalendarScene();
    const calendar = calendarScene.snapshot;
    const setCalendar = calendarScene.setSnapshot;
    const calendarMonth = calendarScene.month;
    const setCalendarMonth = calendarScene.setMonth;
    const calendarHeaderFocus = calendarScene.headerFocus;
    const setCalendarHeaderFocus = calendarScene.setHeaderFocus;
    const calendarDay = calendarScene.day;
    const setCalendarDay = calendarScene.setDay;
    const calendarEntry = calendarScene.entry;
    const setCalendarEntry = calendarScene.setEntry;
    const calendarDaysList = calendarScene.days;
    const calendarDayEntries = calendarScene.entries;
    const picker = createSourcePickerScene({
      api, overlays: { open: (value, nested) => openOverlay(value, nested), hide: () => overlays.hide(), origin: () => overlays.origin() },
      choice, setChoice, screen, signal: () => scopeSignal(), fail: error => fail(error), notify: message => notify(message), setLoading,
      prewarm: () => player.prewarm(), sourceMemory: card => playerScene.sourceMemory(card),
      play: (source, direct, manual, forceGateway) => play(source, direct, manual, forceGateway), drawerOpen: () => overlay()?.kind === "sources",
      opening: () => !!openingSource(),
    });
    const { facet: sourceFacet, setFacet: setSourceFacet, filterFocus: sourceFilterFocus,
      setFilterFocus: setSourceFilterFocus, provider: sourceProviderFilter, menu: sourceMenu, setMenu: setSourceMenu,
      menuChoice: sourceMenuChoice, setMenuChoice: setSourceMenuChoice,
      actions: sourceActions, setActions: setSourceActions, actionChoice: sourceActionChoice,
      setActionChoice: setSourceActionChoice, menuOptions: openSourceMenuOptions,
      page: sourcePage, failed: failedSources, rows: sources,
      loading: sourceLoading, setSourceLoading, pickerCard,
      channel: sourceChannel, activate: activateSources } = picker;
    const sourceMenuOptions = () => openSourceMenuOptions();
    const { providers: sourceProviders, visible: visibleSources, quality: sourceQualityValue,
      provider: sourceProviderValue, focused: focusedSource, addonCount: sourceAddonCount,
      spread: sourceSpread } = picker.presentation;
    createEffect(() => {
      if (screen() !== "profiles") return;
      const count =
        (management()?.profiles.length ?? 0) +
        (available(management()?.capabilities.create) ? 1 : 0);
      setColumn((i) => Math.max(0, Math.min(i, count - 1)));
      if (zone() === "profile-manage" && !canManageProfiles())
        setZone("profiles");
    });
    let controlsTimer: ReturnType<typeof setTimeout> | undefined;
    let retry: () => void = () => void start(),
      searchMediaFocus = 0,
      searchChannelFocus = 0,
      pageGeneration = 0;
    const shell = createShell({
      api, tv, start: () => start(), resetScope: () => session.resetScope(),
      clearProfileView: () => session.clearProfileView(), retry: work => { retry = work; },
      applyRevision: (fresh, signal, profile, commit) => applyRevision(fresh as never, signal, profile, commit),
      sessionReset: () => session.resetScope(), sessionAdopt: value => session.applyBootstrap(value as never),
      stopPlayer: () => player.stop(), overlay: () => overlay(), overlayClosing: overlays.lingering,
      adoptPreferences: value => setPreferences(value as never),
    });
    const scopeSignal = shell.signal, call = shell.call, notify = shell.notify, fail = shell.fail, run = shell.run, load = shell.load,
      checkPlaybackRevision = shell.checkPlaybackRevision, devicePlayback = shell.devicePlayback,
      deviceScope = shell.deviceScope, revisions = shell.revisions;
    const savedList = createSavedList({
      api, saved, setSaved: value => setSaved(value), call, notify: message => notify(message),
      run: work => run(work), cardKey,
    });
    const isSaved = savedList.isSaved;
    const paging = createPagingScene({
      screen, zone, row, column, setColumn, parent: () => shell.controller(),
      length: () => {
        if (screen() === "search" && zone() === "search-channels") return searchChannels().length;
        if (screen() === "live") return channels().length;
        if (screen() === "detail") return detailEpisodes().length;
        const shelf = screen() === "home" ? home()?.rows[row()] : undefined;
        return shelf ? rowStops(shelf) : page().cards.length;
      },
      next: () => {
        if (screen() === "search" && zone() === "search-channels") return edgeRequest(searchChannelPages(), "next")?.cursor ?? undefined;
        if (screen() === "detail") return detailCursor() ?? undefined;
        const shelf = screen() === "home" ? home()?.rows[row()] : undefined;
        return (shelf ? shelf.next_cursor : page().next_cursor) ?? undefined;
      },
      shelf: () => (screen() === "home" ? home()?.rows[row()] : undefined),
      more: () => more(), loadHomePage: () => loadHomePage(),
      rememberHomeRow: () => rememberHomeRow(), loadGuides: () => liveScene.loadVisibleGuides(),
    });
    const { pageSignal, restart: restartPaging, moveToItem, settle: settlePendingFocus } = paging;
    const sourceHealth = new SourceHealth();
    const [subtitleCue, setSubtitleCue] = createSignal("");
    const [subtitleSync, setSubtitleSync] = createSignal<SubtitleSyncUiState>();
    const [subtitleSettingsVisit, setSubtitleSettingsVisit] = createSignal<{ lease: string; profile: string; playing: boolean }>();
    createEffect(() => {
      if (screen() !== "settings" && screen() !== "player") setSubtitleSettingsVisit(undefined);
    });
    const subtitleSyncStatus = createMemo(() => {
      const state = subtitleSync();
      return showControls() && (state?.status === "manual" || state?.status === "applied") ? state.label : "";
    });
    const playerScene = createPlayerScene({
      api, platform, video: () => document.getElementById("tv-video") as HTMLVideoElement,
      snapshot, setSnapshot, setPauseRequested, screen, home, preferences, deviceScope, devicePlayback,
      sourceHealth, withSessionAuthority: shell.withSessionAuthority, onSubtitleSync: setSubtitleSync, onSubtitleCue: text => {
        if (text && screen() !== "player") return false;
        setSubtitleCue(text);
        return true;
      }, retainingForSettings: () => Boolean(subtitleSettingsVisit()), onAspectModeChange: setAspectMode,
      notify: message => notify(message), fail: error => fail(error), retry: work => { retry = work; },
      openingSource: () => openingSource(), overlay: () => overlay(), setShowControls, showControls, setChoice,
      hideControls: () => hideControls(), activeAction, activeChannel, setPresentationRevision,
      sourceMemoryPending, setSourceMemoryPending, episodeKey, deviceTitleKey,
      playIntent: (...args) => playIntent(...args), checkPlaybackRevision: () => checkPlaybackRevision(),
      countdown, episodeState, setEpisodeState, advancing, setAdvancing, overlays, openOverlay,
      playbackRevision, sourceLoading, loading, error, scopeSignal: () => scopeSignal(), detail: () => detail(),
      activeSource: () => activeSource(), deviceRevision: () => deviceRevision(),
      notReady: () => !!notReady(), setNotReady, onAutomaticStandIn: options.onAutomaticStandIn,
    });
    const player = playerScene.player;
    const soundRecovery = createMemo(() => {
      snapshot();
      return player.soundRecoveryState;
    });
    const soundCanFix = createMemo(() => {
      snapshot();
      return player.canFixMissingSound;
    });
    const deliveryBadge = createMemo(() => {
      snapshot();
      return player.deliveryBadge;
    });
    const playerSoundOnly = createMemo(() => {
      snapshot();
      return player.soundOnly;
    });
    // A decoder publication tells us that the lease *may* have changed.
    // Keep the same appearance through ordinary position and buffer updates.
    const captionSettings = createMemo(() => {
      snapshot();
      const leaseId = player.leaseId;
      const override = tv.captionOverride();
      const appearance = override && override.leaseId === leaseId ? override.appearance : player.subtitleAppearance;
      return { leaseId, appearance };
    }, undefined, { equals: (a, b) => a.leaseId === b.leaseId && a.appearance === b.appearance });
    const subtitleAppearance = createMemo(() => {
      const resolved = resolveCaptionAppearance(captionSettings().appearance, preferences()?.preferences);
      return {
        fontScale: resolved.fontScale,
        textColor: captionCssColor(resolved.textColor),
        backgroundColor: resolved.backing.kind === "box" ? captionCssColor(resolved.backing.color) : "transparent",
        edgeStyle: resolved.edge,
        lift: resolved.lift,
      };
    });
    // The engine's own presentation fact is not a Solid signal. Snapshot
    // publication is the moment it can have changed, so mirror it then and
    // clear it the instant a new attempt names its source.
    createEffect(() => {
      snapshot();
      const opening = openingSource();
      if (opening && soundRecovery() !== "fixing") setHasPresentedFrame(false);
      else setHasPresentedFrame(player.hasPresentedFrame);
    });
    const initialBuffering = createMemo(() => {
      const current = snapshot();
      if (screen() !== "player" || overlay() || error() || openingSource() || hasPresentedFrame() || soundRecovery() === "failed" || soundRecovery() === "diagnosed") return false;
      if (player.isRetrying) return true;
      return loading() ||
        current?.state === "opening" ||
        current?.state === "ready" ||
        current?.state === "buffering" ||
        (current?.state === "playing" && !!player.leaseId && !player.hasPlaybackProgress);
    });
    const startup = createStartupProgress();
    const startupProgress = createMemo(() => startup({
      active: !!openingSource() ||
        (sourceLoading() && !overlay() && screen() !== "player") ||
        initialBuffering(),
      sourceLoading: sourceLoading(),
      sourcesCount: sources().length,
      openingSource: openingSource(),
      retrying: player.isRetrying,
      leaseId: player.leaseId,
      snapshot: snapshot(),
      hasPresentedFrame: hasPresentedFrame(),
    }));
    const advanceEpisode = playerScene.advanceEpisode, dismissNext = playerScene.dismissNext;
    const playerActions = createMemo(() => {
      snapshot();
      return player.actions;
    });
    const segments = createPlaybackSegments({
      lease: () => player.leaseId,
      signal: () => scopeSignal(),
      snapshot,
      fetch: (lease, signal) => api.segments(lease, signal),
      skipEnabled: () => preferences()?.preferences?.skip_intros !== false,
      canSeek: () => playerActions().seek,
    });
    const activeSegment = segments.active;
    const skipEnabled = () => preferences()?.preferences?.skip_intros !== false;
    const skipStage = segments.stage;
    async function refreshPlaybackSegments() { await segments.refresh(); }
    const livePlayback = () =>
      isLivePlayback(snapshot(), activeAction()?.card.identity.kind, activeChannel());
    const chrome = createPlayerChrome({
      screen, overlay: () => overlay(), choice, setChoice, seek, setSeek, setShowControls,
      live: livePlayback,
      canPause: () => playerActions().pause, canSeek: () => playerActions().seek,
      canEpisodes: () => playerActions().episodes,
      canTracks: () => { playerActions(); return Boolean(player.leaseId) || soundCanFix(); },
      canChangeSource: () => playerActions().change_source,
      canAspect: () => player.supportsVideoAspect,
      aspectMode,
      nextAvailable: () => playerActions().next_episode && episodeState().status !== "none",
      segment: activeSegment, skipEnabled, skipText: () => skipLabel(activeSegment()),
      seekBusy: seeking, pauseRequested, loading, error, playing: () => snapshot()?.state === "playing",
    });
    const { buttons: playerButtons, tools: playerTools, buttonBounds: playerButtonBounds, timelineFocused, setTimelineFocused, hideControls: hidePlayerControls } = chrome;
    const fixMissingSound = () => { void player.fixMissingSound(); };
    const trackRevision = createMemo(() => tracksRevisionKey(snapshot()?.tracks, player.providerSubtitleSelected));
    const openTracks = createTrackPicker({player, roku: isRokuUi, selection: {column: setTrackColumn, row: setChoice, currentColumn: trackColumn, currentRow: choice},
      revision: trackRevision, timing: subtitleSync, withSessionAuthority: shell.withSessionAuthority,
      tracksEnabled: () => playerActions().tracks,
      sound: {
        available: soundCanFix, state: soundRecovery,
        fix: fixMissingSound, cancel: () => { player.cancelSoundRecovery(); },
      },
      dialogs: {current: overlay, open: openOverlay, replace: overlays.replace, close: closeOverlay, parent: overlays.restoreParent},
      subtitle: {enabled: () => playerActions().subtitle_style, current: preferences, adopt: setPreferences, request: call,
        path: () => api.scoped("/preferences"), override: setCaptionOverride, settings: openSubtitleSettings}});
    createEffect(() => {
      if (screen() === "player" && snapshot()?.state === "playing") openTracks.prewarmTrackItems();
    });
    function openSubtitleSettings() {
      const lease = player.leaseId;
      if (!lease) return;
      const playing = player.playingIntent;
      playerScene.transport.retire();
      batch(() => {
        setSubtitleSettingsVisit({ lease, profile: api.profile, playing });
        overlays.hide();
        setZone("settings-content");
        setColumn(0);
        setScreen("settings");
      });
      void player.setPlaying(false).catch(fail);
      void loadSettings(settingsTabIndex("Subtitles & audio"), scopeSignal()).catch(fail);
    }
    function returnSubtitleSettings(adjust = false) {
      const visit = subtitleSettingsVisit();
      if (!visit) return false;
      if (api.profile !== visit.profile || player.leaseId !== visit.lease) {
        setSubtitleSettingsVisit(undefined);
        return false;
      }
      batch(() => {
        setScreen("player");
        setSubtitleSettingsVisit(undefined);
        setZone("hero");
        setShowControls(true);
        setLoading(false);
        setChoice(Math.max(0, playerButtons().findIndex(button => button.id === "tracks")));
        openTracks();
        if (adjust) openTracks.openTiming();
      });
      if (visit.playing) void player.setPlaying(true).catch(fail);
      return true;
    }
    const subtitleSettingsPlayback = () => subtitleSettingsVisit() ? {
      state: subtitleSync(),
      selected: Boolean(player.providerSubtitleSelected || player.tracks.text.some(track => track.selected)),
      disableAuto: () => player.disableSubtitleAutomaticTiming(),
      adjust: () => { returnSubtitleSettings(true); },
    } : undefined;
    function subtitleStyleChanged(pref: Preferences) {
      const leaseId = subtitleSettingsVisit()?.lease;
      if (!leaseId || player.leaseId !== leaseId) return;
      const p = pref.preferences;
      if (typeof p.subtitle_font_scale !== "number" || typeof p.subtitle_text_color !== "string" || typeof p.subtitle_background_color !== "string") return;
      setCaptionOverride({ leaseId, appearance: {
        font_scale: p.subtitle_font_scale, text_color: p.subtitle_text_color, background_color: p.subtitle_background_color,
        edge_style: typeof p.subtitle_edge_style === "string" ? p.subtitle_edge_style : undefined,
        lift: typeof p.subtitle_lift === "number" ? p.subtitle_lift : undefined,
      } });
    }
    createEffect(on(soundRecovery, (state, previous) => {
      if (screen() !== "player" || state === previous) return;
      const current = overlay();
      const tracks = current?.kind === "tracks" && current.title === "Audio & subtitles";
      const soundDialog = current?.kind === "choices" && current.id === "sound-recovery";
      if (state === "applied") notify(SOUND_RECOVERY_APPLIED, 4000);
      if (tracks) {
        openTracks(true);
        if (state !== "failed" && state !== "diagnosed") return;
      }
      if (state === "fixing") {
        const dialog = {
          kind: "choices" as const, id: "sound-recovery", title: "Fixing sound…",
          items: [{ id: "cancel-sound", label: "Cancel", run: () => { player.cancelSoundRecovery(); } }],
        };
        if (soundDialog) overlays.update(dialog);
        else openOverlay(dialog);
        setChoice(0);
      } else if (state === "failed" || state === "diagnosed") {
        const diagnosed = state === "diagnosed";
        const dialog = {
          kind: "choices" as const, id: "sound-recovery",
          title: diagnosed ? "Roku could not decode this stream's audio." : SOUND_RECOVERY_FAILED,
          items: [
            { id: "retry-sound", label: diagnosed ? "Fix missing sound" : "Try again", run: fixMissingSound },
            { id: "sound-source", label: "Choose source", run: () => {
              const card = activeAction()?.card;
              if (!card) return;
              overlays.hide();
              void playIntent(card, true, false, activeChannel(), player.canReplaceSource, player.soundRecoveryPosition);
            } },
          ],
        };
        if (soundDialog) overlays.update(dialog);
        else openOverlay(dialog, tracks, tracks);
        setChoice(0);
      } else {
        if (soundDialog && !overlays.restoreParent()) overlays.close();
      }
    }, { defer: true }));
    const [fontsReady, setFontsReady] = createSignal(false);
    onMount(() => {
      void document.fonts.ready.then(() => setFontsReady(true));
    });
    // The scene is created below; the progress refresh only calls this later.
    const refreshDetail = (...args: Parameters<typeof detailScene.refresh>) => detailScene.refresh(...args);
    const focusedCard = createMemo<Card | undefined>(() => {
      if (screen() === "calendar" && (zone() === "calendar-list" || zone() === "calendar-watch")) {
        const entry = calendarDayEntries()[calendarEntry()];
        return entry ? calendarDetailCard(entry) : undefined;
      }
      if (screen() === "search" && zone() === "search-channels")
        return searchChannels()[column()]?.card;
      if (screen() === "home")
        return zone() === "rows"
          ? home()?.rows[row()]?.cards[column()]
          : undefined;
      if (screen() === "detail")
        return zone() === "recommendations"
          ? detail()?.recommendations[column()]
          : zone() === "episodes"
            ? detailHasEpisodes()
              ? detailEpisodes()[column()]
              : detail()?.recommendations[column()]
            : detail()?.item ?? detailScene.title();
      return (isCatalogScreen(screen()) || screen() === "search" || screen() === "library")
        ? page().cards[column()]
        : undefined;
    });
    const detailScene = createDetailScene({
      api, home, selected, screen, zone, column, setColumn,
      overlayVisible: () => !!overlay(), busy, signal: () => scopeSignal(), profile: () => api.profile,
      pageGeneration: () => pageGeneration, focusedCard,
      resolveFocus: (cards, key, fallback) => focusIndex(cards as Card[], key, fallback),
    });
    const { detail, setDetail, detailAction, setDetailAction, seasonIndex, setSeasonIndex, askedSeason, setAskedSeason, chosenSeason } = detailScene;
    const { hasEpisodes: detailHasEpisodes, showsEpisodes: detailShowsEpisodes, episodes: detailEpisodes, cursor: detailCursor, target: detailTarget,
      label: detailActionLabel, progress: detailPlayProgress } = detailScene.presentation;
    const contentRow = () => ({ id: screen(), cards: page().cards });
    const contentColumn = () => zone() === "content" ? column() : contentFocus.resolve(contentRow());
    function rememberContentFocus() {
      if ((isCatalogScreen(screen()) || screen() === "library") && zone() === "content")
        contentFocus.remember(contentRow(), column());
    }
    const detailRow = detailScene.row, detailColumn = detailScene.column,
      rememberDetailFocus = detailScene.rememberFocus, detailFocus = detailScene.focus;
    const searchScene = createSearchScene({
      api, parent: () => shell.controller(), screen, zone, column, setZone, setColumn, capabilities: searchCapabilities,
      page, setPage, setError, restartPaging, landing, setLoading, retry: work => { retry = work; }, fail,
      mediaFocus: { current: () => searchMediaFocus, set: value => { searchMediaFocus = value; } },
      channelFocus: { current: () => searchChannelFocus, set: value => { searchChannelFocus = value; } },
      refreshChannelPage: (searching, signal) => refreshChannelPage(searching, signal as AbortSignal),
      adoptChannelWindow: (pages, searching, replace) => adoptChannelWindow(pages, searching, replace),
    });
    const { query: search, results: searchResults, rowIndex: searchRowIndex,
      error: searchError, channelError: searchChannelError, mediaPending: searchMediaPending,
      channelsPending: searchChannelsPending, channelPaging: searchChannelPaging, channels: searchChannels,
      channelPages: searchChannelPages, activeRow: activeSearchRow, needsRetry: searchNeedsRetry,
      rememberRow: rememberSearchRow,
      moveRow: moveSearchRow, positions: searchRowPositions, signal: searchSignal, update: updateSearch,
      setChannels: setSearchChannels, setChannelPages: setSearchChannelPages } = searchScene;
    const session = createSessionScene({
      api, initialLoading: options.initialLoading, screen, setScreen, zone, setZone, setColumn, setRow,
      loading, setLoading, error, pending, setError,
      picker, search: searchScene, live: liveScene, detail: detailScene, calendar: calendarScene,
      player: playerScene, paging, landing,
      // Created later in this closure; the session only resets them on a
      // profile change, which cannot happen before they exist.
      hero: { reset: () => heroScene.reset() }, settings: { reset: () => resetSettings() },
      overlays: { retireAnimations: () => overlays.retireAnimations(), hide: () => overlays.hide() },
      cancelHold: () => cancelHold(),
      abortScope: () => shell.abort(), newScope: () => shell.restart(),
      clearFocus: () => { homeRowFocus.clear(); contentFocus.clear(); detailFocus.clear(); history.length = 0; },
      setCaptionOverride: value => setCaptionOverride(value as never),
      setPlaybackError, setPage: value => setPage(value as never), setFilters, setCatalog, setControls, setSelected,
      setActiveAction, setActiveChannel, setActiveSource, setManagement, setNavigation,
      setDiscoveryTypes: value => setDiscoveryTypes(value), setCalendarAvailable, adoptDiscoveryControls, scopeSignal: () => scopeSignal(),
      setPreferences,
      setHome, setLibrary, setSaved, setAccountEmail, setHeroAction, setPlaybackRevision, setSignedIn, signedIn,
      setCanManageAccount, setPairing, setPairingDeadline, setPairingFocused, qr: setQr,
      revisions, scheduleRevisions: () => shell.scheduleRevisions(), fail, retry: work => { retry = work; },
      profileSetup: value => options.profileSetup(value),
    });
    const resetScope = session.resetScope, clearProfileView = session.clearProfileView,
      applyBootstrap = session.applyBootstrap, start = session.start, beginPairing = session.beginPairing,
      finishSignIn = session.finishSignIn;
    const gridColumns = () => (screen() === "search" ? 5 : 7);
    const gridStart = () => {
      const index =
        screen() === "search" && zone() !== "content"
          ? searchMediaFocus
          : screen() === "search" ? column() : contentColumn();
      return (
        Math.max(
          0,
          Math.floor(index / gridColumns()) -
            (screen() === "search" && searchCapabilities().channels ? 0 : 1),
        ) * gridColumns()
      );
    };
    const gridCount = () =>
      screen() === "search" && searchCapabilities().channels
        ? 5
        : gridColumns() * 2;
    // Two full 400px rows (324px poster + 76px captions) now fit cleanly inside
    // the 852px browse viewport (y=212..1064) without clipping the bottom row.
    const gridOffset = () => 0;
    const heroScene = createHeroScene({
      home, detail, detailTitle: detailScene.title, screen, zone, row, column, screenSaver,
      overlayVisible: () => !!overlay(), pending: busy, loading, error,
      deviceScope, detailShowsEpisodes,
      focusedCard: () => screen() === "home" && zone() === "rows" ? shelfPreview(home()?.rows[row()], column()) : focusedCard(),
      rowFocus: homeRowFocus, observer: runtimeObserver() as ((event: Record<string, unknown>) => void) | undefined,
    });
    const { heroCycle, heroSlide, previewCard, setPreviewCard, shelfTitleY, hero, heroLogoBox,
      heroPresentation, displayHero, displayedFeatured, heroIntentCard, interruptHero, detailForDisplay,
      clampCycle, rememberHomeRow, restartHeroCycling, setHeroVisible } = heroScene;
    function remember() {
      rememberHomeRow();
      rememberContentFocus();
      rememberDetailFocus();
      history.push({
        screen: screen(),
        zone: zone(),
        column: column(),
        row: row(),
        selected: selected(),
        title: detailScene.title(),
        detail: detail(),
        detailAction: detailAction(),
        seasonIndex: seasonIndex(),
        page: page(),
        focusKey: screen() === "home" && zone() === "rows" ? stopKey(home()?.rows[row()], column())
          : focusedCard() ? cardKey(focusedCard()!) : undefined,
        rowId: home()?.rows[row()]?.id,
      });
      if (history.length > 12) history.shift();
    }
    const list = createListLifecycle({
      api, screen, zone, column, row, setColumn, setRow, page, setPage, home, setHome, library, setLibrary,
      isSaved: card => api.listedAsSaved(card) ?? isSaved(card),
      overlay: () => overlay(), setChoice, cardKey, rememberContentFocus: () => rememberContentFocus(),
      rememberHomeRow: () => rememberHomeRow(), contentRow, contentFocus: contentFocus as never,
      previewCard, setPreviewCard: value => setPreviewCard(value),
      presentationKey, clampCycle,
      scopeSignal: () => scopeSignal(), restartPaging: () => restartPaging(),
    });
    const focusIndex = list.focusIndex, replacePage = list.replacePage, loadLibrary = list.loadLibrary,
      replaceHome = list.replaceHome;
    const {type: libraryType, sort: librarySort, filters: libraryFilters, defaults: libraryDefaultQuery,
      query: libraryQuery, count: libraryControlCount, apply: applyLibrary, choose: chooseLibrary} = createLibraryControls({
        current: library, selection: {current: choice, set: setChoice}, dialogs: {open: openOverlay, close: closeOverlay},
        read: (values, signal) => loadLibrary("0", signal, values), restart: () => restartPaging(), loading: setLoading, landing,
        adopt: value => { contentFocus.clear(); setPage(value); },
      });
    const covered = () => screen() === "player" || !!overlay() || !!openingSource() || sourceLoading();
    const navigationScene = createNavigationScene({
      api, platform, screen, setScreen, zone, setZone, column, setColumn, row, setRow, setHeroAction,
      loading, setLoading, home, setHome, page, setPage, detail, setDetail, selected, setSelected,
      title: detailScene.title, setTitle: detailScene.setTitle, setDetailAction, setSeasonIndex,
      nearby: () => [detail()?.item, screen() === "calendar" ? calendarDayEntries()[calendarEntry()]?.card : undefined],
      covered,
      setControls, adoptDiscoveryControls, setCatalog, setFilters, setManagement, setCalendarDay, setCalendarEntry, setCalendar,
      calendarMonth, setCalendarMonth, adoptCalendar: calendarScene.adopt,
      calendarHeader: { index: calendarHeaderFocus, set: setCalendarHeaderFocus }, landing,
      navs, resetScope: () => resetScope(), remember: () => remember(),
      rememberHomeRow: () => rememberHomeRow(), contentFocus,
      focusIndex: (cards, key, fallback) => focusIndex(cards as Card[], key, fallback),
      browseQuery: () => browseQuery() as unknown as Record<string, unknown>,
      loadLibraryFirst: async () => {
        const signal = pageSignal();
        const first = await loadLibrary("0", signal);
        const sortControl = first.controls?.find(control => control.id === "sort");
        const lastWatched = sortControl?.choices.find(choice => choice.value === "last_watched");
        if (lastWatched && first.query?.sort !== "last_watched")
          return await loadLibrary("0", signal, { ...first.default_query, sort: lastWatched.value });
        return first;
      },
      libraryControlCount, search, updateSearch, searchMediaPending, searchChannelsPending,
      liveScene: { loadFirstPage: signal => liveScene.loadFirstPage(signal) },
      adoptChannelWindow: (pages, searching, replace) => adoptChannelWindow(pages as never[], searching, replace),
      setPrograms: (value) => setPrograms(value as never), setGuideInfo: (value) => setGuideInfo(value as never),
      loadSettings: (tab, signal) => loadSettings(tab, signal),
      player: { stop: () => player.stop() }, signal: () => scopeSignal(),
      fail: error => fail(error), retry: work => { retry = work; },
    });
    const history = navigationScene.history;
    const invalidateHistory = navigationScene.invalidate;
    const restorePrevious = navigationScene.restore;
    const navigate = navigationScene.navigate;
    const openDetail = navigationScene.openDetail;
    const collection = createCatalogCollection({
      screen, home, scope: deviceScope, cards: () => page().cards, zone, column, setZone, setColumn, saved: isSaved,
      fetchArt: (card, signal) => api.catalogArtwork(card, signal),
      activate: (card, action) => {
        const work = action === "play" ? playIntent(card)
          : action === "save" ? savedList.toggleSaved(card) : openDetail(card);
        void work.catch(fail);
      },
    });
    const loadCalendarMonth = navigationScene.loadCalendarMonth;
    createEffect(on(covered, held => { if (!held) navigationScene.resumeTitle(); }, { defer: true }));
    function closeOverlay(restoreFocus = true) {
      cancelPlay();
      picker.operation.get()?.abort();
      picker.operation.set(undefined);
      setSourceLoading(false);
      picker.setFiltering(false);
      overlays.close(restoreFocus);
    }
    function confirmExit() {
      openOverlay({
        kind: "confirm",
        title: "Exit VIPTV?",
        items: [
          { id: "cancel", label: "Cancel", run: closeOverlay },
          { id: "exit", label: "Exit", run: exitApp },
        ],
      });
    }
    function dismissOverlay() {
      if (sourceActions()) { setSourceActions(false); return; }
      if (sourceMenu()) { setSourceMenu(undefined); return; }
      const current = overlay();
      if (current?.kind === "subtitle-timing") { current.close(); return; }
      if (current?.kind === "tracks" && current.back()) return;
      if (current?.kind === "episodes") { if (!current.back()) current.close(); return; }
      if (!overlays.restoreParent()) closeOverlay();
    }
    const pageRequestOwner = {generation: paging.generation, busy: paging.busy, setBusy: paging.setBusy,
      signal: pageSignal, cancelFocus: paging.cancelFocus, settleFocus: settlePendingFocus, fail};
    const liveGroupChip = () => Math.max(0, groups().findIndex((value) => value.id === liveGroup()) + 1);
    const liveChipDrawn = () => liveKeepsToday(liveSpread()) && groups().length > 0;
    const channelPaging = {owner: pageRequestOwner, focus: {zone, column, setZone, setColumn}, screen, overlay: () => !!overlay(), groupChip: liveGroupChip,
      windows: {pages: (searching: boolean) => searching ? searchChannelPages() : livePages(), values: (searching: boolean) => searching ? searchChannels() : channels(), adopt: adoptChannelWindow},
      search: {query: search, remembered: () => searchChannelFocus, remember: (index: number) => {searchChannelFocus = index;}, signal: () => searchSignal(),
        paging: searchScene.setChannelPaging, error: searchScene.setChannelError, refresh: (value: string) => updateSearch(value)},
      live: {group: liveGroup, index: liveChannelIndex, retire: () => liveScene.retireGuides(), guides: () => liveScene.guides.schedule(), reload: (group: string | undefined) => liveScene.loadGroup(group, true)},
      pending: paging.channelPending,
      retry: paging.channelRetry.set, retryAction: (action: () => void) => {retry = action;},
      request: (...args: Parameters<RemoteTvApi["live"]>) => api.live(...args)};
    const refreshChannelPage = createChannelRefresh(channelPaging);
    const moreChannels = createChannelPager(channelPaging);
    const moveChannel = createChannelMovement({...channelPaging, programs, guides: guideInfo, selectProgram: setProgramIndex, more: moreChannels});
    const detailPager = createDetailPager({owner: pageRequestOwner, current: detail, adopt: setDetail, selected, season: seasonIndex,
      episodeCount: () => detailEpisodes().length, request: (card, cursor, signal) => api.detail(card, cursor, signal)});
    const catalogPager = createCatalogPager({owner: pageRequestOwner, current: page, adopt: setPage, library: () => screen() === "library",
      discover: (cursor, signal) => api.discover(browseQuery(cursor), signal), readLibrary: loadLibrary});
    const loadHomePage = createHomePager({owner: pageRequestOwner, rows: () => home()?.rows ?? [], row, column, adopt: setHome,
      request: (values, signal) => api.discover(values, signal)});
    const catalogControls = createCatalogControls({
      screen, catalog, controls, discoveryTypes,
      selectType: (type) => navigate(type),
      selectCatalog: setCatalog,
      filters: { current: filters, set: setFilters },
      page: setPage, loading: setLoading, column: setColumn, restart: restartPaging,
      landing, forgetCard: () => contentFocus.clear(),
      discover: (values, signal) => api.discover(values, signal),
      dialogs: { open: openOverlay, close: closeOverlay },
    });
    const browseQuery = catalogControls.query;
    const activateCatalog = catalogControls.activate;
    const discoverControls = catalogControls.toolbarItems;
    const catalogControlCount = catalogControls.controlCount;
  return {
    landing, setPage, setPreferences, setSaved, setManagement, setNavigation,
    setProgramIndex, revisions, replacePage, loadLibrary, detailFocus,
    searchFocus: {
      media: { get: () => searchMediaFocus, set: (value: number) => { searchMediaFocus = value; } },
      channel: { get: () => searchChannelFocus, set: (value: number) => { searchChannelFocus = value; } },
    },
    start,
    setLiveIdentity, setPrograms, setGuideInfo, setLivePages, setRetry: (work: () => void) => { retry = work; }, call, notify, fail, run, scopeSignal,
    checkPlaybackRevision, devicePlayback, deviceScope, closeOverlay, confirmExit, dismissOverlay, rememberDetailFocus, dismissNext, refreshPlaybackSegments, detailColumn, clearProfileView, applyBootstrap, beginPairing, finishSignIn,
    replaceHome, collection, activateCatalog, discoverControls, catalogControlCount, activateSources, activeSearchRow, activeSegment, adoptChannelWindow, advanceEpisode, applyLibrary, applyRevision, browseQuery, calendar, calendarDay, calendarDayEntries, calendarDaysList,
    calendarEntry, calendarHeaderFocus, calendarMonth, calendarScene, catalogPager, channelPaging, channels, chooseLibrary, chrome, clampCycle, contentColumn, contentRow, controlsTimer, countdown, currentProgram, detail,
    detailAction, detailActionLabel, detailCursor, detailEpisodes, detailForDisplay, detailHasEpisodes, detailShowsEpisodes, detailPager, detailPlayProgress, detailRow, detailScene, detailTarget, displayHero, displayedFeatured, failedSources,
    focusIndex, focusedCard, focusedSource, fontsReady, gridColumns, gridCount, gridOffset, gridStart, groups, guideInfo, guideRowStart, guideStart, guideWindow, hero,
    heroCycle, heroIntentCard, heroLogoBox, heroPresentation, heroScene, heroSlide, hidePlayerControls, history, interruptHero, invalidateHistory, isSaved, libraryControlCount, libraryDefaultQuery, libraryQuery, load,
    libraryFilters, librarySort, libraryType, list, liveChannelIndex, liveEmptyFocus, liveFailure, liveGroup, liveIdentity, livePages, liveRecovery, liveScene, liveSpread, liveViewer,
    loadHomePage, loadCalendarMonth, moreChannels, moveChannel, moveSearchRow, moveToItem, navigate, navigationScene, openDetail, releaseTitle: navigationScene.releaseTitle, openSourceMenuOptions, openTracks, pageRequestOwner, pageSignal,
    paging, picker, pickerCard, player, playerActions, playerButtons, playerButtonBounds, playerScene, playerTools, playerTransport: playerScene.transport, transport: playerScene.transport, initialBuffering, soundRecovery, sourceHealth, subtitleCue, subtitleAppearance, captionSettings, subtitleSync, subtitleSyncStatus, deliveryBadge, playerSoundOnly,
    revealEndedControls: playerScene.revealEndedControls, scheduleRevisions: shell.scheduleRevisions, previewCard, programs, refreshChannelPage, refreshDetail, remember, rememberContentFocus, rememberHomeRow, rememberSearchRow,
    resetScope, restartHeroCycling, restartPaging, restorePrevious, retry: () => retry(), savedList, search, searchChannelError, searchChannelPages, searchChannelPaging, searchChannels, searchChannelsPending, searchError, searchMediaPending,
    searchNeedsRetry, searchResults, searchRowIndex, searchRowPositions, searchScene, searchSignal, seasonIndex, segments, session, setCalendar, setCalendarDay, setCalendarEntry, setCalendarHeaderFocus, setCalendarMonth, setDetail, setDetailAction,
    setFontsReady, setHeroVisible, setPresentationRevision, setPreviewCard, setSearchChannelPages, setSearchChannels, setSeasonIndex, setSourceActionChoice, setSourceActions, setSourceFacet, setSourceFilterFocus, setSourceLoading, setSourceMenu, setSourceMenuChoice,
    setTimelineFocused, settlePendingFocus, shelfTitleY, shell, skipEnabled, skipStage, sourceActionChoice, sourceActions, sourceAddonCount, sourceChannel, sourceFacet, sourceFilterFocus, sourceLoading, sourceMenu,
    sourceMenuChoice, sourceMenuOptions, sourcePage, sourceProviderFilter, sourceProviderValue, sourceProviders, sourceQualityValue, sourceSpread, sources, timelineFocused, updateSearch, visibleSources,
    startupProgress, livePlayback, subtitleSettingsPlayback, returnSubtitleSettings, subtitleStyleChanged, askedSeason, setAskedSeason, chosenSeason, chosenGroup,
  };
}

export type AppScenes = ReturnType<typeof createAppScenes>;
