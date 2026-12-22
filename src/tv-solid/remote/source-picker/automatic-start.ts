import type { RemoteTvApi } from "../api";
import type { SourceReuseContext } from "../device-playback";
import { sourcePageReady, sourceStartIds } from "../episode-preparation";
import { isAutoSelectableCandidate, supplierKey, type SourceHealth } from "../source-health";
import type { Source, SourcePage, TitleAction } from "../types";

function combinedStartIds(page: SourcePage, hasMemory: boolean): string[] {
  const primary = sourceStartIds(page, hasMemory);
  const auto = page.automatic_source_ids ?? (page.best_match_id ? [page.best_match_id] : []);
  if (!hasMemory || !auto.length) return primary;
  const seen = new Set(primary);
  return [...primary, ...auto.filter(id => !seen.has(id))];
}

/** Executes only the server-projected candidates, including its preferred-phase expansion,
 * provider-diverse fallback retries, and per-media/provider health exclusions. */
export async function startAutomaticSources(options: {
  api: Pick<RemoteTvApi, "preferredSourceDiscoverySupported" | "sources">;
  page: SourcePage; rows: Source[]; action: () => TitleAction; memory: SourceReuseContext; hasMemory: boolean;
  titleKey?: string; health?: SourceHealth;
  latest?: () => { page?: SourcePage; rows: Source[] };
  waitForMore?: () => Promise<{ page?: SourcePage; rows: Source[] } | undefined>;
  onFallbackSuccess?: (source: Source) => void;
  active: () => boolean; intent: () => boolean; owns: (operation: AbortController) => boolean;
  fallback: (operation: AbortController) => void;
  publish: (rows: Source[], page: SourcePage, ids: string[]) => void;
  ready: () => void; play: (source: Source) => Promise<boolean>; notify: (message: string) => void;
  retryNotice?: () => string | undefined;
  maxAttempts?: number;
  resume?: { tried: Source[]; attempts: number };
}): Promise<"started" | "cancelled" | "exhausted"> {
  let page = options.page, rows = options.rows, expanded = false, waitedFull = false;
  const resume = options.resume;
  let attempts = resume?.attempts ?? 0;
  let hadFailure = !!resume?.tried.length;
  let ids = sourceStartIds(page, options.hasMemory);
  const tried = new Set<string>((resume?.tried ?? []).map(source => source.id));
  const triedSuppliers = new Set<string>((resume?.tried ?? []).map(supplierKey));
  const titleKey = options.titleKey ?? "";
  const limit = Math.max(1, Math.floor(options.maxAttempts ?? 3));
  while (attempts < limit) {
    if (!options.active()) return "cancelled";
    const fresh = options.latest?.();
    if (fresh?.page && fresh.rows.length >= rows.length) {
      page = fresh.page;
      rows = fresh.rows;
      ids = expanded || hadFailure ? combinedStartIds(page, options.hasMemory) : sourceStartIds(page, options.hasMemory);
    }
    const id = options.health
      ? options.health.pickNextCandidate(titleKey, rows, ids, tried, triedSuppliers)
      : ids.find((candidate) => {
          if (tried.has(candidate)) return false;
          const row = rows.find((item) => item.id === candidate);
          return !!row && isAutoSelectableCandidate(row);
        });
    if (!id) {
      const preferredPhase = options.api.preferredSourceDiscoverySupported && page.discovery_phase === "preferred" && !expanded;
      if (!preferredPhase && !waitedFull && options.waitForMore) {
        waitedFull = true;
        const more = await options.waitForMore();
        if (!options.active()) return "cancelled";
        if (more?.page) {
          page = more.page;
          rows = more.rows;
          ids = combinedStartIds(page, options.hasMemory);
          continue;
        }
      }
      if (!options.api.preferredSourceDiscoverySupported || page.discovery_phase !== "preferred" || expanded) break;
      expanded = true;
      const fallback = new AbortController();options.fallback(fallback);
      let fallbackPage: SourcePage | undefined;
      let ready!: (rows: Source[]) => void;
      const first = new Promise<Source[]>(resolve => { ready = resolve; });
      const discovery = options.api.sources(options.action().card, (value, result, allIds) => {
        if (!options.owns(fallback) || fallback.signal.aborted) return;
        fallbackPage = result;options.publish(value, result, allIds);
        if (sourcePageReady(result, options.hasMemory)) ready(value);
      }, fallback.signal, undefined, () => undefined, options.memory, true);
      rows = await Promise.race([discovery, first]);
      if (fallback.signal.aborted || !options.intent()) return "cancelled";
      options.ready();
      if (!fallbackPage) break;
      page = fallbackPage;
      ids = combinedStartIds(page, options.hasMemory);
      continue;
    }
    tried.add(id);
    const source = rows.find(row => row.id === id);
    if (!source) continue;
    triedSuppliers.add(supplierKey(source));
    if (attempts) {
      options.notify(options.retryNotice?.() ?? "Trying the next matching source…");
      await new Promise(resolve => setTimeout(resolve, 350));
      if (!options.active()) return "cancelled";
    }
    attempts++;
    if (await options.play(source)) {
      if (hadFailure) options.onFallbackSuccess?.(source);
      return "started";
    }
    hadFailure = true;
  }
  return "exhausted";
}
