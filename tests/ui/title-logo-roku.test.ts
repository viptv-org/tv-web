import { afterAll, afterEach, expect, it, vi } from "vitest";
import { createComponent, createRoot } from "solid-js";
import type { Card } from "../../src/tv-solid/remote/types";

type SceneNode = { kind: string; props: Record<string, any>; children: SceneNode[] };
const graphics = vi.hoisted(() => {
  (globalThis as any).__SolidTVRokuRenderer = {};
  return { create: undefined as ((kind: string, props: Record<string, any>) => SceneNode) | undefined };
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
    const children = solid.untrack(() => props.children);
    solid.createRenderEffect(() => { node.children = resolve(children); });
    return node;
  };
  return { TvView: (props: Record<string, any>) => graphics.create!("view", props), TvText: (props: Record<string, any>) => graphics.create!("text", props) };
});
vi.mock("../../src/tv-solid/remote/motion", () => ({ reducedMotion: () => true }));
import {
  clearTitleLogoFailures,
  configureImageApiOrigin,
  configureImageDelivery,
} from "../../src/tv-solid/remote/image-source";
import { clearTitleLogoImages } from "../../src/tv-solid/remote/title-logo";
import { Logo } from "../../src/tv-solid/remote/visuals";

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach(dispose => dispose());
  configureImageDelivery(false);
  configureImageApiOrigin();
  clearTitleLogoFailures();
  clearTitleLogoImages();
});
afterAll(() => { delete (globalThis as any).__SolidTVRokuRenderer; });

function all(node: SceneNode | SceneNode[]): SceneNode[] {
  if (Array.isArray(node)) return node.flatMap(all);
  return [node, ...node.children.flatMap(all)];
}
function mount(card: Card, title: string) {
  let root!: SceneNode | SceneNode[];
  createRoot(dispose => {
    cleanups.push(dispose);
    root = createComponent(Logo, { card, h: 100, maxWidth: 400, title }) as unknown as SceneNode | SceneNode[];
  });
  const read = (): SceneNode | SceneNode[] => {
    let value: any = root;
    while (typeof value === "function") value = value();
    return value;
  };
  return { get nodes() { return all(read()); } };
}

const card: Card = {
  identity: { kind: "movie", id: "tt1234567", ids: [] },
  provider_id: "fixture",
  title: "A Made-up Title",
  logo: "https://art.example/provider-logo.png",
  badges: [],
};

it("shows the text title on Roku after a logo error and keeps it without another request", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  const first = mount(card, card.title);
  const image = first.nodes.find(node => node.kind === "view" && typeof node.props.src === "string" && node.props.src.includes("/api/images/clearlogo/v1/tt1234567.png"));
  expect(image).toBeDefined();
  expect(image!.props.logo).toBe(true);
  expect(first.nodes.some(node => node.kind === "text" && node.props.content === card.title)).toBe(false);
  image!.props.onError();
  expect(first.nodes.some(node => node.kind === "view" && typeof node.props.src === "string" && node.props.src.includes("clearlogo"))).toBe(false);
  expect(first.nodes.some(node => node.kind === "text" && node.props.content === card.title)).toBe(true);

  const second = mount(card, card.title);
  expect(second.nodes.some(node => node.kind === "view" && typeof node.props.src === "string" && node.props.src.includes("clearlogo"))).toBe(false);
  expect(second.nodes.some(node => node.kind === "text" && node.props.content === card.title)).toBe(true);
});

it("keeps the Roku logo hidden while pending unless preparation asks for the title", () => {
  configureImageApiOrigin("https://api.example.com");
  configureImageDelivery(true);
  const pending = mount(card, card.title);
  expect(pending.nodes.some(node => node.kind === "text" && node.props.content === card.title)).toBe(false);
  const image = pending.nodes.find(node => node.kind === "view" && typeof node.props.src === "string" && node.props.src.includes("clearlogo"))!;
  expect(image.props.alpha).toBe(0);
  let withTextRoot: any;
  createRoot(dispose => {
    cleanups.push(dispose);
    withTextRoot = createComponent(Logo, { card, h: 100, maxWidth: 400, title: card.title, pendingText: true });
  });
  while (typeof withTextRoot === "function") withTextRoot = withTextRoot();
  const withText = all(withTextRoot as SceneNode | SceneNode[]);
  expect(withText.some(node => node.kind === "text" && node.props.content === card.title)).toBe(true);
  image.props.onLoad();
  expect(pending.nodes.some(node => node.kind === "view" && typeof node.props.src === "string" && node.props.src.includes("clearlogo"))).toBe(true);
});
