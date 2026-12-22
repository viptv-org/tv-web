import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createUpdateWatcher,
  parseBuildId,
  readBuildId,
  reloadSafe,
  UPDATE_CHECK_INTERVAL_MILLIS,
  UPDATE_RETURN_CHECK_INTERVAL_MILLIS,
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
  let safe = true;
  const storage = memoryStorage();
  const reload = vi.fn();
  const fetcher = (overrides.fetcher as unknown as ReturnType<typeof vi.fn>) ?? vi.fn(async () => json({ id: "build-2" }));
  const watcher = createUpdateWatcher({
    platform: "web",
    currentBuildId: "build-1",
    buildUrl: "https://tv.example/tv/build.json",
    reload,
    canReload: () => safe,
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
    setSafe: (value: boolean) => {
      safe = value;
    },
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

describe("reload safety", () => {
  it("blocks playback, source opening, text entry and the sign-in screens", () => {
    const base = { screen: "home", zone: "content" };
    expect(reloadSafe(base)).toBe(true);
    expect(reloadSafe({ screen: "search", zone: "results" })).toBe(true);
    for (const blocked of [
      { screen: "player", zone: "player" },
      { screen: "welcome", zone: "actions" },
      { screen: "pairing", zone: "pairing" },
      { screen: "signed-in", zone: "confirmation" },
      { screen: "setup", zone: "setup" },
      { screen: "profiles", zone: "profiles" },
      { screen: "home", zone: "hero", overlayKind: "text" },
      { screen: "search", zone: "keyboard" },
      { screen: "home", zone: "hero", overlayKind: "sources" },
      { screen: "home", zone: "hero", openingSource: true },
      { screen: "home", zone: "hero", sourceLoading: true },
    ]) {
      expect(reloadSafe(blocked), JSON.stringify(blocked)).toBe(false);
    }
  });
});

describe("update watcher", () => {
  it("reloads once when the deployed build id differs and revalidates the file", async () => {
    vi.useFakeTimers();
    const { watcher, reload, fetcher } = harness();
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledWith(
      "https://tv.example/tv/build.json",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("does nothing while the running bundle is the deployed build", async () => {
    vi.useFakeTimers();
    const { watcher, reload, fetcher } = harness({
      fetcher: vi.fn(async () => json({ id: "build-1" })) as unknown as typeof fetch,
    });
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledOnce();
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
      const { watcher, reload } = harness({ fetcher: fetcher as unknown as typeof fetch });
      watcher.start();
      await flush();
      expect(reload).not.toHaveBeenCalled();
      watcher.stop();
    }
  });

  it("checks hourly while open", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    let body = json({ id: "build-1" });
    const fetcher = vi.fn(async () => body);
    const { watcher } = harness({ fetcher: fetcher as unknown as typeof fetch });
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    body = json({ id: "build-2" });
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS - 1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    watcher.stop();
  });

  it("does not run the hourly check again within an hour of a resume check", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetcher = vi.fn(async () => json({ id: "build-1" }));
    const { watcher } = harness({ fetcher: fetcher as unknown as typeof fetch });
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS - 60_000);
    watcher.resume();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS);
    expect(fetcher).toHaveBeenCalledTimes(3);
    watcher.stop();
  });

  it("checks on resume only after ten minutes, and retries a failed check", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetcher = vi.fn(async () => json({ id: "build-1" }));
    const { watcher } = harness({ fetcher: fetcher as unknown as typeof fetch });
    watcher.start();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    watcher.resume();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_RETURN_CHECK_INTERVAL_MILLIS);
    watcher.resume();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    watcher.stop();

    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const offline = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(json({ id: "build-2" }));
    const second = harness({ fetcher: offline as unknown as typeof fetch });
    second.watcher.start();
    await flush();
    expect(second.reload).not.toHaveBeenCalled();
    second.watcher.resume();
    await flush();
    expect(offline).toHaveBeenCalledTimes(2);
    expect(second.reload).toHaveBeenCalledOnce();
    second.watcher.stop();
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

  it("defers a new build until the viewer returns to a safe screen", async () => {
    vi.useFakeTimers();
    const { watcher, reload, setSafe } = harness();
    setSafe(false);
    watcher.start();
    await flush();
    expect(reload).not.toHaveBeenCalled();
    setSafe(true);
    watcher.attempt();
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("reloads for client_update_required outside playback and defers it during playback", async () => {
    vi.useFakeTimers();
    const { watcher, reload, setSafe } = harness({
      fetcher: vi.fn(async () => json({ id: "build-1" })) as unknown as typeof fetch,
    });
    watcher.start();
    await flush();
    setSafe(false);
    watcher.required();
    expect(reload).not.toHaveBeenCalled();
    setSafe(true);
    watcher.attempt();
    expect(reload).toHaveBeenCalledOnce();
    watcher.stop();
  });

  it("never reloads twice in a row for the same build id after a cached old bundle reloads", async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const firstFetcher = vi.fn(async () => json({ id: "build-2" }));
    const firstReload = vi.fn();
    const first = createUpdateWatcher({
      platform: "web",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload: firstReload,
      canReload: () => true,
      storage,
      fetcher: firstFetcher as unknown as typeof fetch,
      document: null,
      window: null,
    });
    first.start();
    await flush();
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
      canReload: () => true,
      storage,
      fetcher: secondFetcher as unknown as typeof fetch,
      document: null,
      window: null,
    });
    second.start();
    await flush();
    expect(secondFetcher).toHaveBeenCalledOnce();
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
      canReload: () => true,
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
      canReload: () => true,
      storage,
      fetcher: vi.fn(async () => json({ id: "build-1" })) as unknown as typeof fetch,
      document: null,
      window: null,
    });
    second.required();
    expect(secondReload).not.toHaveBeenCalled();
    second.stop();
  });

  it("checks when the app becomes visible again", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const listeners = new Map<string, Set<() => void>>();
    const doc = {
      hidden: true,
      visibilityState: "hidden",
      addEventListener(type: string, listener: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: () => void) {
        listeners.get(type)?.delete(listener);
      },
    };
    const win = { addEventListener() {}, removeEventListener() {} };
    const fetcher = vi.fn(async () => json({ id: "build-1" }));
    const { watcher } = harness({ fetcher, document: doc, window: win });
    const fire = () => {
      for (const listener of listeners.get("visibilitychange") ?? []) listener();
    };
    watcher.start();
    await flush();
    expect(fetcher).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.visibilityState = "visible";
    fire();
    await flush();
    expect(fetcher).toHaveBeenCalledOnce();
    fire();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(UPDATE_RETURN_CHECK_INTERVAL_MILLIS);
    fire();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    watcher.stop();
    expect(listeners.get("visibilitychange")?.size ?? 0).toBe(0);
  });

  it("stops its timer and listeners", async () => {
    vi.useFakeTimers();
    const { watcher, fetcher } = harness();
    watcher.start();
    await flush();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    watcher.stop();
    expect(vi.getTimerCount()).toBe(0);
    const calls = fetcher.mock.calls.length;
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MILLIS * 2);
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });
});
