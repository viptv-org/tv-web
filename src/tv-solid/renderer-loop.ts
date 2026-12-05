type LoopControllable = {
  stage?: {
    pauseLoop?: (immediate?: boolean) => void;
    resumeLoop?: () => void;
    requestRender?: () => void;
  };
  pause?: (opts?: { immediate?: boolean }) => void;
  resume?: () => void;
  requestRender?: () => void;
};

let activeRenderer: LoopControllable | undefined;
let clearFrameTimer: ReturnType<typeof setTimeout> | undefined;
let paused = false;

export function registerRendererLoop(renderer: unknown): () => void {
  const next = renderer as LoopControllable;
  activeRenderer = next;
  paused = false;
  return () => {
    clearTimeout(clearFrameTimer);
    clearFrameTimer = undefined;
    if (activeRenderer === next) {
      activeRenderer = undefined;
      paused = false;
    }
  };
}

export function setRendererPaused(nextPaused: boolean): void {
  const renderer = activeRenderer;
  if (!renderer || paused === nextPaused) return;
  paused = nextPaused;
  clearTimeout(clearFrameTimer);
  clearFrameTimer = undefined;
  const stage = renderer.stage;
  if (nextPaused) {
    // Paint one transparent frame so stale chrome never freezes over fullscreen video.
    if (renderer.requestRender) renderer.requestRender();
    else stage?.requestRender?.();
    clearFrameTimer = setTimeout(() => {
      clearFrameTimer = undefined;
      if (!paused || activeRenderer !== renderer) return;
      // The transparent frame above has painted by now. Stop before the next
      // draw rather than waiting for animations to settle: hidden chrome can
      // leave a looping transition armed, and fullscreen video has no UI that
      // needs those frames.
      if (stage?.pauseLoop) {
        stage.pauseLoop(true);
        // A sleeping loop does not poll; wake it so the next tick observes the
        // pause request. The immediate flag stops it before anything is drawn.
        stage.requestRender?.();
      } else {
        renderer.pause?.({ immediate: true });
      }
    }, 80);
    return;
  }
  if (stage?.resumeLoop) stage.resumeLoop();
  else renderer.resume?.();
  if (renderer.requestRender) renderer.requestRender();
  else stage?.requestRender?.();
}
