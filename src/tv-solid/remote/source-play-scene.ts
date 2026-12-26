import { batch, type Accessor, type Setter } from "solid-js";
import { RemoteError, type RemoteTvApi } from "./api";
import { playbackFailureMessage } from "./refusals";
import { createSourceIntent } from "./source-picker/intent";
import { startSourceCandidate } from "./source-picker/start-candidate";
import { presentationCard } from "./presentation-card";
import { episodeKey } from "./episode-preparation";
import type { Card, Source, TitleAction } from "./types";
import type { Overlay } from "./app-types";
import type { PlayIntent } from "./source-picker/intent-types";
import type { PlayerScene } from "./player-scene";
import type { SourcePickerScene } from "./source-picker-scene";
import type { PlayerChrome } from "./player-chrome";
import type { AutoplayCountdown } from "./autoplay-countdown";
import { isSourceHealthFailure, type SourceHealth } from "./source-health";
import { SoundRecoveryError, StandInClipError } from "./playback";
import { NOT_READY_FAILURE, NOT_READY_FALLBACK_NOTICE, type NotReadyPlayback, type StandInRefusal } from "./stand-in-clip";
import type { AutomaticResume } from "./source-picker/intent-types";
import type { PlayerSnapshot } from "../../../vendor/video/src/types";

/** Choosing a source, and what happens when it starts.
 *
 * `playIntent` is the remote's Play: it opens the picker with the intent to
 * play, and `playSource` is the picker's answer. Both are here because they are
 * one transaction — the intent's id, the operation it owns and the attempt that
 * started are compared in both directions so a cancelled or superseded start can
 * never take the UI away from the stream that actually runs.
 */
export function createSourcePlayScene(options: {
  api: RemoteTvApi;
  picker: SourcePickerScene;
  player: PlayerScene["player"];
  playerScene: PlayerScene;
  transport: PlayerScene["transport"];
  segments: { clear: () => void; refresh: () => Promise<void> };
  screen: Accessor<string>;
  setScreen: (value: any) => void;
  zone: Accessor<string>;
  setZone: Setter<string>;
  column: Accessor<number>;
  setColumn: Setter<number>;
  row: Accessor<number>;
  setRow: Setter<number>;
  setPlaybackError: Setter<string>;
  setError: Setter<string>;
  setLoading: Setter<boolean>;
  activeAction: Accessor<TitleAction | undefined>;
  setActiveAction: Setter<TitleAction | undefined>;
  activeChannel: Accessor<string | undefined>;
  setActiveChannel: Setter<string | undefined>;
  activeSource: Accessor<Source | undefined>;
  setActiveSource: Setter<Source | undefined>;
  openingSource: Accessor<Source | undefined>;
  setOpeningSource: Setter<Source | undefined>;
  setNotReady: Setter<NotReadyPlayback | undefined>;
  overlays: { captureOrigin: () => void; hide: () => void; origin: () => { zone: string; column: number; row: number } };
  overlay: Accessor<Overlay | undefined>;
  notify: (message: string) => void;
  fail: (error: unknown) => void;
  retry: (work: () => void) => void;
  searchRequests: { scope?: AbortController; timer?: ReturnType<typeof setTimeout> };
  playerNavigation: { reset: () => void };
  setTimelineFocused: Setter<boolean>;
  setShowControls: Setter<boolean>;
  setChoice: Setter<number>;
  hideControls: () => void;
  chrome: PlayerChrome;
  countdown: AutoplayCountdown;
  leavePage: () => void;
  snapshot: Accessor<PlayerSnapshot | undefined>;
  deviceScope: () => string;
  deviceTitleKey: (scope: string, card: Card) => string;
  sourceHealth?: SourceHealth;
  onFallbackSuccess?: (card: Card, source: Source) => void;
  sourceChannel: () => string | undefined;
  preferDirect?: () => boolean;
  signal: () => AbortSignal;
}) {
  let sourceIntent = 0;
  let sourceAttempt = 0;
  let autoFailureNotice: string | undefined;
  let automaticSession: { tried: Source[]; attempts: number } | undefined;
  // Captured when the intent starts: `resetScope()` installs a fresh signal, so
  // reading the live scope later would report a cancelled intent as alive.
  let intentSignal = options.signal();
  let episodePick: {
    card: Card;
    signal: AbortSignal;
    controller: AbortController;
    opening: boolean;
    finish: (success: boolean | undefined) => void;
  } | undefined;
  let returnScreen: string | undefined;
  let returnFocus = { zone: "hero", column: 0, row: 0 };

  function restoreReturnScreen() {
    if (!returnScreen || options.player.leaseId) return;
    options.setScreen(returnScreen);
    options.setZone(returnFocus.zone);
    options.setColumn(returnFocus.column);
    options.setRow(returnFocus.row);
  }
  const intentPlay = createSourceIntent({
    api: options.api,
    begin: (card, restart, channel, replaceCurrent, position) => {
      options.leavePage();
      const id = ++sourceIntent, epoch = options.api.scopeEpoch;
      intentSignal = options.signal();
      if (options.screen() === "player" && !replaceCurrent && !episodePick) options.player.pauseForTransition();
      options.playerScene.manual.clear();
      options.countdown.cancel();
      options.picker.startPosition.begin(card, restart, position);
      options.picker.operation.get()?.abort();
      const operation = new AbortController();
      options.picker.beginSession(card, channel, replaceCurrent, operation);
      return { id, epoch, operation };
    },
    owner: {
      intent: () => sourceIntent, epoch: () => options.api.scopeEpoch,
      operation: () => options.picker.operation.get(),
      replace: operation => { options.picker.operation.set(operation); },
      aborted: () => intentSignal.aborted,
    },
    position: options.picker.startPosition.current,
    manual: () => options.picker.manual.get(),
    playerScreen: () => options.screen() === "player",
    memory: card => options.playerScene.sourceMemory(card),
    presentation: { capture: options.overlays.captureOrigin, hide: options.overlays.hide, show: () => options.picker.open(Boolean(episodePick)) },
    resolve: action => {
      options.picker.startPosition.adopt(action);
      options.picker.setAction(action);
      options.picker.setPickerCard(previous => presentationCard(previous, action.card));
    },
    retry: work => { options.retry(work); },
    page: options.picker.setPage, ids: options.picker.setIds, loading: options.setLoading,
    discovering: options.picker.setSourceLoading,
    failure: { current: options.picker.failure, set: options.picker.setFailure },
    rows: options.picker.rows, reconcile: options.picker.sourceRows.reconcile, publish: options.picker.publish,
    titleKey: card => options.deviceTitleKey(options.deviceScope(), card),
    health: options.sourceHealth,
    onFallbackSuccess: (card, source) => options.onFallbackSuccess?.(card, source),
    play: (source, direct, manual, forceGateway) => playSource(source, direct, manual, forceGateway),
    preferDirect: options.preferDirect,
    notify: options.notify, fail: options.fail,
    retryNotice: () => autoFailureNotice,
    restoreReturnScreen,
    episodePending: () => Boolean(episodePick),
    episodeFailed: () => episodePick?.finish(false),
  });
  const playIntent: PlayIntent = (card, forcePicker, restart, channel, replaceCurrent, position,
    automaticNext, prepared, automaticResume?: AutomaticResume) => {
    if (automaticResume) autoFailureNotice = NOT_READY_FALLBACK_NOTICE;
    else automaticSession = undefined;
    return intentPlay(card, forcePicker, restart, channel, replaceCurrent, position, automaticNext, prepared, automaticResume);
  };

  function playPickedEpisode(card: Card, signal: AbortSignal): Promise<boolean | undefined> {
    if (episodePick || signal.aborted) return Promise.resolve(undefined);
    return new Promise(resolve => {
      const controller = new AbortController();
      const abort = () => { if (episodePick?.controller === controller) cancelEpisodeChoice(); };
      episodePick = {
        card, signal, controller, opening: false,
        finish: success => {
          signal.removeEventListener("abort", abort);
          if (episodePick?.controller === controller) episodePick = undefined;
          resolve(success);
        },
      };
      signal.addEventListener("abort", abort, { once: true });
      void playIntent(card).then(() => {
        if (episodePick?.controller === controller && options.overlay()?.kind !== "sources") episodePick.finish(false);
      }, () => {
        if (episodePick?.controller === controller) episodePick.finish(false);
      });
    });
  }

  function cancelEpisodeChoice() {
    const selected = episodePick;
    if (!selected) return false;
    selected.controller.abort();
    sourceIntent++;
    options.picker.operation.get()?.abort();
    options.picker.setSourceLoading(false);
    selected.finish(undefined);
    return true;
  }

  async function startPickedEpisode(source: Source, action: TitleAction, direct: boolean, forceGateway: boolean, manual: boolean) {
    const selected = episodePick;
    if (!selected || selected.opening || selected.signal.aborted || selected.card.identity.id !== action.card.identity.id) return false;
    selected.opening = true;
    options.picker.setFailure("Opening episode…");
    if (manual) {
      options.playerScene.manual.set({
        source: source.id, card: episodeKey(action.card), scope: options.deviceScope(),
        title: options.deviceTitleKey(options.deviceScope(), action.card),
      });
    }
    try {
      const position = options.picker.startPosition.current();
      await options.player.startEpisode(action.card, source, {
        position, resume: position > 0 || (!options.picker.startPosition.authoritative() && action.resume),
        direct, forceGateway, signal: selected.controller.signal,
      });
      if (episodePick !== selected || selected.signal.aborted) return false;
      options.transport.retire();
      options.segments.clear();
      batch(() => {
        options.setActiveAction(action);
        options.setActiveSource(source);
        options.setActiveChannel(undefined);
        options.setPlaybackError("");
        options.setError("");
      });
      options.picker.setFailure("");
      options.picker.operation.get()?.abort();
      selected.finish(true);
      void options.segments.refresh();
      options.hideControls();
      return true;
    } catch {
      if (episodePick === selected && !selected.controller.signal.aborted) {
        if (manual) options.playerScene.manual.clear();
        options.picker.setFailed(previous => new Set(previous).add(source.id));
        options.picker.setFailure("Couldn't play this episode. Try again.");
      }
      return false;
    } finally {
      selected.opening = false;
    }
  }

  async function resumeAutomaticStandIn(refusal: StandInRefusal) {
    options.setNotReady(undefined);
    autoFailureNotice = NOT_READY_FALLBACK_NOTICE;
    const card = options.activeAction()?.card ?? refusal.card;
    const tried = automaticSession?.tried.length ? automaticSession.tried.slice() : [refusal.source];
    const attempts = automaticSession?.attempts ?? 1;
    const running = playIntent(card, false, false, undefined, false, refusal.positionMillis / 1000,
      false, undefined, { tried, attempts });
    options.picker.setFailed(previous => new Set(previous).add(refusal.source.id));
    options.picker.setFailure(NOT_READY_FAILURE);
    await running;
  }

  async function playSource(source: Source, direct?: boolean, manual = true, forceGateway = false): Promise<boolean> {
    const resolvedDirect = forceGateway || source.live ? false : (direct ?? Boolean(options.preferDirect?.()));
    const current = options.picker.action();
    if (!current) return false;
    if (episodePick) return startPickedEpisode(source, current, resolvedDirect, forceGateway, manual);
    if (manual && options.openingSource()?.id === source.id) return false;
    options.setNotReady(undefined);
    autoFailureNotice = undefined;
    options.playerScene.automatic.set(!manual);
    if (manual) automaticSession = undefined;
    else {
      automaticSession ??= { tried: [], attempts: 0 };
      if (!automaticSession.tried.some(entry => entry.id === source.id)) automaticSession.tried.push(source);
      automaticSession.attempts++;
    }
    // Choosing a source is a committed transition: the outgoing stream goes
    // quiet before admission, not when the new one eventually opens.
    options.player.pauseForTransition();
    options.transport.retire();
    const attempt = ++sourceAttempt;
    if (manual) sourceIntent++;
    const outgoing = {
      lease: options.player.leaseId, action: options.activeAction(), source: options.activeSource(),
      channel: options.activeChannel(),
    };
    const preserveIntent = options.screen() === "player" && !!outgoing.action &&
      episodeKey(outgoing.action.card) === episodeKey(current.card);
    if (manual)
      options.playerScene.manual.set({
        source: source.id, card: episodeKey(current.card), scope: options.deviceScope(),
        title: options.deviceTitleKey(options.deviceScope(), current.card),
      });
    else options.playerScene.manual.clear();
    const channel = options.sourceChannel();
    options.retry(() => void playIntent(current.card, true, false, channel, options.player.canReplaceSource));
    if (options.screen() !== "player") {
      returnScreen = options.screen();
      returnFocus = { zone: options.overlays.origin().zone, column: options.overlays.origin().column, row: options.overlays.origin().row };
    }
    if (manual) options.picker.operation.get()?.abort();
    if (options.screen() === "search") {
      options.searchRequests.scope?.abort();
      clearTimeout(options.searchRequests.timer);
    }
    options.setScreen("player");
    options.setError("");
    options.setPlaybackError("");
    options.setTimelineFocused(!channel);
    options.playerNavigation.reset();
    options.setActiveSource(source);
    options.setActiveAction(current);
    options.setActiveChannel(options.sourceChannel());
    options.setShowControls(true);
    options.setChoice(0);
    options.picker.setFailure("");
    options.segments.clear();
    // The drawer stays up while the chosen stream opens, so its status line
    // reports the contract's `Opening stream…` from the player's real
    // preparation instead of a timer, and a second press cannot start a
    // duplicate stream.
    options.setOpeningSource(source);
    // An automatic start may play seconds before the preparation screen lifts;
    // until then its audio has no picture to belong to.
    options.player.setTransitionMute(!manual);
    options.setLoading(true);
    document.getElementById("video-layer")!.style.display = "block";
    let started = false;
    try {
      await startSourceCandidate({
        player: options.player, source, action: current, direct: resolvedDirect, manual, replacing: options.picker.replacing(),
        preserveIntent, position: options.picker.startPosition.current,
        positionIsAuthoritative: options.picker.startPosition.authoritative,
        forceGateway,
        current: () => attempt === sourceAttempt, notify: options.notify,
      });
      started = true;
      options.setLoading(false);
      void options.segments.refresh();
      options.hideControls();
    } catch (error) {
      if (error instanceof SoundRecoveryError) {
        sourceIntent++;
        options.playerScene.manual.clear();
        options.picker.operation.get()?.abort();
        options.picker.setSourceLoading(false);
        options.setLoading(false);
        options.setShowControls(true);
        throw new DOMException("Sound recovery needs viewer input", "AbortError");
      }
      const standIn = error instanceof StandInClipError;
      // Cancellation can leave the outgoing lease alive too. Restore its UI only
      // while this attempt still owns it; never rewind a newer attempt.
      const retained = outgoing.lease && options.player.leaseId === outgoing.lease;
      if (retained && options.activeAction() === current && options.activeSource() === source) {
        options.setActiveAction(outgoing.action);
        options.setActiveSource(outgoing.source);
        options.setActiveChannel(outgoing.channel);
      }
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      // A replacement admission failure leaves the outgoing lease alive. Keep it
      // (and the retry) so the open picker can try another source.
      if (attempt === sourceAttempt) options.playerScene.manual.clear();
      // A failed admission that replaced the decoder leaves no outgoing picture
      // to keep: stop it so the picker is silent. Only a retained lease from a
      // manual source replacement resumes; a failed episode start stays paused
      // behind its picker so the previous episode cannot talk over it.
      if (!retained || standIn) await options.player.stop().catch(() => {});
      else if (manual && options.picker.replacing()) await options.player.resumeFromCancelledTransition();
      options.setLoading(false);
      options.setError("");
      options.setPlaybackError("");
      options.picker.setFailed(previous => new Set(previous).add(source.id));
      if (standIn) {
        if (manual) {
          options.overlays.hide();
          options.segments.clear();
          options.countdown.cancel();
          options.setShowControls(false);
          options.picker.setFailure("");
          options.setActiveAction(current);
          options.setActiveSource(source);
          options.setNotReady({
            card: current.card, source, action: current,
            positionMillis: error.refusal.positionMillis,
          });
          options.setChoice(0);
          return false;
        }
        autoFailureNotice = NOT_READY_FALLBACK_NOTICE;
        options.picker.setFailure(NOT_READY_FAILURE);
      } else if (!manual && isSourceHealthFailure(error)) {
        options.sourceHealth?.recordFailure(options.deviceTitleKey(options.deviceScope(), current.card), source);
      }
      // Keep the picker over the page that requested the stream, exactly as the
      // TV drawer does, and mark the row instead of dead-ending in the player's
      // full-screen failure card.
      if (!standIn) restoreReturnScreen();
      if (!standIn) {
        const failure = error instanceof RemoteError
          ? playbackFailureMessage(error.code) ?? error.message
          : error instanceof Error && error.message
            ? error.message
            : "This source couldn't start. Choose another source.";
        options.picker.setFailure(failure || "This source couldn't start. Choose another source.");
      }
    } finally {
      if (attempt === sourceAttempt) {
        options.setOpeningSource(undefined);
        options.player.setTransitionMute(false);
      }
      if (started) options.picker.operation.get()?.abort();
      // Only the drawer this stream was successfully chosen from. A failed start
      // stays open so the next source is one press away.
      if (started && options.overlay()?.kind === "sources") options.overlays.hide();
    }
    return started;
  }

  return {
    playIntent, playSource, playPickedEpisode, cancelEpisodeChoice, resumeAutomaticStandIn,
    attempts: { current: () => sourceAttempt, next: () => ++sourceAttempt },
    intents: { current: () => sourceIntent, next: () => ++sourceIntent },
    cancel(): void { cancelEpisodeChoice(); sourceAttempt++; sourceIntent++; },
    returnTo: { screen: () => returnScreen, focus: () => returnFocus },
  };
}

export type SourcePlayScene = ReturnType<typeof createSourcePlayScene>;
