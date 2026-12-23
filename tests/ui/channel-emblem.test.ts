import { afterAll, afterEach, expect, it, vi } from "vitest";
import { createComponent, createRoot } from "solid-js";
import { liveChannelMonogram } from "../../src/tv-solid/remote/live/monogram";
import type { Card } from "../../src/tv-solid/remote/types";

type SceneNode = { kind: string; props: Record<string, any>; children: SceneNode[] };
const graphics = vi.hoisted(() => {
  (globalThis as any).__SolidTVRokuRenderer = {};
  return { nodes: [] as SceneNode[], create: undefined as ((kind: string, props: Record<string, any>) => SceneNode) | undefined };
});
vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  return { ...solid, memo: solid.createMemo, effect: solid.createRenderEffect };
});
vi.mock("../../src/tv-solid/runtime", async () => {
  const solid = await import("solid-js");
  const resolve = (value: any): SceneNode[] => typeof value === "function" ? resolve(value())
    : Array.isArray(value) ? value.flatMap(resolve) : value?.kind ? [value] : [];
  graphics.create = (kind, props) => {
    const node: SceneNode = { kind, props, children: [] };
    graphics.nodes.push(node);
    const children = solid.untrack(() => props.children);
    solid.createRenderEffect(() => { node.children = resolve(children); });
    return node;
  };
  return {
    TvView: (props: Record<string, any>) => graphics.create!("view", props),
    KeyedFor: (props: any) => solid.createComponent(solid.For, {
      get each() { return props.each; },
      children: (value: any, index: () => number) => props.children(() => value, index),
    }),
    textScale: () => 1,
    measureTvText: () => ({ w: 10, h: 10 }),
  };
});
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  palette: { surface: "#161618", surface2: "#212124", text: "#F4F2EE", muted: "#B6B4AF", accent: "#F5C542" },
  Label: (props: Record<string, any>) => graphics.create!("label", props),
  Logo: (props: Record<string, any>) => graphics.create!("logo", props),
  icon: () => "/icon.svg",
  cardOutline: () => "/outline.svg",
}));
import { clearImageFailures, configureImageApiOrigin, configureImageDelivery } from "../../src/tv-solid/remote/image-source";
import { ChannelEmblem } from "../../src/tv-solid/remote/ChannelEmblem";

const cleanups: (() => void)[] = [];
afterEach(() => {
  vi.useRealTimers();
  cleanups.splice(0).forEach(dispose => dispose());
  graphics.nodes.length = 0;
  configureImageDelivery(false);
  configureImageApiOrigin();
  clearImageFailures();
});
afterAll(() => { delete (globalThis as any).__SolidTVRokuRenderer; });

const channel = (title: string, extra: Partial<Card> = {}): Card => ({
  identity: { kind: "live", id: `channel-${title}`, ids: [] },
  provider_id: "m3u:1",
  title,
  logo: `https://art.example/${encodeURIComponent(title)}-logo.png`,
  landscape: null,
  poster: null,
  badges: [],
  ...extra,
});

function mount(card?: Card | undefined, artwork?: string) {
  let root!: SceneNode;
  createRoot(dispose => {
    cleanups.push(dispose);
    root = createComponent(ChannelEmblem, {
      card, artwork, x: 0, y: 14, w: 44, h: 32, size: 16,
    }) as unknown as SceneNode;
  });
  const read = (): SceneNode => {
    let value: any = root;
    while (typeof value === "function") value = value();
    return value;
  };
  return {
    get nodes(): SceneNode[] {
      const walk = (node: SceneNode): SceneNode[] => [node, ...node.children.flatMap(walk)];
      return walk(read());
    },
  };
}
const imageNodes = () => graphics.nodes.filter(node => typeof node.props.src === "string" && node.props.src.includes("art.example"));
const monogram = (scene: { nodes: SceneNode[] }, content: string) =>
  scene.nodes.filter(node => node.kind === "label" && node.props.content === content);

it("takes a channel monogram from the name without the provider prefix or quality words", () => {
  expect(liveChannelMonogram("LAT | Discovery Channel HD")).toBe("DC");
  expect(liveChannelMonogram("LAT | Animal Planet UHD (MX)")).toBe("AP");
  expect(liveChannelMonogram("Discovery Familia HD")).toBe("DF");
  expect(liveChannelMonogram("ESPN HD")).toBe("ESPN");
  expect(liveChannelMonogram("Alpine Ridge TV")).toBe("AR");
  expect(liveChannelMonogram("LAT |")).toBeNull();
  expect(liveChannelMonogram("")).toBeNull();
});

it("reserves the emblem box while the artwork loads and draws no monogram in it", () => {
  const scene = mount(channel("Alpine Ridge TV"));
  expect(imageNodes()).toHaveLength(1);
  expect(imageNodes()[0]!.props.fit).toBe("contain");
  expect(monogram(scene, "AR")).toHaveLength(0);
  const box = scene.nodes[0]!;
  expect([box.props.w, box.props.h, box.props.color]).toEqual([44, 32, "#212124"]);
});

it("draws the monogram in the same box after an error and never asks for that artwork again", () => {
  const card = channel("Alpine Ridge TV");
  const scene = mount(card);
  const box = scene.nodes[0]!;
  imageNodes()[0]!.props.onError();
  expect(imageNodes()).toHaveLength(1);
  expect(monogram(scene, "AR")).toHaveLength(1);
  expect([box.props.w, box.props.h, box.props.color]).toEqual([44, 32, "#212124"]);
  for (let i = 0; i < 3; i++) expect(monogram(mount(card), "AR")).toHaveLength(1);
  expect(imageNodes()).toHaveLength(1);
});

it("falls through the channel logo to its still, its poster and then the monogram", () => {
  const scene = mount(channel("Cobalt Kids", { landscape: "https://art.example/cobalt-still.jpg", poster: "https://art.example/cobalt-poster.jpg" }));
  imageNodes()[0]!.props.onError();
  expect(imageNodes().at(-1)!.props.src).toContain("cobalt-still.jpg");
  imageNodes().at(-1)!.props.onError();
  expect(imageNodes().at(-1)!.props.src).toContain("cobalt-poster.jpg");
  imageNodes().at(-1)!.props.onError();
  expect(monogram(scene, "CK")).toHaveLength(1);
  expect(imageNodes()).toHaveLength(3);
});

it("keeps one failed emblem out of every other channel's emblem", () => {
  const first = mount(channel("Alpine Ridge TV"));
  imageNodes()[0]!.props.onError();
  expect(monogram(first, "AR")).toHaveLength(1);
  const second = mount(channel("Beacon Sports HD"));
  expect(imageNodes().at(-1)!.props.src).toContain("Beacon%20Sports%20HD-logo.png");
  expect(monogram(second, "BS")).toHaveLength(0);
});

it("shows the programme artwork first and the channel monogram when it fails too", () => {
  const scene = mount(channel("Delta News 24", { logo: null }), "https://art.example/programme-still.jpg");
  expect(imageNodes().at(-1)!.props.src).toContain("programme-still.jpg");
  imageNodes().at(-1)!.props.onError();
  expect(monogram(scene, "DN")).toHaveLength(1);
});

it("remembers a failure for ten minutes and forgets it online", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  const card = channel("Alpine Ridge TV");
  mount(card);
  imageNodes()[0]!.props.onError();
  expect(monogram(mount(card), "AR")).toHaveLength(1);
  expect(imageNodes()).toHaveLength(1);
  vi.advanceTimersByTime(10 * 60_000 + 1);
  const retried = mount(card);
  expect(imageNodes()).toHaveLength(2);
  expect(monogram(retried, "AR")).toHaveLength(0);
  imageNodes().at(-1)!.props.onError();
  expect(monogram(mount(card), "AR")).toHaveLength(1);
  expect(imageNodes()).toHaveLength(2);
  window.dispatchEvent(new Event("online"));
  const online = mount(card);
  expect(imageNodes()).toHaveLength(3);
  expect(monogram(online, "AR")).toHaveLength(0);
});
