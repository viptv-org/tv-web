import { expect, it, vi } from "vitest";
import { nativePaintInsertionIndex, nativePaintOrder } from "../../src/tv-solid/platform/native-paint-order";

it("preserves background, poster and overlay ordering regardless of adoption order", () => {
  const root: any = { children: [] }, card: any = { parentNode: root, children: [] };
  const backdrop: any = { parentNode: card, children: [] };
  const poster: any = { parentNode: backdrop }, progress: any = { parentNode: backdrop };
  const next: any = { parentNode: root };
  root.children = [card, next]; card.children = [backdrop]; backdrop.children = [poster, progress];
  expect([progress, next, poster, backdrop].sort(nativePaintOrder)).toEqual([backdrop, poster, progress, next]);
  expect(nativePaintOrder(root, progress)).toBeLessThan(0);
  expect(nativePaintOrder(progress, root)).toBeGreaterThan(0);
  expect(nativePaintOrder(poster, poster)).toBe(0);
  backdrop.children = [progress, poster];
  expect(nativePaintOrder(poster, progress)).toBeGreaterThan(0);
});

class Layer {
  children: Layer[] = [];
  constructor(private parent?: Layer) { parent?.children.push(this); }
  get parentNode() { return this.parent; }
}

it("reads the incoming label path once when placing it after a shelf of existing visuals", () => {
  const shelf = new Layer();
  const members = Array.from({ length: 12 }, () => {
    const card = new Layer(shelf);
    return Array.from({ length: 5 }, () => ({ node: new Layer(card) }));
  }).flat();
  const card = new Layer(shelf), label = new Layer(card);
  const path = vi.spyOn(label, "parentNode", "get");
  expect(nativePaintInsertionIndex(members, label)).toBe(60);
  expect(path).toHaveBeenCalledOnce();
  path.mockRestore();
  shelf.children.unshift(shelf.children.pop()!);
  expect(nativePaintInsertionIndex(members, label)).toBe(0);
});

it("keeps ancestor, duplicate, detached and re-ordered paint positions stable", () => {
  const root = new Layer(), first = new Layer(root), last = new Layer(root);
  const poster = new Layer(first), progress = new Layer(first), label = new Layer(last);
  const members = [new Layer(), first, poster, last, label].map(node => ({ node }));
  expect(nativePaintInsertionIndex(members, root)).toBe(1);
  expect(nativePaintInsertionIndex(members, poster)).toBe(3);
  expect(nativePaintInsertionIndex(members, progress)).toBe(3);
  expect(nativePaintInsertionIndex(members, last)).toBe(4);
  expect(nativePaintInsertionIndex(members, new Layer())).toBe(5);
  root.children.reverse();
  expect(nativePaintInsertionIndex(members, last)).toBe(1);
});
