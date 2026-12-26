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

function storedDelays(): Map<string, number> {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(rows)) return new Map();
    const safe = rows.slice(-LIMIT).filter((row): row is [string, number] =>
      Array.isArray(row) && typeof row[0] === "string" && digestKey.test(row[0]) && valid(row[1]));
    return new Map(safe);
  } catch {
    return new Map();
  }
}

function cap(delays: Map<string, number | undefined>) {
  if (delays.size > LIMIT) delays.delete(delays.keys().next().value!);
}

export interface SubtitleDelayScope {
  session: string;
  durable?: string;
}

export class SubtitleDelayMemory {
  private readonly session = new Map<string, number | undefined>();
  private writes = Promise.resolve();

  async get({ session, durable }: SubtitleDelayScope) {
    if (this.session.has(session)) return this.session.get(session);
    if (!durable) return undefined;
    await this.writes;
    const key = await opaqueKey(durable);
    return key ? storedDelays().get(key) : undefined;
  }

  set({ session, durable }: SubtitleDelayScope, delay: number | undefined): Promise<void> {
    const value = valid(delay) ? delay : undefined;
    this.session.delete(session);
    this.session.set(session, value);
    cap(this.session);
    if (!durable) return Promise.resolve();
    this.writes = this.writes.then(async () => {
      const key = await opaqueKey(durable);
      if (!key) return;
      const delays = storedDelays();
      if (delays.get(key) === value) return;
      delays.delete(key);
      if (value !== undefined) delays.set(key, value);
      cap(delays);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...delays])); } catch { /* playback does not require storage */ }
    });
    return this.writes;
  }
}
