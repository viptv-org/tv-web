import { mediaLanguage } from "../../../vendor/video/src/primitives";

export type RokuTrackKind = "audio" | "text";

export type RokuTrack = {
  id: string;
  name: string;
  label: string;
  language?: string;
  description?: string;
  codec?: string;
  channels?: number;
  type?: string;
};

const UNKNOWN_LANGUAGE = /^(und|unknown|undefined|audio|video|subtitle|text)$/i;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function read(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function language(value: unknown): string | undefined {
  const code = text(value);
  return code && !UNKNOWN_LANGUAGE.test(code) ? code : undefined;
}

export function normalizeRokuTracks(value: unknown, kind: RokuTrackKind): RokuTrack[] {
  if (!Array.isArray(value)) return [];
  const tracks: RokuTrack[] = [];
  value.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const record = item as Record<string, unknown>;
    const identifier = text(kind === "audio"
      ? read(record, "Track", "track", "TrackId", "trackId", "TrackID", "id")
      : read(record, "TrackName", "trackName", "TrackId", "trackId", "TrackID", "id"));
    const nativeName = text(kind === "audio"
      ? read(record, "Track", "track", "TrackName", "trackName", "id")
      : read(record, "TrackName", "trackName", "Track", "track", "id"));
    const name = nativeName || identifier;
    const id = identifier || name || `${kind}:${index}`;
    const trackLanguage = language(read(record, "Language", "language", "TrackLanguage", "trackLanguage", "lang"));
    const description = text(read(record, "Description", "description", "Label", "label"));
    const title = text(read(record, kind === "audio" ? "Name" : "Description", kind === "audio" ? "name" : "description"));
    const label = title || description || trackLanguage || name || `${kind === "audio" ? "Audio" : "Subtitle"} ${index + 1}`;
    const type = text(read(record, "TrackType", "trackType", "Type", "type"));
    const codec = text(read(record, "Format", "format", "Codec", "codec"));
    const channels = Number(read(record, "Channels", "channels", "ChCnt", "chcnt"));
    tracks.push({
      id,
      name: name || id,
      label,
      ...(trackLanguage ? { language: trackLanguage } : {}),
      ...(description ? { description } : {}),
      ...(type ? { type } : {}),
      ...(codec ? { codec } : {}),
      ...(Number.isInteger(channels) && channels > 0 ? { channels } : {}),
    });
  });
  return tracks;
}

function normalizedLanguage(value: string | undefined): string {
  const raw = value?.trim().toLowerCase();
  return raw ? mediaLanguage(raw.replace("_", "-")) : "";
}

export function chooseRokuTrack(
  tracks: readonly RokuTrack[],
  wantedId?: string | null,
  wantedLanguage?: string,
  fallback?: (tracks: readonly RokuTrack[]) => RokuTrack | undefined,
): RokuTrack | undefined {
  const id = wantedId?.trim();
  if (id) {
    const match = tracks.find(track => track.id === id || track.name === id);
    if (match) return match;
  }
  const language = normalizedLanguage(wantedLanguage);
  if (language) {
    const match = tracks.find(track => track.language && normalizedLanguage(track.language) === language);
    if (match) return match;
  }
  return fallback?.(tracks);
}
