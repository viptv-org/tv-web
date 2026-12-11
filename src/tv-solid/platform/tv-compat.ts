/** Assign a missing `globalThis` alias on an ES2017 engine root (Chrome < 71). */
export function installGlobalThisCompatibility(
  root?: Record<string, unknown>,
): void {
  // `globalThis` is the very binding this polyfill creates, so it must be read
  // with `typeof` and never used as an unconditional default value.
  const target = root ?? (typeof globalThis !== 'undefined'
    ? globalThis as unknown as Record<string, unknown>
    : typeof self !== 'undefined'
      ? self as unknown as Record<string, unknown>
      : typeof window !== 'undefined'
        ? window as unknown as Record<string, unknown>
        : undefined);
  if (!target) return;
  if ('globalThis' in target) return;
  try {
    Object.defineProperty(target, 'globalThis', { configurable: true, writable: true, value: target });
  } catch {
    try { target.globalThis = target; } catch { /* a frozen host root has no alias to add */ }
  }
}

/** ES2017 TV engines predate these APIs used by the shared UI and renderer. */
export function installTvCompatibility(): void {
  installGlobalThisCompatibility();
  if (typeof Array.prototype.flatMap !== 'function') Object.defineProperty(Array.prototype, 'flatMap', {
    configurable: true, writable: true,
    value: function (this: ArrayLike<unknown> | null, callback: unknown, thisArg?: unknown) {
      if (this == null) throw new TypeError('Array.prototype.flatMap requires an object.');
      if (typeof callback !== 'function') throw new TypeError('Array.prototype.flatMap requires a function.');
      const value = Object(this) as ArrayLike<unknown>;
      const length = Math.min(Math.max(Math.trunc(+value.length) || 0, 0), Number.MAX_SAFE_INTEGER);
      const result: unknown[] = [];
      for (let index = 0; index < length; index++) {
        if (!(index in value)) continue;
        const mapped = (callback as (value: unknown, index: number, array: ArrayLike<unknown>) => unknown)
          .call(thisArg, value[index], index, value);
        if (Array.isArray(mapped)) {
          for (const entry of mapped) result.push(entry);
        } else result.push(mapped);
      }
      return result;
    },
  });
  if (typeof Promise.allSettled !== 'function') Object.defineProperty(Promise, 'allSettled', {
    configurable: true, writable: true,
    value: function (this: PromiseConstructor, values: Iterable<unknown>) {
      const Constructor = this;
      return new Constructor<PromiseSettledResult<unknown>[]>((resolve, reject) => {
        const settled = Array.from(values, value => Constructor.resolve(value).then(
          value => ({ status: 'fulfilled' as const, value }),
          reason => ({ status: 'rejected' as const, reason }),
        ));
        Constructor.all(settled).then(resolve, reject);
      });
    },
  });
  if (typeof Array.prototype.at !== 'function') Object.defineProperty(Array.prototype, 'at', {
    configurable: true, writable: true,
    value: function (this: ArrayLike<unknown> | null, index: number) {
      if (this == null) throw new TypeError('Array.at requires an object.');
      const value = Object(this) as ArrayLike<unknown>;
      const length = Math.min(Math.max(Math.trunc(+value.length) || 0, 0), Number.MAX_SAFE_INTEGER);
      const integer = Math.trunc(+index) || 0;
      const at = integer < 0 ? length + integer : integer;
      return at >= 0 && at < length ? value[at] : undefined;
    },
  });
  if (typeof Object.fromEntries !== 'function') Object.defineProperty(Object, 'fromEntries', {
    configurable: true, writable: true,
    value: function (entries: Iterable<unknown>) {
      const result = {};
      for (const entry of entries) {
        if (entry === null || !['object', 'function'].includes(typeof entry))
          throw new TypeError('Object.fromEntries requires entry objects.');
        const pair = entry as { 0: PropertyKey; 1: unknown };
        // Define data properties so an untrusted __proto__ key stays data.
        Object.defineProperty(result, pair[0], {
          value: pair[1], configurable: true, writable: true, enumerable: true,
        });
      }
      return result;
    },
  });
}

installTvCompatibility();
