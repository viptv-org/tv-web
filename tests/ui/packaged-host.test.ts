import { expect, it, vi } from 'vitest';
import {
  clearServerOrigin,
  isServerConfigurable,
  normalizeServerOrigin,
  packagedTvHost,
  readSavedServerOrigin,
  saveServerOrigin,
  SERVER_ORIGIN_STORAGE_KEY,
  tvApiOrigin,
  verifyServerHealth,
} from '../../src/tv-solid/platform/packaged-host';

function config(value: unknown) {
  const root = document.implementation.createHTMLDocument();
  const data = root.createElement('script');
  data.id = 'viptv-packaged-host';
  data.type = 'application/json';
  data.textContent = JSON.stringify(value);
  root.head.append(data);
  return root;
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
    map,
  };
}

it('uses an explicit credential-free HTTPS API origin only inside a packaged entry', () => {
  const root = config({ platform: 'tizen', apiOrigin: 'https://api.example.test' });
  expect(packagedTvHost('https:', root)).toBeUndefined();
  expect(packagedTvHost('file:', root)).toEqual({ platform: 'tizen', apiOrigin: 'https://api.example.test' });
  expect(isServerConfigurable(packagedTvHost('file:', root))).toBe(false);
  for (const origin of ['', 'file:///app', 'http://api.example.test', 'https://user:secret@api.example.test', 'https://api.example.test/path', 'https://api.example.test/?query'])
    expect(() => packagedTvHost('file:', config({ platform: 'tizen', apiOrigin: origin }))).toThrow();
});

it('supports standalone server-configurable webos and tizen packaged hosts without apiOrigin', () => {
  const webos = packagedTvHost('file:', config({ platform: 'webos' }));
  const tizen = packagedTvHost('file:', config({ platform: 'tizen', apiOrigin: null }));
  expect(webos).toEqual({ platform: 'webos' });
  expect(tizen).toEqual({ platform: 'tizen' });
  expect(isServerConfigurable(webos)).toBe(true);
  expect(isServerConfigurable(tizen)).toBe(true);
  expect(isServerConfigurable(undefined)).toBe(false);
  expect(() => packagedTvHost('file:', config({ platform: 'roku' }))).toThrow();
});

it('normalizes valid HTTPS server origins and rejects unsafe inputs', () => {
  expect(normalizeServerOrigin('  tv.example.test  ')).toBe('https://tv.example.test');
  expect(normalizeServerOrigin('tv.example.test:8443/')).toBe('https://tv.example.test:8443');
  expect(normalizeServerOrigin('https://TV.Example.Test///')).toBe('https://tv.example.test');
  for (const bad of [
    '',
    '   ',
    'http://tv.example.test',
    'file:///app',
    'javascript:alert(1)',
    '//tv.example.test',
    'https://user:pass@tv.example.test',
    'https://tv.example.test/tv/',
    'https://tv.example.test/?a=1',
    'https://tv.example.test/#hash',
    'my server.example',
  ]) {
    expect(() => normalizeServerOrigin(bad)).toThrow();
  }
});

it('persists and clears standalone server origin in localStorage', () => {
  const storage = memoryStorage();
  const standalone = config({ platform: 'webos' });
  expect(tvApiOrigin('file:', standalone, storage)).toBe('');
  expect(saveServerOrigin('tv.example.test/', storage)).toBe('https://tv.example.test');
  expect(storage.map.get(SERVER_ORIGIN_STORAGE_KEY)).toBe('https://tv.example.test');
  expect(readSavedServerOrigin(storage)).toBe('https://tv.example.test');
  expect(tvApiOrigin('file:', standalone, storage)).toBe('https://tv.example.test');
  clearServerOrigin(storage);
  expect(readSavedServerOrigin(storage)).toBeUndefined();
  expect(tvApiOrigin('file:', standalone, storage)).toBe('');

  storage.setItem(SERVER_ORIGIN_STORAGE_KEY, 'http://insecure.example');
  expect(readSavedServerOrigin(storage)).toBeUndefined();

  const fixed = config({ platform: 'tizen', apiOrigin: 'https://fixed.example.test' });
  storage.setItem(SERVER_ORIGIN_STORAGE_KEY, 'https://other.example.test');
  expect(tvApiOrigin('file:', fixed, storage)).toBe('https://fixed.example.test');
});

it('verifies /api/health with credentials omitted before accepting a server', async () => {
  const okFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(String(url)).toBe('https://tv.example.test/api/health');
    expect(init?.credentials).toBe('omit');
    expect(init?.redirect).toBe('error');
    return new Response(JSON.stringify({ status: 'ok', version: '1.0.0' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  await expect(verifyServerHealth('tv.example.test/', okFetch as unknown as typeof fetch)).resolves.toBe('https://tv.example.test');

  const htmlFetch = vi.fn(async () => new Response('<html>not viptv</html>', {
    status: 200,
    headers: { 'content-type': 'text/html' },
  }));
  await expect(verifyServerHealth('https://tv.example.test', htmlFetch as unknown as typeof fetch)).rejects.toThrow('VIPTV server');

  const failingFetch = vi.fn(async () => new Response('nope', { status: 503 }));
  await expect(verifyServerHealth('https://tv.example.test', failingFetch as unknown as typeof fetch)).rejects.toThrow('HTTP 503');

  const networkFetch = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
  await expect(verifyServerHealth('https://tv.example.test', networkFetch as unknown as typeof fetch)).rejects.toThrow('Could not connect');
});
