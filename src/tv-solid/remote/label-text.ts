export function labelContent(content: unknown) {
  return typeof content === "string"
    ? content.replace(/[★☆✩⭐]\s*/g, "")
    : content;
}

export function labelLineheight(
  font: string | undefined,
  size: number,
  lineheight?: number,
) {
  return lineheight ?? (font === "Onest700" && size >= 40 ? 1.15 : undefined);
}
