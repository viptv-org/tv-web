export type TextLabelProps = Record<string, any>;

const advance = (size: number) => size * 0.55;

export const lineHeightOf = (props: TextLabelProps) => {
  const size = Number(props.size ?? 32);
  if (props.lineheight !== undefined) return size * Number(props.lineheight);
  if (props.font === "Onest700" && size >= 40) return size * 1.15;
  if (String(props.font ?? "Onest").startsWith("Onest"))
    return Math.round(0.97 * size) + Math.round(0.305 * size);
  return size * 1.2;
};

export const wrappedLines = (props: TextLabelProps) => {
  const size = Number(props.size ?? 32);
  const width = Number(props.maxwidth ?? props.w ?? 0);
  const text = String(props.content ?? "");
  if (!width) return 1;
  let lines = 1;
  let column = 0;
  for (const word of text.split(/\s+/)) {
    const wordWidth = Array.from(word).length * advance(size);
    const gap = column ? advance(size) : 0;
    if (column + gap + wordWidth <= width) {
      column += gap + wordWidth;
      continue;
    }
    if (wordWidth <= width) {
      lines += 1;
      column = wordWidth;
      continue;
    }
    const rest = wordWidth - Math.max(0, width - column - gap);
    const extra = Math.max(1, Math.ceil(rest / width));
    lines += extra;
    column = rest - (extra - 1) * width;
  }
  const limit = Number(props.maxlines ?? 0);
  return limit > 0 ? Math.min(limit, lines) : lines;
};

export const textMetrics = (props: TextLabelProps) => {
  const lines = wrappedLines(props);
  const lineHeight = lineHeightOf(props);
  return { lines, lineHeight, width: Number(props.maxwidth ?? props.w ?? 0), height: lines * lineHeight };
};

export const textBox = (props: TextLabelProps) => {
  const metrics = textMetrics(props);
  const top =
    props.centerY !== undefined
      ? Number(props.centerY) - metrics.height / 2
      : Number(props.y ?? 0);
  return { ...metrics, top, bottom: top + metrics.height };
};
