export const UPDATE_CHECK_INTERVAL_MILLIS = 60 * 60 * 1000;
export const UPDATE_RETURN_CHECK_INTERVAL_MILLIS = 10 * 60 * 1000;
export const UPDATE_REQUIRED_MESSAGE =
  "Update VIPTV to use this server's current catalog and playback APIs.";

const RELOAD_MARK_KEY = "viptv-update-reload";
const SIGN_IN_SCREENS = new Set(["welcome", "pairing", "signed-in", "setup", "profiles"]);

export interface UpdateStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UpdateDocument {
  visibilityState?: string;
  hidden?: boolean;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface UpdateWindow {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface UpdateSafetyState {
  screen: string;
  zone?: string;
  overlayKind?: string;
  openingSource?: boolean;
  sourceLoading?: boolean;
}

export interface UpdateWatcherOptions {
  platform: string;
  currentBuildId?: string;
  buildUrl?: string;
  reload?: () => void;
  canReload: () => boolean;
  storage?: UpdateStorage | null;
  fetcher?: typeof fetch;
  now?: () => number;
  document?: UpdateDocument | null;
  window?: UpdateWindow | null;
}

export interface UpdateWatcher {
  start(): void;
  stop(): void;
  resume(): void;
  check(): Promise<void>;
  required(): void;
  attempt(): void;
}

interface ReloadMark {
  from?: string;
  target?: string;
}

export function isClientUpdateRequired(status: number, code: string | undefined): boolean {
  return status === 409 && code === "client_update_required";
}

export function parseBuildId(text: string): string | undefined {
  if (!text || text.length > 4096) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!value || typeof value !== "object") return undefined;
  const id = (value as { id?: unknown }).id;
  if (typeof id !== "string") return undefined;
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 256 || /[\u0000-\u001f\u007f]/.test(trimmed)) return undefined;
  return trimmed;
}

export function readBuildId(document: Pick<Document, "querySelector"> | undefined): string | undefined {
  const value = document?.querySelector('meta[name="viptv-build-id"]')?.getAttribute("content")?.trim();
  return value || undefined;
}

export function reloadSafe(state: UpdateSafetyState): boolean {
  if (state.screen === "player") return false;
  if (SIGN_IN_SCREENS.has(state.screen)) return false;
  if (state.overlayKind === "text" || state.overlayKind === "sources") return false;
  if (state.screen === "search" && state.zone === "keyboard") return false;
  if (state.openingSource || state.sourceLoading) return false;
  return true;
}

function defaultStorage(): UpdateStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function createUpdateWatcher(options: UpdateWatcherOptions): UpdateWatcher {
  const platform = options.platform;
  const currentBuildId = options.currentBuildId?.trim();
  const buildUrl = options.buildUrl?.trim();
  const reload = options.reload;
  const disabled = platform === "roku" || !currentBuildId || !buildUrl || !reload;
  if (disabled) {
    return {
      start() {},
      stop() {},
      resume() {},
      check: () => Promise.resolve(),
      required() {},
      attempt() {},
    };
  }

  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  const now = options.now ?? (() => Date.now());
  const doc = options.document === undefined
    ? typeof document !== "undefined" ? document : null
    : options.document;
  const win = options.window === undefined
    ? typeof window !== "undefined" ? window : null
    : options.window;

  function loadMark(): ReloadMark {
    try {
      const raw = storage?.getItem(RELOAD_MARK_KEY);
      if (!raw) return {};
      const value = JSON.parse(raw) as unknown;
      if (!value || typeof value !== "object") return {};
      const record = value as Record<string, unknown>;
      return {
        ...(typeof record.from === "string" && record.from ? { from: record.from } : {}),
        ...(typeof record.target === "string" && record.target ? { target: record.target } : {}),
      };
    } catch {
      return {};
    }
  }

  let mark = loadMark();
  function saveMark() {
    try {
      storage?.setItem(RELOAD_MARK_KEY, JSON.stringify(mark));
    } catch {
    }
  }

  let started = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastCheck: number | undefined;
  let flight: Promise<void> | undefined;
  let controller: AbortController | undefined;
  let pendingBuild: string | undefined;
  let pendingRequired = false;
  let reloaded = false;

  const isHidden = () => doc?.hidden === true || doc?.visibilityState === "hidden";

  function invokeReload() {
    try {
      reload!();
    } catch {
    }
  }

  function attemptReload(): boolean {
    if (stopped || reloaded || (!pendingBuild && !pendingRequired)) return false;
    if (!options.canReload()) return false;
    if (pendingBuild) {
      const target = pendingBuild;
      pendingBuild = undefined;
      pendingRequired = false;
      if (mark.target === target) return false;
      mark = { ...mark, target, from: currentBuildId };
      saveMark();
      reloaded = true;
      invokeReload();
      return true;
    }
    pendingRequired = false;
    if (mark.from === currentBuildId) return false;
    mark = { ...mark, from: currentBuildId };
    saveMark();
    reloaded = true;
    invokeReload();
    return true;
  }

  function check(): Promise<void> {
    if (stopped || isHidden()) return Promise.resolve();
    if (flight) return flight;
    const request = new AbortController();
    controller = request;
    flight = (async () => {
      try {
        const response = await fetcher(buildUrl!, {
          method: "GET",
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          headers: { Accept: "application/json" },
          signal: request.signal,
        });
        if (!response.ok || stopped) return;
        const declared = Number(response.headers?.get("content-length"));
        if (Number.isFinite(declared) && declared > 4096) return;
        const id = parseBuildId(await response.text());
        if (!id || stopped) return;
        lastCheck = now();
        if (id === currentBuildId) return;
        pendingBuild = id;
        attemptReload();
      } catch {
      } finally {
        if (controller === request) controller = undefined;
        flight = undefined;
      }
    })();
    return flight;
  }

  function hourlyDue() {
    if (lastCheck === undefined) return true;
    const current = now();
    return current < lastCheck || current - lastCheck >= UPDATE_CHECK_INTERVAL_MILLIS;
  }

  function schedule() {
    if (stopped) return;
    timer = setTimeout(() => {
      timer = undefined;
      const checkNow = hourlyDue() ? check() : Promise.resolve();
      void checkNow.finally(() => {
        if (!stopped) schedule();
      });
    }, UPDATE_CHECK_INTERVAL_MILLIS);
  }

  const onVisibility = () => {
    if (!stopped && !isHidden()) resume();
  };
  const onPageShow = () => {
    if (!stopped) resume();
  };
  const onRelaunch = () => {
    if (!stopped) resume();
  };

  function resume() {
    if (stopped) return;
    if (attemptReload()) return;
    if (isHidden()) return;
    const current = now();
    if (
      lastCheck !== undefined &&
      current >= lastCheck &&
      current - lastCheck < UPDATE_RETURN_CHECK_INTERVAL_MILLIS
    )
      return;
    void check();
  }

  return {
    start() {
      if (started || stopped) return;
      started = true;
      doc?.addEventListener("visibilitychange", onVisibility);
      win?.addEventListener("pageshow", onPageShow);
      if (platform === "webos") win?.addEventListener("webOSRelaunch", onRelaunch);
      schedule();
      void check();
    },
    stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      timer = undefined;
      controller?.abort();
      controller = undefined;
      doc?.removeEventListener("visibilitychange", onVisibility);
      win?.removeEventListener("pageshow", onPageShow);
      if (platform === "webos") win?.removeEventListener("webOSRelaunch", onRelaunch);
    },
    resume,
    check,
    required() {
      if (stopped) return;
      pendingRequired = true;
      attemptReload();
    },
    attempt() {
      attemptReload();
    },
  };
}
