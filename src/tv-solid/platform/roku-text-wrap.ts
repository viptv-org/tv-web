export interface RokuTextWrapInput {
  text: string;
  maxWidth: number;
  maxLines: number;
  measure: (value: string) => number;
  overflowSuffix?: string;
}

export interface RokuTextWrapResult {
  lines: string[];
  text: string;
  truncated: boolean;
}

function breakWord(word: string, maxWidth: number, measure: (value: string) => number): string[] {
  const parts: string[] = [];
  let current = "";
  for (const char of word) {
    const next = current + char;
    if (current.length > 0 && measure(next) > maxWidth) {
      parts.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts;
}

function ellipsize(
  line: string,
  maxWidth: number,
  suffix: string,
  measure: (value: string) => number,
): string {
  if (!suffix) return line;
  if (maxWidth <= 0 || measure(line + suffix) <= maxWidth) return line + suffix;
  let cut = line;
  while (cut.length > 0 && measure(cut + suffix) > maxWidth) cut = cut.slice(0, -1);
  return cut.length > 0 ? cut + suffix : suffix;
}

export function wrapRokuText(input: RokuTextWrapInput): RokuTextWrapResult {
  const maxWidth = Number.isFinite(input.maxWidth) ? input.maxWidth : 0;
  const maxLines = Math.max(0, Math.floor(Number(input.maxLines) || 0));
  const suffix = input.overflowSuffix ?? "…";
  const measure = (value: string) => {
    const width = Number(input.measure(value));
    return Number.isFinite(width) ? width : 0;
  };
  const lines: string[] = [];
  const paragraphs = String(input.text ?? "").split(/\r\n|\r|\n/);
  for (const paragraph of paragraphs) {
    if (maxWidth <= 0) {
      lines.push(paragraph);
      continue;
    }
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    const push = (value: string) => {
      lines.push(value);
      current = "";
    };
    for (const word of words) {
      if (current.length === 0) {
        if (measure(word) <= maxWidth) {
          current = word;
          continue;
        }
        const parts = breakWord(word, maxWidth, measure);
        for (let index = 0; index < parts.length - 1; index++) push(parts[index]);
        current = parts.at(-1) ?? "";
        continue;
      }
      const candidate = `${current} ${word}`;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      push(current);
      if (measure(word) <= maxWidth) {
        current = word;
        continue;
      }
      const parts = breakWord(word, maxWidth, measure);
      for (let index = 0; index < parts.length - 1; index++) push(parts[index]);
      current = parts.at(-1) ?? "";
    }
    if (current.length > 0) lines.push(current);
  }
  if (maxLines > 0 && lines.length > maxLines) {
    const visible = lines.slice(0, maxLines);
    visible[maxLines - 1] = ellipsize(visible[maxLines - 1], maxWidth, suffix, measure);
    return { lines: visible, text: visible.join("\n"), truncated: true };
  }
  return { lines, text: lines.join("\n"), truncated: false };
}
