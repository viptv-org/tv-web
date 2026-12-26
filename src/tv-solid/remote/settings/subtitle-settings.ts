import { createSignal, type Accessor } from "solid-js";
import type { Item } from "../app-types";
import type { DialogActions, ScopedRequest } from "../feature-ports";
import type { Preferences } from "../types";
import { captionPreferenceValue, subtitleAppearanceFields, subtitlePreferenceError } from "../player/subtitle-style-controls";
import type { SubtitleSyncUiState } from "../player/subtitle-timing";

export const SUBTITLE_SETTINGS_CHOICE = "subtitle-settings-choice";
export const subtitleLanguageFields = ["preferred_audio_language", "preferred_subtitle_language", "subtitle_mode", "subtitles_enabled"];
export type SubtitleSettingsGroup = "Language" | "Appearance" | "Synchronization";
export interface SubtitleSettingsPlayback {
  state: SubtitleSyncUiState | undefined;
  selected: boolean;
  disableAuto: () => void;
  adjust: () => void;
}

const automaticPolicyKey = (scope: string) => `viptv.subtitle-automatic:${scope}`;
function automaticPreference(scope: string): boolean | undefined {
  try {
    const value = localStorage.getItem(automaticPolicyKey(scope));
    return value === "off" ? false : value === "on" ? true : undefined;
  } catch { return undefined; }
}

export function createSubtitleSettings(options: {
  preferences: Accessor<Preferences | undefined>;
  adopt: (value: Preferences) => void;
  dialogs: Pick<DialogActions, "open" | "close">;
  request: ScopedRequest;
  path: () => string;
  scope: () => string;
  retry: () => Promise<void>;
  playback?: Accessor<SubtitleSettingsPlayback | undefined>;
  styleChanged?: (value: Preferences) => void;
}) {
  const [revision, changed] = createSignal(0);
  const [failedControls, setFailedControls] = createSignal<Record<string, boolean>>({});
  function openControl(control: NonNullable<Preferences["controls"]>[number]) {
    const [pending, setPending] = createSignal<string>();
    const [failure, setFailure] = createSignal<string>();
    const choices = control.choices ?? [];
    options.dialogs.open({
      kind: "choices", id: SUBTITLE_SETTINGS_CHOICE, title: control.label,
      get items() {
        const current = options.preferences()?.preferences ?? {};
        return choices.map(choice => {
          const id = String(choice.value);
          return {
            id, label: choice.label, description: choice.description,
            value: captionPreferenceValue(current, control.id, choices) === choice.value ? "✓" : "",
            pending: pending() === id,
            disabled: Boolean(pending()),
            error: failure() === id ? subtitlePreferenceError : undefined,
            run: async () => {
              const previous = options.preferences();
              if (!previous || pending()) return;
              const key = options.scope();
              const preferences = { ...previous.preferences, [control.id]: choice.value };
              if (control.id === "subtitle_mode") preferences.subtitles_enabled = choice.value !== "never";
              const optimistic = { ...previous, preferences };
              setFailure(undefined); setPending(id);
              setFailedControls(current => ({ ...current, [control.id]: false }));
              options.adopt(optimistic);
              options.styleChanged?.(optimistic);
              try {
                const receipt = await options.request<Preferences>(options.path(), "PUT", { revision: previous.revision, preferences });
                if (options.scope() === key && options.preferences() === optimistic) {
                  options.adopt(receipt);
                  options.styleChanged?.(receipt);
                }
              } catch (error) {
                if (options.scope() === key && options.preferences() === optimistic) {
                  options.adopt(previous);
                  options.styleChanged?.(previous);
                  if (!(error instanceof DOMException && error.name === "AbortError")) {
                    setFailure(id);
                    setFailedControls(current => ({ ...current, [control.id]: true }));
                  }
                }
              } finally {
                setPending(undefined);
                changed(value => value + 1);
              }
            },
          };
        });
      },
    });
  }

  function automaticPolicy(): Item {
    return {
      id: "automatic-subtitle-timing",
      label: "Automatic subtitle timing",
      description: "Adjusts matching subtitles while you watch. Manual changes take priority.",
      get value() {
        revision();
        const state = options.playback?.()?.state;
        return state?.automaticOptIn ? state.status === "manual" ? "Auto paused" : "Session only" : "Off";
      },
      get disabled() { revision(); return !options.playback?.()?.state?.automaticOptIn; },
      chevron: true,
      run: () => {
        const visit = options.playback?.();
        if (!visit?.state?.automaticOptIn) return;
        const scope = options.scope();
        options.dialogs.open({
          kind: "choices", title: "Automatic subtitle timing", id: SUBTITLE_SETTINGS_CHOICE,
          items: [{ id: "off", label: "Off", run: () => {
            if (options.scope() !== scope) return;
            visit.disableAuto();
            try { localStorage.setItem(automaticPolicyKey(scope), "off"); } catch { /* storage is optional */ }
            changed(value => value + 1);
            options.dialogs.close();
          } }],
        });
      },
    };
  }

  return (pref?: Preferences): Item[] => {
    const descriptors = pref?.controls?.filter(control => (control.group === "subtitles" ||
      control.id === "subtitle_mode" || control.id === "subtitles_enabled") && control.choices?.length) ?? [];
    const controlRows = (ids: string[], section: SubtitleSettingsGroup) => ids.flatMap(id => {
      const control = descriptors.find(descriptor => descriptor.id === id);
      if (!control) return [];
      return [{
        id, section, label: id === "subtitle_mode" || id === "subtitles_enabled" ? "Show subtitles" : control.label,
        description: control.description, chevron: true,
        get error() { return failedControls()[id] ? subtitlePreferenceError : undefined; },
        get value() {
          const value = captionPreferenceValue(options.preferences()?.preferences ?? pref?.preferences ?? {}, id, control.choices);
          return control.choices?.find(choice => choice.value === value)?.label ?? (value == null ? "Default" : "Custom");
        },
        run: () => openControl(control),
      }];
    });
    const language = controlRows(subtitleLanguageFields.filter(id => id !== "subtitles_enabled" ||
      !descriptors.some(control => control.id === "subtitle_mode")), "Language");
    const appearance = controlRows(subtitleAppearanceFields, "Appearance");
    const policy = automaticPolicy();
    policy.section = "Synchronization";
    const note: Item = {
      id: "subtitle-timing-availability", passive: true, get label() {
        const playback = options.playback?.();
        const state = playback?.state;
        const policy = automaticPreference(options.scope());
        if (!playback) return "Open a video to adjust timing.";
        if (state?.status === "manual" && state.automaticOptIn) return "Auto paused for this playback.";
        if (!state?.autoAvailable) return state?.reason ?? "Automatic timing unavailable";
        return policy === false && !state.automaticOptIn ? "Preference Off · Auto-sync is experimental." : "Auto-sync is experimental.";
      }, run: () => {},
    };
    const playback = options.playback?.();
    const live: Item[] = !playback ? [] : [
      { id: "settings-subtitle-sync", label: "Subtitle sync", chevron: true, get disabled() { return !options.playback?.()?.state; },
        get description() { const current = options.playback?.(); const state = current?.state;
          return (state?.status === "manual" ? `${state.label} · Auto paused` : state?.label) ??
          (current?.selected ? "Subtitle timing unavailable for this track" : "Select subtitles first"); }, run: playback.adjust },
      { id: "settings-audio-sync", label: "Audio sync", disabled: true, description: "Audio timing unavailable here", run: () => {} },
    ];
    return [
      ...(!language.length ? [{ id: "subtitle-preferences-retry", section: "Language" as const, label: "Try again", description: "Couldn't load subtitle settings.", run: options.retry }] : language),
      ...(!appearance.length ? [{ id: "subtitle-appearance-unavailable", section: "Appearance" as const, passive: true, label: "Subtitle appearance controls unavailable", run: () => {} }] : appearance),
      policy, note, ...live,
    ];
  };
}
