import { RendererMain, type RendererMainSettings } from "@solidtv/renderer-canvas";
import { CanvasRenderer, CanvasTextRenderer, CanvasTexture } from "@solidtv/renderer-canvas/canvas";
import { roundRect } from "../../../node_modules/@solidtv/renderer-canvas/dist/src/core/shaders/canvas/utils/render.js";
import { DamageCanvasRenderer } from "./canvas-damage";
import * as shaders from "@solidtv/renderer-canvas/canvas/shaders";
import { mapTextLayout, normalizeFontMetrics } from "../../../node_modules/@solidtv/renderer-canvas/dist/src/core/text-rendering/TextLayoutEngine.js";
import onest400 from "@fontsource/onest/files/onest-latin-400-normal.woff?url";
import onest500 from "@fontsource/onest/files/onest-latin-500-normal.woff?url";
import onest600 from "@fontsource/onest/files/onest-latin-600-normal.woff?url";
import onest700 from "@fontsource/onest/files/onest-latin-700-normal.woff?url";
import bricolage700 from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff?url";
import bricolage800 from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff?url";
import { sdfFontMetrics } from "../fonts";
import { canvasTextWidth } from "../remote/text-measure";

type TextSpec = { text?: string; fontFamily?: string; fontSize?: number; letterSpacing?: number; lineHeight?: number; maxWidth?: number; maxHeight?: number; maxLines?: number; wordBreak?: string; overflowSuffix?: string; textAlign?: string };
const shaderTypes: Record<string, unknown> = {
  rounded: shaders.Rounded, shadow: shaders.Shadow,
  roundedWithBorder: shaders.RoundedWithBorder,
  roundedWithShadow: shaders.RoundedWithShadow,
  roundedWithBorderWithShadow: shaders.RoundedWithBorderAndShadow,
  holePunch: shaders.HolePunch, radialGradient: shaders.RadialGradient, linearGradient: shaders.LinearGradient,
};

const MEASURE_CACHE_LIMIT = 256;
const measureCache = new Map<string, { w: number; h: number }>();

type CanvasNode = Parameters<CanvasRenderer["addQuad"]>[0];

function canvasFocus(stage: RendererMain["stage"]) {
  return {
    pixelRatio: stage.pixelRatio,
    prepare(root: CanvasNode) {
      // Calling update on a detached Canvas root would dereference its missing parent.
      root.updateRenderState(stage.root.renderState);
      for (const child of root.children) {
        child.update(0, root.clippingRect);
        if ("text" in child && !child.texture) return;
      }
      return root.children.map(child => child.renderTexture!);
    },
    draw(root: CanvasNode, height: number) {
      const strip = document.createElement("canvas");
      strip.width = stage.renderer.options.canvas.width;
      strip.height = height;
      try {
        const target = new CanvasRenderer({ ...stage.renderer.options, canvas: strip });
        target.updateClearColor(0);
        target.reset();
        let deferred = false;
        for (const child of root.children) {
          child.update(0, root.clippingRect);
          if (!child.isRenderable || child.renderTexture?.state !== "loaded" || (child.texture && !child.textureLoaded)) return;
          const image = child.renderTexture.ctxTexture;
          if (image instanceof CanvasTexture) image.bakeDeferred = false;
          child.renderQuads(target);
          if (image instanceof CanvasTexture && image.bakeDeferred) deferred = true;
        }
        target.render();
        if (deferred) return "deferred" as const;
        return strip.getContext("2d")!.getImageData(0, 0, strip.width, height).data;
      } finally {
        strip.width = 0;
      }
    },
  };
}

export function createCanvasRenderer(settings: object, root: string | HTMLElement) {
  const renderer = new RendererMain({ ...settings, renderEngine: DamageCanvasRenderer, fontEngines: [CanvasTextRenderer] } as Partial<RendererMainSettings>, root);
  const engine = renderer.stage.renderer as DamageCanvasRenderer;
  const setOptions = renderer.setOptions.bind(renderer);
  renderer.setOptions = options => {
    if (options.textureMemory) engine.clearWideImages();
    setOptions(options);
  };
  const manager = renderer.stage.animationManager;
  const registerAnimation = manager.registerAnimation.bind(manager);
  manager.registerAnimation = animation => {
    if (animation.stoppedPromise !== null && animation.stoppedResolve === null) {
      animation.stoppedPromise = new Promise<void>(resolve => {
        animation.stoppedResolve = resolve;
      });
    }
    registerAnimation(animation);
  };
  const adapter = renderer as RendererMain & {
    canvasFocus: ReturnType<typeof canvasFocus>;
    clockPill: typeof roundRect;
    labelPixels(spec: Parameters<typeof renderer.stage.createTextNodeProps>[0]): HTMLCanvasElement | undefined;
    registerShaderType(name: string, type: unknown): void;
    requestRender(): void;
    memoryInfo(): ReturnType<typeof renderer.stage.txMemManager.getMemoryInfo>;
    measureText(spec: TextSpec): { w: number; h: number };
  };
  adapter.canvasFocus = canvasFocus(renderer.stage);
  adapter.clockPill = roundRect;
  adapter.labelPixels = spec => {
    const props = renderer.stage.createTextNodeProps(spec);
    const pixels = CanvasTextRenderer.renderText(props).imageData;
    return pixels instanceof HTMLCanvasElement ? pixels : undefined;
  };
  adapter.registerShaderType = (name, type) => renderer.stage.shManager.registerShaderType(name, (shaderTypes[name] ?? type) as never);
  adapter.requestRender = () => renderer.stage.requestRender();
  adapter.memoryInfo = () => renderer.stage.txMemManager.getMemoryInfo();
  adapter.measureText = spec => {
    const family = spec.fontFamily ?? "Onest", size = spec.fontSize ?? 32;
    const text = spec.text ?? "";
    const align = spec.textAlign ?? "left";
    const lineHeight = spec.lineHeight ?? 1.2;
    const suffix = spec.overflowSuffix ?? "…";
    const wordBreak = spec.wordBreak ?? "break-word";
    const letterSpacing = spec.letterSpacing ?? 0;
    const maxLines = spec.maxLines ?? 0;
    const maxWidth = spec.maxWidth ?? 0;
    const maxHeight = spec.maxHeight ?? 0;
    const key = `${family}|${size}|${align}|${lineHeight}|${suffix}|${wordBreak}|${letterSpacing}|${maxLines}|${maxWidth}|${maxHeight}|${text}`;
    const hit = measureCache.get(key);
    if (hit !== undefined) return hit;
    const measure = (value: string, _family: string, spacing: number) => canvasTextWidth(`${size}px ${family}`, value, spacing);
    const metrics = normalizeFontMetrics({ ...sdfFontMetrics(family), lineGap: 0 }, size);
    const layout = mapTextLayout(measure, metrics, text, align, family, lineHeight, suffix, wordBreak, letterSpacing, maxLines, maxWidth, maxHeight);
    const result = { w: layout[5], h: layout[6] };
    if (measureCache.size >= MEASURE_CACHE_LIMIT) {
      const oldest = measureCache.keys().next().value;
      if (oldest !== undefined) measureCache.delete(oldest);
    }
    measureCache.set(key, result);
    return result;
  };
  return adapter;
}

export function loadCanvasFonts(renderer: unknown) {
  const stage = (renderer as RendererMain).stage;
  const optical = [17, 28, 32, 48, 50, 52, 55, 56, 80, 90, 92, 104].map(size => `Bricolage800Optical${size}`);
  const faces: [string[], string][] = [
    [["Onest"], onest400], [["Onest500"], onest500], [["Onest600"], onest600],
    [["Onest700", "Onest700Tabular"], onest700], [["Bricolage700"], bricolage700],
    [["Bricolage800", ...optical], bricolage800],
  ];
  return Promise.all(faces.map(([families, fontUrl]) => stage.loadFont("canvas", { fontFamily: families, fontUrl, metrics: { ...sdfFontMetrics(families[0]), lineGap: 0 } }))).then((res) => {
    measureCache.clear();
    return res;
  });
}

export function disposeCanvasRenderer(renderer: unknown): void {
  const active = renderer as RendererMain;
  active.pause({ immediate: true });
  (active.stage.renderer as DamageCanvasRenderer).disposeSurfaces();
  active.root.destroy();
  active.stage.cleanup(true);
  active.stage.cleanupTextRenderers();
  active.removeAllListeners();
}
