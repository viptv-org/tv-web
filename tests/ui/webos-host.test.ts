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
