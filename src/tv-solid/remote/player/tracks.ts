import { batch, createEffect, createSignal, type Accessor, type Setter } from "solid-js";
import type { RemotePlayback, SoundRecoveryState } from "../playback";
import type { Item, Overlay } from "../app-types";
import type { Preferences } from "../types";
import type { ScopedRequest, WithSessionAuthority } from "../feature-ports";
import { audioTrackLines, languageName, subtitleTrackLines } from "../track-label";
import type { ProviderSubtitle } from "./provider-subtitles";
import { createTimingOverlay, itemCanFocus, timingActionEnabled } from "./timing-overlay";
import { captionPreferenceValue, subtitleAppearanceFields, subtitlePreferenceError } from "./subtitle-style-controls";
import { formatSubtitleOffset, type SubtitleSyncUiState } from "./subtitle-timing";
import { isRokuRuntime } from "../roku-runtime";

interface CaptionOverride { leaseId: string; appearance: NonNullable<RemotePlayback["subtitleAppearance"]> }
type TrackPanel = Extract<Overlay, { kind: "tracks" }>;
type TrackPlayer = Pick<RemotePlayback, "tracks" | "selectTrack" | "leaseId" | "providerSubtitleSupport" | "providerSubtitles" |
  "selectProviderSubtitle" | "providerSubtitleSelected" | "providerSubtitle" | "subtitleTiming" | "runSubtitleTiming">;
type Discovering = { status: "idle" | "loading" | "failed" | "ready"; releases: ProviderSubtitle[] };

const quiet = (id: string, label: string): Item => ({ id, label, passive: true, run: () => {} });
const heading = (id: string, label: string): Item => ({ id, label, heading: true, run: () => {} });
const trackError = "Couldn't select this track. Try again.";
export function createTrackPicker(options: {
  player: TrackPlayer;
  roku: boolean;
  selection: { column: Setter<number>; row: Setter<number>; currentColumn?: Accessor<number>; currentRow?: Accessor<number> };
  tracksEnabled?: Accessor<boolean>;
  withSessionAuthority?: WithSessionAuthority;
  revision?: Accessor<unknown>;
  timing?: Accessor<SubtitleSyncUiState | undefined>;
  sound?: { available: Accessor<boolean>; state: Accessor<SoundRecoveryState>; fix: () => void; cancel: () => void };
  dialogs: { current: Accessor<Overlay | undefined>; open: (value: Overlay, child?: boolean) => void; replace: (value: Overlay) => void; close: () => void; parent?: () => boolean };
  subtitle: { enabled: Accessor<boolean>; current: Accessor<Preferences | undefined>; adopt: (value: Preferences | undefined) => void;
    request: ScopedRequest; path: Accessor<string>; override: (value: CaptionOverride) => void; settings?: () => void };
}) {
  const { player, selection, dialogs, subtitle } = options;
  const [discovery, setDiscovery] = createSignal<Discovering>({ status: "idle", releases: [] });
  const [expandedLanguage, setExpandedLanguage] = createSignal<string>();
  const [expandedStyle, setExpandedStyle] = createSignal<string>();
  const [pending, setPending] = createSignal<string>();
  const [failed, setFailed] = createSignal<string>();
  let panel: TrackPanel | undefined;
  let discoveredLease: string | undefined;
  const timingChoices = new Map<string, number>();

  let restoreSettings = false;
  const timing = () => options.timing?.() ?? player.subtitleTiming;
  if (selection.currentColumn && selection.currentRow) {
    let previous: { panel: TrackPanel; column: number; row: number; ids: string[] } | undefined;
    let deferredPanel: TrackPanel | undefined;
    const [readyPanel, setReadyPanel] = createSignal<TrackPanel | undefined>();
    createEffect(() => {
      const open = dialogs.current();
      if (open?.kind !== "tracks") {
        previous = undefined;
        deferredPanel = undefined;
        setReadyPanel(undefined);
        return;
      }
      if (isRokuRuntime && readyPanel() !== open) {
        if (deferredPanel !== open) {
          deferredPanel = open;
          setTimeout(() => {
            if (dialogs.current() === open) setReadyPanel(open);
          }, 0);
        }
        return;
      }
      const column = selection.currentColumn!();
      const row = selection.currentRow!();
      const ids = (column === 3 ? open.footer : open.columns[column]?.items ?? []).map(item => item.id);
      const before = previous;
      previous = { panel: open, column, row, ids };
      if (!before || before.panel !== open || before.column !== column || before.row !== row || before.ids[row] === ids[row]) return;
      const next = ids.indexOf(before.ids[row]);
      if (next >= 0) {
        previous.row = next;
        selection.row(next);
      }
    });
  }

  function selectRow(column: number, row: number) {
    batch(() => {
      selection.column(column);
      selection.row(row);
    });
  }

  function focus(column: number, id?: string) {
    const items = column === 3 ? panel?.footer : panel?.columns[column]?.items;
    const index = items?.findIndex(item => item.id === id) ?? -1;
    selectRow(column, Math.max(0, index >= 0 ? index : items?.findIndex(itemCanFocus) ?? 0));
  }

  async function discover() {
    if (discovery().status === "loading") return;
    const target = panel, lease = player.leaseId;
    const focusStillOnDiscovery = () => selection.currentColumn?.() === 1 &&
      panel?.columns[1].items[selection.currentRow?.() ?? -1]?.id === "provider-subtitles";
    setDiscovery({ status: "loading", releases: [] });
    try {
      const releases = await player.providerSubtitles();
      if (target !== panel || lease !== player.leaseId || dialogs.current() !== target) return;
      const placeFocus = focusStillOnDiscovery();
      setDiscovery({ status: "ready", releases });
      if (placeFocus) focus(1, releases.length ? `language-${languageName(releases[0].language) ?? "Other languages"}` : "off");
      if (player.providerSubtitleSelected) {
        const selected = releases.find(release => release.id === player.providerSubtitleSelected);
        if (selected) setExpandedLanguage(languageName(selected.language) ?? "Other languages");
      }
    } catch {
      if (target === panel && lease === player.leaseId && dialogs.current() === target) setDiscovery({ status: "failed", releases: [] });
    }
  }

  async function choose(id: string, work: () => Promise<void>) {
    if (pending()) return;
    const target = panel;
    batch(() => { setPending(id); setFailed(undefined); });
    try { await (options.withSessionAuthority ? options.withSessionAuthority(work) : work()); }
    catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (panel === target && dialogs.current() === target) setFailed(id);
    }
    finally { if (panel === target) setPending(undefined); }
  }

  function candidateRow(release: ProviderSubtitle, ordinal: number, language: string, ambiguousLabel: boolean): Item {
    const [name, ...suffix] = release.label.split(" · ");
    const source = release.provider ?? release.provider_label ?? (languageName(name) === language ? suffix.join(" · ") : "");
    const sameLanguage = languageName(name) === language && (suffix.length > 0 || !source);
    const primary = release.release_label || (sameLanguage ? source || release.label : release.label);
    const label = ambiguousLabel ? (!release.release_label && sameLanguage ? `Release ${ordinal + 1}` : `${primary} · Release ${ordinal + 1}`) : primary;
    return {
      id: release.id, label, indent: true,
      description: [language, source === label ? undefined : source, release.sdh ? "SDH" : undefined, release.forced ? "Forced" : undefined].filter(Boolean).join(" · "),
      pending: pending() === release.id,
      error: failed() === release.id ? trackError : undefined,
      value: player.providerSubtitleSelected === release.id ? "✓" : "",
      run: () => choose(release.id, () => player.selectProviderSubtitle(release)),
    };
  }

  function subtitleItems(): Item[] {
    const tracksEnabled = options.tracksEnabled?.() !== false;
    const selected = player.providerSubtitleSelected;
    const text = player.tracks.text;
    const state = discovery();
    const releases = state.releases.slice();
    const current = player.providerSubtitle;
    if (current && !releases.some(release => release.id === current.id)) releases.unshift(current);
    const byLanguage = new Map<string, ProviderSubtitle[]>();
    for (const release of releases) {
      const language = languageName(release.language) ?? "Other languages";
      const list = byLanguage.get(language) ?? [];
      list.push(release);
      byLanguage.set(language, list);
    }
    const list: Item[] = [
      {
        id: "off", label: "Off", value: !selected && text.every(track => !track.selected) ? "✓" : "",
        disabled: !tracksEnabled && !selected, pending: pending() === "off", error: failed() === "off" ? trackError : undefined,
        run: () => choose("off", () => selected ? player.selectProviderSubtitle(null) : player.selectTrack("text", null)),
      },
      heading("embedded-heading", "Embedded tracks"),
      ...(!text.length ? [quiet("embedded-empty", "No embedded subtitle tracks")] : text.map((track, index) => {
        const id = `text-${track.input_index}`;
        return {
          id, ...subtitleTrackLines(track, index + 1), value: !selected && track.selected ? "✓" : "",
          disabled: !tracksEnabled || track.selectable !== true || track.supported === false, pending: pending() === id,
          error: failed() === id ? trackError : undefined,
          run: () => choose(id, () => player.selectTrack("text", track.input_index)),
        };
      })),
      heading("provider-heading", "Provider subtitles"),
    ];
    if (!player.providerSubtitleSupport || !tracksEnabled) {
      list.push(quiet("provider-unavailable", "Provider subtitles unavailable"));
      return list;
    }
    if (state.status !== "ready") list.push({
      id: "provider-subtitles",
      label: state.status === "loading" ? "Finding subtitles…" : state.status === "failed" ? "Try again" : "Find provider subtitles",
      pending: state.status === "loading", disabled: state.status === "loading",
      error: state.status === "failed" ? "Couldn't find subtitles. Try again." : undefined, run: discover,
    });
    else if (!state.releases.length) list.push(quiet("provider-empty", "No provider subtitles found"));
    for (const [language, choices] of byLanguage) {
      const id = `language-${language}`;
      const expanded = language === expandedLanguage();
      list.push({
        id, label: language, chevron: true, description: `${choices.length} ${choices.length === 1 ? "release" : "releases"}`,
        run: () => {
          setExpandedLanguage(expanded ? undefined : language);
          focus(1, expanded ? id : choices.find(release => release.id === selected)?.id ?? choices[0].id);
        },
      });
      if (expanded) list.push(...choices.map((release, index) => candidateRow(
        release, index, language, choices.some(other => other !== release && (other.release_label ?? other.label) === (release.release_label ?? release.label)),
      )));
    }
    return list;
  }

  function audioItems(): Item[] {
    const tracks = player.tracks.audio;
    const sound = options.sound?.available() ? options.sound : undefined;
    const fixing = sound?.state() === "fixing";
    const items: Item[] = tracks.length < 2 ? [] : tracks.map((track, index) => {
      const id = `audio-${track.input_index}`;
      return {
        id, ...audioTrackLines(track, index + 1), value: track.selected ? "✓" : "",
        disabled: fixing || options.tracksEnabled?.() === false || track.selectable !== true || track.supported === false,
        pending: pending() === id, error: failed() === id ? trackError : undefined,
        run: () => choose(id, () => player.selectTrack("audio", track.input_index)),
      };
    });
    if (sound) items.push(
      { id: "fix-sound", label: fixing ? "Fixing sound…" : "Fix missing sound", pending: fixing, disabled: fixing, run: sound.fix },
      ...(fixing ? [{ id: "cancel-sound", label: "Cancel", run: sound.cancel }] : []),
    );
    if (tracks.length < 2) items.push(quiet("default-audio", "Default audio"));
    return items;
  }

  function setAppearance(pref: Preferences, leaseId: string | undefined) {
    const p = pref.preferences;
    if (leaseId && player.leaseId === leaseId && typeof p.subtitle_font_scale === "number" &&
        typeof p.subtitle_text_color === "string" && typeof p.subtitle_background_color === "string") {
      subtitle.override({ leaseId, appearance: { font_scale: p.subtitle_font_scale, text_color: p.subtitle_text_color,
        background_color: p.subtitle_background_color,
        ...(typeof p.subtitle_edge_style === "string" ? { edge_style: p.subtitle_edge_style } : {}),
        ...(typeof p.subtitle_lift === "number" ? { lift: p.subtitle_lift } : {}) } });
    }
  }
  async function saveAppearance(field: string, value: string | number | boolean | null) {
    const previous = subtitle.current();
    if (!previous) throw new Error(subtitlePreferenceError);
    const lease = player.leaseId;
    const path = subtitle.path();
    const optimistic = { ...previous, preferences: { ...previous.preferences, [field]: value } };
    subtitle.adopt(optimistic);
    setAppearance(optimistic, lease);
    try {
      const receipt = await subtitle.request<Preferences>(path, "PUT", { revision: previous.revision, preferences: optimistic.preferences });
      if (subtitle.current() === optimistic) {
        subtitle.adopt(receipt);
        setAppearance(receipt, lease);
      }
    } catch (error) {
      if (subtitle.current() === optimistic) {
        subtitle.adopt(previous);
        setAppearance(previous, lease);
      }
      throw error;
    }
  }

  function styleItems(): Item[] {
    const pref = subtitle.current();
    if (!pref) return [quiet("style-unread", "Subtitle appearance unavailable")];
    if (!subtitle.enabled()) return [quiet("style-unavailable", "Style unavailable for these subtitles")];
    const items = subtitleAppearanceFields.flatMap(field => {
      const control = pref.controls?.find(item => item.id === field);
      if (!control?.choices?.length) return [];
      const expanded = expandedStyle() === field;
      const value = captionPreferenceValue(pref.preferences, field, control.choices);
      const current = control.choices.find(choice => choice.value === value);
      const parent: Item = {
        id: field, label: control.label, value: current?.label ?? "Custom", chevron: true,
        run: () => {
          setExpandedStyle(expanded ? undefined : field);
          focus(2, expanded ? field : `${field}:${current?.value ?? control.choices![0].value}`);
        },
      };
      return [parent, ...(expanded ? control.choices.map((choice): Item => {
        const id = `${field}:${choice.value}`;
        return {
          id, label: choice.label, value: value === choice.value ? "✓" : "", indent: true,
          pending: pending() === id, error: failed() === id ? subtitlePreferenceError : undefined,
          run: () => choose(id, () => saveAppearance(field, choice.value)),
        };
      }) : [])];
    });
    return items.length ? items : [quiet("style-empty", "No subtitle appearance controls")];
  }

  function footer(): Item[] {
    const state = timing();
    const hasSubtitle = player.providerSubtitleSelected || player.tracks.text.some(track => track.selected);
    return [
      { id: "subtitle-sync", label: "Subtitle sync", disabled: !state,
        description: state ? state.label + (state.effectiveDelaySeconds !== null && !["applied", "manual"].includes(state.status)
          ? ` · ${formatSubtitleOffset(state.effectiveDelaySeconds)}` : "") :
          hasSubtitle ? "Subtitle timing unavailable for this track" : "Select subtitles first", run: openTiming },
      { id: "audio-sync", label: "Audio sync", disabled: true, description: "Audio timing unavailable here", run: () => {} },
      { id: "subtitle-settings", label: "Subtitles & audio settings", chevron: true, disabled: !subtitle.settings,
        run: () => { restoreSettings = true; subtitle.settings?.(); } },
    ];
  }

  function openTiming() {
    if (!timing()) return;
    const key = `${player.leaseId}:${player.providerSubtitleSelected ?? player.tracks.text.find(track => track.selected)?.input_index}`;
    const next = createTimingOverlay({
      state: timing,
      run: (action, step) => { void player.runSubtitleTiming(action, step); },
      close: () => {
        timingChoices.clear();
        timingChoices.set(key, selection.currentRow?.() ?? 0);
        if (!dialogs.parent?.() && panel) dialogs.replace(panel);
        focus(3, "subtitle-sync");
      },
    });
    dialogs.open(next, true);
    const index = timingChoices.get(key) ?? 0;
    selection.row(timingActionEnabled(timing(), index) ? index : 0);
  }

  function collapse() {
    const style = expandedStyle();
    const language = expandedLanguage();
    if (style) { setExpandedStyle(undefined); focus(2, style); return true; }
    if (language) { setExpandedLanguage(undefined); focus(1, `language-${language}`); return true; }
    return false;
  }

  let prewarmed = false;
  function prewarmTrackItems() {
    if (prewarmed || !player.leaseId) return;
    prewarmed = true;
    setTimeout(() => {
      try { audioItems(); subtitleItems(); styleItems(); footer(); } catch { /* prewarm only */ }
    }, 0);
  }

  function openTracks(focusSound = false) {
    const existing = Boolean(panel && dialogs.current() === panel);
    if (discoveredLease !== player.leaseId || !existing && discovery().status === "loading") {
      discoveredLease = player.leaseId;
      setDiscovery({ status: "idle", releases: [] });
    }
    if (!existing) {
      setExpandedStyle(undefined);
      const language = player.providerSubtitle && languageName(player.providerSubtitle.language);
      setExpandedLanguage(language);
      setPending(undefined);
      setFailed(undefined);
      panel = {
        kind: "tracks", title: "Audio & subtitles",
        get columns() {
          options.revision?.();
          return [
            { title: "Audio", items: audioItems() },
            { title: "Subtitles", items: subtitleItems() },
            { title: "Subtitle style", items: styleItems() },
          ];
        },
        get footer() { options.revision?.(); return footer(); },
        close: () => {
          if (options.sound?.state() === "fixing") options.sound.cancel();
          else dialogs.close();
        },
        back: collapse,
      };
      dialogs.open(panel);
    }
    if (focusSound) {
      const tracks = player.tracks.audio;
      const base = tracks.length < 2 ? 0 : tracks.length;
      selectRow(0, options.sound?.available() ? base + (options.sound.state() === "fixing" ? 1 : 0) : 0);
    } else if (restoreSettings) {
      restoreSettings = false;
      selectRow(3, 2);
    } else if (options.sound?.available() && !player.tracks.audio.length && !player.tracks.text.length && !player.providerSubtitleSelected) {
      selectRow(0, 0);
    } else if (player.providerSubtitleSelected) {
      const selected = player.providerSubtitleSelected;
      const targetPanel = panel;
      if (!isRokuRuntime) {
        focus(1, selected);
      } else {
        selectRow(1, 0);
        setTimeout(() => {
          if (panel !== targetPanel || dialogs.current() !== targetPanel) return;
          if (selection.currentColumn?.() !== 1 || selection.currentRow?.() !== 0) return;
          focus(1, player.providerSubtitleSelected ?? selected);
        }, 0);
      }
    } else {
      const selected = player.tracks.text.findIndex(track => track.selected);
      selectRow(1, selected >= 0 ? 2 + selected : 0);
    }
  }
  return Object.assign(openTracks, { openTiming, prewarmTrackItems });
}
