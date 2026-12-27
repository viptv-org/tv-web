import type { PlayerTracks } from "../../../../vendor/video/src/types";

const FIELD_SEPARATOR = "\u001f";
const ENTRY_SEPARATOR = "\u001e";
const PART_SEPARATOR = "\u001d";

function trackKey(track: PlayerTracks["audio"][number]) {
  return [
    track.id,
    track.label,
    track.language ?? "",
    track.codec ?? "",
    track.available ? "1" : "0",
  ].join(FIELD_SEPARATOR);
}

export function tracksRevisionKey(tracks: PlayerTracks | undefined, providerSubtitleSelected?: string | null): string {
  if (!tracks) return "";
  return [
    tracks.selectedAudioId ?? "",
    tracks.selectedTextId ?? "",
    providerSubtitleSelected ?? "",
    tracks.audio.map(trackKey).join(ENTRY_SEPARATOR),
    tracks.text.map(trackKey).join(ENTRY_SEPARATOR),
  ].join(PART_SEPARATOR);
}
