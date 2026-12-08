export type VideoAspectMode = "fit" | "fill";

export interface VideoBox {
  left: number;
  top: number;
  width: number;
  height: number;
  objectFit: "contain" | "cover";
  explicit: boolean;
}

export interface VideoAspectController {
  mode: () => VideoAspectMode;
  setMode: (mode: VideoAspectMode) => VideoBox;
  toggle: () => VideoAspectMode;
  sync: () => VideoBox;
  reset: (resetMode?: boolean) => VideoBox;
  dispose: () => void;
}

function formatPx(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${Object.is(rounded, -0) ? 0 : rounded}px`;
}

export function computeVideoBox(
  viewportWidth: number,
  viewportHeight: number,
  videoWidth: number,
  videoHeight: number,
  mode: VideoAspectMode = "fit",
): VideoBox {
  const objectFit = mode === "fill" ? "cover" : "contain";
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return { left: 0, top: 0, width: 0, height: 0, objectFit, explicit: false };
  }
  if (
    !Number.isFinite(videoWidth) ||
    !Number.isFinite(videoHeight) ||
    videoWidth <= 0 ||
    videoHeight <= 0
  ) {
    return {
      left: 0,
      top: 0,
      width: viewportWidth,
      height: viewportHeight,
      objectFit,
      explicit: false,
    };
  }
  const videoAspect = videoWidth / videoHeight;
  const viewportAspect = viewportWidth / viewportHeight;
  const fitByWidth = mode === "fill"
    ? videoAspect < viewportAspect
    : videoAspect >= viewportAspect;
  const width = fitByWidth ? viewportWidth : viewportHeight * videoAspect;
  const height = fitByWidth ? viewportWidth / videoAspect : viewportHeight;
  return {
    left: (viewportWidth - width) / 2,
    top: (viewportHeight - height) / 2,
    width,
    height,
    objectFit,
    explicit: true,
  };
}

export function readViewportSize(
  video?: Partial<HTMLVideoElement> | null,
  container?: Partial<HTMLElement> | null,
): { width: number; height: number } {
  const layer = container ??
    (video?.parentElement as Partial<HTMLElement> | null | undefined) ??
    (typeof document !== "undefined" ? document.getElementById("video-layer") : null);
  if (layer) {
    const clientWidth = Number(layer.clientWidth);
    const clientHeight = Number(layer.clientHeight);
    if (Number.isFinite(clientWidth) && Number.isFinite(clientHeight) && clientWidth > 0 && clientHeight > 0) {
      return { width: clientWidth, height: clientHeight };
    }
    if (typeof layer.getBoundingClientRect === "function") {
      const rect = layer.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        return { width: rect.width, height: rect.height };
      }
    }
  }
  if (typeof window !== "undefined" && window.innerWidth > 0 && window.innerHeight > 0) {
    return { width: window.innerWidth, height: window.innerHeight };
  }
  const root = typeof document !== "undefined" ? document.documentElement : undefined;
  if (root && root.clientWidth > 0 && root.clientHeight > 0) {
    return { width: root.clientWidth, height: root.clientHeight };
  }
  return { width: 0, height: 0 };
}

export function applyVideoBox(
  video: Partial<HTMLVideoElement> | null | undefined,
  box: VideoBox,
): void {
  const style = video?.style;
  if (!style) return;
  if (box.explicit) {
    style.left = formatPx(box.left);
    style.top = formatPx(box.top);
    style.width = formatPx(box.width);
    style.height = formatPx(box.height);
  } else {
    style.left = "0px";
    style.top = "0px";
    style.width = "100%";
    style.height = "100%";
  }
  style.objectFit = box.objectFit;
}

export function resetVideoBox(
  video: Partial<HTMLVideoElement> | null | undefined,
  mode: VideoAspectMode = "fit",
): VideoBox {
  const box: VideoBox = {
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    objectFit: mode === "fill" ? "cover" : "contain",
    explicit: false,
  };
  applyVideoBox(video, box);
  return box;
}

export function syncVideoAspect(
  video: Partial<HTMLVideoElement> | null | undefined,
  mode: VideoAspectMode = "fit",
  container?: Partial<HTMLElement> | null,
): VideoBox {
  const viewport = readViewportSize(video, container);
  const box = computeVideoBox(
    viewport.width,
    viewport.height,
    Number(video?.videoWidth) || 0,
    Number(video?.videoHeight) || 0,
    mode,
  );
  applyVideoBox(video, box);
  return box;
}

export function bindVideoAspect(
  video: Partial<HTMLVideoElement> | null | undefined,
  options: {
    initialMode?: VideoAspectMode;
    container?: () => Partial<HTMLElement> | null | undefined;
    onChange?: (mode: VideoAspectMode) => void;
  } = {},
): VideoAspectController {
  let currentMode: VideoAspectMode = options.initialMode ?? "fit";
  const sync = () => syncVideoAspect(video, currentMode, options.container?.());
  const onVideoEvent = () => {
    sync();
  };
  const onWindowResize = () => {
    sync();
  };

  if (typeof video?.addEventListener === "function") {
    video.addEventListener("loadedmetadata", onVideoEvent);
    video.addEventListener("loadeddata", onVideoEvent);
    video.addEventListener("resize", onVideoEvent);
    video.addEventListener("playing", onVideoEvent);
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("resize", onWindowResize);
  }

  function setMode(next: VideoAspectMode): VideoBox {
    if (currentMode !== next) {
      currentMode = next;
      options.onChange?.(currentMode);
    }
    return sync();
  }

  function toggle(): VideoAspectMode {
    const next: VideoAspectMode = currentMode === "fit" ? "fill" : "fit";
    setMode(next);
    return next;
  }

  function reset(resetMode = true): VideoBox {
    if (resetMode && currentMode !== "fit") {
      currentMode = "fit";
      options.onChange?.(currentMode);
    }
    return resetVideoBox(video, currentMode);
  }

  function dispose(): void {
    if (typeof video?.removeEventListener === "function") {
      video.removeEventListener("loadedmetadata", onVideoEvent);
      video.removeEventListener("loadeddata", onVideoEvent);
      video.removeEventListener("resize", onVideoEvent);
      video.removeEventListener("playing", onVideoEvent);
    }
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("resize", onWindowResize);
    }
  }

  return {
    mode: () => currentMode,
    setMode,
    toggle,
    sync,
    reset,
    dispose,
  };
}
