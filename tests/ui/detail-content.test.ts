import { afterAll, afterEach, expect, it, vi } from "vitest";
import { createComponent, createRoot, getOwner, runWithOwner } from "solid-js";
import type { Card, Detail } from "../../src/tv-solid/remote/types";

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
  };
});
vi.mock("../../src/tv-solid/remote/MediaTile", () => ({
  MediaTile: (props: Record<string, any>) => graphics.create!("tile", props),
}));
vi.mock("../../src/tv-solid/remote/TitleMetadata", () => ({
  TitleMetadata: (props: Record<string, any>) => graphics.create!("metadata", props),
}));
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  palette: { body: "#B6B4AF", muted: "#8F8D89", text: "#F4F2EE", bg: "#0B0B0C", accent: "#F5C542" },
  Label: (props: Record<string, any>) => graphics.create!("label", props),
  Button: (props: Record<string, any>) => graphics.create!("button", props),
  icon: () => "/icon.svg",
}));
vi.mock("../../src/tv-solid/remote/text-measure", () => ({
  sdfTextMetrics: (font: string) => ({
    measureText: (value: string) => ({ width: value.length * (font.includes("700") ? 16 : 10) }),
  }),
  letterSpacingSupported: () => true,
}));
vi.mock("../../src/tv-solid/remote/motion", () => ({
  arrive: () => undefined,
  reducedMotion: () => true,
}));
import { DetailContent } from "../../src/tv-solid/remote/DetailContent";

const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(dispose => dispose()); graphics.nodes.length = 0; });
afterAll(() => { delete (globalThis as any).__SolidTVRokuRenderer; });
const item = (extra: Partial<Card> = {}): Card => ({
  identity: { kind: "movie", id: "iptv:10:movie:1", ids: [] },
  provider_id: "iptv:10",
  title: "Sparse title",
  badges: [],
  metadata_origin: { provider_id: "iptv", connection_id: "iptv:10", incarnation: null },
  direct_play: true,
  ...extra,
});
const detail = (value: Card, recommendations: Card[] = []): Detail => ({
  item: value, episodes: [], recommendations, seasons: [],
});

function mount(value: Detail, props: Record<string, any> = {}) {
  let root!: SceneNode | SceneNode[];
  let owner: ReturnType<typeof getOwner>;
  createRoot(dispose => {
    cleanups.push(dispose);
    owner = getOwner();
    root = createComponent(DetailContent, {
      detail: value, loaded: true, waiting: false, choosing: false, hasEpisodes: false, episodes: [], zone: "hero", column: 0,
      heroAction: 0, seasonIndex: 0, episodeColumn: 0, recommendationColumn: 0,
      actionLabel: "Play", progress: 0, saved: false, ...props,
    }) as unknown as SceneNode | SceneNode[];
  });
  const read = () => runWithOwner(owner!, () => {
    let resolved: any = root;
    while (typeof resolved === "function") resolved = resolved();
    return resolved as SceneNode | SceneNode[];
  })!;
  return { get root() { return read(); } };
}
function visible(node: SceneNode | SceneNode[] | (() => SceneNode | SceneNode[]) | undefined): SceneNode[] {
  if (!node) return [];
  if (typeof node === "function") return visible(node());
  if (Array.isArray(node)) return node.flatMap(visible);
  return node.props.show === false || node.props.alpha === 0 ? [] : [node, ...node.children.flatMap(visible)];
}
const labels = (root: SceneNode | SceneNode[]) => visible(root).filter(node => node.kind === "label");
const playButton = (root: SceneNode | SceneNode[], label = "Play") =>
  visible(root).find(node => node.kind === "button" && node.props.label === label);

it("does not render the More Like This heading when recommendations are empty", () => {
  const empty = mount(detail(item()));
  expect(labels(empty.root).map(node => node.props.content)).not.toContain("More Like This");
  const populated = mount(detail(item(), [item({ identity: { kind: "movie", id: "movie-2", ids: [] }, title: "Other" })]));
  expect(labels(populated.root).map(node => node.props.content)).toContain("More Like This");
});

it("reflows a sparse title so Play sits under the hero without the old vertical blank gap", () => {
  const sparse = mount(detail(item()));
  const play = playButton(sparse.root)!;
  expect(play.props.y).toBe(432);
  expect(play.props.y).toBeLessThan(560);
  expect(visible(sparse.root).filter(node => node.kind === "metadata")).toHaveLength(0);
  expect(labels(sparse.root).map(node => node.props.content)).toEqual(["Sparse title"]);
});

it("moves metadata, description and Play together as sparse fields appear", () => {
  const metadataOnly = mount(detail(item({
    view: { saved: false, metadata_parts: ["2026"], hero_badges: [] },
  })));
  const metadata = visible(metadataOnly.root).find(node => node.kind === "metadata")!;
  expect(metadata.props.y).toBe(432);
  expect(playButton(metadataOnly.root)!.props.y).toBe(482);

  const descriptionOnly = mount(detail(item({ description: "Short synopsis" })));
  const synopsis = labels(descriptionOnly.root).find(node => node.props.content === "Short synopsis")!;
  expect(synopsis.props.y).toBe(432);
  const play = playButton(descriptionOnly.root)!.props.y;
  expect(play).toBeGreaterThan(432);
  expect(play).toBeLessThan(560);

  const rich = mount(detail(item({
    description: "A long synopsis ".repeat(30),
    view: { saved: false, metadata_parts: ["2026", "Action"], hero_badges: [] },
  })), { progress: 0.5 });
  expect(visible(rich.root).find(node => node.kind === "metadata")!.props.y).toBe(432);
  expect(labels(rich.root).find(node => node.props.content === "A long synopsis ".repeat(30))!.props.y).toBe(482);
  const richPlay = playButton(rich.root)!.props.y;
  expect(richPlay).toBeGreaterThan(580);
  expect(richPlay).toBeLessThanOrEqual(668);
  const progressBars = visible(rich.root).filter(node => node.props.h === 4 && node.props.color);
  expect(progressBars.every(node => node.props.y === richPlay + 80)).toBe(true);
});
