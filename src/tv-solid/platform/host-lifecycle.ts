export interface HostLifecycle {
  suspend: () => void | Promise<void>;
  resume: () => void | Promise<void>;
}

function invoke(action: () => void | Promise<void>): void {
  try {
    const result = action();
    if (result && typeof (result as Promise<void>).catch === "function")
      void (result as Promise<void>).catch(() => {});
  } catch {
  }
}

export function installVisibilityLifecycle(
  lifecycle: HostLifecycle,
  options: { relaunch?: boolean } = {},
): () => void {
  let suspended = false;
  const hidden = () =>
    typeof document !== "undefined" &&
    (document.hidden === true || document.visibilityState === "hidden");
  const hide = () => {
    if (suspended) return;
    suspended = true;
    invoke(lifecycle.suspend);
  };
  const show = () => {
    if (!suspended) return;
    suspended = false;
    invoke(lifecycle.resume);
  };
  const visibility = () => {
    if (hidden()) hide();
    else show();
  };
  const pagehide = () => hide();
  const pageshow = () => show();
  const relaunch = () => {
    window.focus();
    suspended = false;
    invoke(lifecycle.resume);
  };
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", pagehide);
  window.addEventListener("pageshow", pageshow);
  if (options.relaunch) {
    document.addEventListener("webOSRelaunch", relaunch);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pagehide);
      window.removeEventListener("pageshow", pageshow);
      document.removeEventListener("webOSRelaunch", relaunch);
    };
  }
  return () => {
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", pagehide);
    window.removeEventListener("pageshow", pageshow);
  };
}
