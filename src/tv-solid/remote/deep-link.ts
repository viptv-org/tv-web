import type { Card } from "./types";

export type RokuMediaType = "movie" | "episode" | "season" | "series";

export type DeepLink =
  | {
      kind: "content";
      mediaType: RokuMediaType;
      contentId: string;
      title?: string;
      season?: number;
      episode?: number;
      autoplay: boolean;
    }
  | { kind: "search"; query: string }
  | { kind: "invalid" };

type ParamSource = Record<string, unknown> | URLSearchParams | string | undefined | null;

const HANDLER_KEY = "__viptvDeliverDeepLink";
const QUEUE_KEY = "__viptvDeepLinkQueue";

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

function paramEntries(input: ParamSource): [string, string][] {
  if (!input) return [];
  if (typeof input === "string") {
    let source = input;
    const question = source.indexOf("?");
    if (question >= 0) source = source.slice(question + 1);
    const hash = source.indexOf("#");
    if (hash >= 0) source = source.slice(0, hash);
    if (source.charAt(0) === "?") source = source.slice(1);
    if (!source) return [];
    const entries: [string, string][] = [];
    for (const part of source.split("&")) {
      if (!part) continue;
      const equals = part.indexOf("=");
      const key = equals < 0 ? part : part.slice(0, equals);
      const value = equals < 0 ? "" : part.slice(equals + 1);
      entries.push([decode(key), decode(value)]);
    }
    return entries;
  }
  const asParams = input as URLSearchParams;
  if (typeof asParams.forEach === "function") {
    const entries: [string, string][] = [];
    asParams.forEach((value, key) => entries.push([String(key), String(value)]));
    return entries;
  }
  const record = input as Record<string, unknown>;
  return Object.keys(record).map((key) => {
    const value = record[key];
    return [key, value === undefined || value === null ? "" : String(value)];
  });
}

function normalizeParams(input: ParamSource): Map<string, string> {
  const params = new Map<string, string>();
  for (const [key, value] of paramEntries(input)) {
    params.set(key.trim().toLowerCase(), value);
  }
  return params;
}

function integer(value: string, minimum: number): number | undefined {
  if (!/^\d{1,4}$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : undefined;
}

const ID_KEYS = [
  "id",
  "contentid",
  "content",
  "series",
  "seriesid",
  "show",
  "showid",
  "movie",
  "movieid",
  "episodeid",
];
const SEASON_KEYS = ["season", "seasonnumber"];
const EPISODE_KEYS = ["episode", "episodenumber"];

function parseContentId(raw: string): { id: string; season?: number; episode?: number; title?: string } | undefined {
  let id = raw.trim();
  let season: number | undefined;
  let episode: number | undefined;
  let title: string | undefined;
  if (!id) return undefined;
  const pieces = id.split("|");
  if (pieces.length > 1) {
    let first = pieces[0].trim();
    const equals = first.indexOf("=");
    if (equals > 0) {
      const key = first.slice(0, equals).trim().toLowerCase();
      const value = first.slice(equals + 1).trim();
      if (ID_KEYS.includes(key)) id = value;
      else if (SEASON_KEYS.includes(key) || EPISODE_KEYS.includes(key)) return undefined;
    } else {
      id = first;
    }
    for (let index = 1; index < pieces.length; index++) {
      const part = pieces[index].trim();
      if (!part) continue;
      const separator = part.indexOf("=");
      if (separator <= 0) return undefined;
      const key = part.slice(0, separator).trim().toLowerCase();
      const value = part.slice(separator + 1).trim();
      if (SEASON_KEYS.includes(key)) {
        season = integer(value, 0);
        if (season === undefined) return undefined;
      } else if (EPISODE_KEYS.includes(key)) {
        episode = integer(value, 1);
        if (episode === undefined) return undefined;
      } else if (ID_KEYS.includes(key)) {
        if (!value) return undefined;
        id = value;
      } else if (key === "title") {
        if (value) title = value;
      }
    }
  } else if (id.indexOf("=") > 0) {
    const separator = id.indexOf("=");
    const key = id.slice(0, separator).trim().toLowerCase();
    const value = id.slice(separator + 1).trim();
    if (ID_KEYS.includes(key)) id = value;
    else if (SEASON_KEYS.includes(key) || EPISODE_KEYS.includes(key)) return undefined;
  }
  if (!id || id.length > 255 || /[\u0000-\u001f\u007f]/.test(id)) return undefined;
  return { id, season, episode, title };
}

function normalizeMediaType(value: string | undefined): RokuMediaType | undefined {
  const mediaType = (value ?? "").trim().toLowerCase();
  if (mediaType === "movie" || mediaType === "episode" || mediaType === "season" || mediaType === "series")
    return mediaType;
  return undefined;
}

export function parseDeepLink(input: ParamSource): DeepLink | undefined {
  const params = normalizeParams(input);
  const hasContent = params.has("contentid") || params.has("mediatype");
  const hasQuery = params.has("query") || params.has("q");
  if (!hasContent && !hasQuery) return undefined;
  if (hasContent) {
    const rawContent = params.get("contentid");
    const mediaType = normalizeMediaType(params.get("mediatype"));
    if (rawContent === undefined || mediaType === undefined) return { kind: "invalid" };
    const content = rawContent.trim();
    if (!content || content.length > 255 || /[\u0000-\u001f\u007f]/.test(content)) return { kind: "invalid" };
    const parsed = parseContentId(content);
    if (!parsed) return { kind: "invalid" };
    let { id, season, episode, title } = parsed;
    if (mediaType !== "movie" && season === undefined && episode === undefined) {
      const colon = /^(.*[^:]):(\d+):(\d+)$/.exec(id);
      if (colon) {
        const parsedSeason = integer(colon[2], 0);
        const parsedEpisode = integer(colon[3], 1);
        if (parsedSeason !== undefined && parsedEpisode !== undefined) {
          id = colon[1];
          season = parsedSeason;
          episode = parsedEpisode;
        }
      }
    }
    if (episode !== undefined && season === undefined) season = 1;
    const topTitle = params.get("title")?.trim();
    return {
      kind: "content",
      mediaType,
      contentId: id,
      season,
      episode,
      title: topTitle || title || undefined,
      autoplay: mediaType === "movie" || mediaType === "episode" || mediaType === "series",
    };
  }
  const query = (params.get("query") ?? params.get("q") ?? "").trim();
  if (!query || query.length > 256 || /[\u0000-\u001f\u007f]/.test(query)) return { kind: "invalid" };
  return { kind: "search", query };
}

function identities(id: string) {
  return /^tt\d+$/.test(id) ? [{ namespace: "imdb", value: id }] : [];
}

function providerFor(id: string): string {
  if (id.startsWith("iptv:")) return "iptv";
  if (id.startsWith("simkl:")) return "simkl";
  return "stremio";
}

export function deepLinkCard(link: Extract<DeepLink, { kind: "content" }>): Card {
  const provider = providerFor(link.contentId);
  const title = link.title ?? link.contentId;
  if (link.mediaType === "movie") {
    return {
      identity: { kind: "movie", id: link.contentId, ids: identities(link.contentId) },
      provider_id: provider,
      title,
      badges: [],
    };
  }
  if (link.season !== undefined) {
    const season = link.season;
    const episode = link.episode ?? 1;
    return {
      identity: {
        kind: "series",
        id: `${link.contentId}:${season}:${episode}`,
        ids: [],
        episode: { order: "aired", season, episode },
      },
      parent_identity: { kind: "series", id: link.contentId, ids: identities(link.contentId) },
      provider_id: provider,
      title,
      badges: [],
    };
  }
  return {
    identity: { kind: "series", id: link.contentId, ids: identities(link.contentId) },
    provider_id: provider,
    title,
    badges: [],
  };
}

export function installDeepLinkHost(deliver: (params: ParamSource) => void): () => void {
  const global = globalThis as Record<string, unknown>;
  const handler = (params: unknown) => {
    if (params && (typeof params === "object" || typeof params === "string"))
      deliver(params as ParamSource);
  };
  const previous = global[HANDLER_KEY];
  global[HANDLER_KEY] = handler;
  const queue = Array.isArray(global[QUEUE_KEY]) ? (global[QUEUE_KEY] as unknown[]).splice(0) : [];
  for (const params of queue) handler(params);
  return () => {
    if (global[HANDLER_KEY] === handler) global[HANDLER_KEY] = previous;
  };
}
