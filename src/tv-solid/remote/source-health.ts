import type { Source } from "./types";

const STORAGE_KEY = "viptv-source-health:v2";
const TITLE_EXCLUSION_TTL_MS = 24 * 60 * 60 * 1000;
const FAILURE_WINDOW_MS = 30 * 60 * 1000;
const DEGRADE_FAILURES = 3;
const DEGRADE_DISTINCT_TITLES = 2;
const COOLDOWN_STEPS_MS = [15 * 60 * 1000, 60 * 60 * 1000, 6 * 60 * 60 * 1000];
const MAX_TITLES = 64;
const MAX_PROVIDERS = 32;

interface TitleExclusion {
  suppliers: Record<string, number>;
  streams: Record<string, number>;
}
interface ProviderHealthEntry {
  failures: { title: string; at: number }[];
  degradedUntil: number;
  backoffStep: number;
}
interface PersistedHealth {
  version: 2;
  titles: Record<string, TitleExclusion>;
  providers: Record<string, ProviderHealthEntry>;
}

export interface SourceHealthStorage {
  load(): string | null;
  save(value: string): void;
}

const defaultStorage = (): SourceHealthStorage => ({
  load() {
    try {
      return typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    } catch {
      return null;
    }
  },
  save(value: string) {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, value);
    } catch { /* storage quota or private mode never blocks playback */ }
  },
});

const UNCACHED_DOWNLOAD_PATTERN = /\[(?:RD|TB)\s+download\]|\[RD⬇\uFE0F?\]|⏳|\[uncached\]|not cached/i;

export function isUncachedDebridSource(
  source: Pick<Source, "title" | "name" | "detail" | "view">,
): boolean {
  if (source.view?.debrid_cached === false) return true;
  const text = `${source.title ?? ""} ${source.name ?? ""} ${source.detail ?? ""}`;
  return UNCACHED_DOWNLOAD_PATTERN.test(text);
}

export function isAutoSelectableCandidate(source: Source): boolean {
  if (isUncachedDebridSource(source)) return false;
  if (source.release_type?.toLowerCase() === "cam") return false;
  return true;
}

export function supplierKey(source: Pick<Source, "source_addon_id" | "presentation">): string {
  const provider = source.source_addon_id ?? "";
  const supplier = source.presentation?.source_id ?? source.presentation?.provider_name ?? "";
  return `${provider}\u001f${supplier.toLowerCase()}`;
}

const NON_SOURCE_FAILURE_CODES = new Set([
  "gateway_not_ready",
  "gateway_dns_unavailable",
  "gateway_processing_failed",
  "gateway_capacity",
  "playback_capacity",
  "gateway_encoder_capacity",
  "gateway_cleanup_pending",
  "gateway_worker_unavailable",
  "provider_connection_limit",
  "playback_expired",
  "authorization_expired",
  "client_update_required",
  "rate_limited",
  "service_unavailable",
  "internal_error",
  "invalid_source",
  "invalid_discovery",
]);

/** A gateway or session outage says nothing about the stream's health. */
export function isSourceHealthFailure(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (error instanceof TypeError) return false;
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") {
      const normalized = code.toLowerCase().replace(/-/g, "_");
      if (NON_SOURCE_FAILURE_CODES.has(normalized) || normalized.startsWith("gateway_")) return false;
    }
  }
  return true;
}

export type SourceIdentity = Pick<Source, "id" | "title" | "name" | "filename" | "source_addon_id" | "presentation">;

export function streamFingerprint(source: SourceIdentity): string {
  return `${supplierKey(source)}\u001f${source.filename ?? source.title ?? source.name ?? source.id}`;
}

/** Tracks per-media failed source exclusions (24h TTL) and a soft global
 * provider circuit breaker (demotes a provider after repeated failures across
 * distinct titles, with exponential cooldown and automatic probe recovery). */
export class SourceHealth {
  private state: PersistedHealth;
  constructor(private readonly storage: SourceHealthStorage = defaultStorage()) {
    this.state = this.read();
  }

  private read(): PersistedHealth {
    try {
      const raw = this.storage.load();
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedHealth>;
        if (parsed.version === 2 && parsed.titles && parsed.providers) {
          return {
            version: 2,
            titles: typeof parsed.titles === "object" ? parsed.titles : {},
            providers: typeof parsed.providers === "object" ? parsed.providers : {},
          };
        }
      }
    } catch { /* ignore corrupt cache */ }
    return { version: 2, titles: {}, providers: {} };
  }

  private write(now: number): void {
    this.prune(now);
    this.storage.save(JSON.stringify(this.state));
  }

  private prune(now: number): void {
    for (const [title, entry] of Object.entries(this.state.titles)) {
      for (const [k, exp] of Object.entries(entry.suppliers)) if (exp <= now) delete entry.suppliers[k];
      for (const [k, exp] of Object.entries(entry.streams)) if (exp <= now) delete entry.streams[k];
      if (!Object.keys(entry.suppliers).length && !Object.keys(entry.streams).length) delete this.state.titles[title];
    }
    const titleKeys = Object.keys(this.state.titles);
    if (titleKeys.length > MAX_TITLES) {
      for (const old of titleKeys.slice(0, titleKeys.length - MAX_TITLES)) delete this.state.titles[old];
    }
    for (const [key, entry] of Object.entries(this.state.providers)) {
      entry.failures = entry.failures.filter(item => now - item.at <= FAILURE_WINDOW_MS).slice(-12);
      if (!entry.failures.length && entry.degradedUntil <= now) delete this.state.providers[key];
    }
    const providerKeys = Object.keys(this.state.providers);
    if (providerKeys.length > MAX_PROVIDERS) {
      for (const old of providerKeys.slice(0, providerKeys.length - MAX_PROVIDERS)) delete this.state.providers[old];
    }
  }

  recordFailure(titleKey: string, source: SourceIdentity, now = Date.now()): void {
    const supplier = supplierKey(source);
    const stream = streamFingerprint(source);
    if (titleKey) {
      const titleEntry = this.state.titles[titleKey] ?? (this.state.titles[titleKey] = { suppliers: {}, streams: {} });
      // Exclude only the stream that actually failed for this title. Excluding
      // its whole supplier hid every Torrentio row for 24h after one transient
      // failure, leaving a single-add-on profile with only IPTV fallbacks.
      titleEntry.streams[stream] = now + TITLE_EXCLUSION_TTL_MS;
    }
    const provider = this.state.providers[supplier] ?? (this.state.providers[supplier] = { failures: [], degradedUntil: 0, backoffStep: 0 });
    provider.failures = provider.failures.filter(item => now - item.at <= FAILURE_WINDOW_MS);
    provider.failures.push({ title: titleKey || source.id, at: now });
    const distinctTitles = new Set(provider.failures.map(item => item.title)).size;
    if (provider.failures.length >= DEGRADE_FAILURES && distinctTitles >= DEGRADE_DISTINCT_TITLES) {
      const step = Math.min(provider.backoffStep, COOLDOWN_STEPS_MS.length - 1);
      provider.degradedUntil = now + COOLDOWN_STEPS_MS[step];
      provider.backoffStep = Math.min(provider.backoffStep + 1, COOLDOWN_STEPS_MS.length - 1);
      provider.failures = [];
    }
    this.write(now);
  }

  recordSuccess(titleKey: string, source: SourceIdentity, now = Date.now()): void {
    const supplier = supplierKey(source);
    const stream = streamFingerprint(source);
    if (titleKey && this.state.titles[titleKey]) {
      delete this.state.titles[titleKey].suppliers[supplier];
      delete this.state.titles[titleKey].streams[stream];
    }
    delete this.state.providers[supplier];
    this.write(now);
  }

  isExcludedForTitle(titleKey: string, source: SourceIdentity, now = Date.now()): boolean {
    if (!titleKey) return false;
    const entry = this.state.titles[titleKey];
    if (!entry) return false;
    const supplier = supplierKey(source);
    const stream = streamFingerprint(source);
    return (entry.streams[stream] ?? 0) > now || (entry.suppliers[supplier] ?? 0) > now;
  }

  isDegraded(source: Pick<Source, "source_addon_id" | "presentation">, now = Date.now()): boolean {
    const entry = this.state.providers[supplierKey(source)];
    return !!entry && entry.degradedUntil > now;
  }

  /** Choose the next automatic candidate ID, preferring healthy distinct
   * providers and skipping previously failed per-media exclusions first. */
  pickNextCandidate(
    titleKey: string,
    rows: readonly Source[],
    ids: readonly string[],
    triedIds: ReadonlySet<string>,
    triedSuppliers: ReadonlySet<string>,
    now = Date.now(),
  ): string | undefined {
    const byId = new Map(rows.map(row => [row.id, row]));
    const distinctHealthy: string[] = [];
    const sameHealthy: string[] = [];
    const degraded: string[] = [];
    for (const id of ids) {
      if (triedIds.has(id)) continue;
      const source = byId.get(id);
      if (!source) continue;
      if (!isAutoSelectableCandidate(source)) continue;
      if (this.isExcludedForTitle(titleKey, source, now)) continue;
      const supplier = supplierKey(source);
      if (this.isDegraded(source, now)) {
        if (!triedSuppliers.has(supplier)) degraded.push(id);
      } else if (!triedSuppliers.has(supplier)) {
        distinctHealthy.push(id);
      } else {
        sameHealthy.push(id);
      }
    }
    return distinctHealthy[0] ?? sameHealthy[0] ?? degraded[0];
  }
}
