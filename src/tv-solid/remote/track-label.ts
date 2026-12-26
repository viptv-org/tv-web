import type { ServerTrack } from "./types";

// Display-only ISO 639 names; selection continues to use server input indices.
// https://www.loc.gov/standards/iso639-2/php/code_list.php
const languages: Record<string, string> = Object.create(null);
for (const [codes, name] of [
  ["en eng", "English"], ["hi hin", "Hindi"], ["es spa", "Spanish"],
  ["fr fra fre", "French"], ["de deu ger", "German"], ["it ita", "Italian"],
  ["ja jpn", "Japanese"], ["ko kor", "Korean"], ["zh zho chi", "Chinese"],
  ["pt por", "Portuguese"], ["ru rus", "Russian"], ["ar ara", "Arabic"],
  ["ta tam", "Tamil"], ["te tel", "Telugu"], ["ml mal", "Malayalam"],
  ["bn ben", "Bengali"], ["ur urd", "Urdu"], ["pa pan", "Punjabi"],
  ["cs ces cze", "Czech"], ["nl nld dut", "Dutch"], ["pl pol", "Polish"],
  ["sv swe", "Swedish"], ["da dan", "Danish"], ["el ell gre", "Greek"],
  ["tr tur", "Turkish"], ["uk ukr", "Ukrainian"], ["fi fin", "Finnish"],
  ["th tha", "Thai"], ["vi vie", "Vietnamese"], ["he heb", "Hebrew"],
  ["hr hrv", "Croatian"], ["hu hun", "Hungarian"], ["ro ron rum", "Romanian"],
  ["no nor nb nob", "Norwegian"], ["id ind", "Indonesian"], ["ms msa may", "Malay"],
  ["bg bul", "Bulgarian"], ["sr srp", "Serbian"], ["sk slk slo", "Slovak"],
  ["sl slv", "Slovenian"], ["fa fas per", "Persian"], ["fil tl tgl", "Filipino"],
]) for (const code of codes.split(" ")) languages[code] = name;
const names = new Map(Object.values(languages).map(name => [name.toLowerCase(), name]));

type DisplayNames = { of(code: string): string | undefined };
let intlNames: DisplayNames | null | undefined;
function intlLanguage(code: string): string | undefined {
  if (intlNames === undefined) {
    const Ctor = (Intl as unknown as { DisplayNames?: new (locales: string[], options: { type: string }) => DisplayNames }).DisplayNames;
    try { intlNames = Ctor ? new Ctor(["en"], { type: "language" }) : null; } catch { intlNames = null; }
  }
  try {
    const name = intlNames?.of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : undefined;
  } catch { return undefined; }
}

export function languageName(value: string | undefined): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  const named = names.get(lower);
  if (named) return named;
  const code = lower.split(/[-_]/)[0];
  if (!/^[a-z]{2,3}$/.test(code) || ["und", "mul", "zxx", "mis"].includes(code)) return undefined;
  return languages[code] ?? intlLanguage(code);
}

const codecTitle = /^(Dolby|AAC\b|AC-?3\b|E-?AC-?3\b|DTS\b|FLAC\b|Opus\b|MPEG\b|PCM\b|TrueHD\b)/i;

export function channelLayout(channels: number | undefined): string | undefined {
  if (!channels || channels < 1 || !Number.isFinite(channels)) return undefined;
  return channels === 1 ? "Mono" : channels === 2 ? "Stereo" : channels === 6 ? "5.1" : channels === 8 ? "7.1" : `${Math.round(channels)} channels`;
}

function trackName(title: string | undefined): string | undefined {
  const name = title?.trim();
  return name && !/^(audio|subtitle|text) track \d+$/i.test(name) && !codecTitle.test(name) ? name : undefined;
}

export function audioTrackLines(track: ServerTrack, ordinal: number) {
  const name = trackName(track.title);
  const language = languageName(track.language);
  const layout = channelLayout(track.channels)
    ?? (track.title && codecTitle.test(track.title) ? /\b([1-9]\.\d)\b/.exec(track.title)?.[1] : undefined);
  const primary = name ?? language ?? `Audio track ${ordinal}`;
  const secondary = [
    name && language && !name.toLowerCase().includes(language.toLowerCase()) ? language : undefined,
    layout,
  ];
  return { label: primary, description: secondary.filter(Boolean).join(" · ") };
}

export function subtitleTrackLines(track: ServerTrack, ordinal: number) {
  const name = trackName(track.title);
  const language = languageName(track.language);
  if (!name) return { label: language ?? `Subtitle ${ordinal}` };
  return { label: name, description: language && !name.toLowerCase().includes(language.toLowerCase()) ? language : undefined };
}

export function audioTrackLabel(track: ServerTrack, ordinal: number): string {
  const { label, description } = audioTrackLines(track, ordinal);
  return description ? `${label} · ${description}` : label;
}
export function subtitleTrackLabel(track: ServerTrack, ordinal: number): string {
  const { label, description } = subtitleTrackLines(track, ordinal);
  return description ? `${label} · ${description}` : label;
}
