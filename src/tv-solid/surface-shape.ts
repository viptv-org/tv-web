import { tokens } from "../theme/viptv-tokens.generated";

const dense = parseFloat(tokens["radius.sm"]);
const panel = parseFloat(tokens["radius.2xl-plus"]);
const radii = {
  dense, key: parseFloat(tokens["radius.sm-plus"]), tag: parseFloat(tokens["radius.2xs"]),
  settingsRow: parseFloat(tokens["radius.lg"]), bestMatch: 5,
  catalogArt: parseFloat(tokens["radius.md"]), thumbnail: parseFloat(tokens["radius.md"]), poster: parseFloat(tokens["radius.xl"]),
  button: parseFloat(tokens["radius.xl"]), field: parseFloat(tokens["radius.xl-plus"]),
  row: parseFloat(tokens["radius.3xl"]), panel, channel: parseFloat(tokens["radius.sm-plus"]),
  notice: parseFloat(tokens["radius.sheet"]),
  drawerRight: [panel, 0, 0, panel], drawerLeft: [0, panel, panel, 0],
  sheetBottom: [panel, panel, 0, 0], thumbnailBottom: [0, 0, 12, 12],
};
export type SurfaceShape = keyof typeof radii | "avatar" | "brand" | "qr" | "pill";
export function surfaceRadius(shape: SurfaceShape, w: number, h: number): number | number[] {
  const side = Math.min(w, h);
  switch (shape) {
    case "avatar": return side * tokens["radius.avatar"];
    case "brand": return side * tokens["radius.app-mark"];
    case "qr": return side * tokens["radius.qr"];
    case "pill": return side / 2;
    default: {
      const value = radii[shape];
      return typeof value === "number" ? Math.min(value, side / 2) : value;
    }
  }
}
