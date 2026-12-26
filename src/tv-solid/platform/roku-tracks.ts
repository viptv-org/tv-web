import type { PlayerTrack, PlayerTracks } from "../../../vendor/video/src/types";
import type { RokuTrack } from "../../../roku/src/roku/tracks";

export interface RokuTrackSnapshot {
  readonly audio?: readonly RokuTrack[];
  readonly text?: readonly RokuTrack[];
  readonly selectedAudioId?: string | null;
  readonly selectedTextId?: string | null;
}

function pickerTrack(track: RokuTrack): PlayerTrack & { channels?: number } {
  return {
    id: track.id,
    label: track.label,
    ...(track.language ? { language: track.language } : {}),
    ...(track.codec ? { codec: track.codec } : {}),
    ...(track.channels ? { channels: track.channels } : {}),
    available: true,
  };
}

export function tracksFromRokuTracks(snapshot: RokuTrackSnapshot | undefined): PlayerTracks {
  const audio = (snapshot?.audio ?? []).map(pickerTrack);
  const text = (snapshot?.text ?? []).map(pickerTrack);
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
