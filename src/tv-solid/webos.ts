import { installVisibilityLifecycle, type HostLifecycle } from "./platform/host-lifecycle";

/** LG host behavior only; the TV renderer, focus system and player stay shared. */
export function exitWebos() {
  const host = window as Window & { webOS?: { platformBack(): void }; PalmSystem?: { platformBack(): void } };
  if (host.webOS?.platformBack) host.webOS.platformBack();
  else if (host.PalmSystem?.platformBack) host.PalmSystem.platformBack();
  else window.close();
}

export function installWebosLifecycle(lifecycle: HostLifecycle): () => void {
  return installVisibilityLifecycle(lifecycle, { relaunch: true });
}
