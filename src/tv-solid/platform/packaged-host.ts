export type PackagedTvPlatform = 'tizen' | 'webos';

export interface PackagedTvHost {
  platform: PackagedTvPlatform;
  apiOrigin?: string;
}

export const SERVER_ORIGIN_STORAGE_KEY = 'viptv-server-origin';

const configurations = new WeakMap<Document, PackagedTvHost | null>();

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeServerOrigin(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Enter your VIPTV server address.');
  if (/\s/.test(trimmed)) throw new Error('Server address cannot contain spaces.');
  if (trimmed.startsWith('//')) throw new Error('Enter a valid HTTPS server address.');
  const hasScheme =
    /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) ||
    /^(?:https?|file|ftp|wss?|data|javascript|mailto):/i.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('Enter a valid HTTPS server address.');
  }
  if (url.protocol !== 'https:') throw new Error('Use an HTTPS server address (https://…).');
  if (url.username || url.password) throw new Error('Server address cannot include a username or password.');
  if (!/^\/+$/.test(url.pathname) || url.search || url.hash) {
    throw new Error('Enter the server address without a path, query, or fragment.');
  }
  if (!url.hostname) throw new Error('Enter a valid HTTPS server address.');
  return url.origin;
}

export function packagedTvHost(protocol = location.protocol, root = document): PackagedTvHost | undefined {
  if (protocol !== 'file:') return;
  if (configurations.has(root)) return configurations.get(root) ?? undefined;
  const data = root.getElementById('viptv-packaged-host');
  if (!data) { configurations.set(root, null); return; }
  const value = JSON.parse(data.textContent ?? '') as { platform?: unknown; apiOrigin?: unknown };
  if (value.platform !== 'tizen' && value.platform !== 'webos') {
    throw new Error('Unsupported packaged TV platform.');
  }
  if (value.apiOrigin === undefined || value.apiOrigin === null) {
    const result: PackagedTvHost = { platform: value.platform };
    configurations.set(root, result);
    return result;
  }
  if (typeof value.apiOrigin !== 'string') {
    throw new Error('The packaged TV host requires an explicit HTTPS API origin.');
  }
  const url = new URL(value.apiOrigin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The packaged TV host requires an explicit HTTPS API origin.');
  }
  const result: PackagedTvHost = { platform: value.platform, apiOrigin: url.origin };
  configurations.set(root, result);
  return result;
}

export function isServerConfigurable(host = packagedTvHost()): boolean {
  return Boolean(host && !host.apiOrigin);
}

export function readSavedServerOrigin(
  storage: Pick<Storage, 'getItem'> | null = safeLocalStorage(),
): string | undefined {
  try {
    const raw = storage?.getItem(SERVER_ORIGIN_STORAGE_KEY);
    if (!raw) return undefined;
    return normalizeServerOrigin(raw);
  } catch {
    return undefined;
  }
}

export function saveServerOrigin(
  origin: string,
  storage: Pick<Storage, 'setItem'> | null = safeLocalStorage(),
): string {
  const normalized = normalizeServerOrigin(origin);
  storage?.setItem(SERVER_ORIGIN_STORAGE_KEY, normalized);
  return normalized;
}

export function clearServerOrigin(
  storage: Pick<Storage, 'removeItem'> | null = safeLocalStorage(),
): void {
  try {
    storage?.removeItem(SERVER_ORIGIN_STORAGE_KEY);
  } catch {
    /* ignore storage unavailability */
  }
}

export function tvApiOrigin(
  protocol = location.protocol,
  root = document,
  storage: Pick<Storage, 'getItem'> | null = safeLocalStorage(),
): string {
  const host = packagedTvHost(protocol, root);
  if (host) return host.apiOrigin ?? readSavedServerOrigin(storage) ?? '';
  return import.meta.env.VITE_API_ORIGIN || location.origin;
}

export async function verifyServerHealth(
  input: string,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
  signal?: AbortSignal,
): Promise<string> {
  const origin = normalizeServerOrigin(input);
  const request = new AbortController();
  const cancel = () => request.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => request.abort(), 10_000);
  try {
    const response = await fetcher(`${origin}/api/health`, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      headers: { Accept: 'application/json' },
      signal: request.signal,
    });
    if (!response.ok) {
      throw new Error(`Server responded with HTTP ${response.status}. Check the address and try again.`);
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().includes('text/html')) {
      throw new Error('This address did not respond like a VIPTV server.');
    }
    const text = await response.text();
    if (text.trim()) {
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error('This address did not respond like a VIPTV server.');
      }
      if (
        !payload ||
        typeof payload !== 'object' ||
        ((payload as { status?: unknown }).status !== undefined &&
          (payload as { status?: unknown }).status !== 'ok')
      ) {
        throw new Error('This server is not ready. Try again.');
      }
    }
    return origin;
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (request.signal.aborted) {
      throw new Error('Could not reach this server in time. Check the address and try again.');
    }
    if (error instanceof TypeError) {
      throw new Error('Could not connect to this server. Check the address and network.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
