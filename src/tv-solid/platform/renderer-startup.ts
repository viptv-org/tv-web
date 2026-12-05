import { createRenderer, loadFonts, registerDefaultShaders } from "@solidtv/solid";
import { prefetchFont, type RendererMain } from "@solidtv/renderer";
import { sdfFonts } from "../fonts";
import {
  prepareBrowserRenderer,
  prepareCanvasRenderer,
  type BrowserRendererHost,
} from "./browser-renderer";

type RendererSetup = ReturnType<typeof createRenderer>;
export type BrowserRendererSetup = RendererSetup & { host: BrowserRendererHost };

interface StartupOptions<T> {
  settings: NonNullable<Parameters<typeof createRenderer>[0]>;
  target: string | HTMLElement;
  ready: Promise<T>;
  onRenderer?: (setup: BrowserRendererSetup) => void;
  mount: (setup: BrowserRendererSetup, ready: T) => void;
}

class StartupContextLost extends Error {}

function effectiveBackingScale(mode: "webgl" | "canvas"): { logical: number; physical: number } {
  // Logical ratio drives the CSS canvas size, so it must always fill the
  // viewport. The physical ratio then caps the backing store (720p on PS4
  // Canvas2D) without letterboxing the app inside the window.
  const logical = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const maxScale =
    mode === "canvas" && /PlayStation 4/i.test(navigator.userAgent)
      ? 1280 / 1920
      : 1;
  const physical = Math.min(
    window.devicePixelRatio || 1,
    maxScale / Math.max(logical, 0.001),
  );
  return { logical, physical };
}

function webglPerformanceSettings(): Partial<StartupOptions<unknown>["settings"]> {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const platform =
    typeof document !== "undefined" ? document.documentElement.dataset.tvPlatform : "";
  const chromeMatch = /Chrome\/(\d+)\./.exec(ua);
  const legacyChrome = chromeMatch !== null && Number(chromeMatch[1]) <= 90;
  const constrainedTv =
    platform === "vizio" ||
    platform === "tizen" ||
    platform === "webos" ||
    legacyChrome ||
    /\b(?:VIZIO|SmartCast|Conjure|Tizen|Web0S|webOS)\b/i.test(ua);
  return {
    imageAtlas: true,
    // Keep per-frame GL texture uploads inside the 16.6ms frame budget instead
    // of the 25ms default so decode bursts never stall TV navigation.
    textureProcessingTimeLimit: constrainedTv ? 6 : 8,
    // Default 14 concurrent decodes saturates ARMv7l TV CPUs (e.g. Vizio Chrome 85).
    imageDecodeConcurrency: constrainedTv ? 4 : 6,
    boundsMargin: [80, 80, 200, 80],
  };
}

async function attempt<T>(host: BrowserRendererHost, options: StartupOptions<T>): Promise<void> {
  let setup: RendererSetup | undefined;
  let lost = false;
  let mounted = false;
  let rejectLoss!: (error: Error) => void;
  const contextLost = new Promise<never>((_resolve, reject) => {
    rejectLoss = reject;
  });
  void contextLost.catch(() => {});
  const onLost = () => {
    lost = true;
    rejectLoss(new StartupContextLost("Graphics context lost during startup"));
  };
  if (host.mode === "webgl") host.canvas.addEventListener("webglcontextlost", onLost);
  try {
    if (host.isContextLost?.()) throw new StartupContextLost();
    const scale = effectiveBackingScale(host.mode);
    const ps4Canvas =
      host.mode === "canvas" &&
      typeof navigator !== "undefined" &&
      /PlayStation 4/i.test(navigator.userAgent);
    setup = createRenderer(
      {
        ...(host.mode === "webgl" ? webglPerformanceSettings() : {}),
        ...options.settings,
        // Software Canvas2D on PS4 needs a 33ms budget; the native <video>
        // still presents at its own framerate, so only the UI cadence drops.
        ...(ps4Canvas ? { targetFPS: 30 } : {}),
        deviceLogicalPixelRatio: scale.logical,
        devicePhysicalPixelRatio: scale.physical,
        canvas: host.canvas,
      },
      options.target,
    );
    const renderer = setup.renderer as RendererMain;
    if (host.mode === "webgl") renderer.on("contextLost", onLost);
    if (lost || host.isContextLost?.()) throw new StartupContextLost();
    host.canvas.style.position = "absolute";
    host.canvas.style.left = "50%";
    host.canvas.style.top = "50%";
    host.canvas.style.transform = "translate(-50%, -50%)";
    registerDefaultShaders(renderer);
    options.onRenderer?.({ ...setup, host });
    // A constructed stage immediately claims the parallel font prefetches.
    if (host.mode === "webgl") for (const font of sdfFonts) prefetchFont(font);
    const fonts = host.loadFonts ? host.loadFonts(renderer) : loadFonts(sdfFonts);
    const [, ready] = await Promise.race([Promise.all([fonts, options.ready]), contextLost]);
    if (lost || host.isContextLost?.()) throw new StartupContextLost();
    if (host.mode === "webgl") {
      let reloadTimer: ReturnType<typeof setTimeout> | undefined;
      const onVisibilityReload = () => {
        if (!document.hidden) location.reload();
      };
      const onRuntimeLost = (event?: Event) => {
        event?.preventDefault?.();
        window.dispatchEvent(new Event("viptv:renderer-context-lost"));
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          if (!document.hidden) location.reload();
          else document.addEventListener("visibilitychange", onVisibilityReload, { once: true });
        }, 1500);
      };
      const onRuntimeRestored = () => {
        clearTimeout(reloadTimer);
        document.removeEventListener("visibilitychange", onVisibilityReload);
        renderer.requestRender();
      };
      const disposeOriginal = host.dispose;
      host.dispose = (target) => {
        clearTimeout(reloadTimer);
        document.removeEventListener("visibilitychange", onVisibilityReload);
        host.canvas.removeEventListener("webglcontextlost", onRuntimeLost);
        host.canvas.removeEventListener("webglcontextrestored", onRuntimeRestored);
        renderer.off("contextLost", onRuntimeLost);
        disposeOriginal(target);
      };
      host.canvas.addEventListener("webglcontextlost", onRuntimeLost);
      host.canvas.addEventListener("webglcontextrestored", onRuntimeRestored);
      renderer.on("contextLost", onRuntimeLost);
    }
    mounted = true;
    options.mount({ ...setup, host }, ready);
  } catch (error) {
    const contextFailure =
      !mounted && (lost || !!host.isContextLost?.() || error instanceof StartupContextLost);
    try {
      if (setup) host.dispose(setup.renderer);
    } catch (cleanupError) {
      if (!contextFailure) throw cleanupError;
    } finally {
      host.canvas.remove();
    }
    if (contextFailure) throw new StartupContextLost();
    throw error;
  } finally {
    host.canvas.removeEventListener("webglcontextlost", onLost);
    if (setup && host.mode === "webgl") (setup.renderer as RendererMain).off("contextLost", onLost);
  }
}

export async function startBrowserRenderer<T>(options: StartupOptions<T>): Promise<void> {
  void options.ready.catch(() => {});
  const host = await prepareBrowserRenderer();
  try {
    await attempt(host, options);
  } catch (error) {
    if (!(error instanceof StartupContextLost) || host.mode !== "webgl") throw error;
    await attempt(await prepareCanvasRenderer(), options);
  }
}
