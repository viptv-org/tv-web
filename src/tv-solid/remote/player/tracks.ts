import type { Accessor, Setter } from "solid-js";
import type { RemotePlayback, SoundRecoveryState } from "../playback";
import type { Overlay } from "../app-types";
import type { Preferences } from "../types";
import type { ScopedRequest } from "../feature-ports";
import { audioTrackLabel, subtitleTrackLabel } from "../track-label";
import { formatSubtitleOffset } from "./provider-subtitles";

interface CaptionOverride {leaseId: string; appearance: {font_scale: number; text_color: string; background_color: string; edge_style?: string; lift?: number}}
export function createTrackPicker(options: {
  player: Pick<RemotePlayback, "tracks" | "selectTrack" | "leaseId" | "providerSubtitleSupport" | "providerSubtitles" | "selectProviderSubtitle" | "providerSubtitleSelected" | "providerSubtitleTiming" | "providerSubtitleDelay" | "adjustProviderSubtitle" | "resetProviderSubtitle"> & { providerSubtitleAutoOffset?: number | null }; roku: boolean;
  selection: {column: Setter<number>; row: Setter<number>};
  tracksEnabled?: Accessor<boolean>;
  sound?: { available: Accessor<boolean>; state: Accessor<SoundRecoveryState>; fix: () => void; cancel: () => void };
  dialogs: {current: Accessor<Overlay | undefined>; open: (value: Overlay) => void; replace: (value: Overlay) => void; close: () => void};
  subtitle: {enabled: Accessor<boolean>; current: Accessor<Preferences | undefined>; adopt: (value: Preferences | undefined) => void;
    request: ScopedRequest; path: Accessor<string>; override: (value: CaptionOverride) => void};
}) {
  const {player, roku: isRokuUi} = options;
  const {column: setTrackColumn, row: setChoice} = options.selection;
  const {current: overlay, open: openOverlay, replace: replaceOverlay, close: closeOverlay} = options.dialogs;
  const {current: preferences, adopt: setPreferences, request: call, override: setCaptionOverride} = options.subtitle;
  async function scopedChoice(work: () => Promise<unknown>) {
    const current = overlay(), lease = player.leaseId;
    await work();
    if (overlay() === current && player.leaseId === lease) closeOverlay();
  }
  function openTracks(focusSound = false) {
    const sound = options.sound?.available() ? options.sound : undefined;
    const fixing = sound?.state() === "fixing";
    const tracksEnabled = options.tracksEnabled?.() !== false;
    const soundItems = !sound ? [] : fixing
      ? [{ id: "fix-sound", label: "Fixing sound…", run: () => {} },
         { id: "cancel-sound", label: "Cancel", run: sound.cancel }]
      : [{ id: "fix-sound", label: "Fix missing sound", run: sound.fix }];
    const replace = focusSound && overlay()?.kind === "tracks";
    setTrackColumn(0);
    const show = replace ? replaceOverlay : openOverlay;
    show({
      kind: "tracks",
      title: "Audio & subtitles",
      columns: [
        {
          title: "Audio",
          items: [
            ...(!fixing && tracksEnabled ? player.tracks.audio
            .filter(
              (track) =>
                track.selectable === true && track.supported !== false,
            )
            .map((track, index) => ({
              id: `audio-${track.input_index}`,
              label: audioTrackLabel(track, index + 1),
              value: track.selected ? "✓" : "",
              run: async () => {
                await player.selectTrack("audio", track.input_index);
                closeOverlay();
              },
            })) : []),
            ...soundItems,
          ],
        },
        {
          title: "Subtitles",
          items: [
            ...(player.providerSubtitleSupport ? [{
              id: "provider-subtitles", label: "Find provider subtitles", value: player.providerSubtitleSelected ? "✓" : "",
              run: async () => {
                const current = overlay(), lease = player.leaseId;
                const candidates = await player.providerSubtitles();
                if (overlay() !== current || player.leaseId !== lease) return;
                replaceOverlay({ kind: "tracks", title: "Provider subtitles", columns: [{ title: "Subtitles", items: [
                  { id: "provider-off", label: "Off", value: player.providerSubtitleSelected ? "" : "✓", run: () => scopedChoice(() => player.selectProviderSubtitle(null)) },
                  ...candidates.map(candidate => ({ id: candidate.id, label: candidate.label, value: player.providerSubtitleSelected === candidate.id ? "✓" : "", run: () => scopedChoice(() => player.selectProviderSubtitle(candidate)) })),
                ] }] }); setTrackColumn(0); setChoice(0);
              },
            }] : []),
            ...(player.providerSubtitleSelected ? [{
              id: "provider-timing",
              label: `Subtitle timing (${player.providerSubtitleDelay > 0 ? "+" : ""}${player.providerSubtitleDelay.toFixed(1)} s)`,
              value: player.providerSubtitleAutoOffset != null && player.providerSubtitleTiming === "Automatic timing (prototype)"
                ? `Auto ${formatSubtitleOffset(player.providerSubtitleAutoOffset)}`
                : player.providerSubtitleTiming === "Checking automatic timing" ? "Syncing…"
                  : player.providerSubtitleTiming === "Manual timing" ? formatSubtitleOffset(player.providerSubtitleDelay) : "",
              run: async () => {
                const openTiming = (keepChoice?: number) => {
                  const auto = player.providerSubtitleAutoOffset;
                  const delay = player.providerSubtitleDelay;
                  const heading = player.providerSubtitleTiming === "Automatic timing (prototype)" && auto != null
                    ? `${player.providerSubtitleTiming} (${formatSubtitleOffset(auto)})`
                    : player.providerSubtitleTiming === "Manual timing"
                      ? `Manual timing (${formatSubtitleOffset(delay)})`
                      : player.providerSubtitleTiming ?? "Subtitle timing";
                  const step = async (work: () => Promise<unknown>, rowIndex: number) => {
                    const current = overlay(), lease = player.leaseId;
                    await work();
                    if (overlay() === current && player.leaseId === lease) openTiming(rowIndex);
                  };
                  const roundTenth = (value: number) => Math.round(value * 10) / 10;
                  replaceOverlay({ kind: "tracks", title: "Subtitle timing", columns: [{ title: heading, items: [
                    { id: "subtitle-earlier", label: "Earlier by 0.5 s", value: formatSubtitleOffset(roundTenth(delay - 0.5)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay - 0.5)), 0) },
                    { id: "subtitle-later", label: "Later by 0.5 s", value: formatSubtitleOffset(roundTenth(delay + 0.5)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay + 0.5)), 1) },
                    { id: "subtitle-earlier-fine", label: "Earlier by 0.1 s", value: formatSubtitleOffset(roundTenth(delay - 0.1)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay - 0.1)), 2) },
                    { id: "subtitle-later-fine", label: "Later by 0.1 s", value: formatSubtitleOffset(roundTenth(delay + 0.1)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay + 0.1)), 3) },
                    { id: "subtitle-earlier-coarse", label: "Earlier by 1.0 s", value: formatSubtitleOffset(roundTenth(delay - 1.0)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay - 1.0)), 4) },
                    { id: "subtitle-later-coarse", label: "Later by 1.0 s", value: formatSubtitleOffset(roundTenth(delay + 1.0)), run: () => step(() => player.adjustProviderSubtitle(roundTenth(delay + 1.0)), 5) },
                    { id: "subtitle-reset", label: "Reset automatic timing", value: "0.0 s", run: () => step(() => player.resetProviderSubtitle(), 6) },
                  ] }] });
                  setTrackColumn(0);
                  setChoice(keepChoice ?? 0);
                };
                openTiming(0);
              },
            }] : []),
            ...(player.tracks.subtitlesSupported
              ? [
                  {
                    id: "off",
                    label: "Off",
                    value: !player.providerSubtitleSelected && player.tracks.text.every((track) => !track.selected)
                      ? "✓"
                      : "",
                    run: async () => {
                      await player.selectTrack("text", null);
                      closeOverlay();
                    },
                  },
                ]
              : []),
            ...player.tracks.text
              .filter(
                (track) =>
                  track.selectable === true && track.supported !== false,
              )
              .map((track, index) => ({
                id: `text-${track.input_index}`,
                label: subtitleTrackLabel(track, index + 1),
                value: track.selected ? "✓" : "",
                run: async () => {
                  await player.selectTrack("text", track.input_index);
                  closeOverlay();
                },
              })),
          ],
        },
        ...(options.subtitle.enabled()
          ? [
              {
                title: "Subtitle size",
                items: (
                  preferences()?.controls?.find(
                    (control) => control.id === "subtitle_font_scale",
                  )?.choices ?? []
                ).filter(option => !isRokuUi || Number(option.value) <= 1.25).map((option) => ({
                  id: String(option.value),
                  label: option.label,
                  value:
                    preferences()?.preferences.subtitle_font_scale ===
                    option.value
                      ? "✓"
                      : "",
                  run: async () => {
                    const previous = preferences()!;
                    const leaseId = player.leaseId;
                    const receipt = await call<Preferences>(
                      options.subtitle.path(),
                      "PUT",
                      {
                        revision: previous.revision,
                        preferences: {
                          ...previous.preferences,
                          subtitle_font_scale: option.value,
                        },
                      },
                    );
                    setPreferences(receipt);
                    const p = receipt.preferences;
                    if (
                      leaseId &&
                      player.leaseId === leaseId &&
                      typeof p.subtitle_font_scale === "number" &&
                      typeof p.subtitle_text_color === "string" &&
                      typeof p.subtitle_background_color === "string"
                    ) {
                      setCaptionOverride({
                        leaseId,
                        appearance: {
                          font_scale: p.subtitle_font_scale,
                          text_color: p.subtitle_text_color,
                          background_color: p.subtitle_background_color,
                          ...(typeof p.subtitle_edge_style === "string" ? { edge_style: p.subtitle_edge_style } : {}),
                          ...(typeof p.subtitle_lift === "number" ? { lift: p.subtitle_lift } : {}),
                        },
                      });
                    }
                    closeOverlay();
                  },
                })),
              },
            ]
          : []),
      ].filter((column) => column.items.length && ((!fixing && tracksEnabled) || column.title === "Audio")),
    });
    const modal = overlay();
    if (modal?.kind === "tracks")
      setChoice(
        Math.max(
          0,
          modal.columns[0]?.items.findIndex((item) => focusSound
            ? item.id === (fixing ? "cancel-sound" : "fix-sound")
            : item.value === "✓") ?? 0,
        ),
      );
  }
  return openTracks;
}
