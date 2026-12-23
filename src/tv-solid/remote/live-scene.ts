import { batch, createEffect, createMemo, createSignal, onCleanup, onMount, type Accessor, type Setter } from "solid-js";
import type { RemoteTvApi, RemoteError } from "./api";
import { segment } from "./api";
import { createLiveGuideController } from "./live/guide-controller";
import { LIVE_FAVORITES_GROUP, withLiveFavorites } from "./live/favorites";
import { parseBatchGuides, type BatchGuidesResponse } from "./live/guide-batch";
import { LIVE_GUIDE_SPAN_MILLIS } from "./live/guide-geometry";
import { createLiveRefresh } from "./live/revision-refresh";
import {
  LIVE_EMPTY_COPY, liveFilteredChip, liveKeepsToday, liveNoSourceActions, liveRecoveryActions, liveViewerOf, pickLiveSpread,
  type LiveRecoveryAction,
} from "./liveEmpty";
import { anchoredGuideStart, guideWindowOf } from "./guideWindow";
import type { AccountIdentity } from "./api";
import type { Channel, Guide, LivePage, Program } from "./types";
import type { Screen } from "./app-types";
import type { LandingScene } from "./landing-scene";

/** The Live page, from the first request to the guide window.
 *
 * One state machine draws four things: on-air now, the group chips, the guide,
 * and three empty forms (no source, no channels, failed). Which one appears is
 * decided only by the page's own facts — never by which control happens to have
 * focus — because a page that invents its state is a page the viewer cannot
 * reason about.
 */
export function createLiveScene(options: {
  api: RemoteTvApi;
  call: <T>(path: string, method?: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
  /** The screen's abort controller, readable at call time. */
  scope: Accessor<AbortController>;
  screen: Accessor<Screen>;
  setScreen: Setter<Screen>;
  setRow: Setter<number>;
  zone: Accessor<string>;
  column: Accessor<number>;
  setZone: Setter<string>;
  setColumn: Setter<number>;
  loading: Accessor<boolean>;
  setLoading: Setter<boolean>;
  fail: (error: unknown) => void;
  notify: (message: string) => void;
  navIndex: (id: string) => number;
  settingsTabIndex: (label: string) => number;
  loadSettings: (tab: number, signal: AbortSignal) => Promise<void>;
  remember: () => void;
  history: Accessor<{ stale?: boolean }[]>;
  resetScope: () => AbortSignal;
  setPage: (page: { cards: never[]; complete: boolean }) => void;
  adoptChannelWindow: (pages: LivePage[], searching?: boolean, replace?: boolean) => void;
  restartPaging: () => AbortSignal;
  landing: Pick<LandingScene, "begin">;
  /** Whether the list has a page before the first one. */
  edgeRequest: (pages: LivePage[], direction: "previous" | "next") => unknown;
  /** Re-request the open list window (created by the channel pager). */
  refreshChannelPage: (searching: boolean, signal?: AbortSignal) => Promise<LivePage>;
}) {
  const [livePages, setLivePages] = createSignal<LivePage[]>([]);
  const [channels, setChannels] = createSignal<Channel[]>([]);
  const [liveSnapshot, setLiveSnapshot] = createSignal("");
  const [groups, setGroups] = createSignal<{ id: string; label: string }[]>([]);
  const [liveGroup, setLiveGroup] = createSignal<string>();
  const [askedGroup, setAskedGroup] = createSignal<{ id: string | undefined }>();
  const chosenGroup = () => { const asked = askedGroup(); return asked ? asked.id : liveGroup(); };
  const [programs, setPrograms] = createSignal<Record<string, Program[]>>({});
  const [contentIndex, setContentIndex] = createSignal(0);
  const [liveFailure, setLiveFailure] = createSignal("");
  const [liveIdentity, setLiveIdentity] = createSignal<AccountIdentity>();
  const [guideInfo, setGuideInfo] = createSignal<Record<string, Guide["view"]>>({});
  const [programIndex, setProgramIndex] = createSignal(0);
  const [guideAnchor, setGuideAnchor] = createSignal<{ channel: string; start: number }>();

  /** Which form the page draws. Only the page's own facts decide. */
  const spread = createMemo(() =>
    pickLiveSpread({
      channels: channels().length,
      page: livePages()[0],
      filtered: !!liveGroup(),
      pending: options.loading(),
      failure: liveFailure(),
    }));
  const viewer = createMemo(() => liveViewerOf(liveIdentity()));
  /** The block's focused action, while the block owns the page. */
  const emptyFocus = () => (options.zone() === "live-empty" ? options.column() : undefined);
  /**
   * The answered and failed blocks' recovery, in the contract's order: the
   * primary is first, so **Try again** leads whenever there is something to
   * re-request. **Source integrations** needs a proven owner: the server refuses
   * a source write from a member or a paired TV.
   */
  const recovery = createMemo((previous: { id: LiveRecoveryAction; label: string }[] | undefined) => {
    const next = liveRecoveryActions({
      retry: spread() === "failed" || !!livePages()[0]?.reason,
      mayChangeSources: viewer() === "owner",
    }).map(id => ({
      id,
      label: id === "retry" ? LIVE_EMPTY_COPY.retry : LIVE_EMPTY_COPY.sourceIntegrations,
    }));
    if (!previous) return next;
    const old = new Map(previous.map(item => [item.id, item]));
    const reused = next.map(item => {
      const prior = old.get(item.id);
      return prior?.label === item.label ? prior : item;
    });
    return previous.length === reused.length && reused.every((item, index) => item === previous[index])
      ? previous
      : reused;
  });
  // Focusing the group chips changes column to the chip index. Keep the
  // guide's channel position separately so opening the chips (or leaving and
  // re-entering Live) never jumps the viewer back to channel 0.
  createEffect(() => {
    if (options.screen() === "live" && options.zone() === "content")
      setContentIndex(Math.max(0, options.column()));
  });
  const channelIndex = () =>
    options.screen() === "live" && options.zone() === "content"
      ? options.column()
      : contentIndex();
  const rowStart = () => Math.max(0, channelIndex() - 2);
  const currentProgram = createMemo(() => programs()[channels()[channelIndex()]?.id]?.[programIndex()]);
  /**
   * The grid's own window, shared by every row, the header and the Now marker:
   * the guides that answered decide it, never the focused row (whose own guide
   * may be pending or failed). Horizontal programme navigation may recenter
   * the window; moving channels keeps the same window.
   */
  const guideWindow = createMemo(() => guideWindowOf(Object.values(guideInfo()), Date.now()));
  const guideStart = createMemo(() =>
    anchoredGuideStart(guideWindow().start, guideAnchor(), channels()[channelIndex()]?.id));
  function focusGuideProgram() {
    const channel = channels()[channelIndex()];
    const selected = currentProgram();
    if (!channel || !selected) return;
    const base = guideWindow().start;
    if (selected.start_millis >= base && selected.start_millis < base + LIVE_GUIDE_SPAN_MILLIS) {
      setGuideAnchor(undefined);
      return;
    }
    setGuideAnchor({ channel: channel.id, start: Math.floor(selected.start_millis / 1800000) * 1800000 });
  }

  const guides = createLiveGuideController({
    scope: () => options.scope(), channels, channelIndex, rowStart, programs: { current: programs, set: setPrograms },
    info: { set: setGuideInfo }, selection: { current: currentProgram, set: setProgramIndex }, notify: options.notify,
    request: (id, signal) => options.call<Guide>(options.api.scoped(`/live/${segment(id)}/guide`), "GET", undefined, signal),
    requestBatch: async (ids, signal) => {
      const windowStart = guideWindow().start;
      const from = Math.floor(windowStart / 1000);
      const to = Math.ceil((windowStart + LIVE_GUIDE_SPAN_MILLIS) / 1000);
      const resp = await options.call<BatchGuidesResponse>(
        options.api.scoped("/live/guides"),
        "POST",
        { channel_ids: ids, from, to },
        signal,
      );
      return parseBatchGuides(resp, windowStart);
    },
  });
  const { retire, loadVisible } = guides;
  function adoptSnapshot(id: string) {
    if (id !== liveSnapshot()) retire();
    setLiveSnapshot(id);
  }
  const refresh = createLiveRefresh({
    channels, index: channelIndex, read: signal => options.refreshChannelPage(false, signal), snapshot: adoptSnapshot,
    window: options.adoptChannelWindow, groups: setGroups, failure: setLiveFailure,
    focus: { zone: options.zone, column: options.column, setZone: options.setZone, setColumn: options.setColumn },
    clearGuides: () => { setPrograms({}); setGuideInfo({}); }, loadGuides: () => loadVisible(),
  });
  onMount(() => {
    const timer = setInterval(() => {
      if (options.screen() === "live" && !options.loading() && document.visibilityState === "visible")
        void loadVisible(true);
    }, 120_000);
    onCleanup(() => clearInterval(timer));
  });

  /**
   * Entering Live keeps the row focus a page with channels has today. An empty
   * or failed page focuses the navigation's own Live tab instead, so the first
   * Down enters the page on the primary (contract § Focus, input and timing).
   * A page that is empty only because of its filter keeps the chips, on the
   * chosen one, because it has no row to hold the focus (LIVE-EMPTY-11).
   */
  function focusSpread() {
    if (options.screen() !== "live") return;
    if (spread() === "filtered") {
      options.setZone("live-groups");
      options.setColumn(liveFilteredChip(groups(), liveGroup()));
      return;
    }
    if (liveKeepsToday(spread())) {
      const target = channelIndex();
      options.setZone("content");
      options.setColumn(target);
      return;
    }
    options.setZone("nav");
    options.setColumn(options.navIndex("live"));
  }

  /**
   * LIVE-EMPTY-001: the Live page's first request. A failure with no page in
   * hand is the contract's failed form (**Could not load Live TV.** with its own
   * recovery), not the app's generic overlay, because nothing on the page has
   * proved a source is configured yet.
   */
  async function loadFirstPage(signal: AbortSignal): Promise<void> {
    options.setLoading(true);
    setLiveFailure("");
    const arrival = options.landing.begin(signal);
    // Bound the visible loading state so the page offers retry instead of
    // sitting on a permanent "Loading Live TV…" when discovery stalls.
    const request = new AbortController();
    const cancel = () => request.abort();
    signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => request.abort(), 12000);
    try {
      const result = await options.api.live("0", undefined, request.signal);
      adoptSnapshot(result.snapshot_id);
      options.adoptChannelWindow([result]);
      setGroups(withLiveFavorites(result.groups));
      setLiveGroup(undefined);
      setPrograms({});
      void loadVisible();
    } catch (e) {
      if (signal.aborted) return;
      // A 401 retires the session; it is not this page's empty state.
      if (isUnauthorized(e)) {
        arrival.end();
        options.fail(e);
        return;
      }
      setLiveFailure(request.signal.aborted ? "Live TV took too long. Try again."
        : e instanceof Error ? e.message : "");
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (!signal.aborted) options.setLoading(false);
    }
    arrival.land(focusSpread);
  }

  /** **Try again**: the same query with the same filters, on the loading form. */
  function retry() {
    setLiveFailure("");
    void loadGroup(liveGroup(), true).catch(e => {
      if (e instanceof DOMException || (e instanceof Error && e.name === "AbortError")) return;
      if (isUnauthorized(e)) options.fail(e);
      else setLiveFailure(e instanceof Error ? e.message : "");
    });
  }

  /**
   * Settings on a named section, the existing destinations both empty states
   * route to. The remembered Live entry is marked stale so Back re-requests the
   * page and the primary takes focus again (LIVE-EMPTY-02).
   */
  async function openSettings(tab: number) {
    options.remember();
    const entries = options.history();
    const entry = entries[entries.length - 1];
    if (entry) entry.stale = true;
    const signal = options.resetScope();
    options.setLoading(true);
    try {
      await options.loadSettings(tab, signal);
    } catch (e) {
      options.fail(e);
    }
    if (signal.aborted) return;
    batch(() => {
      options.setScreen("settings");
      options.landing.begin(signal).land(() => {
        options.setZone("settings-nav");
        options.setColumn(0);
        options.setRow(0);
      });
    });
    options.setLoading(false);
  }

  /** The focused action of whichever empty or failed block owns the page. */
  async function activateSpread() {
    if (spread() === "no-source") {
      const action = liveNoSourceActions(viewer())[options.column()];
      if (action === "setup") await openSettings(options.settingsTabIndex("Source integrations"));
      else if (action === "add-ons") await openSettings(options.settingsTabIndex("Add-ons"));
      return;
    }
    const action = recovery()[options.column()]?.id;
    if (action === "retry") retry();
    else if (action === "source-integrations") await openSettings(options.settingsTabIndex("Source integrations"));
  }

  async function loadGroup(group: string | undefined, force = false): Promise<void> {
    // Re-selecting the active category is a no-op, not a loading flash.
    if (!force && group === chosenGroup()) return;
    const signal = options.restartPaging();
    const asked = { id: group };
    setAskedGroup(asked);
    const owner = options.scope();
    options.setLoading(true);
    setLiveFailure("");
    const arrival = options.landing.begin(signal, true);
    try {
      const value = await options.api.live("0", group, signal);
      if (signal.aborted || owner !== options.scope()) return;
      const groups = withLiveFavorites(value.groups);
      const chip = group === undefined ? 0 : groups.findIndex((item) => item.id === group) + 1;
      batch(() => {
        retire();
        setLiveGroup(group);
        adoptSnapshot(value.snapshot_id);
        setContentIndex(0);
        options.adoptChannelWindow([value], false, true);
        setGroups(groups);
        setLiveFailure("");
        // A viewer-chosen category keeps the chip focused so switching
        // categories never forces another scroll through the guide. Internal
        // reloads (snapshot change, retry) keep the existing guide focus.
        // Nothing to focus in the list: the page's own state holds the focus.
        arrival.land(() => {
          if (!value.channels.length) focusSpread();
          else if (force) {
            options.setZone("content");
            options.setColumn(0);
          } else {
            options.setZone("live-groups");
            options.setColumn(chip > 0 ? chip : 0);
          }
        });
      });
      if (value.channels.length) void loadVisible();
    } finally {
      arrival.end();
      setAskedGroup(current => current === asked ? undefined : current);
      if (!signal.aborted && owner === options.scope()) options.setLoading(false);
    }
  }

  function setChannelFavorite(id: string, favorite: boolean) {
    const update = <T extends { id: string; favorite?: boolean }>(list: T[]) =>
      list.map((channel) => channel.id === id ? { ...channel, favorite } : channel);
    setLivePages((pages) => pages.map((page) => ({ ...page, channels: update(page.channels) })));
    setChannels(update);
  }

  /** A new profile: the page, its groups, programs and guides are gone. */
  function reset() {
    retire();
    setContentIndex(0);
    setLivePages([]); setChannels([]); setGroups([]); setLiveGroup(undefined); setPrograms({});
    setGuideInfo({}); setLiveFailure(""); setLiveIdentity(undefined);
  }
  return {
    reset,
    pages: livePages, setPages: setLivePages, channels, setChannels, snapshot: liveSnapshot, groups, setGroups,
    group: liveGroup, chosenGroup, setGroup: setLiveGroup, programs, setPrograms, failure: liveFailure, setFailure: setLiveFailure,
    identity: liveIdentity, setIdentity: setLiveIdentity, guideInfo, setGuideInfo, programIndex, setProgramIndex,
    spread, viewer, emptyFocus, recovery, channelIndex, rowStart, currentProgram, guideWindow, guideStart, focusGuideProgram,
    guides, retireGuides: retire, loadVisibleGuides: loadVisible, adoptSnapshot, refresh, focusSpread, setChannelFavorite,
    favoritesGroup: LIVE_FAVORITES_GROUP,
    loadFirstPage, retryLive: retry, openLiveSettings: openSettings, activateLiveSpread: activateSpread, loadGroup,
  };
}

function isUnauthorized(error: unknown): error is RemoteError {
  return typeof error === "object" && error !== null && "status" in error && (error as { status?: number }).status === 401;
}


export type LiveScene = ReturnType<typeof createLiveScene>;
