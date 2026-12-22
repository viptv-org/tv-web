export type RokuTextAlign = "left" | "center" | "right";

export function rokuTextAlign(value: unknown): RokuTextAlign {
  return value === "center" || value === "right" ? value : "left";
}

export function rokuTextPlacement(input: {
  width?: unknown;
  textWidth?: unknown;
  maxLines?: unknown;
  align?: unknown;
}) {
  const measured = Math.max(1, Number(input.textWidth) || Number(input.width) || 1);
  const width = Number(input.width);
  const boxWidth = width > 0 ? width : measured;
  const maxLines = Number(input.maxLines);
  const multiline = maxLines > 1;
  const labelWidth = Math.min(
    1920,
    Math.ceil(
      multiline
        ? boxWidth + 8
        : maxLines === 1
          ? width > 0
            ? boxWidth + 8
            : measured + 8
          : measured * 1.35 + 24,
    ),
  );
  const align = rokuTextAlign(input.align);
  const factor = align === "center" ? 0.5 : align === "right" ? 1 : 0;
  const offsetX = factor === 0 ? 0 : Math.round((boxWidth - labelWidth) * factor * 1000) / 1000;
  return { measured, boxWidth, labelWidth, align, offsetX };
}
