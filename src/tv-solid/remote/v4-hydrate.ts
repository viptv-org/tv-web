import type { Bootstrap, Card, Control, Controls, Detail, Home, Row, TitleAction } from "./types";

export interface V4Origin {
  provider_id: string;
  connection_id?: string | null;
  incarnation?: string | null;
}

export interface V4DiscoverySummary {
  media_types: string[];
  calendar_available: boolean;
  discovery_available: boolean;
  search_available: boolean;
  home_genres: string[];
  movie_controls_etag?: string;
}

export interface V4BootResponse {
  contract_version: number;
  tokens?: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    account_id?: number | string;
    session_id?: string;
  };
  identity: {
    profile_id?: string | number | null;
    role?: string;
    profile_setup_required?: boolean;
    can_create_profile?: boolean;
    account?: { id: string; name: string; username: string };
    capabilities?: Record<string, unknown>;
    account_capabilities?: Record<string, unknown>;
  };
  profile_management?: Bootstrap["profile_management"];
  navigation?: Bootstrap["navigation"];
  preferences?: Bootstrap["preferences"];
  revisions?: Record<string, number | string>;
  integrations?: Bootstrap["integrations"];
  preferred_source_discovery_supported?: boolean;
  clearlogo_image_supported?: boolean;
  discovery_summary?: V4DiscoverySummary;
  saved_ids?: string[];
  continue_has_more?: boolean;
  origins?: V4Origin[];
  home_shell?: {
    scope?: unknown;
    revision: number;
    complete: boolean;
    featured: RawV4Card[];
    rows: RawV4Row[];
    row_manifest?: { id: string; title: string; provider_id: string; browse?: Row["browse"] }[];
    next_row_offset?: number | null;
  };
}

export interface RawV4Card {
  identity: {
    kind: string;
    id: string;
    ids?: { namespace: string; value: string }[];
    episode?: { order?: string; season?: number; episode: number } | null;
    edition?: string | null;
  };
  parent_identity?: RawV4Card["identity"] | null;
  metadata_origin?: Record<string, unknown> | null;
  o?: number;
  direct_play?: boolean;
  provider_id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  poster?: string | null;
  landscape?: string | null;
  logo?: string | null;
  progress?: number | null;
  badges?: string[];
  category?: string | null;
  metadata?: {
    year?: number;
    runtime_minutes?: number;
    genres?: string[];
    rating?: number;
    certification?: string;
  };
  action?: "play" | "details";
  resume_ms?: number;
  next_episode?: unknown;
}

export interface RawV4Row {
  id: string;
  title: string;
  provider_id?: string;
  state: Row["state"];
  cards: RawV4Card[];
  next_cursor?: string | null;
  message?: string | null;
  browse?: Row["browse"];
}

export interface HydratedBoot {
  bootstrap: Bootstrap;
  discoverySummary?: V4DiscoverySummary;
  savedIds: Set<string>;
  nextRowOffset: number | null;
}

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function badgeRole(label: string): string {
  const lower = label.toLowerCase();
  if (lower === "watched" || lower === "caught up") return "watched";
  if (lower.startsWith("+") || lower.includes("new")) return "accent";
  if (lower === "ended") return "muted";
  return "default";
}

export function cardCanonicalKey(card: Pick<RawV4Card, "identity" | "parent_identity">): string {
  const target = card.parent_identity ?? card.identity;
  return `${target.kind}:${target.id}`;
}

/**
 * Deterministically hydrate a compact v4 card into the full `Card` shape
 * expected by SolidTV renderers—resolving hoisted `origins[o]` and computing
 * `card.view` locally in ~0.01ms without server-side JSON re-serialization.
 */
export function hydrateV4Card(
  raw: RawV4Card,
  origins: V4Origin[],
  savedIds?: Set<string>,
  showRatings = true,
  parentFallback?: Card["identity"],
): Card {
  const resolvedOrigin =
    raw.metadata_origin ??
    (typeof raw.o === "number" && origins[raw.o]
      ? (origins[raw.o] as unknown as Record<string, unknown>)
      : null);

  const identity: Card["identity"] = {
    kind: raw.identity.kind,
    id: raw.identity.id,
    ids: raw.identity.ids ?? [],
    ...(raw.identity.edition == null ? {} : { edition: raw.identity.edition }),
    episode: raw.identity.episode
      ? {
          order: raw.identity.episode.order ?? "aired",
          season: raw.identity.episode.season,
          episode: raw.identity.episode.episode,
        }
      : null,
  };

  const parentIdentity: Card["identity"] | null = raw.parent_identity
    ? {
        kind: raw.parent_identity.kind,
        id: raw.parent_identity.id,
        ids: raw.parent_identity.ids ?? [],
        episode: null,
      }
    : parentFallback ?? null;

  const meta = raw.metadata;
  const genres = meta?.genres ?? [];
  const parts: string[] = [];
  if (meta?.year) parts.push(String(meta.year));
  const rt = formatRuntime(meta?.runtime_minutes);
  if (rt) parts.push(rt);
  if (meta?.certification) parts.push(meta.certification);
  if (showRatings && typeof meta?.rating === "number" && meta.rating > 0) {
    parts.push(`★ ${meta.rating.toFixed(1)}`);
  }
  const heroParts = [...parts];
  if (genres.length > 0) {
    parts.push(...genres.slice(0, 2));
    heroParts.push(...genres.slice(0, 2));
  }
  const compactParts: string[] = [];
  if (meta?.year) compactParts.push(String(meta.year));
  if (rt) compactParts.push(rt);
  if (showRatings && typeof meta?.rating === "number" && meta.rating > 0) {
    compactParts.push(`★ ${meta.rating.toFixed(1)}`);
  }

  const badges = raw.badges ?? [];
  const heroBadges = badges.map((label) => ({ label, role: badgeRole(label) }));
  const tileBadge = heroBadges.length > 0 ? heroBadges[0] : null;
  const saved = savedIds ? savedIds.has(cardCanonicalKey(raw)) : false;

  const progress = typeof raw.progress === "number" ? raw.progress : null;
  const action: "play" | "details" = raw.action === "play" ? "play" : "details";
  const resumeMs = typeof raw.resume_ms === "number" ? raw.resume_ms : null;

  return {
    identity,
    parent_identity: parentIdentity,
    metadata_origin: resolvedOrigin,
    direct_play: raw.direct_play,
    provider_id: raw.provider_id,
    title: raw.title,
    subtitle: raw.subtitle ?? null,
    description: raw.description ?? null,
    poster: raw.poster ?? null,
    landscape: raw.landscape ?? null,
    logo: raw.logo ?? null,
    progress,
    badges,
    metadata: meta
      ? {
          year: meta.year,
          runtime_minutes: meta.runtime_minutes,
          genres,
          rating: meta.rating,
          certification: meta.certification,
        }
      : undefined,
    view: {
      saved,
      metadata_parts: parts,
      hero_metadata_parts: heroParts,
      compact_metadata_parts: compactParts,
      hero_badges: heroBadges,
      badges: heroBadges,
      tile_badge: tileBadge,
      progress,
      preview: {
        background: raw.landscape ?? raw.poster ?? null,
        caption: null,
        progress,
        action,
        resume_position_millis: resumeMs,
      },
    },
  };
}

export function hydrateV4Row(
  row: RawV4Row,
  origins: V4Origin[],
  savedIds?: Set<string>,
  showRatings = true,
): Row {
  return {
    id: row.id,
    title: row.title,
    state: row.state,
    cards: (row.cards ?? []).map((c) => hydrateV4Card(c, origins, savedIds, showRatings)),
    next_cursor: row.next_cursor ?? null,
    message: row.message ?? null,
    browse: row.browse ?? null,
    view: { card_shape: row.id === "continue" ? "landscape" : "poster" },
  };
}

function expandControlsArray(raw: unknown): Control[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((c: Record<string, unknown>) => ({
    id: String(c.id ?? ""),
    label: String(c.label ?? ""),
    kind: String(c.kind ?? "SingleChoice"),
    required: Boolean(c.required),
    maximum_selections: typeof c.maximum_selections === "number" ? c.maximum_selections : undefined,
    choices: Array.isArray(c.choices)
      ? c.choices.map((ch: unknown) =>
          typeof ch === "string"
            ? { value: ch, label: ch }
            : {
                value: String((ch as Record<string, unknown>).value ?? ""),
                label: String((ch as Record<string, unknown>).label ?? ""),
              },
        )
      : [],
  }));
}

export function hydrateV4Controls(raw: Record<string, unknown>): Controls {
  return {
    ...(raw as unknown as Controls),
    controls: expandControlsArray(raw.controls),
    catalogs: Array.isArray(raw.catalogs)
      ? raw.catalogs.map((cat: Record<string, unknown>) => ({
          ...(cat as unknown as Controls["catalogs"][number]),
          controls: expandControlsArray(cat.controls),
        }))
      : [],
  };
}

export function hydrateV4Detail(
  raw: Record<string, unknown>,
  showRatings = true,
): {
  detail: Detail;
  viewingAction?: TitleAction;
  recommendationsDeferred: boolean;
  saved: boolean;
} {
  const origins = (Array.isArray(raw.origins) ? raw.origins : []) as V4Origin[];
  const saved = raw.saved === true;
  const savedSet = new Set<string>();
  const rawItem = raw.item as RawV4Card;
  if (saved && rawItem) {
    savedSet.add(cardCanonicalKey(rawItem));
  }
  const item = hydrateV4Card(rawItem, origins, savedSet, showRatings);
  const episodes = (Array.isArray(raw.episodes) ? raw.episodes : []).map((ep) =>
    hydrateV4Card(ep as RawV4Card, origins, undefined, showRatings, item.identity),
  );
  const recommendations = (Array.isArray(raw.recommendations) ? raw.recommendations : []).map((r) =>
    hydrateV4Card(r as RawV4Card, origins, undefined, showRatings),
  );
  return {
    detail: {
      item,
      episodes,
      recommendations,
      seasons: (Array.isArray(raw.seasons) ? raw.seasons : []) as Detail["seasons"],
      next_cursor: (raw.next_cursor as string | null | undefined) ?? null,
    },
    viewingAction: raw.viewing_action as TitleAction | undefined,
    recommendationsDeferred: raw.recommendations_deferred === true,
    saved,
  };
}

export function hydrateV4Bootstrap(
  raw: V4BootResponse,
  cached?: V4BootResponse | null,
): HydratedBoot {
  const origins = raw.origins ?? cached?.origins ?? [];
  const preferences = raw.preferences ?? cached?.preferences ?? null;
  const showRatings = preferences?.display?.show_ratings !== false;
  const savedList = raw.saved_ids ?? cached?.saved_ids ?? [];
  const savedIds = new Set(savedList);
  const shell = raw.home_shell ?? cached?.home_shell;
  let home: Home | null = null;
  let nextRowOffset: number | null = null;
  if (shell) {
    const featured = (shell.featured ?? []).map((c) =>
      hydrateV4Card(c, origins, savedIds, showRatings),
    );
    const rows = (shell.rows ?? []).map((r) =>
      hydrateV4Row(r, origins, savedIds, showRatings),
    );
    home = {
      hero: featured[0] ?? null,
      featured,
      rows,
      complete: shell.complete,
      revision: shell.revision,
    };
    nextRowOffset = typeof shell.next_row_offset === "number" ? shell.next_row_offset : null;
  }
  const profileManagement =
    raw.profile_management ?? cached?.profile_management ?? ({ profiles: [], avatar_ids: [], capabilities: {}, parent: { pin_configured: false, unlocked: false, restricted: false } } as Bootstrap["profile_management"]);

  const bootstrap: Bootstrap = {
    contract_version: 3,
    preferred_source_discovery_supported: raw.preferred_source_discovery_supported,
    clearlogo_image_supported: raw.clearlogo_image_supported,
    navigation: raw.navigation ?? cached?.navigation,
    identity: {
      profile_id: raw.identity.profile_id != null ? String(raw.identity.profile_id) : null,
      account: raw.identity.account,
    },
    profile_management: profileManagement,
    home,
    preferences,
    revisions: raw.revisions ?? cached?.revisions,
    integrations: raw.integrations ?? cached?.integrations ?? [],
  };

  return {
    bootstrap,
    discoverySummary: raw.discovery_summary ?? cached?.discovery_summary,
    savedIds,
    nextRowOffset,
  };
}

// ---------------------------------------------------------------------------
// Optional localStorage Boot Shell Cache (0ms returning launch)
// ---------------------------------------------------------------------------

const BOOT_CACHE_PREFIX = "viptv:v4boot:";

export function readBootCache(origin: string): V4BootResponse | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(`${BOOT_CACHE_PREFIX}${origin}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as V4BootResponse;
    return parsed && parsed.contract_version === 4 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeBootCache(origin: string, merged: V4BootResponse): void {
  try {
    if (typeof localStorage === "undefined") return;
    // Strip transient tokens before persisting shell
    const { tokens: _tokens, ...safe } = merged;
    const serialized = JSON.stringify(safe);
    if (serialized.length < 256 * 1024) {
      localStorage.setItem(`${BOOT_CACHE_PREFIX}${origin}`, serialized);
    }
  } catch {
    // Storage quota or restricted TV browser — ignore safely.
  }
}

export function clearBootCache(origin: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(`${BOOT_CACHE_PREFIX}${origin}`);
  } catch {
    // ignore
  }
}
