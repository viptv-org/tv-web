import { mediaLanguage } from "../../../../vendor/video/src/primitives";
import type { PlayerTracks } from "../../../../vendor/video/src/types";

const normalized = (language: string) => mediaLanguage(language.trim().toLowerCase());

export function rememberedAudioTrackId(tracks: PlayerTracks, language: string | undefined): string | undefined {
  if (!language?.trim()) return undefined;
  const wanted = normalized(language);
  const playing = tracks.audio.find(track => track.id === tracks.selectedAudioId);
  if (playing?.language && normalized(playing.language) === wanted) return undefined;
  return tracks.audio.find(track =>
    track.available && track.delivery !== "server" && track.language && normalized(track.language) === wanted)?.id;
}
