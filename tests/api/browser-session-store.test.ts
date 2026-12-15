import { describe, expect, it, vi } from "vitest";
import {
  canUseWebLocks,
  createBrowserSessionStore,
} from "../../src/tv-solid/platform/browser-session-store";
import type { Tokens } from "../../src/tv-solid/remote/types";

const old: Tokens = { accessToken: "old-access", refreshToken: "old-refresh" };
const next: Tokens = { accessToken: "next-access", refreshToken: "next-refresh" };
function storage() {
  let value: string | null = JSON.stringify(old);
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, data: string) => { value = data; }),
    removeItem: vi.fn(() => { value = null; }),
  };
}

describe("browser session persistence", () => {
  it("restores the rotated grant across store instances", async () => {
    const disk = storage();
    await createBrowserSessionStore("device", () => disk).save(next);
    expect(await createBrowserSessionStore("device", () => disk).load()).toEqual(next);
  });

  it("keeps the current grant if storage access becomes unavailable", async () => {
    const disk = storage();
    let denied = false;
    const session = createBrowserSessionStore("device", () => {
      if (denied) throw new DOMException("Denied", "SecurityError");
      return disk;
    });
    expect(await session.load()).toEqual(old);
    denied = true;
    expect(await session.load()).toEqual(old);
    await expect(session.save(next)).rejects.toMatchObject({ name: "SecurityError" });
    expect(await session.load()).toEqual(next);
    await session.clear();
    expect(await session.load()).toBeNull();
  });

  it("removes consumed durable credentials after a quota failure", async () => {
    const disk = storage();
    const session = createBrowserSessionStore("device", () => disk);
    const write = disk.setItem.getMockImplementation()!;
    disk.setItem.mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    await expect(session.save(next)).rejects.toMatchObject({ name: "QuotaExceededError" });
    expect(await session.load()).toEqual(next);
    expect(await createBrowserSessionStore("device", () => disk).load()).toBeNull();
    disk.setItem.mockImplementation(write);
    await session.save(next);
    expect(await createBrowserSessionStore("device", () => disk).load()).toEqual(next);
  });

  it("keeps sign-out local even if removing durable data is denied", async () => {
    const disk = storage();
    const session = createBrowserSessionStore("device", () => disk);
    expect(await session.load()).toEqual(old);
    disk.removeItem.mockImplementation(() => { throw new DOMException("Denied", "SecurityError"); });
    await session.clear();
    expect(await session.load()).toBeNull();
  });

  it("uses Web Locks when supplied and keeps an in-memory mutex fallback otherwise", async () => {
    const request = vi.fn(async (_key: string, work: () => Promise<unknown>) => work());
    const session = createBrowserSessionStore("device", storage, { request } as unknown as LockManager);
    await expect(session.withLock!(async () => "rotated")).resolves.toBe("rotated");
    expect(request).toHaveBeenCalledWith("device", expect.any(Function));
    const fallback = createBrowserSessionStore("device", storage);
    await expect(fallback.withLock!(async () => "serialized")).resolves.toBe("serialized");
  });

  it("falls back to a promise-chain mutex when opaque Tizen origins reject Web Locks", async () => {
    const request = vi.fn(async () => {
      throw new DOMException("Opaque origins cannot use the lock manager", "SecurityError");
    });
    const session = createBrowserSessionStore(
      "device",
      storage,
      { request } as unknown as LockManager,
      { protocol: "file:", origin: "null" },
    );
    expect(canUseWebLocks({ request } as unknown as LockManager, { protocol: "file:", origin: "null" })).toBe(false);
    expect(canUseWebLocks({ request } as unknown as LockManager, { protocol: "https:", origin: "https://tv.example" })).toBe(true);
    expect(canUseWebLocks(undefined)).toBe(false);
    expect(request).not.toHaveBeenCalled();
    await expect(session.withLock!(async () => "native-app")).resolves.toBe("native-app");
    expect(request).not.toHaveBeenCalled();
  });

  it("retries through the mutex when a supplied lock manager throws SecurityError", async () => {
    const request = vi.fn(async () => {
      throw new DOMException("Lock request denied", "SecurityError");
    });
    const session = createBrowserSessionStore("device", storage, { request } as unknown as LockManager);
    await expect(session.withLock!(async () => "rotated")).resolves.toBe("rotated");
    expect(request).toHaveBeenCalledOnce();
  });

  it("serializes concurrent work on the fallback mutex", async () => {
    const session = createBrowserSessionStore("device", storage, undefined, { protocol: "file:", origin: "null" });
    const order: string[] = [];
    let release!: () => void;
    const first = session.withLock!(async () => {
      order.push("first-start");
      await new Promise<void>(resolve => { release = resolve; });
      order.push("first-end");
    });
    const second = session.withLock!(async () => { order.push("second"); });
    await Promise.resolve();
    expect(order).toEqual(["first-start"]);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(["first-start", "first-end", "second"]);
  });
});
