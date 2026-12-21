import type { PlayerTrack, PlayerTracks } from "../../../vendor/video/src/types";
import { normalizeRokuTracks, type RokuTrack } from "../../../roku/src/roku/tracks";

export interface RokuTrackEvent {
  readonly audio?: unknown;
  readonly text?: unknown;
  readonly selectedAudioId?: string | null;
  readonly selectedTextId?: string | null;
}

function pickerTrack(track: RokuTrack): PlayerTrack {
  return {
    id: track.id,
    label: track.label,
    ...(track.language ? { language: track.language } : {}),
    available: true,
  };
}

export function tracksFromRokuTracks(snapshot: RokuTrackEvent | undefined): PlayerTracks {
  const audio = normalizeRokuTracks(snapshot?.audio, "audio").map(pickerTrack);
  const text = normalizeRokuTracks(snapshot?.text, "text").map(pickerTrack);
  const selectedAudioId = snapshot?.selectedAudioId ?? null;
  const selectedTextId = snapshot?.selectedTextId ?? null;
  return {
    audio,
    text,
    selectedAudioId: selectedAudioId && audio.some(track => track.id === selectedAudioId) ? selectedAudioId : null,
    selectedTextId: selectedTextId && text.some(track => track.id === selectedTextId)
      ? selectedTextId
      : null,
  };
}

export function tracksFromRokuMetadata(input: {
  readonly audio?: unknown;
  readonly text?: unknown;
  readonly selectedAudioId?: string | null;
  readonly selectedTextId?: string | null;
}): PlayerTracks {
  return tracksFromRokuTracks(input);
}
