import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it, vi } from "vitest";
import { prepareWebosHost } from "../../src/tv-solid/platform/webos-host";

function webOsWindow() {
  return window as Window & { webOS?: { deviceInfo?: unknown } };
}

afterEach(() => {
  delete webOsWindow().webOS;
  vi.restoreAllMocks();
});

it("loads the packaged webOSTV.js for the webOS host", async () => {
  const loader = vi.fn(async () => {
    webOsWindow().webOS = { deviceInfo: vi.fn() };
  });
  await prepareWebosHost("web", loader);
  expect(loader).not.toHaveBeenCalled();
  expect(webOsWindow().webOS).toBeUndefined();
  await prepareWebosHost("webos", loader);
  expect(loader).toHaveBeenCalledOnce();
  expect(typeof webOsWindow().webOS?.deviceInfo).toBe("function");
});

it("keeps an already exposed webOS SDK instead of loading again", async () => {
  const existing = { deviceInfo: vi.fn() };
  webOsWindow().webOS = existing;
  const loader = vi.fn(async () => {});
  await prepareWebosHost("webos", loader);
  expect(loader).not.toHaveBeenCalled();
  expect(webOsWindow().webOS).toBe(existing);
});

it("keeps the fallback path when the webOS SDK cannot load", async () => {
  const loader = vi.fn(async () => { throw new Error("SDK unavailable"); });
  await expect(prepareWebosHost("webos", loader)).resolves.toBeUndefined();
  expect(loader).toHaveBeenCalledOnce();
  expect(webOsWindow().webOS).toBeUndefined();
});

it("exposes deviceInfo from the bundled webOSTV.js module when no SDK is present", async () => {
  await prepareWebosHost("webos");
  expect(typeof webOsWindow().webOS?.deviceInfo).toBe("function");
});

it("matches the hash-pinned LG webOSTV.js vendor manifest", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const manifest = JSON.parse(readFileSync(resolve(root, "vendor/webos/lock.json"), "utf8"));
  expect(manifest.version).toBe("1.2.13");
  expect(manifest.source_url).toBe("https://webostv.developer.lge.com/assets/library/webOSTVjs-1.2.13.zip");
  for (const [path, expected] of Object.entries(manifest.files))
    expect(createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex"), path).toBe(expected);
});
