import type { RendererMain } from "@solidtv/renderer";
import { sdfLineHeight } from "../../fonts";
import { drawStrip } from "../../platform/prepared-strip";
import { tvColor } from "../../runtime";
import { FRAME, LAYOUT } from "../layout";
import { SDF_METRICS } from "../sdf-metrics";
import { palette } from "../visuals";

export const CLOCK = { y: 970, size: 22, right: 1660, width: 164 } as const;
export const THUMB = { w: 12, h: 20, top: 930 } as const;
const DIGITS = "0123456789:−";
const FACE = SDF_METRICS.Onest400;
const PAD = 2;
const PHASES = 32;

type Cell = { start: number; left: number; right: number; origin: number };
const cache = new WeakMap<RendererMain, NonNullable<ReturnType<typeof prepareDigits>>>();

function prepareDigits(renderer: RendererMain, size: number, height: number, top: number) {
  const { canvas, stream } = renderer, ratio = renderer.view.pixelRatio;
  const gl = canvas.getContext("webgl");
  const face = renderer.fonts.get("Onest");
  if (!gl || gl.isContextLost() || !face?.ready || !face.font) return;
  const scale = size / FACE.size;
  const pitch = Math.ceil(size * FACE.advance["0"] * ratio / FACE.size) + 2 * PAD + 1;
  const columns = Math.floor(canvas.width / (PHASES * pitch));
  if (!columns || stream.capacityQuads <= DIGITS.length * PHASES) return;
  // The logical thumb moves in whole pixels, giving three horizontal phases at 720p.
  let steps = 1;
  while (steps <= PHASES && Math.abs(steps * ratio - Math.round(steps * ratio)) > .00001) steps++;
  const thumb = {
    count: steps <= PHASES ? steps : 0, width: Math.ceil(THUMB.w * ratio) + 3, height: Math.ceil(THUMB.h * ratio) + 3,
  };
  const clockRows = Math.ceil(DIGITS.length / columns) * height;
  const lines = clockRows + (thumb.count ? thumb.height : 0);
  const stride = columns * pitch * PHASES;
  const { memUsed, targetThreshold } = renderer.memoryInfo();
  if (targetThreshold > 0 && memUsed + lines * stride * 9 + 160 * 1024 > targetThreshold) return;
  const subpixels = 1 << Math.min(12, gl.getParameter(gl.SUBPIXEL_BITS));
  const root = renderer.createNode({ w: FRAME.width, h: FRAME.height, color: 0 });
  const cells: Cell[] = [];
  try {
    for (let n = 0; n < DIGITS.length; n++) {
      const glyph = DIGITS[n], metrics = face.font.glyphs.get(glyph.charCodeAt(0));
      if (!metrics) return;
      const advance = (FACE.advance[glyph] + (FACE.kern[glyph + glyph] ?? 0)) * scale;
      const x = (n % columns) * pitch * PHASES, y = Math.floor(n / columns) * height;
      const left = metrics.xoffset * scale * ratio, right = (metrics.xoffset + metrics.width) * scale * ratio;
      // On a four-bit rasterizer the two rounded quad edges yield 32 possible centres per pixel.
      const origin = subpixels * 2 === PHASES ? Math.ceil((left + right) * subpixels) / PHASES - (left + right) / 2 : 0;
      // Each repeat lands a fraction of a physical pixel farther into its cell.
      renderer.createTextNode({
        parent: root, color: tvColor(palette.text), fontFamily: "Onest", fontSize: size,
        lineHeight: sdfLineHeight("Onest", size), text: glyph.repeat(PHASES),
        letterSpacing: (pitch + 1 / PHASES) / ratio - advance,
        x: (x + PAD + origin) / ratio, y: CLOCK.y + (y - top) / ratio,
      });
      cells.push({ start: (lines - y - 1) * stride + x, left, right, origin });
    }
    if (thumb.count) {
      const shader = renderer.createShader("rounded", { radius: THUMB.w / 2 });
      if (!shader || thumb.count * thumb.width > stride) return;
      for (let i = 0; i < thumb.count; i++) {
        renderer.createNode({
          parent: root, w: THUMB.w, h: THUMB.h, shader, color: tvColor(palette.text),
          x: (i * thumb.width + 1 + i / thumb.count) / ratio,
          y: THUMB.top + (clockRows + 1 - Math.floor(THUMB.top * ratio)) / ratio,
        });
      }
    }
    const pixels = drawStrip(renderer, root, gl, 0, lines, stride);
    if (!pixels) return;
    const alpha = new Uint8Array(stride * lines);
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[4 * i + 3];
    // Reject partial atlas reads before they can replace a live label.
    for (const cell of cells) {
      for (let phase = 0; phase < PHASES; phase++) {
        const x = cell.start + phase * pitch;
        if (alpha[x] || alpha[x - (height - 1) * stride]) return;
        let visible = false;
        for (let y = 0; !visible && y < height; y++) {
          const row = x - y * stride;
          for (let dx = 0; dx < pitch; dx++) {
            if (alpha[row + dx] > 32) { visible = true; break; }
          }
        }
        if (!visible) return;
      }
    }
    return { alpha, cells, thumb, pitch, scale, ratio, size, subpixels, stride, canvasWidth: canvas.width };
  } finally {
    root.destroy();
  }
}

export function clockDigits(renderer: RendererMain, size: number, height: number, top: number) {
  const previous = cache.get(renderer);
  if (previous && previous.size === size && previous.ratio === renderer.view.pixelRatio &&
      previous.canvasWidth === renderer.canvas.width) return previous;
  const next = prepareDigits(renderer, size, height, top);
  if (next) cache.set(renderer, next);
  return next;
}

export function paintDigits(
  sheet: NonNullable<ReturnType<typeof clockDigits>>, image: ImageData, left: number, right: boolean, text: string,
) {
  const { alpha, cells, pitch, scale, ratio, subpixels, stride } = sheet;
  const { data, width, height } = image;
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  let pen = right ? LAYOUT.rightEdge : LAYOUT.inset;
  if (right) {
    for (let i = 0; i < text.length; i++)
      pen -= scale * (FACE.advance[text[i]] + (i ? FACE.kern[text.slice(i - 1, i + 1)] ?? 0 : 0));
  }
  if (right && pen < CLOCK.right) return false;
  for (let i = 0; i < text.length; i++) {
    if (i) pen += (FACE.kern[text.slice(i - 1, i + 1)] ?? 0) * scale;
    const cell = cells[DIGITS.indexOf(text[i])];
    const raw = pen * ratio - left - PAD;
    const x = subpixels * 2 === PHASES
      ? (Math.round((raw + cell.left) * subpixels) + Math.round((raw + cell.right) * subpixels)) / PHASES
        - (cell.left + cell.right) / 2 - cell.origin
      : raw;
    const column = Math.floor(x);
    if (column < 0 || column + pitch > width) return false;
    const phase = (x - column) * PHASES, first = Math.floor(phase);
    // The phase after the last sample is the first sample shifted one pixel right.
    const next = first + 1 === PHASES ? -1 : (first + 1) * pitch;
    const blend = phase - first;
    for (let row = 0; row < height; row++) {
      const src = cell.start - stride * row;
      let dest = (row * width + column) * 4 + 3;
      for (let dx = 0; dx < pitch; dx++) {
        const a = alpha[src + dx + first * pitch];
        const b = next === -1 && !dx ? 0 : alpha[src + dx + next];
        if (a || b) data[dest] += (1 - data[dest] / 255) * (a + blend * (b - a));
        dest += 4;
      }
    }
    pen += FACE.advance[text[i]] * scale;
  }
  return true;
}
