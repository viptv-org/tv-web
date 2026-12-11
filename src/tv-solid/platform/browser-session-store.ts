import type { SessionStore } from "../remote/api";
import type { Tokens } from "../remote/types";

type TokenStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type LockManagerLike = Pick<LockManager, "request">;
type OriginScope = Pick<Location, "protocol"> & { readonly origin?: string };

/**
 * A packaged Tizen app runs from an opaque `file://` origin. Chromium still
 * exposes `navigator.locks` there, but requesting a lock rejects with a
 * `SecurityError`, so the caller must fall back before touching it.
 */
export function canUseWebLocks(
  locks: LockManagerLike | undefined,
  scope: OriginScope | undefined = typeof location === "undefined" ? undefined : location,
): locks is LockManagerLike {
  if (!locks || typeof locks.request !== "function") return false;
  if (!scope) return true;
  return scope.protocol !== "file:" && scope.origin !== "null";
}

export function isSecurityError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "SecurityError";
}

export function createBrowserSessionStore(
  key: string,
  storage: () => TokenStorage = () => localStorage,
  locks?: LockManagerLike,
  scope?: OriginScope,
): SessionStore {
  let current: Tokens | null = null;
  let volatile = false;
  // A single-tab promise chain is the safe fallback when Web Locks are absent,
  // denied by an opaque origin, or throw a SecurityError mid-request.
  let lockTail: Promise<unknown> = Promise.resolve();
  const serialized = <T>(work: () => Promise<T>): Promise<T> => {
    const run = lockTail.then(work, work);
    lockTail = run.then(() => undefined, () => undefined);
    return run;
  };
  const webLocks = canUseWebLocks(locks, scope) ? locks : undefined;
  const withLock = <T>(work: () => Promise<T>): Promise<T> => {
    if (!webLocks) return serialized(work);
    try {
      return webLocks.request(key, work).catch((error: unknown) => {
        if (isSecurityError(error)) return serialized(work);
        throw error;
      }) as Promise<T>;
    } catch (error) {
      if (isSecurityError(error)) return serialized(work);
      throw error;
    }
  };
  const remove = () => {
    try {
      storage().removeItem(key);
    } catch {}
  };
  return {
    withLock,
    async load() {
      if (volatile) return current;
      try {
        current = JSON.parse(storage().getItem(key) || "null") as Tokens | null;
      } catch {}
      return current;
    },
    async save(tokens) {
      current = tokens;
      volatile = true;
      try {
        storage().setItem(key, JSON.stringify(tokens));
        volatile = false;
      } catch (error) {
        // Persisted predecessors become replay credentials after rotation.
        remove();
        throw error;
      }
    },
    async clear() {
      current = null;
      volatile = true;
      remove();
    },
  };
}
