import type { Profile } from "./types";
import type { EpisodePickerStatus, PlayerEpisodeRow } from "./player/episode-picker";
import type { SubtitleSyncUiState } from "./player/subtitle-timing";
import type { PickerState } from "./setup/avatar-picker";

export type FixedScreen =
  | "welcome"
  | "pairing"
  | "signed-in"
  | "profiles"
  | "setup"
  | "home"
  | "calendar"
  | "search"
  | "live"
  | "library"
  | "detail"
  | "settings"
  | "player";
export type Screen = FixedScreen | (string & {});

const FIXED_SCREENS = new Set<string>([
  "welcome",
  "pairing",
  "signed-in",
  "profiles",
  "setup",
  "home",
  "calendar",
  "search",
  "live",
  "library",
  "detail",
  "settings",
  "player",
]);

/** Any screen outside the fixed app shells is a dynamic catalog/discover type. */
export function isCatalogScreen(screen: string): boolean {
  return Boolean(screen) && !FIXED_SCREENS.has(screen);
}
export interface IntegrationSchema {
  plugin_id: string;
  name: string;
  state: string;
  runtime_enabled: boolean;
  credential_fields: {
    id: string;
    label: string;
    secret: boolean;
    required: boolean;
  }[];
  connection_id?: string;
  provider_choices: { id: string; label: string }[];
  maximum_providers: number;
  saved_provider_count?: number;
  saved_providers?: string[];
}
export type Item = {
  id: string;
  label: string;
  value?: string;
  description?: string;
  run: () => void | Promise<void>;
  /** Choosing it only replaces what the page shows, so the viewer may leave before it answers. */
  loads?: boolean;
  /** Inline left/right adjustment for display rows (swatches, toggles). */
  cycle?: (direction: number) => void | Promise<void>;
  /** Boolean display rows render the reference toggle instead of a value. */
  toggle?: boolean;
  /** Accent rows render the palette swatches; value is the current hex. */
  swatches?: string[];
  /** Rows opening a value picker carry the boards' trailing chevron. */
  chevron?: boolean;
  passive?: boolean;
  heading?: boolean;
  pending?: boolean;
  disabled?: boolean;
  error?: string;
  indent?: boolean;
  section?: "Language" | "Appearance" | "Synchronization";
};
export type Overlay =
  | {
      kind: "choices" | "confirm";
      id?: string;
      title: string;
      description?: string;
      items: Item[];
      profile?: Profile;
    }
  | {
      kind: "calibration";
      title: string;
      min: number;
      max: number;
      value: number;
      save: (value: number) => void | Promise<void>;
    }
  | {
      kind: "text";
      title: string;
      secret?: boolean;
      numeric?: boolean;
      initial?: string;
      submit: (value: string) => Promise<void>;
    }
  | { kind: "sources"; title: string }
  | { kind: "avatar"; title: string; state: PickerState; pick: (state: PickerState) => void | Promise<void> }
  | { kind: "next"; title: string; items: Item[] }
  | {
      kind: "tracks";
      title: string;
      columns: { title: string; items: Item[] }[];
      footer: Item[];
      close: () => void;
      back: () => boolean;
    }
  | {
      kind: "episodes";
      title: string;
      series: string;
      loadStatus: EpisodePickerStatus;
      rows: PlayerEpisodeRow[];
      season?: number;
      hasSeasons: boolean;
      move: (dx: number, dy: number) => void;
      activate: () => Promise<void>;
      close: () => void;
      back: () => boolean;
    }
  | {
      kind: "subtitle-timing";
      title: string;
      state: SubtitleSyncUiState | undefined;
      press: (index: number, direction?: number) => void | (() => void);
      close: () => void;
      cancel: () => void;
    };
