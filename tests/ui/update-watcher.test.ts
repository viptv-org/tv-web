import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createUpdateWatcher,
  parseBuildId,
  readBuildId,
  UPDATE_CHECK_INTERVAL_MILLIS,
  UPDATE_IDLE_MILLIS,
  UPDATE_RETURN_CHECK_INTERVAL_MILLIS,
  updateReloadDecision,
  type UpdateReloadDecision,
  type UpdateReloadState,
  type UpdateScreenState,
  type UpdateStorage,
} from "../../src/tv-solid/remote/updates";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function memoryStorage(): UpdateStorage {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function harness(overrides: Record<string, unknown> = {}) {
  const storage = memoryStorage();
  const reload = vi.fn();
  const fetcher = (overrides.fetcher as unknown as ReturnType<typeof vi.fn>) ?? vi.fn(async () => json({ id: "build-2" }));
  let activity = Date.now();
  const screenState: UpdateScreenState = {
    screen: "home",
    zone: "content",
    overlayKind: undefined,
    openingSource: false,
    sourceLoading: false,
  };
  const watcher = createUpdateWatcher({
    platform: "web",
    currentBuildId: "build-1",
    buildUrl: "https://tv.example/tv/build.json",
    reload,
    state: () => screenState,
    lastActivity: () => activity,
    storage,
    fetcher: fetcher as unknown as typeof fetch,
    document: null,
    window: null,
    ...overrides,
  });
  return {
    watcher,
    storage,
    reload,
    fetcher,
    screenState,
    setState: (patch: Partial<UpdateScreenState>) => {
      Object.assign(screenState, patch);
      watcher.state();
    },
    input: () => {
      activity = Date.now();
      watcher.activity();
    },
  };
}

function fakeHost() {
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();
  const add = (map: Map<string, Set<() => void>>, type: string, listener: () => void) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type)!.add(listener);
  };
  const remove = (map: Map<string, Set<() => void>>, type: string, listener: () => void) => {
    map.get(type)?.delete(listener);
  };
  const fire = (map: Map<string, Set<() => void>>, type: string) => {
    for (const listener of [...(map.get(type) ?? [])]) listener();
  };
  const doc = {
    hidden: false,
    visibilityState: "visible",
    addEventListener(type: string, listener: () => void) {
      add(docListeners, type, listener);
    },
    removeEventListener(type: string, listener: () => void) {
      remove(docListeners, type, listener);
    },
  };
  const win = {
    addEventListener(type: string, listener: () => void) {
      add(winListeners, type, listener);
    },
    removeEventListener(type: string, listener: () => void) {
      remove(winListeners, type, listener);
    },
  };
  return {
    doc,
    win,
    hide: () => {
      doc.hidden = true;
      doc.visibilityState = "hidden";
      fire(docListeners, "visibilitychange");
    },
    show: () => {
      doc.hidden = false;
      doc.visibilityState = "visible";
      fire(docListeners, "visibilitychange");
    },
    pageshow: () => fire(winListeners, "pageshow"),
    pagehide: () => fire(winListeners, "pagehide"),
    docListenerCount: (type: string) => docListeners.get(type)?.size ?? 0,
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("build id parsing", () => {
  it("accepts the small build file and rejects anything else", () => {
    expect(parseBuildId('{"id":"abc123"}')).toBe("abc123");
    expect(parseBuildId('{"id":" abc123 "}')).toBe("abc123");
    expect(parseBuildId('{"id":""}')).toBeUndefined();
    expect(parseBuildId('{"id":42}')).toBeUndefined();
    expect(parseBuildId('{"build":"abc"}')).toBeUndefined();
    expect(parseBuildId("<!doctype html><html></html>")).toBeUndefined();
    expect(parseBuildId("")).toBeUndefined();
  });

  it("reads the build id the page was built with", () => {
    document.head.innerHTML = '<meta name="viptv-build-id" content=" build-1 ">';
    expect(readBuildId(document)).toBe("build-1");
    document.head.innerHTML = "";
    expect(readBuildId(document)).toBeUndefined();
  });
});

describe("reload decision table", () => {
  const wait = (delayMillis: number | null): UpdateReloadDecision => ({ action: "wait", delayMillis });
  const reload: UpdateReloadDecision = { action: "reload" };
  const none: UpdateReloadDecision = { action: "none" };
  const base: UpdateReloadState = {
    pending: "build",
    trigger: "timer",
    screen: "home",
    zone: "content",
    overlayKind: undefined,
    openingSource: false,
    sourceLoading: false,
    visible: true,
    idleMillis: UPDATE_IDLE_MILLIS,
  };
  const overlayKinds = ["choices", "confirm", "calibration", "text", "sources", "avatar", "next", "tracks"];
  const cases: [string, Partial<UpdateReloadState>, UpdateReloadDecision][] = [
    ["no pending build", { pending: "none" }, none],
    ["idle for 5 minutes on Home", {}, reload],
    ["idle for 4:59 on Home", { idleMillis: UPDATE_IDLE_MILLIS - 1000 }, wait(1000)],
    ["screen change on Home", { trigger: "state" }, wait(UPDATE_IDLE_MILLIS)],
    ["key or pointer input on Home", { trigger: "activity" }, wait(UPDATE_IDLE_MILLIS)],
    ["check answers after 5 idle minutes", { trigger: "check" }, reload],
    ["check answers while active", { trigger: "check", idleMillis: 4 * 60_000 }, wait(60_000)],
    ["playing or paused in the player", { screen: "player", zone: "player", trigger: "check", idleMillis: 60 * 60_000 }, wait(null)],
    ["paused player after an hour", { screen: "player", zone: "player", idleMillis: 60 * 60_000 }, wait(null)],
    ["welcome screen", { screen: "welcome", zone: "actions", idleMillis: 60 * 60_000 }, wait(null)],
    ["pairing screen", { screen: "pairing", zone: "pairing", idleMillis: 60 * 60_000 }, wait(null)],
    ["signed-in confirmation", { screen: "signed-in", zone: "confirmation", idleMillis: 60 * 60_000 }, wait(null)],
    ["setup screen", { screen: "setup", zone: "setup", idleMillis: 60 * 60_000 }, wait(null)],
    ["idle in the profile picker", { screen: "profiles", zone: "profiles" }, reload],
    ["picking a profile", { screen: "profiles", zone: "profiles", trigger: "state", idleMillis: 60 * 60_000 }, wait(UPDATE_IDLE_MILLIS)],
    ["search keyboard entry", { screen: "search", zone: "keyboard", idleMillis: 60 * 60_000 }, wait(null)],
    ["search results", { screen: "search", zone: "content" }, reload],
    ["source opening", { openingSource: true, idleMillis: 60 * 60_000 }, wait(null)],
    ["source loading", { sourceLoading: true, idleMillis: 60 * 60_000 }, wait(null)],
    ["hidden app", { visible: false, idleMillis: 60 * 60_000 }, wait(null)],
    ["resume after hidden 1 minute", { trigger: "resume", hiddenForMillis: 60_000 }, wait(UPDATE_IDLE_MILLIS)],
    ["resume after hidden 5 minutes", { trigger: "resume", hiddenForMillis: UPDATE_IDLE_MILLIS }, reload],
    ["resume after hidden 10 minutes", { trigger: "resume", hiddenForMillis: 10 * 60_000 }, reload],
    ["resume after hidden 10 minutes in the player", { trigger: "resume", hiddenForMillis: 10 * 60_000, screen: "player", zone: "player" }, wait(null)],
    ["resume after hidden 10 minutes in the profile picker", { trigger: "resume", hiddenForMillis: 10 * 60_000, screen: "profiles", zone: "profiles" }, reload],
    ["required update on Home", { pending: "required", trigger: "required" }, reload],
    ["required update on state change", { pending: "required", trigger: "state" }, reload],
    ["required update on setup", { pending: "required", trigger: "required", screen: "setup", zone: "setup" }, wait(null)],
    ["required update in the player", { pending: "required", trigger: "required", screen: "player", zone: "player" }, wait(null)],
    ["required update during source opening", { pending: "required", trigger: "required", openingSource: true }, wait(null)],
    ["required update during source loading", { pending: "required", trigger: "required", sourceLoading: true }, wait(null)],
    ["required update in a text field", { pending: "required", trigger: "required", overlayKind: "text" }, wait(null)],
    ["required update in search text entry", { pending: "required", trigger: "required", screen: "search", zone: "keyboard" }, wait(null)],
    ...overlayKinds.map((kind): [string, Partial<UpdateReloadState>, UpdateReloadDecision] => [
      `idle behind a ${kind} overlay`,
      { overlayKind: kind, idleMillis: 60 * 60_000 },
      wait(null),
    ]),
  ];

  it.each(cases)("%s", (_label, patch, expected) => {
    expect(updateReloadDecision({ ...base, ...patch })).toEqual(expected);
  });
});

describe("update watcher", () => {
  it("reloads once the build is idle and revalidates the build file", async () => {
    vi.useFakeTimers();
    const { watcher, reload, fetcher } = harness();
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledWith(
      "https://tv.example/tv/build.json",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("does nothing while the running bundle is the deployed build", async () => {
    vi.useFakeTimers();
    const { watcher, reload, fetcher } = harness({
      fetcher: vi.fn(async () => json({ id: "build-1" })),
    });
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(reload).not.toHaveBeenCalled();
    watcher.stop();
  });

  it("ignores a missing, invalid or HTML build file without scheduling a reload", async () => {
    vi.useFakeTimers();
    for (const fetcher of [
      vi.fn(async () => new Response("not found", { status: 404 })),
      vi.fn(async () => new Response("not json")),
      vi.fn(async () => new Response("<!doctype html><html></html>")),
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    ]) {
      const { watcher, reload } = harness({ fetcher });
      watcher.start();
      await flush();
      await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
      expect(reload).not.toHaveBeenCalled();
      watcher.stop();
    }
  });

  it("does not reload on Back from the player and reloads 5 idle minutes later", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { watcher, reload, setState, input, screenState } = harness();
    screenState.screen = "player";
    screenState.zone = "player";
    watcher.start();
    await flush();
    expect(reload).not.toHaveBeenCalled();
    input();
    setState({ screen: "home", zone: "hero" });
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS - 1);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("does not reload when picking a profile", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { watcher, reload, setState, input } = harness();
    setState({ screen: "profiles", zone: "profiles" });
    watcher.start();
    await flush();
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    input();
    setState({ screen: "home", zone: "hero" });
    expect(reload).not.toHaveBeenCalled();
    watcher.stop();
  });

  it("reloads when idle in the profile picker", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { watcher, reload, setState } = harness();
    setState({ screen: "profiles", zone: "profiles" });
    watcher.start();
    await flush();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("restarts the idle wait on input at 4:59", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { watcher, reload, input } = harness();
    watcher.start();
    await flush();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS - 1000);
    input();
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS - 1000);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("reloads on resume only after being hidden for five minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const host = fakeHost();
    const short = harness({ document: host.doc, window: host.win });
    short.watcher.start();
    await flush();
    host.hide();
    await vi.advanceTimersByTimeAsync(60_000);
    host.show();
    expect(short.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS - 1);
    expect(short.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(short.reload).toHaveBeenCalledOnce();
    short.watcher.stop();

    const longHost = fakeHost();
    const long = harness({ document: longHost.doc, window: longHost.win });
    long.watcher.start();
    await flush();
    longHost.hide();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(long.reload).not.toHaveBeenCalled();
    longHost.show();
    expect(long.reload).toHaveBeenCalledOnce();
    long.watcher.stop();
  });

  it("does not reload while a player is paused for an hour", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { watcher, reload, setState } = harness();
    setState({ screen: "player", zone: "player" });
    watcher.start();
    await flush();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(reload).not.toHaveBeenCalled();
    watcher.stop();
  });

  it("reloads for client_update_required on Home at once", async () => {
    vi.useFakeTimers();
    const { watcher, reload } = harness({
      fetcher: vi.fn(async () => json({ id: "build-1" })),
    });
    watcher.start();
    await flush();
    watcher.required();
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("defers client_update_required while playing and reloads on the way out", async () => {
    vi.useFakeTimers();
    const { watcher, reload, setState } = harness({
      fetcher: vi.fn(async () => json({ id: "build-1" })),
    });
    setState({ screen: "player", zone: "player" });
    watcher.start();
    await flush();
    watcher.required();
    expect(reload).not.toHaveBeenCalled();
    setState({ screen: "home", zone: "hero" });
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("checks hourly while open and on resume after ten minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    let body = json({ id: "build-1" });
    const fetcher = vi.fn(async () => body);
    const hourly = harness({ fetcher });
    hourly.watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    body = json({ id: "build-2" });
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS - 1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    hourly.watcher.stop();

    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const resumeFetcher = vi.fn(async () => json({ id: "build-1" }));
    const resumed = harness({ fetcher: resumeFetcher });
    resumed.watcher.start();
    await flush();
    expect(resumeFetcher).toHaveBeenCalledTimes(1);
    resumed.watcher.resume();
    await flush();
    expect(resumeFetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_RETURN_CHECK_INTERVAL_MILLIS);
    resumed.watcher.resume();
    await flush();
    expect(resumeFetcher).toHaveBeenCalledTimes(2);
    resumed.watcher.stop();

    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const offline = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(json({ id: "build-2" }));
    const retried = harness({ fetcher: offline });
    retried.watcher.start();
    await flush();
    expect(offline).toHaveBeenCalledTimes(1);
    retried.watcher.resume();
    await flush();
    expect(offline).toHaveBeenCalledTimes(2);
    expect(retried.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(retried.reload).toHaveBeenCalledOnce();
    retried.watcher.stop();
  });

  it("creates the idle timer only while a build is pending", async () => {
    vi.useFakeTimers();
    const current = harness({ fetcher: vi.fn(async () => json({ id: "build-1" })) });
    current.watcher.start();
    await flush();
    expect(vi.getTimerCount()).toBe(1);
    current.watcher.stop();
    expect(vi.getTimerCount()).toBe(0);

    const pending = harness();
    pending.watcher.start();
    await flush();
    expect(vi.getTimerCount()).toBe(2);
    pending.watcher.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts no timer and makes no request on Roku or when the check cannot work", async () => {
    vi.useFakeTimers();
    for (const overrides of [
      { platform: "roku" },
      { currentBuildId: undefined },
      { buildUrl: undefined },
      { reload: undefined },
    ]) {
      const { watcher, fetcher, reload } = harness(overrides);
      watcher.start();
      await flush();
      expect(fetcher).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      watcher.required();
      expect(reload).not.toHaveBeenCalled();
      watcher.stop();
    }
  });

  it("never reloads twice in a row for the same build id after a cached old bundle reloads", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const storage = memoryStorage();
    const firstFetcher = vi.fn(async () => json({ id: "build-2" }));
    const firstReload = vi.fn();
    const first = createUpdateWatcher({
      platform: "web",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload: firstReload,
      state: () => ({ screen: "home", zone: "content", openingSource: false, sourceLoading: false }),
      storage,
      fetcher: firstFetcher as unknown as typeof fetch,
      document: null,
      window: null,
    });
    first.start();
    await flush();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(firstReload).toHaveBeenCalledOnce();
    await first.check();
    expect(firstReload).toHaveBeenCalledOnce();
    first.stop();

    const secondFetcher = vi.fn(async () => json({ id: "build-2" }));
    const secondReload = vi.fn();
    const second = createUpdateWatcher({
      platform: "web",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload: secondReload,
      state: () => ({ screen: "home", zone: "content", openingSource: false, sourceLoading: false }),
      storage,
      fetcher: secondFetcher as unknown as typeof fetch,
      document: null,
      window: null,
    });
    second.start();
    await flush();
    expect(secondFetcher).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(UPDATE_IDLE_MILLIS);
    expect(secondReload).not.toHaveBeenCalled();

    secondFetcher.mockResolvedValue(json({ id: "build-3" }));
    await second.check();
    expect(secondReload).toHaveBeenCalledOnce();
    second.stop();
  });

  it("does not loop on client_update_required from a cached old bundle", async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const firstReload = vi.fn();
    const first = createUpdateWatcher({
      platform: "vizio",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload: firstReload,
      state: () => ({ screen: "home", zone: "content", openingSource: false, sourceLoading: false }),
      storage,
      fetcher: vi.fn(async () => json({ id: "build-1" })) as unknown as typeof fetch,
      document: null,
      window: null,
    });
    first.required();
    expect(firstReload).toHaveBeenCalledOnce();
    first.stop();

    const secondReload = vi.fn();
    const second = createUpdateWatcher({
      platform: "vizio",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload: secondReload,
      state: () => ({ screen: "home", zone: "content", openingSource: false, sourceLoading: false }),
      storage,
      fetcher: vi.fn(async () => json({ id: "build-1" })) as unknown as typeof fetch,
      document: null,
      window: null,
    });
    second.required();
    expect(secondReload).not.toHaveBeenCalled();
    second.stop();
  });

  it("checks when the app becomes visible again and stops its timer and listeners", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const host = fakeHost();
    host.hide();
    const fetcher = vi.fn(async () => json({ id: "build-1" }));
    const { watcher } = harness({ fetcher, document: host.doc, window: host.win });
    watcher.start();
    await flush();
    expect(fetcher).not.toHaveBeenCalled();
    host.show();
    await flush();
    expect(fetcher).toHaveBeenCalledOnce();
    host.show();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_RETURN_CHECK_INTERVAL_MILLIS);
    host.show();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    watcher.stop();
    expect(host.docListenerCount("visibilitychange")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    const calls = fetcher.mock.calls.length;
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS * 2);
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });
});
