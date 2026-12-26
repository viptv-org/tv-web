import { inScope } from "./operation-scope";
import { LIVE_FAVORITES_GROUP } from "./live/favorites";
import { runtimeObserver } from "../platform/runtime-observation";
import {
  canAttemptAutoDirectPlay,
  probePlaybackCapabilities,
  SAFE_BASELINE_CAPABILITIES,
  toRankingDeviceCapability,
  type CapabilityPlatform,
  type HdrPassthroughMode,
  type PlaybackClientCapabilities,
} from "../platform/playback-capabilities";
let requestSequence = 0;
import type {
  Bootstrap,
  CalendarEntry,
  CalendarSnapshot,
  Card,
  Controls,
  Detail,
  Home,
  Lease,
  LibraryPage,
  LibraryQuery,
  LivePage,
  LivePageRequest,
  Management,
  Page,
  Pairing,
  PlaybackSegment,
  Preferences,
  Source,
  SourcePage,
  SearchPage,
  SourceReplacement,
  TitleAction,
  Tokens,
} from "./types";
import { validateChannelPage } from "./channelWindow";
import { refusalMessage } from "./refusals";
import { isClientUpdateRequired } from "./updates";
import { configureImageDelivery } from "./image-source";
import { isIptvProvider } from "./direct-play";
import {
  cardCanonicalKey,
  clearBootCache,
  hydrateV4Bootstrap,
  hydrateV4Card,
  hydrateV4Controls,
  hydrateV4Detail,
  hydrateV4Row,
  readBootCache,
  writeBootCache,
  type RawV4Card,
  type RawV4Row,
  type V4BootResponse,
  type V4DiscoverySummary,
  type V4Origin,
} from "./v4-hydrate";
export class RemoteError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RemoteError";
  }
}
/**
 * What `/api/auth/me` says about this session: its role and whether it may
 * change household settings. Either field stays `undefined` when the server did
 * not say, so callers cannot invent an answer.
 */
export interface AccountIdentity {
  role?: string;
  manageAccount?: boolean;
  profileSetupRequired?: boolean;
  canCreateProfile?: boolean;
}
export interface NewAccount {
  username: string;
  display_name: string;
  password: string;
}
export interface SessionStore {
  load(): Promise<Tokens | null>;
  save(tokens: Tokens): Promise<void>;
  clear(): Promise<void>;
  withLock?<T>(work: () => Promise<T>): Promise<T>;
}
export function playbackFailureStatus(code: string): number {
  switch (code.toLowerCase()) {
    case "unsupported-format":
    case "unsupported_format":
    case "delivery_unsupported":
    case "invalid_request":
      return 422;
    case "authorization-failed":
    case "authorization_failed":
    case "unauthorized":
    case "forbidden":
      return 403;
    case "not_found":
    case "source_unavailable":
    case "source_expired":
    case "expired-source":
      return 404;
    case "timeout":
    case "gateway_timeout":
      return 504;
    default:
      return 502;
  }
}
export const segment = encodeURIComponent;
export function query(values: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== null)
      params.set(
        key,
        typeof value === "object" ? JSON.stringify(value) : String(value),
      );
  return params.toString();
}
export function abort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
}
async function snapshotText(
  response: Response,
  signal: AbortSignal,
): Promise<string> {
  const limit = 4 * 1024 * 1024;
  const tooLarge = () =>
    new RemoteError(
      502,
      "invalid_response",
      "The server response is too large.",
    );
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    void response.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!response.body) {
    // Roku's fetch Response exposes text() but not a WHATWG ReadableStream.
    const text = await response.text();
    if (text.length > limit) throw tooLarge();
    return text;
  }
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let received = 0;
  const chunks: string[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      abort(signal);
      if (done) break;
      received += value.byteLength;
      if (received > limit) throw tooLarge();
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    abort(signal);
    const done = () => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    };
    const timer = setTimeout(done, ms);
    const cancel = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      reject(new DOMException("Cancelled", "AbortError"));
    };
    signal?.addEventListener("abort", cancel, { once: true });
  });
}
/** Chrome 87 TV receivers have secure random bytes but not randomUUID.
 * SceneGraph's JavaScript engine has no `crypto` object at all; request IDs
 * only need uniqueness, so fall back to Math.random there. */
export function requestUuid(): string {
  const api = typeof crypto !== "undefined" ? crypto : undefined;
  let bytes: Uint8Array;
  if (api && typeof api.getRandomValues === "function") {
    bytes = api.getRandomValues(new Uint8Array(16));
  } else {
    bytes = new Uint8Array(16);
    for (let i = 0; i < bytes.length; i++)
      bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const value = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}
export function lookupSelector(card: Card): Card {
  return {
    identity: card.identity,
    parent_identity: card.parent_identity,
    provider_id: card.provider_id,
    title: card.title,
    badges: [],
    metadata_origin: card.metadata_origin,
    ...(card.direct_play ? { direct_play: true } : {}),
  };
}
export function originFields(card: Card): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (card.provider_id === "simkl" || card.provider_id === "stremio")
    fields.metadata_provider_id = card.provider_id;
  else if (/^addon:[1-9][0-9]*$/.test(card.provider_id)) {
    fields.metadata_provider_id = "stremio";
    fields.metadata_addon_id = Number(card.provider_id.slice(6));
  } else if (isIptvProvider(card.provider_id)) {
    fields.metadata_provider_id = "iptv";
  }
  if (card.metadata_origin) {
    fields.metadata_origin = card.metadata_origin;
    fields.card = lookupSelector(card);
  }
  return fields;
}
export interface AdmitOptions {
  capabilities?: PlaybackClientCapabilities;
  safeBaseline?: boolean;
  forceGateway?: boolean;
  conversion?: "video" | "audio" | "audio_video";
}
/** Only HTTP, session rotation and operation lifetimes; no client engine. */
export class RemoteTvApi {
  private sourceReuseSupported = false;
  private extendedRankingDeviceSupported = true;
  preferredSourceDiscoverySupported = false;
  private hdrModeProvider: () => HdrPassthroughMode | Promise<HdrPassthroughMode> = () => "auto";
  private tokens: Tokens | null = null;
  private pendingTokens?: Tokens;
  private refreshFlight?: Promise<void>;
  private identityFlight?: Promise<AccountIdentity>;
  private epoch = 0;
  // Profile data and durable device grants have different lifetimes. A profile
  // switch retires its data requests but must retain a consumed token rotation.
  private authEpoch = 0;
  private clockOffset = 0;
  get serverNow() {
    return Date.now() + this.clockOffset;
  }
  private readonly fetcher: typeof fetch;
  readonly origin: string;
  profile = "";
  v4Supported = false;
  lastDiscoverySummary?: V4DiscoverySummary;
  nextHomeRowOffset: number | null = null;
  private v4BootIdentity?: AccountIdentity;
  private v4BootIdentityEpoch = -1;
  private v4ShowRatings = true;
  private v4SavedIds = new Set<string>();
  private v4ControlsCache = new Map<string, { etag: string; value: Controls }>();
  onClientUpdateRequired?: () => void;
  constructor(
    origin: string,
    private readonly store: SessionStore,
    fetcher?: typeof fetch,
    readonly platform: CapabilityPlatform = "web",
  ) {
    const url = new URL(origin);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error("The TV server must use an HTTPS origin.");
    this.origin = url.origin;
    this.fetcher = fetcher ?? globalThis.fetch.bind(globalThis);
  }
  async restore() {
    if (this.pendingTokens) return true;
    this.tokens = await this.store.load();
    if (
      this.tokens &&
      (typeof this.tokens.accessToken !== "string" ||
        !this.tokens.accessToken ||
        typeof this.tokens.refreshToken !== "string" ||
        !this.tokens.refreshToken)
    ) {
      this.tokens = null;
      await this.store.clear();
    }
    return !!this.tokens;
  }
  private async exchange<T>(
    path: string,
    method: string,
    body: unknown,
    signal: AbortSignal | undefined,
    access?: string,
  ): Promise<T> {
    if (typeof path !== "string" || !path.startsWith("/api/") || path.includes("://"))
      throw new Error("Invalid API path");
    abort(signal);
    const observe = runtimeObserver(), observation = observe ? ++requestSequence : 0;
    observe?.({phase:"http-start",at:performance.now(),request:observation,path:path.split("?")[0],method});
    const request = new AbortController();
    const cancel = () => request.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    const timeout = setTimeout(() => request.abort(), 20000);
    let response: Response;
    let text: string;
    try {
      response = await this.fetcher(this.origin + path, {
        method,
        signal: request.signal,
        redirect: "error",
        credentials: "omit",
        headers: {
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(access ? { Authorization: `Bearer ${access}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const serverDate = Date.parse(response.headers.get("date") ?? "");
      if (Number.isFinite(serverDate))
        this.clockOffset = serverDate - Date.now();
        text = await snapshotText(response, request.signal);
        observe?.({phase:"http-read",at:performance.now(),request:observation,characters:text.length,status:response.status});
    } catch (error) {
      if (!signal?.aborted && request.signal.aborted)
        throw new RemoteError(
          504,
          "timeout",
          "The server took too long. Try again.",
        );
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
    }

    let value: Record<string, unknown> = {};
    try {
      value = text ? JSON.parse(text) : {};
    } catch {
      throw new RemoteError(
        502,
        "invalid_response",
        "The server returned an invalid response.",
      );
    }
    observe?.({phase:"http-json",at:performance.now(),request:observation});
    if (!response.ok) {
      const code = String(value.error_code ?? value.code ?? value.error ?? "request_failed");
      if (isClientUpdateRequired(response.status, code)) this.onClientUpdateRequired?.();
      throw new RemoteError(
        response.status,
        code,
        refusalMessage(response.status, code),
      );
    }
    const images = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(images);
        return;
      }
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          if (
            ["poster", "landscape", "logo"].includes(key) &&
            typeof child === "string" &&
            child.startsWith("/api/images/")
          )
            (value as Record<string, unknown>)[key] = this.origin + child;
          else images(child);
        }
      }
    };
    images(value);
    observe?.({phase:"http-ready",at:performance.now(),request:observation});
    return value as T;
  }
  async call<T>(
    path: string,
    method = "GET",
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const epoch = this.epoch;
    const token = this.tokens?.accessToken;
    const current = () => {
      abort(signal);
      if (epoch !== this.epoch)
        throw new DOMException("Session changed", "AbortError");
    };
    if (this.pendingTokens) {
      await this.persistTokens();
      current();
    }
    try {
      const result = await this.exchange<T>(path, method, body, signal, token);
      current();
      return result;
    } catch (error) {
      // A retired view must not receive either data or an error. In particular,
      // an old 401/403 must not replace the current profile with a sign-in/PIN UI.
      current();
      if (
        !(error instanceof RemoteError) ||
        error.status !== 401 ||
        !this.tokens ||
        epoch !== this.epoch
      )
        throw error;
      try {
        await inScope(this.refresh(token), signal);
        current();
        const result = await this.exchange<T>(
          path,
          method,
          body,
          signal,
          this.tokens?.accessToken,
        );
        current();
        return result;
      } catch (retryError) {
        current();
        throw retryError;
      }
    }
  }
  private async refresh(previous?: string) {
    if (this.tokens?.accessToken !== previous) return;
    if (!this.refreshFlight) {
      const epoch = this.authEpoch;
      const rotate = async () => {
        const saved = this.pendingTokens ?? await this.store.load();
        if (epoch !== this.authEpoch) return;
        if (saved && saved.refreshToken !== this.tokens?.refreshToken) {
          this.tokens = saved;
          return;
        }
        try {
          const value = await this.exchange<Record<string, unknown>>(
            "/api/auth/device/refresh",
            "POST",
            { refresh_token: this.tokens?.refreshToken },
            undefined,
          );
          if (epoch === this.authEpoch) await this.adopt(value);
        } catch (error) {
          if (
            error instanceof RemoteError &&
            error.status === 401 &&
            epoch === this.authEpoch
          ) {
            this.tokens = null;
            this.pendingTokens = undefined;
            await this.store.clear();
          }
          throw error;
        }
      };
      // Opaque packaged origins can reject Web Locks with SecurityError.
      this.refreshFlight = (async () => {
        if (!this.store.withLock) return rotate();
        try {
          return await this.store.withLock(rotate);
        } catch (error) {
          if (error instanceof DOMException && error.name === "SecurityError") return rotate();
          throw error;
        }
      })().finally(() => {
        this.refreshFlight = undefined;
      });
    }
    await this.refreshFlight;
  }
  private async adopt(value: Record<string, unknown>) {
    if (
      typeof value.access_token !== "string" ||
      typeof value.refresh_token !== "string"
    )
      throw new RemoteError(
        502,
        "invalid_tokens",
        "Sign-in returned an incomplete response.",
      );
    const tokens: Tokens = {
      accessToken: value.access_token,
      refreshToken: value.refresh_token,
      expiresAt: Date.now() + Number(value.expires_in ?? 0) * 1000,
      accountId: String(value.account_id ?? ""),
      sessionId: String(value.session_id ?? ""),
    };
    this.tokens = tokens;
    this.pendingTokens = tokens;
    this.identityFlight = undefined;
    await this.persistTokens();
  }
  private async persistTokens() {
    const tokens = this.pendingTokens;
    if (!tokens) return;
    try {
      await this.store.save(tokens);
      if (this.pendingTokens === tokens) this.pendingTokens = undefined;
    } catch {
      // A consumed refresh token must never replace its unsaved successor.
    }
  }
  pair(signal?: AbortSignal) {
    return this.exchange<Pairing>(
      "/api/auth/device/code",
      "POST",
      { device_name: "VIPTV television" },
      signal,
    );
  }
  async claim(code: string, signal?: AbortSignal) {
    const value = await this.exchange<Record<string, unknown>>(
      "/api/auth/device/token",
      "POST",
      { device_code: code },
      signal,
    );
    abort(signal);
    this.epoch++;
    this.authEpoch++;
    await this.adopt(value);
  }
  async registrationEnabled(signal?: AbortSignal): Promise<boolean> {
    const value = await this.exchange<{ registration_enabled?: unknown }>("/api/auth/status", "GET", undefined, signal);
    return value.registration_enabled !== false;
  }
  async register(account: NewAccount, signal?: AbortSignal): Promise<string> {
    const value = await this.exchange<Record<string, unknown>>(
      "/api/auth/device/register",
      "POST",
      { ...account, device_name: "VIPTV television", client_device_id: requestUuid() },
      signal,
    );
    abort(signal);
    this.epoch++;
    this.authEpoch++;
    await this.adopt(value);
    return typeof value.recovery_code === "string" ? value.recovery_code : "";
  }
  async bootstrap(signal?: AbortSignal) {
    // Prefer single-RTT API v4 boot (inline token refresh + account capabilities +
    // discovery summary + compact above-the-fold home shell + localStorage delta).
    const cached = readBootCache(this.origin);
    try {
      const bootBody: Record<string, unknown> = {
        client: "tv",
        initial_rows: 4,
        cards_per_row: 12,
      };
      if (this.tokens?.refreshToken) {
        bootBody.refresh_token = this.tokens.refreshToken;
      }
      if (cached?.revisions) {
        bootBody.known_revisions = cached.revisions;
      }
      const raw = await this.exchange<V4BootResponse>(
        "/api/v4/boot",
        "POST",
        bootBody,
        signal,
        this.tokens?.accessToken,
      );
      if (raw && raw.contract_version === 4 && raw.identity) {
        this.v4Supported = true;
        if (raw.tokens && (raw.tokens.access_token || raw.tokens.refresh_token)) {
          await this.adopt(raw.tokens as Record<string, unknown>);
        }
        const mergedCache: V4BootResponse = {
          ...(cached ?? raw),
          ...raw,
          profile_management: raw.profile_management ?? cached?.profile_management,
          preferences: raw.preferences ?? cached?.preferences,
          home_shell: raw.home_shell ?? cached?.home_shell,
          discovery_summary: raw.discovery_summary ?? cached?.discovery_summary,
          saved_ids: raw.saved_ids ?? cached?.saved_ids,
          origins: raw.home_shell ? raw.origins : (cached?.origins ?? raw.origins),
        };
        const hydrated = hydrateV4Bootstrap(raw, cached);
        writeBootCache(this.origin, mergedCache);
        const value = hydrated.bootstrap;
        const profile = String(value.identity.profile_id ?? "");
        if (this.profile && profile !== this.profile) this.epoch++;
        this.profile = profile;
        this.preferredSourceDiscoverySupported = value.preferred_source_discovery_supported === true;
        configureImageDelivery(value.clearlogo_image_supported === true);
        this.sourceReuseSupported = this.preferredSourceDiscoverySupported;
        this.lastDiscoverySummary = hydrated.discoverySummary;
        this.nextHomeRowOffset = hydrated.nextRowOffset;
        this.v4SavedIds = hydrated.savedIds;
        this.v4ShowRatings = value.preferences?.display?.show_ratings !== false;
        const caps = raw.identity.account_capabilities ?? raw.identity.capabilities ?? {};
        const known = (field: unknown) => (typeof field === "boolean" ? field : undefined);
        this.v4BootIdentity = {
          role: typeof raw.identity.role === "string" ? raw.identity.role : undefined,
          manageAccount: known((caps as Record<string, unknown>).manage_account),
          profileSetupRequired: known(raw.identity.profile_setup_required),
          canCreateProfile: known(raw.identity.can_create_profile),
        };
        this.v4BootIdentityEpoch = this.authEpoch;
        this.identityFlight = Promise.resolve(this.v4BootIdentity);
        return value;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
      // Fall back to v3 `/api/bootstrap` (which also handles legacy refresh & revocation cleanup).
    }
    this.v4Supported = false;
    this.lastDiscoverySummary = undefined;
    this.nextHomeRowOffset = null;
    const value = await this.call<Bootstrap>(
      "/api/bootstrap",
      "GET",
      undefined,
      signal,
    );
    if (value.contract_version !== 3 || !value.profile_management?.profiles)
      throw new RemoteError(
        502,
        "unsupported_contract",
        "This server needs an update.",
      );
    const profile = String(value.identity.profile_id ?? "");
    if (this.profile && profile !== this.profile) this.epoch++;
    this.profile = profile;
    this.preferredSourceDiscoverySupported = value.preferred_source_discovery_supported === true;
    configureImageDelivery(value.clearlogo_image_supported === true);
    this.sourceReuseSupported = this.preferredSourceDiscoverySupported;
    return value;
  }
  async homeRowsV4(offset: number, signal?: AbortSignal) {
    const raw = await this.call<{
      rows: RawV4Row[];
      origins?: V4Origin[];
      next_offset?: number | null;
      complete?: boolean;
    }>(
      `/api/v4/profiles/${segment(this.profile)}/home/rows?${query({
        offset,
        limit: 8,
        cards_per_row: 12,
        client: "tv",
      })}`,
      "GET",
      undefined,
      signal,
    );
    const origins = raw.origins ?? [];
    return {
      rows: (raw.rows ?? []).map((r) =>
        hydrateV4Row(r, origins, this.v4SavedIds, this.v4ShowRatings),
      ),
      nextOffset: typeof raw.next_offset === "number" ? raw.next_offset : null,
      complete: raw.complete !== false,
    };
  }
  async syncV4(revisions: Record<string, number | string>, signal?: AbortSignal) {
    const params = query({ ...revisions, client: "tv" });
    return this.call<Record<string, unknown>>(
      `/api/v4/profiles/${segment(this.profile)}/sync?${params}`,
      "GET",
      undefined,
      signal,
    );
  }
  listedAsSaved(card: Card): boolean | undefined {
    return this.v4Supported ? this.v4SavedIds.has(cardCanonicalKey(card)) : undefined;
  }
  async browseV4(
    type: string,
    opts: { catalog?: string; addon_id?: number | null; skip?: number; values?: unknown } = {},
    signal?: AbortSignal,
  ): Promise<{ controls?: Controls; page: Page; selectedCatalog?: string | null; selectedAddonId?: number | null }> {
    const cached = this.v4ControlsCache.get(type);
    const raw = await this.call<{
      controls?: Record<string, unknown>;
      controls_etag?: string;
      cards: RawV4Card[];
      origins?: V4Origin[];
      next_cursor?: string | null;
      complete: boolean;
      selected_catalog?: string | null;
      selected_addon_id?: number | null;
    }>(
      `/api/v4/profiles/${segment(this.profile)}/browse?${query({
        type,
        catalog: opts.catalog,
        addon_id: opts.addon_id,
        skip: opts.skip ?? 0,
        values: opts.values,
        controls_etag: cached?.etag,
        client: "tv",
      })}`,
      "GET",
      undefined,
      signal,
    );
    let controls = cached?.value;
    if (raw.controls) {
      controls = hydrateV4Controls(raw.controls);
      if (raw.controls_etag) {
        this.v4ControlsCache.set(type, { etag: raw.controls_etag, value: controls });
      }
    }
    const origins = raw.origins ?? [];
    const cards = (raw.cards ?? []).map((c) =>
      hydrateV4Card(c, origins, this.v4SavedIds, this.v4ShowRatings),
    );
    return {
      controls,
      page: {
        cards,
        next_cursor: raw.next_cursor ?? null,
        complete: raw.complete !== false,
      },
      selectedCatalog: raw.selected_catalog ?? null,
      selectedAddonId: raw.selected_addon_id ?? null,
    };
  }
  async detailV4(card: Card, offset = "0", signal?: AbortSignal) {
    const identity = card.parent_identity ?? card.identity;
    const expected = { ...card, identity, parent_identity: null };
    const fields = originFields(expected);
    const raw = await this.call<Record<string, unknown>>(
      `/api/v4/profiles/${segment(this.profile)}/detail/${segment(identity.kind)}/${segment(identity.id)}?${query({
        offset,
        limit: 48,
        provider_id: fields.metadata_provider_id,
        addon_id: fields.metadata_addon_id,
        metadata_origin: fields.metadata_origin,
        card: fields.card,
      })}`,
      "GET",
      undefined,
      signal,
    );
    return hydrateV4Detail(raw, this.v4ShowRatings);
  }
  async detailRecommendationsV4(card: Card, signal?: AbortSignal): Promise<Card[]> {
    const identity = card.parent_identity ?? card.identity;
    const expected = { ...card, identity, parent_identity: null };
    const fields = originFields(expected);
    const raw = await this.call<{ cards?: RawV4Card[]; origins?: V4Origin[] }>(
      `/api/v4/profiles/${segment(this.profile)}/detail/${segment(identity.kind)}/${segment(identity.id)}/recommendations?${query({
        provider_id: fields.metadata_provider_id,
        addon_id: fields.metadata_addon_id,
        metadata_origin: fields.metadata_origin,
        card: fields.card,
      })}`,
      "GET",
      undefined,
      signal,
    );
    const origins = raw.origins ?? [];
    return (raw.cards ?? []).map((c) =>
      hydrateV4Card(c, origins, this.v4SavedIds, this.v4ShowRatings),
    );
  }
  async savePlaybackStateV4(
    session: string,
    payload: { progress?: unknown; event?: unknown; renew_lease?: boolean },
    signal?: AbortSignal,
  ) {
    return this.call<Record<string, unknown>>(
      `/api/v4/profiles/${segment(this.profile)}/playback/${segment(session || "direct")}/state`,
      "PUT",
      payload,
      signal,
    );
  }
  async batchGuides(channelIds: string[], from: number, to: number, signal?: AbortSignal) {
    return this.call<{ guides?: { channel_id?: string; programs?: unknown[]; view?: unknown }[] }>(
      this.scoped("/live/guides"),
      "POST",
      { channel_ids: channelIds, from, to },
      signal,
    );
  }
  async selectProfile(id: string, signal?: AbortSignal) {
    await this.call("/api/auth/profile", "POST", { profile_id: id }, signal);
    this.epoch++;
    this.profile = "";
    return this.bootstrap(signal);
  }
  async clearSession() {
    this.epoch++;
    this.authEpoch++;
    this.profile = "";
    this.tokens = null;
    this.pendingTokens = undefined;
    this.identityFlight = undefined;
    this.v4BootIdentity = undefined;
    this.v4BootIdentityEpoch = -1;
    this.lastDiscoverySummary = undefined;
    this.nextHomeRowOffset = null;
    this.v4ControlsCache.clear();
    this.v4SavedIds.clear();
    clearBootCache(this.origin);
    await this.store.clear();
  }
  async signOut() {
    await this.call("/api/auth/logout", "POST", {});
    await this.clearSession();
  }
  /**
   * This session's role and household-write capability. `/api/bootstrap` does
   * not project either, so both are read from the one identity route a device
   * session may still call, once per grant. `undefined` fields mean the server
   * did not say — callers must not invent an answer.
   */
  accountIdentity(): Promise<AccountIdentity> {
    if (!this.identityFlight)
      this.identityFlight = this.readIdentity().catch(() => ({}));
    return this.identityFlight;
  }
  async canManageAccount(): Promise<boolean | undefined> {
    return (await this.accountIdentity()).manageAccount;
  }
  private async readIdentity(): Promise<AccountIdentity> {
    const value = await this.call<{
      role?: unknown;
      capabilities?: { manage_account?: unknown };
      profile_setup_required?: unknown;
      can_create_profile?: unknown;
    }>("/api/auth/me");
    const flag = value.capabilities?.manage_account;
    const known = (field: unknown) => (typeof field === "boolean" ? field : undefined);
    return {
      role: typeof value.role === "string" ? value.role : undefined,
      manageAccount: known(flag),
      profileSetupRequired: known(value.profile_setup_required),
      canCreateProfile: known(value.can_create_profile),
    };
  }
  freshIdentity(): Promise<AccountIdentity> {
    if (this.v4BootIdentity && this.v4BootIdentityEpoch === this.authEpoch) {
      const cached = this.v4BootIdentity;
      this.v4BootIdentityEpoch = -1;
      this.identityFlight = Promise.resolve(cached);
      return this.identityFlight;
    }
    this.identityFlight = undefined;
    return this.accountIdentity();
  }
  scoped(suffix: string) {
    if (!this.profile) throw new Error("Choose a profile first.");
    return `/api/profiles/${segment(this.profile)}${suffix}`;
  }
  get scopeEpoch() {
    return this.epoch;
  }
  retireProfile() {
    this.epoch++;
    this.profile = "";
  }
  home(signal?: AbortSignal) {
    return this.call<Home>(this.scoped("/home"), "GET", undefined, signal);
  }
  async calendar(
    options?: { month?: string; skip?: string; limit?: number } | AbortSignal,
    signal?: AbortSignal,
  ): Promise<CalendarSnapshot> {
    const isSignal =
      options !== undefined &&
      typeof (options as AbortSignal).aborted === "boolean";
    const params = isSignal
      ? undefined
      : (options as { month?: string; skip?: string; limit?: number } | undefined);
    const requestSignal = isSignal ? (options as AbortSignal) : signal;

    const fetchPages = async (
      base: Record<string, unknown>,
    ): Promise<CalendarSnapshot> => {
      const entries: CalendarEntry[] = [];
      const seen = new Set<string>();
      const sources = new Set<string>();
      let cursor = params?.skip;
      let lastPage: CalendarSnapshot | undefined;
      for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
        const qs = query({
          ...base,
          ...(cursor !== undefined ? { skip: cursor } : {}),
        });
        const path = qs ? `/api/calendar?${qs}` : "/api/calendar";
        const page = await this.call<CalendarSnapshot>(
          path,
          "GET",
          undefined,
          requestSignal,
        );
        lastPage = page;
        for (const source of page.sources ?? []) sources.add(source);
        for (const entry of page.entries ?? []) {
          const key = `${entry.id}\u0000${entry.released ?? entry.date}`;
          if (!seen.has(key)) {
            seen.add(key);
            entries.push(entry);
          }
        }
        if (page.complete || !page.next_cursor || page.next_cursor === cursor) {
          break;
        }
        cursor = page.next_cursor;
      }
      return {
        entries,
        complete: lastPage?.complete ?? true,
        next_cursor: lastPage?.complete ? null : (lastPage?.next_cursor ?? null),
        sources: sources.size ? [...sources] : lastPage?.sources,
        ...(lastPage?.refresh_after_millis !== undefined
          ? { refresh_after_millis: lastPage.refresh_after_millis }
          : {}),
      };
    };

    const limitParam =
      params?.limit !== undefined ? { limit: params.limit } : {};
    if (params?.month) {
      try {
        return await fetchPages({ month: params.month, ...limitParam });
      } catch (error) {
        if (error instanceof RemoteError && error.status === 400) {
          return await fetchPages(limitParam);
        }
        throw error;
      }
    }
    return await fetchPages(limitParam);
  }
  profiles(signal?: AbortSignal) {
    return this.call<Management>("/api/profiles", "GET", undefined, signal);
  }
  preferences(signal?: AbortSignal) {
    return this.call<Preferences>(
      this.scoped("/preferences"),
      "GET",
      undefined,
      signal,
    );
  }
  controls(type?: string, signal?: AbortSignal) {
    const params = type ? `?${query({ type })}` : "";
    return this.call<Controls>(
      `/api/discovery-controls${params}`,
      "GET",
      undefined,
      signal,
    );
  }
  discover(values: Record<string, unknown>, signal?: AbortSignal) {
    return this.call<Page>(
      `/api/discover?${query(values)}`,
      "GET",
      undefined,
      signal,
    );
  }
  search(value: string, signal?: AbortSignal) {
    return this.call<SearchPage>(
      `/api/search?${query({ query: value })}`, "GET", undefined, signal,
    );
  }
  async library(cursor = "0", signal?: AbortSignal, values: LibraryQuery = {}) {
    if (this.v4Supported) {
      const raw = await this.call<LibraryPage & { origins?: V4Origin[]; cards: RawV4Card[] }>(
        `/api/v4/profiles/${segment(this.profile)}/library?${query({ ...values, offset: cursor, limit: 40 })}`,
        "GET",
        undefined,
        signal,
      );
      const origins = raw.origins ?? [];
      return {
        ...raw,
        cards: (raw.cards ?? []).map((c) =>
          hydrateV4Card(c, origins, this.v4SavedIds, this.v4ShowRatings),
        ),
      };
    }
    return this.call<LibraryPage>(
      this.scoped(
        `/library?${query({ ...values, offset: cursor, limit: 40 })}`,
      ),
      "GET",
      undefined,
      signal,
    );
  }
  async detail(card: Card, offset = "0", signal?: AbortSignal) {
    const identity = card.parent_identity ?? card.identity;
    const expected = { ...card, identity, parent_identity: null };
    const fields = originFields(expected);
    return this.call<Detail>(
      `/api/meta/${segment(identity.kind)}/${segment(identity.id)}?${query({ offset, limit: 24, provider_id: fields.metadata_provider_id, addon_id: fields.metadata_addon_id, metadata_origin: fields.metadata_origin, card: fields.card })}`,
      "GET",
      undefined,
      signal,
    );
  }
  titleAction(card: Card, restart = false, signal?: AbortSignal) {
    return this.call<TitleAction>(
      this.scoped("/viewing-action"),
      "POST",
      { card: lookupSelector(card), restart },
      signal,
    );
  }
  next(card: Card, signal?: AbortSignal) {
    return this.call<{ status: string; item?: Card }>(
      this.scoped("/continue/next"),
      "POST",
      {
        identity: card.identity,
        parent_identity: card.parent_identity,
        ...originFields(card),
      },
      signal,
    );
  }
  async live(
    cursor = "0",
    group?: string,
    signal?: AbortSignal,
    search?: string,
    paging?: Pick<LivePageRequest, "limit" | "page_size">,
  ) {
    const request = {
      cursor,
      limit: paging?.limit ?? 40,
      page_size: paging?.page_size ?? 40,
    };
    const favorites = group === LIVE_FAVORITES_GROUP;
    const value = await this.call<LivePage>(
      this.scoped(
        `/live/channels?${query({
          offset: cursor,
          group_id: favorites ? undefined : group,
          search,
          favorites: favorites ? true : undefined,
          limit: request.limit,
          page_size: paging?.page_size,
        })}`,
      ),
      "GET",
      undefined,
      signal,
    );
    if (
      typeof value.snapshot_id !== "string" ||
      !value.snapshot_id ||
      value.snapshot_id.length > 256
    )
      throw new Error(
        "The server did not identify this channel snapshot. Try again after updating the server.",
      );
    return validateChannelPage(value, request);
  }
  async sources(
    card: Card,
    publish: (
      sources: Source[],
      page: SourcePage,
      ids: string[],
      height?: number,
    ) => void,
    signal: AbortSignal,
    channel?: string,
    quality: () => number | undefined = () => undefined,
    reuse?: import('./device-playback').SourceReuseContext,
    excludePreferred = false,
  ): Promise<Source[]> {
    const includePreferredReuse =
      !channel && this.preferredSourceDiscoverySupported && !!(reuse?.title || reuse?.across);
    const preferredCaps = includePreferredReuse
      ? await this.resolveCapabilities().catch(() => undefined)
      : undefined;
    if (includePreferredReuse) abort(signal);
    const preferredMaxHeight = preferredCaps?.max_height ?? this.deviceHeight();
    const started = await this.call<{
      id?: string;
      streams?: Source[];
      done?: boolean;
      direct_play?: boolean;
      action?: TitleAction;
    }>(
      channel
        ? this.scoped(`/live/${segment(channel)}/sources`)
        : "/api/streams",
      "POST",
      channel
        ? {}
        : {
            type: card.identity.kind,
            id: card.identity.id,
            series_id: card.parent_identity?.id,
            season: card.identity.episode?.season,
            episode: card.identity.episode?.episode,
            ...originFields(card),
            ...(includePreferredReuse ? {
              ...(reuse?.title ? { remembered_source: this.memoryWire(reuse.title) } : {}),
              ...(reuse?.across ? { cross_title_source: this.memoryWire(reuse.across) } : {}),
              device_max_height: preferredMaxHeight,
              ...(excludePreferred ? { exclude_preferred_source: true } : {}),
            } : {}),
          },
      signal,
    );
    if (channel && started.streams) {
      if (
        !started.action?.card ||
        !["ask", "best"].includes(started.action.source_selection)
      )
        throw new RemoteError(
          502,
          "unsupported_live_action",
          "This server needs an update for Live playback.",
        );
      const ids = started.streams.map((source) => source.id);
      const height = quality();
      const ranked = await this.rankSources(ids, height, signal, reuse);
      const result = {
        ...ranked,
        streams: ranked.streams.map((source) => ({ ...source, live: true })),
        action: started.action,
      };
      publish(result.streams, result, ids, height);
      return result.streams;
    }
    if (started.direct_play === true) {
      const streams = Array.isArray(started.streams) ? started.streams : [];
      const ids = streams.map((source) => source.id);
      const height = quality();
      const page: SourcePage = {
        streams,
        best_match_id: ids[0] ?? null,
        best_match_ids: ids,
        best_match_fully_matches: true,
        automatic_source_ids: ids,
        quality_filters: [],
        total: ids.length,
      };
      publish(page.streams, page, ids, height);
      return page.streams;
    }
    if (!started.id)
      throw new RemoteError(
        502,
        "invalid_discovery",
        "The server returned an invalid source response.",
      );
    let complete = false,
      after = 0;
    const ids = new Set<string>();
    const deadline = Date.now() + 60000;
    let ranked: Source[] = [];
    try {
      while (Date.now() < deadline) {
        const page = await this.call<{
          events: { streams?: Source[] }[];
          done: boolean;
          phase?: "preferred" | "fallback";
        }>(
          `/api/streams/${segment(started.id)}?after=${after}&wait_ms=10000`,
          "GET",
          undefined,
          signal,
        );
        for (const event of page.events)
          for (const source of event.streams ?? []) ids.add(source.id);
        after += page.events.length;
        if (ids.size && page.events.length) {
          const height = quality();
          const result = await this.rankSources([...ids], height, signal, reuse);
          if (this.preferredSourceDiscoverySupported) result.discovery_phase = page.phase;
          ranked = result.streams;
          publish(ranked, result, [...ids], height);
        }
        if (page.done) {
          complete = true;
          return ranked;
        }
        if (!page.events.length) await delay(300, signal);
      }
      throw new RemoteError(
        504,
        "discovery_timeout",
        "Sources took too long. Try again.",
      );
    } finally {
      if (!complete)
        void this.call(`/api/streams/${segment(started.id)}`, "DELETE").catch(
          () => {},
        );
    }
  }

  async release(path: string): Promise<void> {
    const cleanup = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        cleanup.abort();
        resolve();
      }, 5000);
    });
    try {
      await Promise.race([
        this.call(path, "DELETE", undefined, cleanup.signal).then(
          () => {},
          () => {},
        ),
        deadline,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  private deviceHeight() {
    return Math.min(4320, Math.max(144, Math.round((globalThis.screen?.height || 1080) * (globalThis.devicePixelRatio || 1))));
  }
  private memoryWire(value: import('./device-playback').SourceChoice) {
    if (this.preferredSourceDiscoverySupported) return value;
    const { source_id: _sourceId, ...legacy } = value;
    return legacy;
  }
  async rankSources(
    ids: string[],
    height?: number,
    signal?: AbortSignal,
    reuse?: import('./device-playback').SourceReuseContext,
  ): Promise<SourcePage> {
    // A title can produce well over a thousand add-on sources. The server
    // caps request bodies at 64 KiB, and a single ranking request with every
    // UUID then answers 413 — which used to leave the picker empty. Rank in
    // bounded batches and merge the pages back into one ranked list.
    const unique = [...new Set(ids)];
    const caps = await this.resolveCapabilities().catch(() => undefined);
    abort(signal);
    const deviceMaxHeight = caps?.max_height ?? this.deviceHeight();
    const fullDevice = caps?.enhanced ? toRankingDeviceCapability(caps, this.platform) : undefined;
    const legacyDevice = fullDevice
      ? {
          max_height: fullDevice.max_height,
          video_codecs: fullDevice.video_codecs,
          dolby_vision: fullDevice.dolby_vision,
          display_hdr: fullDevice.display_hdr,
          audio_codecs: fullDevice.audio_codecs,
        }
      : undefined;
    const hasExtendedFields = Boolean(
      fullDevice &&
        (fullDevice.containers !== undefined ||
          fullDevice.can_play_direct !== undefined ||
          fullDevice.max_bitrate_mbps !== undefined),
    );
    const batch = 400;
    const pages: SourcePage[] = [];
    const hasMemory = !!(reuse?.title || reuse?.across);
    const rank = async (ids: string[]): Promise<SourcePage> => {
      const makeBody = (useExtended: boolean) => {
        const device = useExtended ? fullDevice : legacyDevice;
        return {
          ids,
          device_max_height: deviceMaxHeight,
          quality_height: height,
          ...(device ? { device } : {}),
        };
      };
      const memory = { ...(reuse?.title ? { remembered_source: this.memoryWire(reuse.title) } : {}),
        ...(reuse?.across ? { cross_title_source: this.memoryWire(reuse.across) } : {}) };
      const sentMemory = this.sourceReuseSupported && hasMemory;
      const postRank = async (includeMemory: boolean): Promise<SourcePage> => {
        const useExtended = this.extendedRankingDeviceSupported && hasExtendedFields;
        try {
          return await this.call<SourcePage>(
            this.scoped("/source-ranking"),
            "POST",
            { ...makeBody(useExtended), ...(includeMemory ? memory : {}) },
            signal,
          );
        } catch (error) {
          if (useExtended && error instanceof RemoteError && error.status === 400) {
            this.extendedRankingDeviceSupported = false;
            return await this.call<SourcePage>(
              this.scoped("/source-ranking"),
              "POST",
              { ...makeBody(false), ...(includeMemory ? memory : {}) },
              signal,
            );
          }
          throw error;
        }
      };
      let result = await postRank(sentMemory);
      this.sourceReuseSupported = result.source_reuse_supported === true;
      // Old servers reject unknown fields. Negotiate through their ordinary
      // rank response before sending optional device-memory observations.
      if (this.sourceReuseSupported && hasMemory && !sentMemory)
        result = await postRank(true);
      if (!this.preferredSourceDiscoverySupported) delete result.source_reuse_ready;
      return result;
    };
    for (let start = 0; start < unique.length; start += batch) {
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
      pages.push(await rank(unique.slice(start, start + batch)));
    }
    if (!pages.length) return { streams: [], quality_filters: [], total: 0 };
    if (pages.length === 1) return pages[0];
    // Top-five base and top-three reuse rows from each sorted batch contain
    // the global top-three start candidates. Rust makes the final decision;
    // the client never compares quality/provider/language ranking keys.
    const shortlist = [...new Set(pages.flatMap(page => [
      ...(page.best_match_ids ?? (page.best_match_id ? [page.best_match_id] : [])),
      ...(page.automatic_source_ids ?? []).slice(0, 3),
      ...(page.source_reuse_ids ?? []).slice(0, 3),
    ]))];
    const decision = shortlist.length > batch ? await this.rankSources(shortlist, height, signal, reuse)
      : shortlist.length ? await rank(shortlist) : pages[0];
    const seen = new Set<string>();
    const streams: Source[] = [];
    for (const page of [decision, ...pages]) for (const source of page.streams)
      if (!seen.has(source.id)) { seen.add(source.id); streams.push(source); }
    const filters = new Map<number, { height: number; label: string; count: number }>();
    for (const page of pages) for (const filter of page.quality_filters) {
      const current = filters.get(filter.height);
      filters.set(filter.height, { ...filter, count: (current?.count ?? 0) + filter.count });
    }
    return { ...decision, streams, quality_filters: [...filters.values()].sort((a, b) => b.height - a.height),
      total: pages.reduce((total, page) => total + page.total, 0) };
  }
  setHdrModeProvider(provider: () => HdrPassthroughMode | Promise<HdrPassthroughMode>): void {
    this.hdrModeProvider = provider;
  }
  async resolveCapabilities(hdrMode?: HdrPassthroughMode, fresh = false): Promise<PlaybackClientCapabilities> {
    const mode = hdrMode ?? await this.hdrModeProvider();
    return probePlaybackCapabilities(this.platform, mode, fresh);
  }
  async admit(
    source: Source,
    resume: boolean,
    signal: AbortSignal,
    position?: number,
    selection: {
      audio_track?: number;
      subtitle_track?: number;
      subtitles_off?: boolean;
    } = {},
    replaceSource?: SourceReplacement,
    direct = false,
    options?: AdmitOptions,
  ): Promise<Lease> {
    const roku = this.platform === "roku";
    direct = direct && !roku;
    let requestId = requestUuid();
    let id: string | undefined;
    const started = Date.now();
    const safeBaseline = options?.safeBaseline === true;
    let capabilities: PlaybackClientCapabilities | undefined;
    let hdrMode: HdrPassthroughMode = "auto";
    if (!safeBaseline) {
      hdrMode = await this.hdrModeProvider();
      abort(signal);
      capabilities = options?.capabilities ?? await this.resolveCapabilities(hdrMode, roku);
      abort(signal);
    }
    const enhanced = !safeBaseline && capabilities?.enhanced === true;
    const conversion = options?.conversion;
    const autoDirect =
      !direct &&
      enhanced &&
      capabilities !== undefined &&
      options?.forceGateway !== true &&
      !conversion &&
      canAttemptAutoDirectPlay(this.platform, source, capabilities, selection, hdrMode);
    const forceGateway = (!direct && !autoDirect) || Boolean(conversion);
    const directPlatform = this.platform === "vizio" ? "web" : this.platform;
    const client = direct
      ? enhanced && capabilities
        ? {
            platform: directPlatform,
            max_width: capabilities.max_width,
            max_height: capabilities.max_height,
            can_play_direct: true,
            containers: capabilities.containers,
            video: capabilities.video,
            video_codecs: capabilities.video_codecs,
            audio_codecs: capabilities.audio_codecs,
            ...(capabilities.eac3_max_channels ? { eac3_channels: capabilities.eac3_max_channels } : {}),
            ...(hdrMode !== "auto" ? { hdr_mode: hdrMode } : {}),
          }
        : capabilities
          ? {
              platform: directPlatform,
              max_width: capabilities.max_width,
              max_height: capabilities.max_height,
              can_play_direct: true,
              video_codecs: capabilities.video_codecs,
              audio_codecs: capabilities.audio_codecs,
              ...(capabilities.eac3_max_channels ? { eac3_channels: capabilities.eac3_max_channels } : {}),
              ...(hdrMode !== "auto" ? { hdr_mode: hdrMode } : {}),
            }
          : {
              platform: directPlatform,
              max_width: SAFE_BASELINE_CAPABILITIES.max_width,
              max_height: SAFE_BASELINE_CAPABILITIES.max_height,
              can_play_direct: true,
              video_codecs: [...SAFE_BASELINE_CAPABILITIES.video_codecs],
              audio_codecs: [...SAFE_BASELINE_CAPABILITIES.audio_codecs],
            }
      : capabilities && (enhanced || (roku && capabilities.video.length > 0))
        ? {
            platform: this.platform,
            max_width: capabilities.max_width,
            max_height: capabilities.max_height,
            can_play_direct: autoDirect,
            containers: capabilities.containers,
            video: capabilities.video,
            video_codecs: capabilities.video_codecs,
            audio_codecs: capabilities.audio_codecs,
            ...(capabilities.eac3_max_channels ? { eac3_channels: capabilities.eac3_max_channels } : {}),
            ...(hdrMode !== "auto" ? { hdr_mode: hdrMode } : {}),
          }
        : {
            platform: this.platform,
            max_width: SAFE_BASELINE_CAPABILITIES.max_width,
            max_height: SAFE_BASELINE_CAPABILITIES.max_height,
            can_play_direct: false,
            video_codecs: [...SAFE_BASELINE_CAPABILITIES.video_codecs],
            audio_codecs: [...SAFE_BASELINE_CAPABILITIES.audio_codecs],
          };
    const submitAdmit = (overrideForceGateway: boolean) => {
      const effectiveForceGateway = overrideForceGateway ? true : forceGateway;
      const effectiveClient = overrideForceGateway
        ? { ...client, can_play_direct: false }
        : client;
      return this.call<Lease>(
        "/api/playback",
        "POST",
        {
          request_id: requestId,
          stream_id: source.id,
          client: effectiveClient,
          force_gateway: effectiveForceGateway,
          ...(conversion ? { conversion } : {}),
          resume,
          position: position ?? 0,
          ...selection,
          ...(this.preferredSourceDiscoverySupported && effectiveForceGateway && selection.audio_track === undefined && source.reuse_audio_language ? { audio_language: source.reuse_audio_language } : {}),
          ...(replaceSource ? { replace_source: replaceSource } : {}),
        },
        signal,
      );
    };
    try {
      let value: Lease;
      try {
        value = await submitAdmit(false);
      } catch (error) {
        if (
          error instanceof RemoteError &&
          error.status === 406 &&
          (autoDirect || (!forceGateway && !conversion))
        ) {
          requestId = requestUuid();
          value = await submitAdmit(true);
        } else {
          throw error;
        }
      }
      id = value.id;
      const pollDelays = [80, 120, 180, 250];
      let pollAttempt = 0;
      while (value.status !== "ready") {
        if (value.status === "failed") {
          const failed = value as Lease & { error_code?: unknown; error?: unknown; message?: unknown };
          const code = typeof failed.error_code === "string" && failed.error_code
            ? failed.error_code
            : "playback_failed";
          const message = typeof failed.error === "string" && failed.error
            ? failed.error
            : typeof failed.message === "string" && failed.message
              ? failed.message
              : "This source could not play. Choose another source.";
          throw new RemoteError(playbackFailureStatus(code), code, message);
        }
        if (
          ["stopped", "expired"].includes(value.status) ||
          Date.now() - started > 60000
        )
          throw new RemoteError(
            502,
            "playback_failed",
            "This source could not play. Choose another source.",
          );
        const waitMs = pollDelays[Math.min(pollAttempt, pollDelays.length - 1)];
        pollAttempt += 1;
        await delay(waitMs, signal);
        value = await this.call<Lease>(
          `/api/playback/${segment(id)}`,
          "GET",
          undefined,
          signal,
        );
      }
      const deliveryProtocol = value.delivery ? new URL(value.delivery.url).protocol : "";
      const pageIsHttps = typeof location !== "undefined" && location.protocol === "https:";
      const allowedDirectHttp =
        value.delivery?.kind === "direct" && !pageIsHttps && deliveryProtocol === "http:";
      if (
        !value.delivery ||
        !["gateway", "direct"].includes(value.delivery.kind) ||
        (deliveryProtocol !== "https:" && !allowedDirectHttp)
      )
        throw new RemoteError(
          502,
          "invalid_delivery",
          "The server returned an unsupported delivery.",
        );
      if (
        !Number.isFinite(value.expires_at) ||
        Number(value.expires_at) * 1000 <= this.serverNow
      )
        throw new RemoteError(
          409,
          "playback_expired",
          "Playback authorization expired.",
        );
      return value;
    } catch (error) {
      void this.release(
        id
          ? `/api/playback/${segment(id)}`
          : `/api/playback-requests/${segment(requestId)}`,
      );
      throw error;
    }
  }

  async segments(
    playbackId: string,
    signal: AbortSignal,
  ): Promise<{ segments: PlaybackSegment[] }> {
    return this.call<{ segments: PlaybackSegment[] }>(
      `/api/playback/${segment(playbackId)}/segments`,
      "GET",
      undefined,
      signal,
    );
  }
}
