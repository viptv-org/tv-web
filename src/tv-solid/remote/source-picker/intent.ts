import type { Accessor, Setter } from "solid-js";
import type { RemoteTvApi } from "../api";
import type { Card, Source, SourcePage, TitleAction } from "../types";
import type { SourceReuseContext } from "../device-playback";
import { sourcePageReady, sourceStartIds, type PreparedEpisode } from "../episode-preparation";
import type { SourceHealth } from "../source-health";
import { startAutomaticSources } from "./automatic-start";
import type { AutomaticResume } from "./intent-types";
import { isDirectPlay } from "../direct-play";

export function createSourceIntent(options: {
  api: Pick<RemoteTvApi, "titleAction" | "sources" | "preferredSourceDiscoverySupported">;
  begin: (card: Card, restart: boolean, channel: string | undefined, replacing: boolean, position: number | undefined) => {id: number; epoch: number; operation: AbortController};
  owner: {intent: Accessor<number>; epoch: Accessor<number>; operation: Accessor<AbortController | undefined>; replace: (operation: AbortController) => void; aborted: Accessor<boolean>};
  position: Accessor<number>; manual: Accessor<boolean>; playerScreen: Accessor<boolean>; memory: (card: Card) => Promise<SourceReuseContext>;
  titleKey?: (card: Card) => string; health?: SourceHealth; onFallbackSuccess?: (card: Card, source: Source) => void;
  presentation: {capture: () => void; hide: () => void; show: () => void};
  resolve: (action: TitleAction) => void; retry: (work: () => void) => void;
  page: Setter<SourcePage | undefined>; ids: Setter<string[]>; loading: Setter<boolean>; discovering: Setter<boolean>;
  failure: {current: Accessor<string>; set: Setter<string>}; rows: Accessor<Source[]>; reconcile: (rows: Source[]) => void;
  publish: (operation: AbortController, rows: Source[], page: SourcePage, ids: string[], height?: number) => void;
  play: (source: Source, direct?: boolean, manual?: boolean, forceGateway?: boolean) => Promise<boolean>; notify: (message: string) => void; fail: (error: unknown) => void;
  preferDirect?: () => boolean;
  retryNotice?: () => string | undefined;
  restoreReturnScreen?: () => void;
  episodePending?: () => boolean;
  episodeFailed?: () => void;
}) {
  const {api, page: setSourcePage, ids: setAllSourceIds, loading: setLoading, discovering: setSourceLoading, rows: sources,
    reconcile: reconcileSources, publish: publishSources, play: playSource, notify, fail} = options;
  const {current: sourceFailure, set: setSourceFailure} = options.failure;
  async function playIntent(
    card: Card,
    forcePicker = false,
    restart = false,
    channel?: string,
    replaceCurrent = false,
    position?: number,
    automaticNext = false,
    prepared?: PreparedEpisode,
    automaticResume?: AutomaticResume,
  ) {
    const {id: intent, epoch, operation} = options.begin(card, restart, channel, replaceCurrent, position);
    let ownedOperation = operation;
    let direct = isDirectPlay(card);
    const initialMemory = channel || forcePicker || direct ? {} : await options.memory(card);
    const remembered = !!(initialMemory.title || initialMemory.across);
    if (intent !== options.owner.intent() || operation.signal.aborted || epoch !== options.owner.epoch()) return;
    const episode = options.episodePending?.() === true;
    let hidden = episode || automaticResume !== undefined || (!forcePicker && (Boolean(channel) || automaticNext || remembered || direct));
    let presentationOpened = false;
    const applyPresentation = () => {
      if (presentationOpened) return;
      presentationOpened = true;
      if (episode) {
        setSourceLoading(true);
        return;
      }
      if (hidden && !options.playerScreen()) options.presentation.capture();
      if (hidden) { options.presentation.hide(); setLoading(true); }
      else options.presentation.show();
      setSourceLoading(true);
    };
    if (forcePicker || hidden || channel) {
      applyPresentation();
    }
    options.retry(() =>
      void playIntent(
        card,
        forcePicker,
        restart,
        channel,
        replaceCurrent,
        options.position(),
      ));
    try {
      let resolved = prepared?.action ?? (channel
        ? undefined
        : await options.api.titleAction(card, restart, operation.signal));
      if (intent !== options.owner.intent() || epoch !== options.owner.epoch() || operation.signal.aborted) return;
      if (resolved) {
        options.resolve(resolved);
        direct = direct || isDirectPlay(card, resolved);
        if (!forcePicker && (resolved.source_selection === "best" || direct)) {
          hidden = true;
        }
      }
      applyPresentation();
      let finalPage = prepared?.page;
      const memory = channel || forcePicker || direct ? {} : await options.memory(resolved?.card ?? card);
      let preferredWaitElapsed = false;
      let firstMatch!: (rows: Source[]) => void;
      let notifyNonTorrent: (() => void) | undefined;
      const matchTimer = !options.api.preferredSourceDiscoverySupported && !forcePicker && (memory.title || memory.across) ? setTimeout(() => {
        preferredWaitElapsed = true;
        if (finalPage && sourcePageReady(finalPage, true, false)) firstMatch(finalPage.streams);
      }, 3000) : undefined;
      const firstReady = new Promise<Source[]>(resolve => { firstMatch = resolve; });
      let latestRows: Source[] = [];
      let discoveryDone = false;
      const topCandidate = (page: SourcePage | undefined, rows: Source[], hasMemory: boolean): Source | undefined => {
        const topId = page ? sourceStartIds(page, hasMemory)[0] : undefined;
        return (topId ? rows.find(row => row.id === topId) : undefined) ?? rows[0];
      };
      const discovery = prepared ? Promise.resolve(prepared.page.streams) : options.api.sources(
        resolved?.card ?? card,
        (value, page, ids, height) => {
          if (options.owner.operation() !== operation || operation.signal.aborted) return;
          finalPage = page;
          latestRows = value;
          const memoryMatch = !!(memory.title || memory.across);
          if (notifyNonTorrent && topCandidate(page, value, memoryMatch)?.delivery?.toLowerCase() !== "torrent") {
            const done = notifyNonTorrent;
            notifyNonTorrent = undefined;
            done();
          }
          if (!forcePicker && (memoryMatch || automaticNext || resolved?.source_selection === "best" || direct) && sourcePageReady(page, memoryMatch, !preferredWaitElapsed)) firstMatch(value);
          if (page.action) {
            resolved = page.action;
            options.resolve(page.action);
          }
          publishSources(operation, value, page, ids, height);
        },
        operation.signal,
        channel,
        () => undefined,
        memory,
      );
      void discovery.then(value => { discoveryDone = true; latestRows = value; }, () => { discoveryDone = true; });
      let ranked = await Promise.race([discovery, firstReady]).finally(() => clearTimeout(matchTimer));
      if (intent !== options.owner.intent() || epoch !== options.owner.epoch() || operation.signal.aborted) return;
      const hasMemory = !!(memory.title || memory.across);
      const automatic = automaticResume !== undefined || (!forcePicker && (direct || (!options.manual() && (Boolean(channel) || automaticNext || hasMemory || resolved?.source_selection === "best"))));
      if (
        automatic &&
        !discoveryDone &&
        !prepared &&
        topCandidate(finalPage, ranked, hasMemory)?.delivery?.toLowerCase() === "torrent"
      ) {
        // Give fast cached HTTP/Debrid addons up to 450ms to arrive before
        // settling for a raw torrent as the top automatic candidate.
        await new Promise<void>(resolve => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            notifyNonTorrent = undefined;
            operation.signal.removeEventListener("abort", finish);
            resolve();
          };
          const timer = setTimeout(finish, 450);
          notifyNonTorrent = finish;
          operation.signal.addEventListener("abort", finish, { once: true });
          void discovery.finally(finish);
        });
        if (intent !== options.owner.intent() || epoch !== options.owner.epoch() || operation.signal.aborted) return;
        if (latestRows.length) ranked = latestRows;
      }
      setLoading(false);
      if (finalPage) { setSourcePage(finalPage); reconcileSources(ranked); }
      if (automatic && finalPage && resolved) {
        const effectivePage: SourcePage =
          channel && !(finalPage.automatic_source_ids?.length) && !finalPage.best_match_id && ranked.length
            ? { ...finalPage, best_match_id: ranked[0].id, automatic_source_ids: ranked.map(row => row.id) }
            : finalPage;
        const currentCard = resolved.card;
        const result = await startAutomaticSources({api, page: effectivePage, rows: ranked, action: () => resolved!, memory, hasMemory,
          titleKey: options.titleKey?.(currentCard), health: options.health,
          latest: () => ({ page: effectivePage, rows: latestRows.length ? latestRows : ranked }),
          waitForMore: discoveryDone || prepared ? undefined : async () => {
            const all = await discovery.catch(() => latestRows);
            return effectivePage ? { page: effectivePage, rows: all.length ? all : latestRows } : undefined;
          },
          onFallbackSuccess: source => options.onFallbackSuccess?.(resolved?.card ?? currentCard, source),
          active: () => intent === options.owner.intent() && epoch === options.owner.epoch() && !options.owner.aborted(),
          intent: () => intent === options.owner.intent() && epoch === options.owner.epoch(), owns: operation => options.owner.operation() === operation,
          fallback: operation => {options.owner.replace(operation);ownedOperation = operation;setSourceLoading(true);if (!episode) setLoading(true);},
          publish: (value, page, ids) => {setSourcePage(page);setAllSourceIds(ids);reconcileSources(value);}, ready: () => {setLoading(false);},
          maxAttempts: channel ? 1 : 3,
          resume: automaticResume,
          play: source => playSource(source, Boolean(options.preferDirect?.()), false), notify,
          retryNotice: options.retryNotice});
        if (result === "cancelled") return;
        if (result === "started") {operation.abort();setSourceLoading(false);return;}
      }

      setSourceLoading(false);
      if (episode) {
        if (intent === options.owner.intent() && !options.owner.aborted()) {
          if (!automatic && ranked.length) options.presentation.show();
          else options.episodeFailed?.();
        }
        return;
      }
      if (intent === options.owner.intent() && !options.owner.aborted() && (hidden || automatic)) {
        if (automatic) options.restoreReturnScreen?.();
        if (!sourceFailure()) setSourceFailure("No matching source could start. Choose a source.");
        setLoading(false);options.presentation.show();
      }
    } catch (e) {
      if (options.owner.operation() !== ownedOperation) return;
      setSourceLoading(false);setLoading(false);
      if (episode) {
        if (!ownedOperation.signal.aborted) {
          if (sources().length) options.presentation.show();
          else options.episodeFailed?.();
        }
        return;
      }
      if (hidden && intent === options.owner.intent() && !ownedOperation.signal.aborted) options.presentation.show();
      if (sources().length && !(e instanceof DOMException))
        notify(
          "Some sources did not respond. You can choose an available source.",
        );
      else fail(e);
    }
  }
  return playIntent;
}
