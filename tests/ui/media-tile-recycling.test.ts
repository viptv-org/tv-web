import { afterEach, expect, it, vi } from "vitest";
import { createComponent, createRoot, createSignal } from "solid-js";
import type { Card } from "../../src/tv-solid/remote/types";

type Texture = { state: string; error: unknown };
const graphics = vi.hoisted(() => ({
  images: [] as Record<string, any>[],
  textures: new Map<string, Texture>(),
}));
vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  return { ...solid, memo: solid.createMemo, effect: solid.createRenderEffect, getRenderer: () => ({
    createTexture: (_type: string, { src }: { src: string }) => {
      if (!graphics.textures.has(src)) graphics.textures.set(src, { state: "initial", error: null });
      return graphics.textures.get(src);
    },
  }) };
});
vi.mock("../../src/tv-solid/runtime", async () => {
  const solid = await import("solid-js");
  const read = (value: any): void => {
    if (typeof value === "function") read(value());
    else if (Array.isArray(value)) value.forEach(read);
  };
  return { TvView: (props: Record<string, any>) => {
    if (typeof solid.untrack(() => props.src) === "string" && props.onError) graphics.images.push(props);
    const children = solid.untrack(() => props.children);
    solid.createRenderEffect(() => read(children));
    return {};
  } };
});
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  palette: {}, Label: () => null, Logo: () => null, icon: () => "/icon.svg", cardOutline: () => "/outline.svg",
}));
vi.mock("../../src/tv-solid/remote/text-measure", () => ({
  sdfTextMetrics: () => ({ measureText: () => ({ width: 10 }) }),
}));
import { MediaTile } from "../../src/tv-solid/remote/MediaTile";

const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(dispose => dispose()); graphics.images.length = 0; graphics.textures.clear(); });
const movie = (id: string, poster = `/art/${id}.jpg`, landscape: string | null = null): Card => ({
  identity: { kind: "movie", id, ids: [] }, provider_id: "addon:10", title: id, badges: [],
  poster, logo: null, landscape, progress: null, view: { saved: false, progress: null },
});
function mount(card: Card) {
  const [value, setCard] = createSignal(card);
  createRoot(dispose => {
    cleanups.push(dispose);
    let root: any = createComponent(MediaTile, {
      get card() { return value(); }, focused: false, poster: true, x: 0, y: 0, w: 256, h: 383,
    });
    while (typeof root === "function") root = root();
  });
  const image = graphics.images[0];
  return {
    setCard, image,
    shows: () => image.color === "#FFFFFF" ? image.src : undefined,
    load: (src: string) => { graphics.textures.get(src)!.state = "loaded"; },
    fail: (src: string) => Object.assign(graphics.textures.get(src)!, { state: "failed", error: new Error(src) }).error,
  };
}

it("keeps one image node and hides it until the new title's artwork has loaded", () => {
  const tile = mount(movie("a"));
  expect(tile.shows()).toBeUndefined();
  tile.load("/art/a.jpg"); tile.image.onLoad();
  expect(tile.shows()).toBe("/art/a.jpg");
  tile.setCard(movie("b"));
  expect(tile.image.src).toBe("/art/b.jpg");
  expect(tile.shows()).toBeUndefined();
  tile.load("/art/b.jpg"); tile.image.onLoad();
  expect(tile.shows()).toBe("/art/b.jpg");
  tile.setCard(movie("a"));
  expect(tile.shows()).toBe("/art/a.jpg");
  expect(graphics.images).toHaveLength(1);
});

it("ignores a late load or failure of the previous artwork", () => {
  const tile = mount(movie("a"));
  tile.setCard(movie("b", "/art/b.jpg", "/art/b-wide.jpg"));
  tile.load("/art/a.jpg"); tile.image.onLoad();
  expect(tile.shows()).toBeUndefined();
  tile.image.onError(tile.fail("/art/a.jpg"));
  expect(tile.image.src).toBe("/art/b.jpg");
  const stale = tile.fail("/art/a.jpg");
  tile.fail("/art/b.jpg"); tile.image.onError(stale);
  expect(tile.image.src).toBe("/art/b.jpg");
});

it("falls back after a failure and retries the artwork for the next title", () => {
  const tile = mount(movie("a", "/art/shared.jpg", "/art/a-wide.jpg"));
  tile.image.onError(tile.fail("/art/shared.jpg"));
  expect(tile.image.src).toBe("/art/a-wide.jpg");
  tile.setCard(movie("b", "/art/shared.jpg", "/art/b-wide.jpg"));
  expect(tile.image.src).toBe("/art/b-wide.jpg");
  graphics.textures.delete("/art/shared.jpg");
  tile.setCard(movie("c", "/art/shared.jpg"));
  expect(tile.image.src).toBe("/art/shared.jpg");
  tile.load("/art/shared.jpg"); tile.image.onLoad();
  expect(tile.shows()).toBe("/art/shared.jpg");
  expect(graphics.images).toHaveLength(1);
});

it("leaves backup artwork untouched until the primary fails and preserves fallback order", () => {
  let landscapeReads = 0, idReads = 0;
  const card = movie("local-id");
  Object.defineProperty(card, "landscape", {get() { landscapeReads++; return "/art/landscape.jpg"; }});
  Object.defineProperty(card.identity, "ids", {get() {
    idReads++;
    return [{ namespace: "imdb", value: "invalid" }, { namespace: "imdb", value: "tt0001234" }];
  }});
  const tile = mount(card);
  expect(tile.image.src).toBe("/art/local-id.jpg");
  expect([landscapeReads, idReads]).toEqual([0, 0]);
  tile.image.onError(tile.fail(tile.image.src));
  expect(tile.image.src).toBe("/art/landscape.jpg");
  expect(idReads).toBe(0);
  tile.image.onError(tile.fail(tile.image.src));
  expect(tile.image.src).toContain("tt0001234");
  expect(idReads).toBeGreaterThan(0);
  tile.setCard(movie("new-title"));
  expect(tile.image.src).toBe("/art/new-title.jpg");
});
