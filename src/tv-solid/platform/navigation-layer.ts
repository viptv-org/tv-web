import { getRenderer, type ElementNode } from "@solidtv/solid";
import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";
import { whenIdle } from "../remote/idle";
import type { Node, RendererMain, TextNode, Texture } from "@solidtv/renderer";
import { FRAME } from "../remote/layout";
import { drawStrip, pixelAligned } from "./prepared-strip";
import { surfaceRadius } from "../surface-shape";

type FocusPixels = Uint8Array | Uint8ClampedArray;
type CanvasFocus = {
  pixelRatio: number;
  prepare(root: Node): Texture[] | undefined;
  draw(root: Node, width: number, height: number): Uint8ClampedArray | "deferred" | undefined;
};

type Plate = {
  x: number;
  w: number;
  ink: number;
  background?: number;
  restingAlpha?: number;
  text?: ElementNode;
  underline?: { x: number; y: number; w: number; h: number };
  texture: Texture;
  icon?: { x: number; size: number };
};

function tile(pixels: FocusPixels, source: Plate, height: number, stride: number, ratio: number) {
  const canvas = document.createElement("canvas");
  const x = Math.floor(source.x * ratio);
  const w = Math.ceil((source.x + source.w) * ratio) - x;
  // Transparent padding prevents bilinear sampling from repeating the edge of a letterboxed tile.
  canvas.width = w + 2;
  canvas.height = height + 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No bitmap canvas");
  const bitmap = ctx.createImageData(w, height);
  // Canvas returns unpremultiplied rows from the top, GL returns premultiplied rows from the bottom.
  const straight = pixels instanceof Uint8ClampedArray;
  const resting = source.restingAlpha ?? 0;
  const restingByte = Math.round(resting * 255);
  for (let y = 0; y < height; y++) {
    const start = ((straight ? y : height - y - 1) * stride + x) * 4;
    const row = pixels.subarray(start, start + w * 4);
    for (let i = 0; i < row.length; i += 4) {
      const alpha = row[i + 3];
      if (!alpha || alpha === 255 || (straight && !restingByte)) continue;
      // The translucent resting pill already contributes white at the antialiased edge.
      const under = straight ? Math.floor((alpha + 1) * restingByte / 256) : Math.round(alpha * resting);
      const over = Math.round((255 * (alpha - under)) / (255 - under));
      for (let c = 0; c < 3; c++) {
        const value = (row[i + c] * (straight ? alpha : 255) - under * (255 - over)) / over;
        row[i + c] = Math.max(0, Math.min(255, Math.round(value)));
      }
      row[i + 3] = over;
    }
    bitmap.data.set(row, y * w * 4);
  }
  ctx.putImageData(bitmap, 1, 1);
  Object.assign(canvas.style, {
    position: "absolute",
    left: x - 1 + "px",
    top: "-1px",
    opacity: "0",
    willChange: "opacity",
  });
  return canvas;
}

function paint(renderer: RendererMain, root: Node, entry: Plate, y: number, h: number) {
  const { x, w, texture, text, underline, ink, background, icon } = entry;
  if (background !== undefined) {
    const shader = renderer.createShader("rounded", { radius: surfaceRadius(icon ? "pill" : "dense", w, h) });
    if (!shader) throw Error("No rounded shader");
    renderer.createNode({ parent: root, x, y, w, h, color: background, shader });
  }
  if (text) {
    const node = text.lng as TextNode;
    if (!text.rendered || !node.text) throw Error("Unprepared label");
    renderer.createTextNode({
      parent: root,
      x: x + node.x,
      y: y + node.y,
      w: node.w,
      h: node.h,
      color: ink,
      text: node.text,
      fontFamily: node.fontFamily,
      fontSize: node.fontSize,
      textAlign: node.textAlign,
      maxWidth: node.maxWidth,
      maxLines: node.maxLines,
      lineHeight: node.lineHeight,
      letterSpacing: node.letterSpacing,
      wordBreak: node.wordBreak,
      overflowSuffix: node.overflowSuffix,
    });
    if (underline) renderer.createNode({
      parent: root, x: x + underline.x, y: y + underline.y, w: underline.w, h: underline.h, color: ink,
    });
  }
  const box = icon
    ? { x: x + icon.x, y: y + (h - icon.size) / 2, w: icon.size, h: icon.size }
    : { x, y, w, h };
  renderer.createNode({
    parent: root,
    ...box,
    color: 0xffffffff,
    texture,
    textureOptions: { preload: true },
  });
}

function readable(plate: Plate, pixels: FocusPixels, stride: number, height: number, ratio: number) {
  const { x, w, ink, text, icon } = plate;
  if (plate.background === undefined) {
    const mid = Math.floor((x + w / 2) * ratio);
    for (let line = 0; line < height; line++)
      if (pixels[(line * stride + mid) * 4 + 3]) return true;
    return false;
  }
  // The solid fill alone is insufficient. Look for contrasting ink inside each glyph and label box.
  const hasInk = (start: number, end: number) => {
    const left = Math.ceil((x + start) * ratio), right = Math.floor((x + end) * ratio);
    const red = ink >>> 24;
    for (let y = Math.ceil(.28 * height); y < .72 * height; y++) {
      for (let i = (stride * y + left) * 4; i < (stride * y + right) * 4; i += 4) {
        if (pixels[i + 3] >= 192 && Math.abs(pixels[i] - red) < 88) return true;
      }
    }
    return false;
  };
  return (!icon || hasInk(icon.x, icon.x + icon.size)) && (!text || hasInk(text.lng.x ?? 0, w - 8));
}

function project(
  canvas: HTMLCanvasElement,
  pixels: FocusPixels,
  sources: Plate[],
  top: number,
  height: number,
  id: string,
  ratio: number,
  onLoss: () => void,
  resting?: FocusPixels,
) {
  const host = canvas.parentElement;
  if (!host?.parentElement) return;
  const panel = document.createElement("div");
  panel.id = id;
  panel.setAttribute("aria-hidden", "true");
  Object.assign(panel.style, {
    position: "fixed",
    pointerEvents: "none",
    zIndex: getComputedStyle(host).zIndex,
    left: "0",
    top: "0",
    transformOrigin: "0 0",
    width: canvas.width + "px",
    height: height + "px",
  });
  const base = resting ? panel.cloneNode(false) as HTMLDivElement : undefined;
  const stride = pixels.length / (height * 4);
  const inactive = resting ? sources.map(source => tile(resting, source, height, stride, ratio)) : [];
  if (base) {
    base.id = id + "-resting";
    for (const surface of inactive) base.appendChild(surface);
  }
  const tiles = sources.map((source) => tile(pixels, source, height, stride, ratio));
  for (const surface of tiles) panel.appendChild(surface);
  let shown: HTMLCanvasElement | undefined;
  const [aligned, setAligned] = createSignal(false);
  const nativeSize = pixels instanceof Uint8ClampedArray;
  const place = () => {
    const fullscreen = document.fullscreenElement;
    const outside = !!fullscreen && !fullscreen.contains(panel);
    const rect = canvas.getBoundingClientRect();
    const needsPair = !base && sources.some(s => s.restingAlpha)
      && rect.width * window.devicePixelRatio > canvas.width + .001 && pixelAligned(canvas, true);
    if (!setAligned(!outside && !host.style.transform && !needsPair && pixelAligned(canvas, nativeSize || !!base))) return;
    const sx = rect.width / canvas.width;
    const sy = rect.height / canvas.height;
    panel.style.transform = `translate(${rect.left}px,${rect.top + top * sy}px) scale(${sx},${sy})`;
    if (base) base.style.transform = panel.style.transform;
  };
  // The renderer owns #app and the single drawing surface its input and recovery code expect.
  host.parentElement.insertBefore(panel, host.nextSibling);
  if (base) host.parentElement.insertBefore(base, panel);
  place();
  const changes = new MutationObserver(place);
  changes.observe(host, { attributes: true, attributeFilter: ["style"] });
  panel.addEventListener("contextlost", onLoss, true);
  base?.addEventListener("contextlost", onLoss, true);
  window.addEventListener("resize", place);
  document.addEventListener("fullscreenchange", place);
  return {
    aligned,
    paired: !!base,
    show(index: number | undefined) {
      for (let i = 0; i < inactive.length; i++)
        inactive[i].style.opacity = index === undefined || i === index ? "0" : "1";
      const next = index === undefined ? undefined : tiles[index];
      if (shown === next) return;
      if (shown) shown.style.opacity = "0";
      if (next) next.style.opacity = "1";
      shown = next;
    },
    dispose() {
      changes.disconnect();
      panel.removeEventListener("contextlost", onLoss, true);
      base?.removeEventListener("contextlost", onLoss, true);
      document.removeEventListener("fullscreenchange", place);
      window.removeEventListener("resize", place);
      panel.remove();
      base?.remove();
      for (const surface of inactive) surface.width = 0;
      for (const surface of tiles) surface.width = 0;
    },
  };
}

export function createFocusLayer(
  id: string,
  top: number,
  height: number,
  selected: Accessor<number | undefined>,
  covered: Accessor<boolean>,
  entries: () => (renderer: RendererMain, focused: boolean) => Plate[],
) {
  const [current, setCurrent] = createSignal<ReturnType<typeof project>>();
  const active = createMemo(() => (!covered() && current()?.aligned() ? current() : undefined));
  createEffect(() => current()?.show(active() ? selected() : undefined));
  createEffect(() => {
    if (typeof document === "undefined" || !document.documentElement?.dataset?.rendererBackend) return;
    const renderer = getRenderer() as RendererMain & { canvasFocus?: CanvasFocus };
    const { canvas, canvasFocus } = renderer;
    if ((!renderer.backend && !canvasFocus) || !canvas?.parentElement || !canvas.width || !canvas.height) return;
    const ratio = canvasFocus?.pixelRatio ?? renderer.view.pixelRatio;
    if (!(ratio > 0 && ratio <= 1)) return;
    const firstLine = Math.floor(top * ratio);
    const lines = Math.ceil((top + height) * ratio) - firstLine;
    const build = entries();
    let total = lines, width = canvas.width;
    const hasRoom = () => {
      const { memUsed, targetThreshold } = renderer.memoryInfo();
      return targetThreshold <= 0 || memUsed + width * total * 8 <= targetThreshold;
    };
    let layer: ReturnType<typeof project>;
    let root: Node | undefined;
    let disposed = false;
    let pending: Texture[] = [];
    let scheduled = false;
    let timeout: ReturnType<typeof setTimeout>;
    function release() {
      clearTimeout(timeout);
      for (const texture of pending) {
        texture.off("loaded", ready);
        texture.off("failed", abort);
      }
      pending = [];
      root?.destroy();
      root = undefined;
    }
    let sources: Plate[];
    let idle: Plate[] = [];
    function abort() {
      release();
      disposed = true;
    }
    function bake() {
      let deferred = false;
      if (disposed || !root) return;
      try {
        if (!hasRoom() || sources.some(s => s.texture.state !== "loaded") || idle.some(s => s.texture.state !== "loaded")) return;
        let pixels: FocusPixels | "deferred" | undefined;
        if (canvasFocus) pixels = canvasFocus.draw(root, width, total);
        else {
          const gl = canvas.getContext("webgl");
          if (!gl || gl.isContextLost()) return;
          pixels = drawStrip(renderer, root, gl, firstLine, total, width);
        }
        if (pixels === "deferred") {
          deferred = true;
          whenIdle(bake);
          return;
        }
        if (!pixels) return;
        const stride = width * lines * 4;
        const offset = idle.length && !canvasFocus ? stride : 0;
        const focusPixels = pixels.subarray(offset, offset + stride);
        const normalPixels = idle.length ? pixels.subarray(stride - offset, 2 * stride - offset) : undefined;
        if (!sources.every(source => readable(source, focusPixels, width, lines, ratio))) return;
        if (normalPixels && !idle.every(source => readable(source, normalPixels, width, lines, ratio))) return;
        layer = project(canvas, focusPixels, sources, firstLine, lines, id, ratio, dispose, normalPixels);
        setCurrent(layer);
      } catch (err) {
        console.warn("Focus layer unavailable", err);
      } finally {
        if (!deferred) {
          release();
          renderer.requestRender();
        }
      }
    }
    function ready() {
      if (scheduled || disposed || pending.some(t => t.state !== "loaded")) return;
      scheduled = true;
      whenIdle(bake);
    }
    function prepare() {
      if (disposed) return;
      try {
        if (typeof MutationObserver !== "function" || !pixelAligned(canvas, !!canvasFocus)) return;
        sources = build(renderer, true);
        const end = sources[sources.length - 1];
        if (!end) return;
        width = Math.ceil((end.x + end.w) * ratio);
        if (!hasRoom() || width <= 0 || width > canvas.width) return;
        // Upscaling mixes adjacent samples before blending. Keep the two full pill states separate.
        if (sources.some(s => s.restingAlpha) && pixelAligned(canvas, true)
            && canvas.getBoundingClientRect().width * window.devicePixelRatio > canvas.width + .001) {
          total = 2 * lines;
          if (!hasRoom()) return;
          idle = build(renderer, false);
          if (idle.length !== sources.length) return;
          for (const source of sources) source.restingAlpha = 0;
        }
        if (
          !sources.length ||
          sources.some(
            (s, i) =>
              !s.texture ||
              (s.background !== undefined && !s.icon && !s.text) ||
              s.x < 0 ||
              s.w <= 0 ||
              Math.ceil((s.x + s.w) * ratio) > canvas.width ||
              (i > 0 && s.x < sources[i - 1].x + sources[i - 1].w),
          )
        )
          return;
        const plates = sources.concat(idle);
        const maxQuads = plates.reduce(
          (count, s) => count + 3 + ((s.text?.lng as TextNode)?.text?.length ?? 0),
          0,
        );
        if (!canvasFocus && maxQuads >= renderer.stream.capacityQuads) return;
        root = renderer.createNode({ w: FRAME.width, h: FRAME.height, color: 0 });
        const y = canvasFocus ? top - firstLine / ratio : top;
        for (const source of sources) paint(renderer, root, source, y, height);
        for (const source of idle) paint(renderer, root, source, y + lines / ratio, height);
        const textures = canvasFocus ? canvasFocus.prepare(root) : plates.map(s => s.texture);
        if (!textures) return abort();
        pending = [...new Set(textures.filter(t => t.state !== "loaded"))];
        for (const texture of pending) {
          texture.on("loaded", ready);
          texture.on("failed", abort);
        }
        timeout = setTimeout(abort, 2000);
        ready();
      } catch (err) {
        console.warn("Focus preparation unavailable", err);
        abort();
      }
    }
    timeout = setTimeout(() => whenIdle(prepare), 430);
    const dispose = () => {
      abort();
      layer?.dispose();
      layer = undefined;
      setCurrent(undefined);
    };
    const loss = canvasFocus ? "contextlost" : "webglcontextlost";
    canvas.addEventListener(loss, dispose);
    onCleanup(() => {
      canvas.removeEventListener(loss, dispose);
      dispose();
    });
  });
  return { projected: createMemo(() => !!active()), paired: createMemo(() => !!active()?.paired) };
}
