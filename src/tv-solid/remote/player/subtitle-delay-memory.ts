const STORAGE_KEY = "viptv.subtitle-delay.v1";
const LIMIT = 64;
const valid = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 120;
const digestKey = /^[a-f0-9]{64}$/;

async function opaqueKey(scope: string): Promise<string | undefined> {
  if (!globalThis.crypto?.subtle || typeof TextEncoder !== "function") return undefined;
  try {
    const bytes = new TextEncoder().encode(scope);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}

function browserRows(): unknown {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"); }
  catch { return []; }
}

function storedDelays(rows: unknown, limit: number): Map<string, number> {
  if (!Array.isArray(rows)) return new Map();
  return new Map(rows.slice(-limit).filter((row): row is [string, number] =>
    Array.isArray(row) && typeof row[0] === "string" && digestKey.test(row[0]) && valid(row[1])));
}

function cap<T>(values: Map<string, T>, limit = LIMIT) {
  if (values.size > limit) values.delete(values.keys().next().value!);
}

export interface SubtitleDelayPort {
  limit: number;
  digest(scope: string): Promise<string>;
  load(): Promise<unknown>;
  update(change: (rows: unknown) => [string, number][] | undefined): Promise<void>;
  flush(): Promise<void>;
}

let devicePort: SubtitleDelayPort | undefined;

export function configureSubtitleDelayPort(port: SubtitleDelayPort) {
  devicePort = port;
}

export interface SubtitleDelayScope {
  session: string;
  durable?: string;
}

export class SubtitleDelayMemory {
  private readonly session = new Map<string, number | undefined>();
  private readonly deviceKeys = new Map<string, Promise<string | undefined>>();
  private writes = Promise.resolve();

  constructor(private readonly port = devicePort) {}

  private key(scope: string) {
    if (!this.port) return opaqueKey(scope);
    const cached = this.deviceKeys.get(scope);
    if (cached) return cached;
    const key = this.port.digest(scope).then(value => digestKey.test(value) ? value : undefined, () => undefined);
    this.deviceKeys.set(scope, key);
    cap(this.deviceKeys);
    return key;
  }

  async get({ session, durable }: SubtitleDelayScope) {
    if (this.session.has(session)) return this.session.get(session);
    if (!durable) return undefined;
    try {
      await this.writes;
      const key = await this.key(durable);
      if (!key) return undefined;
      const rows = this.port ? await this.port.load() : browserRows();
      return storedDelays(rows, this.port?.limit ?? LIMIT).get(key);
    } catch {
      return undefined;
    }
  }

  set({ session, durable }: SubtitleDelayScope, delay: number | undefined): Promise<void> {
    const value = valid(delay) ? delay : undefined;
    this.session.delete(session);
    this.session.set(session, value);
    cap(this.session);
    if (!durable) return Promise.resolve();
    this.writes = this.writes.then(async () => {
      const key = await this.key(durable);
      if (!key) return;
      const limit = this.port?.limit ?? LIMIT;
      const change = (rows: unknown) => {
        const delays = storedDelays(rows, limit);
        if (delays.get(key) === value) return undefined;
        delays.delete(key);
        if (value !== undefined) delays.set(key, value);
        cap(delays, limit);
        return [...delays];
      };
      if (this.port) await this.port.update(change);
      else {
        const rows = change(browserRows());
        if (rows) localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
      }
    }).catch(() => {});
    return this.writes;
  }

  async flush() {
    if (!this.port) return;
    await this.writes;
    await this.port.flush();
  }
}
