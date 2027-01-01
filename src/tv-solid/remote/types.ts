/** Unversioned server contracts. No provider normalization or business policy lives here. */
export interface Identity {
  kind: string;
  id: string;
  ids: { namespace: string; value: string }[];
  edition?: string | null;
  episode?: { order: string; season?: number; episode: number } | null;
}
export interface Card {
  view?: {
    saved: boolean;
    metadata_parts?: string[];
    hero_metadata_parts?: string[];
    hero_badges?: { label: string; role: string }[];
    compact_metadata_parts?: string[];
    badges?: { label: string; role: string }[];
    tile_badge?: { label: string; role: string } | null;
    progress?: number | null;
    preview?: {
      background: string | null;
      caption: string | null;
      progress: number | null;
      action: "play" | "details";
      resume_position_millis?: number | null;
    };
  };
  identity: Identity;
  parent_identity?: Identity | null;
  metadata_origin?: Record<string, unknown> | null;
  direct_play?: boolean;
  provider_id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  poster?: string | null;
  landscape?: string | null;
  logo?: string | null;
  progress?: number | null;
  watched?: boolean;
  upcoming?: boolean;
  released_at_millis?: number | null;
  released_at_date?: string | null;
  badges: string[];
  metadata?: {
    year?: number;
    runtime_minutes?: number;
    genres: string[];
    rating?: number;
    certification?: string;
  };
}
export interface Page {
  cards: Card[];
  next_cursor?: string | null;
  complete: boolean;
}
export type LibraryQuery = Record<string, string | number | null>;
export interface LibraryPage extends Page {
  query?: LibraryQuery;
  default_query?: LibraryQuery;
  controls?: Control[];
  availability?: string;
  reason?: string | null;
  refresh_after_millis?: number | null;
}
export interface Row {
  view?: { card_shape: "landscape" | "poster" };
  id: string;
  title: string;
  state: "Pending" | "Ready" | "Empty" | "Failed";
  cards: Card[];
  next_cursor?: string | null;
  message?: string | null;
  browse?: { target: string; query: { id: string; values: string[] }[] } | null;
  paged?: "more" | "whole";
}
export interface SearchRow extends Omit<Row, "state"> {
  provider_id: string;
  addon_id?: number | null;
  state: Row["state"] | "Loading";
  error_code?: string | null;
}
export interface SearchPage {
  rows: SearchRow[];
  complete: boolean;
}
export interface Home {
  hero?: Card | null;
  featured: Card[];
  rows: Row[];
  complete: boolean;
  revision: number;
}
export interface Detail {
  item: Card;
  episodes: Card[];
  recommendations: Card[];
  seasons: { season: number; episode_count: number; offset: number }[];
  next_cursor?: string | null;
}
export interface Capability {
  availability: string;
  message?: string | null;
}
export interface Profile {
  id: string;
  name: string;
  avatar_id?: string | null;
  avatar_url?: string | null;
  avatar_style?: string | null;
  avatar_choice?: number | null;
  setup_complete?: boolean;
  locked: boolean;
  can_delete: boolean;
  selection_requires_parent: boolean;
}
export interface Management {
  profiles: Profile[];
  avatar_ids: string[];
  capabilities: Record<string, Capability>;
  parent: { pin_configured: boolean; unlocked: boolean; restricted: boolean };
}
export interface DisplayPreferences {
  accent_color: string;
  show_ratings: boolean;
  text_size: "small" | "default" | "large";
  reduce_motion: "follow" | "on" | "off";
  screen_saver_minutes: number;
  screen_inset: number;
}
export interface Preferences {
  controls?: {
    id: string;
    group: string;
    label: string;
    description?: string;
    kind?: string;
    min?: number;
    max?: number;
    step?: number;
    choices?: { label: string; description?: string; value: string | number | boolean | null }[];
  }[];
  revision: number;
  preferences: Record<string, string | number | boolean | null>;
  display?: DisplayPreferences;
}
export interface Bootstrap {
  preferred_source_discovery_supported?: boolean;
  clearlogo_image_supported?: boolean;
  contract_version: number;
  navigation?: {
    id: string;
    label: string;
    media_search?: boolean;
    channel_search?: boolean;
  }[];
  identity: {
    profile_id?: string | null;
    account?: { id: string; name: string; username: string };
  };
  profile_management: Management;
  home?: Home | null;
  library?: Page | null;
  preferences?: Preferences | null;
  revisions?: Record<string, number | string>;
  integrations: { id: string; capabilities: string[] }[];
}
export interface Pairing {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string;
  expires_in: number;
  interval: number;
}
export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
  accountId?: string;
  sessionId?: string;
}
export interface Source {
  live?: boolean;
  view?: {
    title: string;
    body?: string | null;
    quality_label?: string | null;
    format_label?: string;
    addon_label?: string | null;
    provider_label?: string | null;
    predicted_tier?: string;
    audio_label?: string;
    container_label?: string;
    debrid_cached?: boolean;
    warnings?: string[];
  };
  id: string;
  name?: string;
  title?: string;
  detail?: string;
  description?: string;
  filename?: string;
  quality_height?: number;
  delivery?: string;
  release_type?: string;
  video_codec?: string;
  audio_codecs?: string[];
  dynamic_range?: string[];
  audio_languages?: string[];
  subtitle_languages?: string[];
  audio_language_status?: string;
  subbed?: boolean;
  seeders?: number;
  source_name?: string;
  source?: string;
  source_addon_id?: string;
  source_fingerprint?: string;
  reuse_audio_language?: string;
  size_bytes?: number | null;
  presentation?: {
    quality?: string;
    container?: string;
    delivery_format?: string | null;
    video_codec?: string;
    audio_codecs?: string[];
    provider_name?: string | null;
    source_id?: string | null;
    size_label?: string;
    size_bytes?: number | null;
    [key: string]: unknown;
  };
}
export interface Control {
  id: string;
  label: string;
  kind: string;
  choices: { value: string; label: string }[];
  maximum_selections?: number;
  required: boolean;
}
export interface Catalog {
  id: string;
  name: string;
  title?: string;
  type: string;
  addon_id?: number | null;
  connection_id?: string;
  controls: Control[];
  connection_name?: string;
}
export interface Controls {
  provider_id?: string;
  media_types?: string[];
  controls: Control[];
  catalogs: Catalog[];
  discovery: Capability;
  search: Capability;
  calendar?: Capability;
}
export interface Channel {
  id: string;
  number?: string | null;
  connection_id: string;
  card: Card;
  group_id?: string;
  group_name?: string | null;
  source_count?: number;
  favorite?: boolean;
}
export interface LivePage {
  snapshot_id: string;
  paging: {
    origin: string;
    limit: number;
    page_size: number;
    previous: LivePageRequest | null;
    next: LivePageRequest | null;
  };
  channels: Channel[];
  groups: { id: string; label: string }[];
  next_cursor?: string | null;
  complete: boolean;
  availability: string;
  reason?: string;
}
export interface LivePageRequest {
  cursor: string;
  limit: number;
  page_size: number;
}
export interface Program {
  id: string;
  title: string;
  description?: string;
  artwork?: string | null;
  start_millis: number;
  end_millis: number;
}
export interface ServerTrack {
  input_index: number;
  output_audio_ordinal?: number;
  codec?: string;
  title?: string;
  language?: string;
  channels?: number;
  selected?: boolean;
  selectable?: boolean;
  supported?: boolean;
}
export interface Delivery {
  external_subtitles_supported?: boolean;
  provider_subtitles_version?: number;
  timing_release?: string;
  subtitle_appearance?: {
    font_scale: number;
    text_color: string;
    background_color: string;
    edge_style?: string;
    lift?: number;
  };
  audio_tracks?: ServerTrack[];
  selected_audio?: ServerTrack | null;
  subtitle_tracks?: ServerTrack[];
  subtitles_supported?: boolean;
  kind: "gateway" | "direct";
  mode?: "direct" | "remux" | "transcode";
  video_mode?: "copy" | "encode" | "none";
  audio_mode?: "copy" | "encode" | "none";
  url: string;
  format: string;
  container?: string | null;
  position?: number;
  timeline_offset_seconds?: number;
  duration?: number;
  live?: boolean;
  headers?: Record<string, string>;
}
export interface Lease {
  id: string;
  status: string;
  delivery?: Delivery;
  renew_after_seconds: number;
  expires_at?: number;
  actions?: PlaybackActions;
}
export interface PlaybackActions {
  pause: boolean;
  seek: boolean;
  restart: boolean;
  change_source: boolean;
  episodes: boolean;
  next_episode: boolean;
  tracks: boolean;
  subtitle_style: boolean;
  report_progress: boolean;
}
export interface PlaybackSegment {
  kind: "intro" | "recap" | "credits";
  start_ms: number;
  end_ms: number;
}

export interface SourceReplacement {
  playback_id: string;
  observed_position: number;
}
export interface TitleAction {
  card: Card;
  label: string;
  resume: boolean;
  resume_position_millis?: number | null;
  source_selection: "best" | "ask";
  direct_play?: boolean;
  progress?: number | null;
  remaining_label?: string | null;
}
/** Stable across provider refreshes: nodes are keyed by logical media, never by
 * the metadata snapshot that produced the current artwork. */
export const cardKey = (card: Card) =>
  `${card.identity.kind}\u0000${card.identity.id}`;

export interface SourcePage {
  action?: TitleAction;
  selection_note?: string;
  streams: Source[];
  best_match_id?: string | null;
  best_match_ids?: string[];
  best_match_fully_matches?: boolean;
  automatic_source_ids?: string[];
  source_reuse_supported?: boolean;
  source_reuse_ready?: boolean;
  discovery_phase?: "preferred" | "fallback";
  source_reuse_ids?: string[];
  source_reuse_preferred?: boolean;
  source_reuse_fully_matches?: boolean;
  quality_filters: { height: number; label: string; count: number }[];
  total: number;
}

export interface CalendarEntry {
  id: string;
  date: string;
  released?: string | null;
  season?: number | null;
  episode?: number | null;
  episode_title?: string | null;
  source?: string | null;
  card: Card;
  episode_card?: Card | null;
  item_id?: string;
  media_type?: string;
  title?: string;
  poster?: string | null;
  video_id?: string | null;
  watched?: boolean;
}

export interface CalendarSnapshot {
  entries: CalendarEntry[];
  complete: boolean;
  next_cursor?: string | null;
  sources?: string[];
  refresh_after_millis?: number;
}

export interface Guide {
  view?: {
    current_program_id?: string | null;
    now_millis: number;
    window_start_millis: number;
    window_end_millis: number;
  };
  programs: Program[];
}

export interface SourcePage {
  streams: Source[];
  best_match_id?: string | null;
  quality_filters: { height: number; label: string; count: number }[];
  total: number;
}

export interface SourcePage {
  streams: Source[];
  best_match_id?: string | null;
  quality_filters: { height: number; label: string; count: number }[];
  total: number;
}
