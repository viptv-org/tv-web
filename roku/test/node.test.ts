import { afterEach, beforeEach, expect, it, vi } from "vitest";

const graphics = vi.hoisted(() => ({ nodes: [] as any[], writes: [] as { node: any; name: string; value: any }[], deferRemovals: false, transactionOpen: false, removals: [] as {parent:any;node:any}[] }));
vi.mock("@roku-sdk/solid", () => ({
  createElement: (type: string) => {
    const node = { type, children: [] as any[], parent: null as any };
    graphics.nodes.push(node); return node;
  },
  insertNode: (parent: any, node: any) => { parent.children.push(node); node.parent = parent; },
  setProp: (node: any, name: string, value: any) => {
    graphics.transactionOpen = true;
    graphics.writes.push({ node, name, value }); node[name] = value;
  },
  tmTransaction: { removeNode: (parent: any, node: any) => {
    if (graphics.deferRemovals) graphics.removals.push({parent,node});
    else { parent.children = parent.children.filter((child: any) => child !== node); node.parent = null; }
  } },
}));
vi.mock("../src/roku/fonts", () => ({
  getFontVersion: () => 0, resolveFontUri: () => "font", fontMetrics: () => ({}),
  webLineHeight: (_family: string, _weight: string, size: number) => size,
  measureText: (_family: string, _weight: string, size: number, text: string) => text.length * size / 2,
  measureWrapText: (_family: string, _weight: string, size: number, text: string) => text.length * size / 2,
}));
import { RokuNode } from "../src/roku/node";

const renderer = { markDirty: vi.fn(), animator: { removeFor: vi.fn() } };
beforeEach(() => { graphics.nodes.length = 0; graphics.writes.length = 0; graphics.deferRemovals=false;graphics.transactionOpen=false;graphics.removals.length=0; });
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("keeps transparent layout containers as groups without allocating painted rectangles", () => {
  const node=new RokuNode(renderer,{w:1920,h:1080,color:0});node.flush();
  expect(node.visual).toBeNull();expect(graphics.nodes.filter(n=>n.type==='rectangle')).toHaveLength(0);
  node.color=0x0b0b0cff;node.flush();expect(node.visual).not.toBeNull();
  node.color=0;node.flush();expect(node.visual).toBeNull();expect(node.dom.children).toHaveLength(0);
  node.destroy();
});

it("retains a visible gradient even when its first corner is transparent", () => {
  const node=new RokuNode(renderer,{w:400,h:225,color:0,colorBottom:0x000000ff});node.flush();
  expect(node.visual).not.toBeNull();node.destroy();
});

it("keeps a transparent visual explicitly claimed for a native border", () => {
  const node=new RokuNode(renderer,{w:400,h:225,color:0});node.flush();
  const border=node.claimVisual('rectangle');node.flush();
  expect(node.nativeVisual).toBe(border);node.destroy();
});

it("transfers a Poster to the layer bridge without constructing or submitting another image", () => {
  const node = new RokuNode(renderer, { w: 400, h: 225, src: "https://example.test/image.jpg" });
  node.flush();
  const poster = graphics.nodes.find(n => n.type === "poster");
  const claimed = node.claimVisual("poster");
  expect(claimed).toBe(poster);
  node.loadImage(claimed, node.src, 400, 225);
  node.x = 12; node.flush();
  expect(graphics.nodes.filter(n => n.type === "poster")).toHaveLength(1);
  expect(graphics.writes.filter(w => w.name === "uri")).toHaveLength(1);
  expect(node.visual).toBeNull();
  expect(node.nativeVisual).toBe(poster);
  expect(poster.loadWidth).toBe(400);
  expect(poster.loadHeight).toBe(225);
  node.destroy();
});

it("does not report decoded imagery when no native status arrives", () => {
  vi.useFakeTimers();
  const node = new RokuNode(renderer, { w: 400, h: 225, src: "https://example.test/slow.jpg" });
  const loaded = vi.fn();
  node.on("loaded", loaded); node.flush();
  vi.advanceTimersByTime(2000);
  expect(loaded).not.toHaveBeenCalled();
  graphics.nodes.find(n => n.type === "poster").onLoadStatus("ready");
  expect(loaded).toHaveBeenCalledOnce();
  node.destroy();
});


it("preserves mounted coordinates through inherited direction overrides and reparenting", () => {
  for (const a of [undefined, false, true]) for (const b of [undefined, false, true]) for (const c of [undefined, false, true]) {
    const root = new RokuNode(renderer, { x: 13, w: 1000, mountX: 0.1, rtl: a });
    const middle = new RokuNode(renderer, { x: 29, w: 400, mountX: 0.25, rtl: b });
    const leaf = new RokuNode(renderer, { x: 31, w: 80, mountX: 0.5, rtl: c });
    middle.parent = root; leaf.parent = middle;
    const rootX = 13 - 100;
    const middleRtl = b ?? a ?? false, leafRtl = c ?? middleRtl;
    const middleX = rootX + (middleRtl ? 1000 - 29 - 400 : 29) - 100;
    expect(leaf.absX).toBeCloseTo(middleX + (leafRtl ? 400 - 31 - 80 : 31) - 40);
    middle.x = 41; middle.w = 500;
    expect(leaf.absX).toBeCloseTo(rootX + (middleRtl ? 1000 - 41 - 500 : 41) - 125 + (leafRtl ? 500 - 31 - 80 : 31) - 40);
    leaf.parent = root;
    expect(leaf.absX).toBeCloseTo(rootX + ((c ?? a ?? false) ? 1000 - 31 - 80 : 31) - 40);
  }
});

it.each([undefined, false, true])("reads ancestor geometry only linearly with root direction %s", rtl => {
  let node = new RokuNode(renderer, { x: 10, w: 100, rtl });
  const nodes = [node];
  for (let i = 1; i < 12; i++) {
    const child = new RokuNode(renderer, { x: 10, w: 100 });
    child.parent = node; nodes.push(child); node = child;
  }
  const reads = nodes.map(item => vi.spyOn(item, "boxW", "get"));
  expect(node.absX).toBe(rtl ? -100 : 120);
  expect(reads.reduce((sum, read) => sum + read.mock.calls.length, 0)).toBeLessThanOrEqual(nodes.length * 2);
});


it("reuses world coordinates between geometry changes, including detached holder writes", () => {
  const root = new RokuNode(renderer, { x: 10, y: 20, w: 100, h: 80, rtl: true });
  const child = new RokuNode(renderer, { x: 5, y: 7, w: 30, h: 10, mountX: 0.5, mountY: 0.5 });
  child.parent = root;
  const holder = new RokuNode(renderer, { w: 10, h: 10 });holder.detachedVisualHolder = true;
  const readWidth = vi.spyOn(root, "boxW", "get");
  expect([child.absX, child.absY, child.rtlResolved]).toEqual([60, 22, true]);
  readWidth.mockClear();
  for (let i = 0; i < 20; i++) {
    holder.x = i;holder.y = i;root.alpha = i / 20;
    expect([child.absX, child.absY, child.rtlResolved]).toEqual([60, 22, true]);
  }
  expect(readWidth).not.toHaveBeenCalled();
  root.mountX = 0.25;root.mountY = 0.5;
  expect([child.absX, child.absY]).toEqual([35, -18]);
  root.w = 200;root.h = 100;root.y = 40;
  expect([child.absX, child.absY]).toEqual([110, -8]);
  expect(readWidth).toHaveReturnedWith(200);
  child.parent = null;
  expect([child.absX, child.absY, child.rtlResolved]).toEqual([-10, 2, false]);
  const other = new RokuNode(renderer, { x: 1000, y: 100 });
  other.insertBefore(child);
  expect([child.absX, child.absY, child.rtlResolved]).toEqual([990, 102, false]);
});

it("keeps sibling shelves cached while one shelf scrolls and cards move between shelves", () => {
  const scene = new RokuNode(renderer, { __viptvVirtual: true, x: 40 });
  const shelves = Array.from({ length: 3 }, (_, index) =>
    new RokuNode(renderer, { __viptvVirtual: true, parent: scene, y: index * 300 }));
  const cards = shelves.map((shelf, row) => Array.from({ length: 12 }, (_, index) =>
    new RokuNode(renderer, { __viptvVirtual: true, parent: shelf, x: index * 240, w: 220, mountX: row === 1 ? 0 : 0.5 })));
  const stationaryReads = [...cards[0], ...cards[2]].map(card => vi.spyOn(card, "boxW", "get"));
  const positions = () => cards.map(row => row.map(card => card.absX));
  const initial = positions();
  for (const read of stationaryReads) {
    expect(read).toHaveBeenCalledOnce();
    read.mockClear();
  }
  for (let frame = 1; frame <= 60; frame++) {
    shelves[1].x = -frame * 4;
    const [above, moving, below] = positions();
    expect([above, below]).toEqual([initial[0], initial[2]]);
    expect(moving[0]).toBe(40 - frame * 4);
  }
  const card = cards[1][0];
  card.parent = shelves[2];
  expect([card.absX, card.absY]).toEqual([40, 600]);
  shelves[1].insertBefore(card, cards[1][1]);
  expect([card.absX, card.absY]).toEqual([-200, 300]);
  positions();
  for (const read of stationaryReads) expect(read).not.toHaveBeenCalled();
  cards[0][0].w = 240;
  expect(cards[0][0].absX).toBe(-80);
  expect(stationaryReads[0]).toHaveReturnedWith(240);
  scene.destroy();
});

it("keeps mounted descendants cached during native scale and rotation changes", () => {
  const card = new RokuNode(renderer, { x: 60, y: 30, w: 240, h: 120 });
  const label = new RokuNode(renderer, { parent: card, x: 120, w: 160, mountX: 0.5 });
  const readWidth = vi.spyOn(label, "boxW", "get");
  expect(label.absX).toBe(100);
  for (let i = 1; i <= 30; i++) {
    card.scale = 1 + i / 300;
    card.rotation = i / 30;
    card.flush();
    expect(label.absX).toBe(100);
  }
  expect(readWidth).toHaveBeenCalledOnce();
  expect(card.dom.scale).toEqual([1.1, 1.1]);
  expect(card.dom.rotation).toBe(1);
  card.x = 80;
  expect(label.absX).toBe(120);
  label.w = 180;
  expect(label.absX).toBe(110);
  expect(readWidth).toHaveReturnedWith(180);
  card.destroy();
});

it("updates cached mounted text coordinates after real text layout changes", () => {
  vi.useFakeTimers();
  const text = new RokuNode({ ...renderer, getFontRoot: () => null }, { x: 100, y: 100, text: "a", mountX: 0.5, mountY: 0.5, fontSize: 20 }, undefined, true);
  const child = new RokuNode(renderer, { x: 2, y: 3 });child.parent = text;
  const first = [child.absX, child.absY];
  text.text = "longer";
  expect(child.absX).toBeLessThan(first[0]);
  text.fontSize = 40;
  expect(child.absY).toBeLessThan(first[1]);
  expect(child.absX).toBe(102 - text.boxW / 2);
  expect(child.absY).toBe(103 - text.boxH / 2);
  text.destroy();vi.clearAllTimers();
});

it("moves and fades an unmounted holder without measuring unchanged scale and rotation geometry", () => {
  const holder = new RokuNode(renderer, { w: 220, h: 120 });
  holder.detachedVisualHolder = true;
  holder.flush();
  graphics.writes.length = 0;
  const readWidth = vi.spyOn(holder, "boxW", "get");
  const readHeight = vi.spyOn(holder, "boxH", "get");
  for (let i = 1; i <= 60; i++) {
    holder.x = i;
    holder.y = -i;
    holder.alpha = 1 - i / 60;
    holder.flush();
  }
  expect(readWidth).not.toHaveBeenCalled();
  expect(readHeight).not.toHaveBeenCalled();
  const translations = graphics.writes.filter(write => write.name === "translation");
  expect(translations.map(write => write.value)).toEqual(Array.from({ length: 60 }, (_, i) => [i + 1, -i - 1]));
  expect(graphics.writes.filter(write => write.name === "opacity")).toHaveLength(60);
  holder.w = 300;
  holder.h = 140;
  holder.pivotX = 0.25;
  holder.flush();
  expect(holder.dom.scaleRotateCenter).toEqual([75, 70]);
  expect(readWidth).toHaveReturnedWith(300);
  expect(readHeight).toHaveReturnedWith(140);
  holder.destroy();
});

it('keeps renderer flushes from overwriting a compositor-owned axis or opacity',()=>{
  const node=new RokuNode(renderer,{x:10,y:20,w:100,h:100,compositorHolder:true});node.flush();
  graphics.writes.length=0;node.nativeMotionOwned=new Set(['y','alpha']);node.y=200;node.alpha=0.25;node.flush();
  expect(graphics.writes.filter(write=>write.name==='translation'||write.name==='opacity')).toHaveLength(0);
  node.x=30;node.flush();
  expect(graphics.writes.find(write=>write.name==='xRequest')?.value).toMatchObject({action:'snap',to:30});
  node.nativeMotionOwned.clear();node.y=250;node.flush();
  expect(graphics.writes.find(write=>write.name==='translation')?.value).toEqual([30,250]);node.destroy();
});


it("commits an idle holder removal without waiting for another visual mutation", () => {
  const layer=new RokuNode(renderer,{w:1920,h:1080,color:0});
  const holder=new RokuNode(renderer,{w:160,h:56,color:0xf4f2eeff});
  holder.parent=layer;holder.flush();
  expect(layer.dom.children).toContain(holder.dom);
  graphics.deferRemovals=true;graphics.transactionOpen=false;
  holder.destroy();
  if(graphics.transactionOpen) {
    for(const {parent,node} of graphics.removals) { parent.children=parent.children.filter((child:any)=>child!==node);node.parent=null; }
    graphics.removals.length=0;graphics.transactionOpen=false;
  }
  expect(holder.destroyed).toBe(true);
  expect(layer.dom.children).not.toContain(holder.dom);
  expect(graphics.removals).toHaveLength(0);
  layer.destroy();
});
