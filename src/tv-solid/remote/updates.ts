export const UPDATE_CHECK_INTERVAL_MILLIS = 60 * 60 * 1000;
export const UPDATE_RETURN_CHECK_INTERVAL_MILLIS = 10 * 60 * 1000;
export const UPDATE_IDLE_MILLIS = 5 * 60 * 1000;
export const UPDATE_REQUIRED_MESSAGE =
  "Update VIPTV to use this server's current catalog and playback APIs.";

const RELOAD_MARK_KEY = "viptv-update-reload";
const SIGN_IN_SCREENS = new Set(["welcome", "pairing", "signed-in", "setup"]);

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

export interface UpdateScreenState {
  screen: string;
  zone?: string;
  overlayKind?: string;
  openingSource: boolean;
  sourceLoading: boolean;
}

export type UpdatePending = "none" | "build" | "required";
export type UpdateTrigger = "check" | "timer" | "resume" | "required" | "state" | "activity";

export interface UpdateReloadState {
  pending: UpdatePending;
  trigger: UpdateTrigger;
  screen: string;
  zone?: string;
  overlayKind?: string;
  openingSource: boolean;
  sourceLoading: boolean;
  visible: boolean;
  idleMillis: number;
  hiddenForMillis?: number;
}

export type UpdateReloadDecision =
  | { action: "none" }
  | { action: "reload" }
  | { action: "wait"; delayMillis: number | null };

export interface UpdateWatcherOptions {
  platform: string;
  currentBuildId?: string;
  buildUrl?: string;
  reload?: () => void;
  state: () => UpdateScreenState;
  lastActivity?: () => number;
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
  state(): void;
  activity(): void;
  required(): void;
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

export function updateReloadDecision(state: UpdateReloadState): UpdateReloadDecision {
  if (state.pending === "none") return { action: "none" };
  const player = state.screen === "player";
  const sourceOpening = state.openingSource || state.sourceLoading;
  const textEntry = state.overlayKind === "text" ||
    (state.screen === "search" && state.zone === "keyboard") ||
    state.screen === "setup";
  if (state.pending === "required") {
    if (player || sourceOpening || textEntry) return { action: "wait", delayMillis: null };
    return { action: "reload" };
  }
  const blocked = player ||
    SIGN_IN_SCREENS.has(state.screen) ||
    sourceOpening ||
    state.overlayKind !== undefined ||
    (state.screen === "search" && state.zone === "keyboard");
  if (blocked || !state.visible) return { action: "wait", delayMillis: null };
  if (state.trigger === "resume") {
    if ((state.hiddenForMillis ?? 0) >= UPDATE_IDLE_MILLIS) return { action: "reload" };
    return { action: "wait", delayMillis: UPDATE_IDLE_MILLIS };
  }
  if (state.trigger === "timer" || state.trigger === "check") {
    const idle = Math.max(0, state.idleMillis);
    if (idle >= UPDATE_IDLE_MILLIS) return { action: "reload" };
    return { action: "wait", delayMillis: UPDATE_IDLE_MILLIS - idle };
  }
  return { action: "wait", delayMillis: UPDATE_IDLE_MILLIS };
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
      state() {},
      activity() {},
      required() {},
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

  let fallbackActivity = now();
  const activityAt = () => options.lastActivity ? options.lastActivity() : fallbackActivity;
  let baseAt = now();
  let hiddenAt: number | undefined;
  let started = false;
  let stopped = false;
  let reloaded = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let lastCheck: number | undefined;
  let flight: Promise<void> | undefined;
  let controller: AbortController | undefined;
  let pendingBuild: string | undefined;
  let pendingRequired = false;

  const isHidden = () => doc?.hidden === true || doc?.visibilityState === "hidden";

  function clearIdleTimer() {
    if (idleTimer === undefined) return;
    clearTimeout(idleTimer);
    idleTimer = undefined;
  }

  function invokeReload() {
    try {
      reload!();
    } catch {
    }
  }

  function attemptReload(): boolean {
    clearIdleTimer();
    if (stopped || reloaded || (!pendingBuild && !pendingRequired)) return false;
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

  function evaluate(trigger: UpdateTrigger, hiddenForMillis?: number): boolean {
    if (stopped || reloaded) return false;
    const app = options.state();
    const decision = updateReloadDecision({
      pending: pendingRequired ? "required" : pendingBuild ? "build" : "none",
      trigger,
      screen: app.screen,
      zone: app.zone,
      overlayKind: app.overlayKind,
      openingSource: app.openingSource,
      sourceLoading: app.sourceLoading,
      visible: !isHidden(),
      idleMillis: Math.max(0, now() - Math.max(activityAt(), baseAt)),
      ...(hiddenForMillis !== undefined ? { hiddenForMillis } : {}),
    });
    if (decision.action === "reload") return attemptReload();
    clearIdleTimer();
    if (decision.action === "wait" && decision.delayMillis !== null &&
      pendingBuild && !pendingRequired && !isHidden()) {
      idleTimer = setTimeout(() => {
        idleTimer = undefined;
        evaluate("timer");
      }, Math.max(0, decision.delayMillis));
    }
    return false;
  }

  function check(resumeHiddenForMillis?: number): Promise<void> {
    if (stopped || reloaded || isHidden()) return Promise.resolve();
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
        evaluate(resumeHiddenForMillis === undefined ? "check" : "resume", resumeHiddenForMillis);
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
      const work = hourlyDue() ? check() : Promise.resolve();
      void work.finally(() => {
        if (!stopped) schedule();
      });
    }, UPDATE_CHECK_INTERVAL_MILLIS);
  }

  function hide() {
    if (stopped) return;
    if (hiddenAt === undefined) hiddenAt = now();
    clearIdleTimer();
  }

  function resume() {
    if (stopped || reloaded || isHidden()) return;
    const hiddenFor = hiddenAt === undefined ? 0 : Math.max(0, now() - hiddenAt);
    hiddenAt = undefined;
    baseAt = now();
    if (pendingBuild || pendingRequired) {
      if (evaluate("resume", hiddenFor)) return;
    }
    const current = now();
    if (
      lastCheck !== undefined &&
      current >= lastCheck &&
      current - lastCheck < UPDATE_RETURN_CHECK_INTERVAL_MILLIS
    )
      return;
    void check(hiddenFor);
  }

  const onVisibility = () => {
    if (stopped) return;
    if (isHidden()) hide();
    else resume();
  };
  const onPageShow = () => {
    if (stopped) return;
    resume();
  };
  const onPageHide = () => {
    if (stopped) return;
    hide();
  };
  const onRelaunch = () => {
    if (stopped) return;
    resume();
  };

  function stateChanged() {
    if (stopped || reloaded) return;
    if (pendingBuild) baseAt = now();
    if (!pendingBuild && !pendingRequired) return;
    evaluate("state");
  }

  function activity() {
    if (stopped || reloaded) return;
    fallbackActivity = now();
    baseAt = now();
    if (!pendingBuild && !pendingRequired) return;
    evaluate("activity");
  }

  return {
    start() {
      if (started || stopped) return;
      started = true;
      baseAt = now();
      fallbackActivity = now();
      doc?.addEventListener("visibilitychange", onVisibility);
      win?.addEventListener("pagehide", onPageHide);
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
      clearIdleTimer();
      controller?.abort();
      controller = undefined;
      doc?.removeEventListener("visibilitychange", onVisibility);
      win?.removeEventListener("pagehide", onPageHide);
      win?.removeEventListener("pageshow", onPageShow);
      if (platform === "webos") win?.removeEventListener("webOSRelaunch", onRelaunch);
    },
    resume,
    check,
    state: stateChanged,
    activity,
    required() {
      if (stopped || reloaded) return;
      pendingRequired = true;
      evaluate("required");
    },
  };
}
