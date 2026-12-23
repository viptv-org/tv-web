const liveMonogramSkip = new Set(["uhd", "fhd", "hdr", "4k", "8k"]);

const isWordCharacter = (character: string) =>
  /[0-9]/.test(character) || character.toLowerCase() !== character.toUpperCase();

export function liveChannelMonogram(title: string): string | null {
  const words: string[] = [];
  let word = "";
  for (const character of title.slice(Math.max(0, title.indexOf("|") + 1))) {
    if (isWordCharacter(character)) word += character;
    else if (word) { words.push(word); word = ""; }
  }
  if (word) words.push(word);
  const chosen = words.filter(value => value.length > 2 && !liveMonogramSkip.has(value.toLowerCase()));
  const picked = chosen.length ? chosen : words;
  if (!picked.length) return null;
  if (picked.length === 1) return picked[0]!.slice(0, 4).toUpperCase();
  return picked.slice(0, 3).map(value => value.slice(0, 1).toUpperCase()).join("");
}
