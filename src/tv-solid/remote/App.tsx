/** @jsxImportSource @solidtv/solid */
import { createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js";
import { installPerfDebug } from "./perf-debug";
import { configureImageApiOrigin, reloadImages } from "./image-source";
import { clearLogoCache, palette } from "./visuals";

import {
  edgeRequest,
} from "./channelWindow";
import { defineScreen } from "../runtime";
import {
  RemoteTvApi,
} from "./api";
import {
  screenSaverMinutes
} from "./display";
import { createIdleScreenSaver } from "./idle-screen-saver";
import { createTextKeyboard } from "./text-keyboard";
import { createRootInput } from "./input-scene";
import { RootScreen, appView } from "./render/root";
import { createTvState } from "./state";
import { createAppEffects } from "./app-effects";
import { createRevisionApply } from "./revision-apply";
import { createAppModel } from "./app/model";
import { createAppScenes } from "./app/scenes";
import { exitTizen } from "../platform/tizen-host";
import { exitWebos } from "../webos";
import { ServerConnectScreen } from "./server-connect/ServerConnectScreen";
export { ServerConnectScreen };
import { channelKey } from "./channelWindow";
import { createOverlayController } from "./overlay-controller";
import { createScreenLayer } from "./app/layer";
import { installDeepLinkHost, parseDeepLink, type DeepLink } from "./deep-link";
import { createDeepLinkRouter } from "./deep-link-route";
import { createUpdateWatcher, type UpdateWatcher } from "./updates";
import type { TvUpdateHost } from "../platform/update-host";
import {
  cardKey,
  type Bootstrap,
  type LivePage,
} from "./types";

const available = (value?: { availability: string }) =>
  value?.availability === "Available";

export function createRemoteTvApp(
  api: RemoteTvApi,
  platform: string,
  options: { autoStart?: boolean; initialLoading?: boolean; onChangeServer?: () => Promise<void> | void; updates?: TvUpdateHost } = {},
) {
  return () => {
    const tv = createTvState({ initialLoading: options.initialLoading });
    const {
      setError, playbackError, busy, loading,
      screen, zone, setZone, column, setColumn, row, setRow, choice, setChoice,
      selected, snapshot, captionOverride,
    } = tv;
    const model = createAppModel();
    const {
      home, setManagement, setNavigation, adoptDiscoveryControls, preferences, navs, navIndex,
    } = model;
    const { text, setText, key, setKey, upper: keyboardUpper, setUpper: setKeyboardUpper,
      symbols: keyboardSymbols, setSymbols: setKeyboardSymbols, characters: keyboardCharacters } = createTextKeyboard();
    const overlays = createOverlayController({
      focus: {screen, capture: () => ({zone: zone(), column: column(), row: row(), choice: choice()}), selection: choice,
        select: index => { setChoice(index); }, restore: focus => { setZone(focus.zone); setColumn(focus.column); setRow(focus.row); setChoice(focus.choice); }},
      text: {clear: () => { setText(""); }, begin: initial => { setKeyboardUpper(false); setKeyboardSymbols(false); setText(initial); setKey(0); }},
      errors: {clear: () => { setError(""); }, restore: () => { setError(screen() === "player" ? playbackError() : ""); }},
    });
    const {current: overlay, entered: overlayEntered, closing: overlayClosing, reportSettled: reportOverlaySettled} = overlays;
    function reloadIdleImages() {
      clearLogoCache();
      reloadImages();
    }
    const { active: screenSaver, dismiss: dismissIdleSaver, touch: touchIdleSaver, lastActivity } = createIdleScreenSaver({
      minutes: screenSaverMinutes,
      playing: () => screen() === "player" && snapshot()?.state === "playing",
      onWake: reloadIdleImages,
    });
    // A pause or a departure from the player is deliberate input: start the
    // idle window there instead of letting the next timer tick jump straight
    // to the saver.
    let updateWatcher: UpdateWatcher | undefined;
    let wasPlaying = false;
    createEffect(() => {
      const playing = screen() === "player" && snapshot()?.state === "playing";
      if (wasPlaying && !playing) {
        touchIdleSaver();
        updateWatcher?.activity();
      }
      wasPlaying = playing;
    });
    function handleIdleInput() {
      interruptHero();
      const dismissed = dismissIdleSaver();
      updateWatcher?.activity();
      return dismissed;
    }
    // Created near the end of the closure, where the things a revision
    // re-requests all exist; the shell only holds a reference to it.
    let revisionApply: ReturnType<typeof createRevisionApply> | undefined;
    const applyRevision = (fresh: Bootstrap, signal: AbortSignal, profile: string, commit: () => void) =>
      revisionApply!.applyRevision(fresh, signal, profile, commit);
    // The input layer owns the hold; the scenes only need to cancel it.
    let cancelHold: () => void = () => {};
    const scenes = createAppScenes({
      api, platform, initialLoading: options.initialLoading, tv, model, overlays, screenSaver,
      cancelHold: () => cancelHold(), play: (source, direct, manual, forceGateway) => layer.playSource(source, direct, manual, forceGateway),
      applyRevision: (fresh, signal, profile, commit) => applyRevision(fresh as never, signal, profile, commit),
      settingsTabIndex: label => layer.settingsTabIndex(label),
      loadSettings: (tab, signal) => layer.loadSettings(tab, signal), settingsCount: () => layer.settingsItems().length,
      keyboardKey: key, route: (dx, dy) => layer.inputScene.route(dx, dy),
      hideControls: () => layer.hideControls(), playIntent: (...args) => layer.playIntent(...args),
      resetSettings: () => layer.settings.reset(),
      more: () => more(), adoptChannelWindow: (pages, searching, replace) => adoptChannelWindow(pages, searching, replace),
      cancelPlay: () => layer.cancelPlay(), exitApp: () => (platform === "webos" ? exitWebos() : exitTizen()),
      profileSetup: value => layer.profileSetup(value as never),
      onAutomaticStandIn: refusal => layer.resumeAutomaticStandIn(refusal),
    });
    const {
      applyBootstrap, browseQuery, channels, countdown, catalogPager, detailPager, interruptHero, invalidateHistory,
      liveScene, moreChannels, picker, player, refreshDetail, replaceHome, resetScope,
      restartHeroCycling, restartPaging, revealEndedControls, scopeSignal, search, searchScene, seasonIndex,
      shell, start, searchFocus, setPage, setPreferences, setSaved,
      replacePage, loadLibrary,
    } = scenes;
    if (typeof location !== "undefined" && new URLSearchParams(location.search).has("perfdebug")) {
      installPerfDebug({
        programs: scenes.programs, guideRequestsInFlight: scenes.liveScene.guides.inFlight,
        page: tv.page, livePages: scenes.livePages, searchChannelPages: scenes.searchChannelPages,
        home, historyEntries: () => scenes.history.length,
      });
    }
    const searchMediaFocus = searchFocus.media.get;
    const searchChannelFocus = searchFocus.channel.get;

    function adoptChannelWindow(pages: LivePage[], searching = false, replace = false) {
      const values = pages.flatMap((page) => page.channels);
      if (searching) {
        searchScene.setChannelPages(pages);
        searchScene.setChannels(values);
        return;
      }
      liveScene.setPages(pages);
      // Channels accumulate across the traversed range so the global focus
      // index stays stable as the bounded render window slides underneath. A
      // reset clears them; a reload adopts revised server data for ids already
      // present and appends genuinely new channels.
      liveScene.setChannels((current) => {
        if (!pages.length) return [];
        if (replace) return values;
        const byId = new Map(values.map((channel) => [channelKey(channel), channel]));
        const seen = new Set(current.map(channelKey));
        const merged = current.map((channel) => byId.get(channelKey(channel)) ?? channel);
        const fresh = values.filter((channel) => !seen.has(channelKey(channel)));
        return [...merged, ...fresh];
      });
      setPage({
        cards: channels().map((channel) => channel.card),
        complete: pages.at(-1)?.complete ?? true,
      });
    }
    async function more() {
      if (
        screen() === "live" ||
        (screen() === "search" && zone() === "search-channels")
      ) {
        await moreChannels("next");
        return;
      }
      if (screen() === "detail") { await detailPager(); return; }
      await catalogPager();
    }

    const profileEditor = createMemo(() => {
      const value = overlay();
      return value &&
        (value.kind === "choices" || value.kind === "confirm") &&
        value.profile
        ? value
        : undefined;
    });
    const layer = createScreenLayer({
      api, platform, tv, model, scenes, overlays, screenSaver, handleIdleInput: () => handleIdleInput(),
      reloadIdleImages: () => reloadIdleImages(), applyRevision: applyRevision as never, more: () => more(),
      onChangeServer: options.onChangeServer,
      keyboardText: {
        text, setText, key, setKey, keyboardUpper, setKeyboardUpper,
        keyboardSymbols, setKeyboardSymbols, keyboardCharacters,
      },
    });
    const {
      back, fail, heldSelect, keyboard, loadSettings, menu, move, playerNavigation, settingsItems,
      settingsTab, settingsTabs, updateSearch,
    } = layer;
    cancelHold = () => heldSelect.cancel();

    if (options.updates) {
      const updates = options.updates;
      const watcher = createUpdateWatcher({
        platform,
        currentBuildId: updates.currentBuildId,
        buildUrl: updates.buildUrl,
        reload: updates.reload,
        lastActivity,
        state: () => ({
          screen: screen(),
          zone: zone(),
          overlayKind: overlay()?.kind,
          openingSource: Boolean(tv.openingSource()),
          sourceLoading: scenes.sourceLoading(),
        }),
      });
      updateWatcher = watcher;
      const onRequired = () => watcher.required();
      api.onClientUpdateRequired = onRequired;
      createEffect(() => {
        screen();
        overlay();
        zone();
        tv.openingSource();
        scenes.sourceLoading();
        watcher.state();
      });
      watcher.start();
      onCleanup(() => {
        if (updateWatcher === watcher) updateWatcher = undefined;
        watcher.stop();
        if (api.onClientUpdateRequired === onRequired) api.onClientUpdateRequired = undefined;
      });
    }

    const [deepLinkTarget, setDeepLinkTarget] = createSignal<DeepLink>();
    const routeDeepLink = createDeepLinkRouter({
      clearHistory: () => { scenes.history.length = 0; },
      navigate: target => scenes.navigate(target),
      openDetail: card => scenes.openDetail(card),
      play: card => layer.playIntent(card),
      detailTarget: () => scenes.detailTarget()?.card,
      search: query => scenes.updateSearch(query, true),
    });
    function acceptDeepLink(params: Record<string, unknown> | URLSearchParams | string | undefined | null) {
      const link = parseDeepLink(params);
      if (link) setDeepLinkTarget(link);
    }
    onCleanup(installDeepLinkHost(acceptDeepLink));
    if (typeof location !== "undefined") {
      acceptDeepLink(location.search);
      const readLocation = () => acceptDeepLink(location.search);
      if (typeof window !== "undefined") {
        window.addEventListener("hashchange", readLocation);
        window.addEventListener("popstate", readLocation);
        onCleanup(() => {
          window.removeEventListener("hashchange", readLocation);
          window.removeEventListener("popstate", readLocation);
        });
      }
    }
    createEffect(() => {
      const link = deepLinkTarget();
      const state = screen();
      if (!link || !api.profile || loading() || busy() ||
        ["welcome", "pairing", "signed-in", "setup"].includes(state)) return;
      setDeepLinkTarget(undefined);
      void routeDeepLink(link).catch(fail);
    });

    createAppEffects({
      api, signal: () => scopeSignal(), screen, home, busy, overlay: () => overlay(), selected, seasonIndex,
      preferences, snapshot, showControls: tv.showControls, captionOverride, replaceHome: value => replaceHome(value, { partial: false }), fail: error => fail(error),
      progressFreshness: shell.progressFreshness, progressRefresh: shell.progressRefresh, refreshDetail, player, cardKey,
      start: () => start(), autoStart: options.autoStart !== false,
      // Sleep the render loop only when the viewer cannot see any UI at all:
      // no controls, overlay, Next offer/countdown, loading, buffering, error,
      // source preparation or screensaver.
      pauseRenderer: () =>
        screen() === "player" &&
        !overlay() &&
        !busy() &&
        !tv.showControls() &&
        !tv.openingSource() &&
        !scenes.initialBuffering() &&
        !player.isRetrying &&
        !scenes.subtitleCue() &&
        !scenes.sourceLoading() &&
        !tv.loading() &&
        !tv.seeking() &&
        !tv.error() &&
        !tv.notReady() &&
        !screenSaver() &&
        !(overlay()?.kind === "next" || tv.countdownState().remaining !== null) &&
        snapshot()?.state === "playing",
    });
    revisionApply = createRevisionApply({
      api, screen, zone, column, setColumn, navs, navIndex, setNavigation,
      adoptDiscoveryControls, setControls: tv.setControls, catalog: tv.catalog, setCatalog: tv.setCatalog,
      filters: tv.filters, setFilters: tv.setFilters,
      selected, search, updateSearch,
      resetScope: () => resetScope(), applyBootstrap: value => applyBootstrap(value),
      restartPaging: () => restartPaging(), invalidateHistory, setManagement,
      setPreferences: value => setPreferences(value ?? undefined),
      setSaved: value => setSaved(value),
      replaceHome: (value, keepTitles) => replaceHome(value ?? undefined,
        keepTitles ? { partial: typeof api.nextHomeRowOffset === "number" } : undefined),
      onlyLibraryMoved: fresh => shell.revisions.onlyMoved("library", fresh.revisions),
      replacePage: value => replacePage(value), browseQuery: () => browseQuery(),
      loadLibrary: (cursor, signal) => loadLibrary(cursor, signal),
      loadSettings: (tab, signal) => loadSettings(tab, signal), settingsTab,
      refreshDetail: (signal, profile, cb) => refreshDetail(signal, profile, cb, () => true),
      refreshLive: (signal, cb) => liveScene.refresh(signal, cb),
      refreshCalendar: async (signal) => {
        const targetMonth = scenes.calendarMonth();
        const value = await api.calendar({ month: targetMonth }, signal);
        if (!signal.aborted) {
          scenes.calendarScene.adopt(value, targetMonth, { preserveFocus: true });
        }
      },
      fail: error => fail(error),
    });
    const rootInput = createRootInput({
      countdown, handleIdleInput: () => handleIdleInput(), move: (dx, dy, event) => move(dx, dy, event), landing: scenes.landing,
      back: () => back(), menu: () => menu(), fail: error => fail(error),
      revealEndedControls: () => revealEndedControls(), restartHeroCycling: () => restartHeroCycling(),
      playerNavigation: { cancel: () => playerNavigation.cancel() }, overlay: overlays.front, passOverlay: overlays.pass, choice,
      manualSourceSelection: () => picker.manual.set(true), press: () => heldSelect.press(),
    });
    createEffect(() => { overlay(); rootInput.cancelDirection(); });
    window.addEventListener("blur", rootInput.cancelDirection);
    onCleanup(() => window.removeEventListener("blur", rootInput.cancelDirection));
    const Root = defineScreen({
      input: rootInput,
      render: () => <RootScreen view={appView({
        tv, model, scenes,
        extras: {
          searchMediaFocus, searchChannelFocus, screenSaver, profileEditor, overlay, api, available, palette,
          entering: layer.profileEntry.entering,
          key, edgeRequest, settingsTabs, settingsTab, settingsItems, overlayEntered, overlayClosing,
          reportOverlaySettled, text, keyboard, setup: layer.setup, serverConfigurable: Boolean(options.onChangeServer),
        },
      })} />,
    });
    return <Root />;
  };
}

export function createStandaloneTvApp(options: {
  platform: string;
  initialOrigin: string;
  createApi: (origin: string) => RemoteTvApi;
  onSaveOrigin: (origin: string) => string;
  onClearOrigin: () => void;
  updates?: TvUpdateHost;
}) {
  return () => {
    const [activeOrigin, setActiveOrigin] = createSignal(options.initialOrigin);
    const [lastOrigin, setLastOrigin] = createSignal(options.initialOrigin);
    return (
      <Show
        when={activeOrigin() || undefined}
        keyed
        fallback={
          <ServerConnectScreen
            platform={options.platform}
            initialOrigin={lastOrigin() || undefined}
            onConnected={(nextOrigin) => {
              const saved = options.onSaveOrigin(nextOrigin);
              configureImageApiOrigin(saved);
              setLastOrigin(saved);
              setActiveOrigin(saved);
            }}
          />
        }
      >
        {(currentOrigin) => {
          const api = options.createApi(currentOrigin);
          const App = createRemoteTvApp(api, options.platform, {
            updates: options.updates,
            onChangeServer: async () => {
              await api.clearSession();
              options.onClearOrigin();
              configureImageApiOrigin(undefined);
              clearLogoCache();
              setLastOrigin(currentOrigin);
              setActiveOrigin("");
            },
          });
          return <App />;
        }}
      </Show>
    );
  };
}
