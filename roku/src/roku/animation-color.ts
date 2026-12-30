const COLOR_KEYS: Record<string, true> = {
  color: true,
  colorTop: true,
  colorBottom: true,
  colorLeft: true,
  colorRight: true,
  colorTopLeft: true,
  colorTopRight: true,
  colorBottomLeft: true,
  colorBottomRight: true,
  colorTl: true,
  colorTr: true,
  colorBl: true,
  colorBr: true,
  textColor: true,
  placeholderColor: true,
  blendColor: true
};

export function isColorKey(key: string): boolean {
  return COLOR_KEYS[key] === true;
}

/** Per-channel RGBA interpolation (0xRRGGBBAA). */
export function colorInterpolator(from: number, to: number) {
  const red = from >>> 24, green = (from >>> 16) & 255, blue = (from >>> 8) & 255, alpha = from & 255;
  const dr = (to >>> 24) - red, dg = ((to >>> 16) & 255) - green;
  const db = ((to >>> 8) & 255) - blue, da = (to & 255) - alpha;
  return (t: number) => (
    ((Math.round(red + dr * t) & 255) << 24) |
    ((Math.round(green + dg * t) & 255) << 16) |
    ((Math.round(blue + db * t) & 255) << 8) |
    (Math.round(alpha + da * t) & 255)
  ) >>> 0;
}

export function lerpColor(from: number, to: number, t: number): number {
  return colorInterpolator(from, to)(t);
}
