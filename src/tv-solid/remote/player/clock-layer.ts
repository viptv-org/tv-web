import type { RendererMain } from "@solidtv/renderer";
import { getRenderer } from "@solidtv/solid";
import { createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "solid-js";
import { sdfLineHeight } from "../../fonts";
import { textScale, tvColor } from "../../runtime";
import type { createCanvasRenderer } from "../../platform/canvas-renderer";
import { pixelAligned } from "../../platform/prepared-strip";
import { whenIdle } from "../idle";
import { CONTENT_WIDTH, LAYOUT } from "../layout";
import type { TimelineSegment, TimelineSkipMarker } from "../playerTimeline";
import { clockTime } from "../time";
import { palette } from "../visuals";
import { CLOCK, clockDigits, paintDigits } from "./clock-digits";

export const BAR = { height: 8, minimumMarker: 4 } as const;

type Timeline = {
  enabled: Accessor<boolean>;
  elapsed: Accessor<number>;
  remaining: Accessor<number>;
  played: Accessor<number>;
  buffered: Accessor<TimelineSegment[]>;
  markers: Accessor<TimelineSkipMarker[]>;
  markerColor: (kind: TimelineSkipMarker["kind"]) => string;
};
type Renderer = RendererMain & Partial<Pick<ReturnType<typeof createCanvasRenderer>, "canvasFocus" | "labelPixels">>;

function surface(panel: HTMLElement, left: number, top: number, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  Object.assign(canvas.style, { position: "absolute", top: top + "px", left: left + "px" });
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No clock canvas");
  panel.appendChild(canvas);
  return ctx;
}

function mount(renderer: Renderer, model: Timeline, size: number, fail: () => void) {
  const { canvas } = renderer, host = canvas.parentElement;
  if (!host?.parentElement || !pixelAligned(canvas, true) || host.style.transform) return;
  if (document.fullscreenElement && !document.fullscreenElement.contains(host.parentElement)) return;
  const memory = renderer.memoryInfo();
  if (memory.targetThreshold > 0 && memory.memUsed + 160 * 1024 > memory.targetThreshold) return;
  const ratio = renderer.canvasFocus?.pixelRatio ?? renderer.view.pixelRatio;
  if (!(ratio > 0 && ratio <= 1)) return;
  const lineHeight = sdfLineHeight("Onest", size);
  const width = Math.ceil(186 * ratio), height = Math.ceil((lineHeight + 12) * ratio);
  const top = Math.floor((CLOCK.y - 6) * ratio);
  const sheet = renderer.labelPixels ? undefined : clockDigits(renderer, size, height, top);
  if (!sheet && !renderer.labelPixels) return;
  const panel = document.createElement("div");
  panel.id = "tv-clock-layer";
  panel.addEventListener("contextlost", fail, true);
  panel.setAttribute("aria-hidden", "true");
  const rect = canvas.getBoundingClientRect();
  Object.assign(panel.style, {
    position: "fixed", pointerEvents: "none", transformOrigin: "0 0", zIndex: getComputedStyle(host).zIndex,
    left: rect.left + "px", top: rect.top + "px", transform: "scale(" + rect.width / canvas.width + ")",
  });
  const color = tvColor(palette.text);
  const labels = [LAYOUT.inset, CLOCK.right].map((anchor, side) => {
    const left = Math.floor((anchor - 6) * ratio);
    const ctx = surface(panel, left, top, width, height);
    const bitmap = sheet && ctx.createImageData(width, height);
    if (bitmap) {
      const { data } = bitmap;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = color >>> 24;
        data[i + 1] = (color >>> 16) & 255;
        data[i + 2] = (color >>> 8) & 255;
      }
    }
    let previous = -1;
    return (seconds: number) => {
      if (previous === seconds) return true;
      if (!Number.isFinite(seconds) || seconds < 0) return false;
      const text = (side ? "−" : "") + clockTime(seconds);
      if (sheet && bitmap) {
        if (!paintDigits(sheet, bitmap, left, !!side, text)) return false;
        ctx.putImageData(bitmap, 0, 0);
      } else {
        const image = renderer.labelPixels?.({
          text, fontFamily: "Onest", fontSize: size, lineHeight, color, overflowSuffix: "…",
          maxWidth: side ? CLOCK.width : 0, textAlign: side ? "right" : "left",
        });
        if (!image || image.width > width || image.height > height) return false;
        const measured = side && renderer.measureText({
          text, fontFamily: "Onest", fontSize: size, lineHeight, maxWidth: CLOCK.width, textAlign: "right",
        });
        if (side && !measured) return false;
        const x = measured ? LAYOUT.rightEdge - measured.w : LAYOUT.inset;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(image, Math.round(x * ratio) - left, Math.round(CLOCK.y * ratio) - top);
      }
      previous = seconds;
      return true;
    };
  });
  // The original four-pixel minimum can extend past the last second of the track.
  const left = Math.floor(LAYOUT.inset * ratio), y = Math.floor(LAYOUT.timeline * ratio);
  const right = Math.ceil((LAYOUT.rightEdge + BAR.minimumMarker) * ratio);
  const bottom = Math.ceil((LAYOUT.timeline + BAR.height) * ratio);
  const bar = surface(panel, left, y, right - left, bottom - y);
  const edge = (p: number) => sheet
    ? Math.ceil(Math.round(p * sheet.subpixels) / sheet.subpixels - .5) : p;
  const barY = edge(LAYOUT.timeline * ratio);
  const barHeight = edge((LAYOUT.timeline + BAR.height) * ratio) - barY;
  function section(x: number, w: number, color: string) {
    bar.fillStyle = color;
    const from = edge((LAYOUT.inset + x) * ratio);
    const to = edge((LAYOUT.inset + x + w) * ratio);
    bar.fillRect(from - left, barY - y, to - from, barHeight);
  }
  return {
    attach() { host.parentElement?.insertBefore(panel, host.nextSibling); },
    detach() { panel.remove(); },
    renderClocks: () => labels[0](model.elapsed()) && labels[1](model.remaining()),
    renderBar() {
      bar.clearRect(0, 0, bar.canvas.width, bar.canvas.height);
      for (const range of model.buffered()) section(range.left * CONTENT_WIDTH, range.width * CONTENT_WIDTH, palette.buffered);
      section(0, model.played(), palette.accent);
      for (const marker of model.markers())
        section(marker.left * CONTENT_WIDTH, Math.max(BAR.minimumMarker, marker.width * CONTENT_WIDTH), model.markerColor(marker.kind));
    },
    dispose() {
      panel.removeEventListener("contextlost", fail, true);
      panel.remove();
      const surfaces = panel.querySelectorAll("canvas");
      for (let i = 0; i < surfaces.length; i++) surfaces[i].width = 0;
    },
  };
}

export function createClockLayer(model: Timeline) {
  if (typeof document === "undefined" || typeof MutationObserver !== "function" ||
      !document.documentElement?.dataset?.rendererBackend) return () => false;
  const renderer = getRenderer() as Renderer;
  const { canvas } = renderer;
  if (!canvas?.parentElement) return () => false;
  const [current, setCurrent] = createSignal<ReturnType<typeof mount>>();
  const [layout, changed] = createSignal(0);
  const [failed, fail] = createSignal(false);
  const dispose = () => {
    untrack(current)?.dispose();
    setCurrent(undefined);
  };
  const invalidate = () => { dispose(); changed(n => n + 1); };
  const stop = () => { fail(true); dispose(); };
  const enabled = createMemo(() => !failed() && model.enabled());
  const active = createMemo(() => enabled() ? current() : undefined);
  createEffect(() => {
    textScale();
    dispose();
  });
  createEffect(() => {
    if (!enabled() || current()) return;
    layout();
    const size = CLOCK.size * textScale();
    let cancelled = false;
    whenIdle(() => {
      if (cancelled) return;
      try { setCurrent(mount(renderer, model, size, stop)); }
      catch { stop(); }
    });
    onCleanup(() => { cancelled = true; });
  });
  // Keep the three small canvases ready while the thumb or a paused frame owns the original scene.
  createEffect(() => {
    const layer = active();
    if (!layer) return;
    layer.attach();
    onCleanup(() => layer.detach());
  });
  createEffect(() => {
    const layer = active();
    if (!layer) return;
    try { if (!layer.renderClocks()) stop(); }
    catch { stop(); }
  });
  createEffect(() => {
    try { active()?.renderBar(); }
    catch { stop(); }
  });
  const changes = new MutationObserver(invalidate);
  changes.observe(canvas.parentElement, { attributes: true, attributeFilter: ["style"] });
  const loss = renderer.canvasFocus ? "contextlost" : "webglcontextlost";
  window.addEventListener("resize", invalidate);
  canvas.addEventListener(loss, stop);
  document.addEventListener("fullscreenchange", invalidate);
  onCleanup(() => {
    changes.disconnect();
    dispose();
    window.removeEventListener("resize", invalidate);
    canvas.removeEventListener(loss, stop);
    document.removeEventListener("fullscreenchange", invalidate);
  });
  return createMemo(() => !!active());
}
