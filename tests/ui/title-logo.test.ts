import { afterEach, expect, it, vi } from "vitest";
import { createRoot, createSignal } from "solid-js";
import {
  clearlogoSource,
  clearTitleLogoFailures,
  configureImageApiOrigin,
  configureImageDelivery,
  markTitleLogoFailed,
  titleLogoFailed,
  titleLogoRequest,
  type TitleLogoRequest,
} from "../../src/tv-solid/remote/image-source";
import { clearTitleLogoImages, createTitleLogoBrowser } from "../../src/tv-solid/remote/title-logo";

afterEach(() => {
  vi.useRealTimers();
  configureImageDelivery(false);
  configureImageApiOrigin();
  clearTitleLogoFailures();
  clearTitleLogoImages();
  vi.unstubAllGlobals();
});

const identity = (id: string, ids: { namespace: string; value: string }[] = []) => ({ kind: "movie", id, ids });
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

it("routes a title logo by its IMDb id even when the supplied logo is another host or wsrv", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  const fromProvider = titleLogoRequest({
    logo: "https://art.example/provider-logo.png",
    identity: identity("title-1", [{ namespace: "imdb", value: "tt1234567" }]),
  });
  expect(fromProvider).toEqual({
    kind: "route",
    url: "https://api.example.com/api/images/clearlogo/v1/tt1234567.png",
    raw: "https://art.example/provider-logo.png",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt1234567.png",
  });
  const proxied = titleLogoRequest({
    logo: "https://wsrv.nl/?url=https%3A%2F%2Fart.example%2Flogo.png&w=640",
    identity: identity("episode", []),
    parent_identity: identity("tt7654321"),
  });
  expect(proxied?.url).toBe("https://api.example.com/api/images/clearlogo/v1/tt7654321.png");
  expect(clearlogoSource("https://images.metahub.space/logo/medium/tt111/img", identity("other"))).toBe(
    "https://api.example.com/api/images/clearlogo/v1/tt111.png",
  );
});

it("prefers a Metahub logo URL, then the parent identity, then the card identity", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  const episode = identity("tt1234567");
  const parent = identity("tt7654321");
  const provider = titleLogoRequest({
    logo: "https://art.example/episode-logo.png",
    identity: episode,
    parent_identity: parent,
  });
  expect(provider?.url).toBe("https://api.example.com/api/images/clearlogo/v1/tt7654321.png");
  const metahub = titleLogoRequest({
    logo: "https://images.metahub.space/logo/medium/tt9999999/img",
    identity: episode,
    parent_identity: parent,
  });
  expect(metahub?.url).toBe("https://api.example.com/api/images/clearlogo/v1/tt9999999.png");
  const standalone = titleLogoRequest({
    logo: "https://art.example/episode-logo.png",
    identity: episode,
  });
  expect(standalone?.url).toBe("https://api.example.com/api/images/clearlogo/v1/tt1234567.png");
});

it("draws the text title when a route-capable server has no IMDb id, and keeps raw logos on older servers", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  expect(titleLogoRequest({ logo: "https://art.example/provider-logo.png", identity: identity("title-1") })).toBeUndefined();
  expect(titleLogoRequest({ logo: "", identity: identity("tt1234567") })).toBeUndefined();
  configureImageDelivery(false);
  expect(titleLogoRequest({ logo: "https://art.example/provider-logo.png", identity: identity("title-1") })).toEqual({
    kind: "raw",
    url: "https://art.example/provider-logo.png",
    raw: "https://art.example/provider-logo.png",
    key: "raw:https://art.example/provider-logo.png",
  });
  expect(clearlogoSource("https://images.metahub.space/logo/medium/tt111/img")).toBeUndefined();
});

it("remembers a failed title route across raw logo addresses and clears it on an origin change", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  const first = titleLogoRequest({
    logo: "https://art.example/one.png",
    identity: identity("tt1234567"),
  })!;
  markTitleLogoFailed(first);
  expect(titleLogoFailed(first)).toBe(true);
  const second = titleLogoRequest({
    logo: "https://images.metahub.space/logo/medium/tt1234567/img",
    identity: identity("tt1234567"),
  })!;
  expect(second.key).toBe(first.key);
  expect(titleLogoFailed(second)).toBe(true);
  configureImageApiOrigin("https://api.example.com");
  expect(titleLogoFailed(second)).toBe(false);
});

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 640;
  naturalHeight = 190;
  width = 640;
  height = 190;
  crossOrigin = "";
  private _src = "";
  set src(value: string) {
    this._src = value;
    FakeImage.pending.set(value, this);
    FakeImage.requests.push(value);
  }
  get src() { return this._src; }
  static requests: string[] = [];
  static pending = new Map<string, FakeImage>();
}

function browserHook(request: () => TitleLogoRequest | undefined) {
  const state = { status: undefined as any, art: undefined as any };
  let dispose!: () => void;
  createRoot(disposeRoot => {
    dispose = disposeRoot;
    const hook = createTitleLogoBrowser({
      request,
      height: () => 190,
      width: () => undefined,
      maxWidth: () => 640,
    });
    state.status = hook.status;
    state.art = hook.art;
  });
  return { state, dispose };
}

it("loads a route once, reuses its dimensions, and remembers a 404 without a second request", async () => {
  FakeImage.requests = [];
  FakeImage.pending.clear();
  vi.stubGlobal("Image", FakeImage as any);
  const request: TitleLogoRequest = {
    kind: "route",
    url: "https://api.example.com/api/images/clearlogo/v1/tt1234567.png",
    raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt1234567.png",
  };
  const first = browserHook(() => request);
  await flush();
  expect(first.state.status()).toBe("pending");
  FakeImage.pending.get(request.url)!.onload?.();
  await flush();
  expect(first.state.status()).toBe("ready");
  expect(first.state.art()).toMatchObject({ kind: "route", width: 640, height: 190, src: request.url });
  first.dispose();
  const reused = browserHook(() => request);
  await flush();
  expect(reused.state.status()).toBe("ready");
  expect(FakeImage.requests).toHaveLength(1);
  reused.dispose();

  FakeImage.requests = [];
  const missing: TitleLogoRequest = {
    kind: "route",
    url: "https://api.example.com/api/images/clearlogo/v1/tt7654321.png",
    raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt7654321.png",
  };
  const failed = browserHook(() => missing);
  await flush();
  FakeImage.pending.get(missing.url)!.onerror?.();
  await flush();
  expect(failed.state.status()).toBe("failed");
  expect(titleLogoFailed(missing)).toBe(true);
  failed.dispose();
  const cached = browserHook(() => missing);
  await flush();
  expect(cached.state.status()).toBe("failed");
  expect(FakeImage.requests).toEqual([missing.url]);
  cached.dispose();
});

it("ignores a late 404 for a replaced title while still remembering the title's answer", async () => {
  FakeImage.requests = [];
  FakeImage.pending.clear();
  vi.stubGlobal("Image", FakeImage as any);
  const slow: TitleLogoRequest = {
    kind: "route", url: "https://api.example.com/api/images/clearlogo/v1/tt111.png", raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt111.png",
  };
  const next: TitleLogoRequest = {
    kind: "route", url: "https://api.example.com/api/images/clearlogo/v1/tt222.png", raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt222.png",
  };
  const [request, setRequest] = createSignal<TitleLogoRequest | undefined>(slow);
  const hook = browserHook(request);
  await flush();
  setRequest(next);
  await flush();
  FakeImage.pending.get(slow.url)!.onerror?.();
  await flush();
  expect(hook.state.status()).toBe("pending");
  expect(titleLogoFailed(slow)).toBe(true);
  expect(titleLogoFailed(next)).toBe(false);
  setRequest(slow);
  await flush();
  expect(hook.state.status()).toBe("failed");
  expect(FakeImage.requests.filter(url => url === slow.url)).toHaveLength(1);
  hook.dispose();
});
it("remembers a failure for ten minutes, retries on the next mount, and forgets failures online", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  FakeImage.requests = [];
  FakeImage.pending.clear();
  vi.stubGlobal("Image", FakeImage as any);
  const request: TitleLogoRequest = {
    kind: "route",
    url: "https://api.example.com/api/images/clearlogo/v1/tt333.png",
    raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt333.png",
  };
  const first = browserHook(() => request);
  await flush();
  FakeImage.pending.get(request.url)!.onerror?.();
  await flush();
  expect(first.state.status()).toBe("failed");
  first.dispose();
  FakeImage.requests = [];
  const inside = browserHook(() => request);
  await flush();
  expect(inside.state.status()).toBe("failed");
  expect(FakeImage.requests).toEqual([]);
  inside.dispose();
  vi.advanceTimersByTime(10 * 60_000 + 1);
  const after = browserHook(() => request);
  await flush();
  expect(FakeImage.requests).toEqual([request.url]);
  expect(after.state.status()).toBe("pending");
  FakeImage.pending.get(request.url)!.onload?.();
  await flush();
  expect(after.state.status()).toBe("ready");
  expect(after.state.art()?.src).toBe(request.url);
  after.dispose();

  const online: TitleLogoRequest = {
    kind: "route",
    url: "https://api.example.com/api/images/clearlogo/v1/tt444.png",
    raw: "raw",
    key: "route:https://api.example.com/api/images/clearlogo/v1/tt444.png",
  };
  const failed = browserHook(() => online);
  await flush();
  FakeImage.pending.get(online.url)!.onerror?.();
  await flush();
  expect(titleLogoFailed(online)).toBe(true);
  failed.dispose();
  window.dispatchEvent(new Event("online"));
  expect(titleLogoFailed(online)).toBe(false);
  FakeImage.requests = [];
  const retried = browserHook(() => online);
  await flush();
  expect(FakeImage.requests).toEqual([online.url]);
  retried.dispose();
});

it("bounds the remembered failure set", () => {
  for (let index = 0; index < 300; index++)
    markTitleLogoFailed({ kind: "route", url: `https://api.example.com/${index}.png`, raw: "raw", key: `route:${index}` });
  expect(titleLogoFailed({ kind: "route", url: "first", raw: "raw", key: "route:0" })).toBe(false);
  expect(titleLogoFailed({ kind: "route", url: "last", raw: "raw", key: "route:299" })).toBe(true);
});

