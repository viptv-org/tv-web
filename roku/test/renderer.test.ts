import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SceneGraphRenderer } from '../src/roku/renderer';

const sdk = vi.hoisted(() => ({ now: 0, onTranslation: (_x: number) => {} }));

vi.mock('@roku-sdk/rsg-ts/runtime', () => ({ getAppMemoryMonitor: async () => null }));
vi.mock('@roku-sdk/solid', () => ({
  createElement: () => ({}),
  insertNode: () => {},
  tmTransaction: { removeNode: () => {} },
  setProp: (_node: unknown, name: string, value: number[]) => {
    if (name === 'translation') sdk.onTranslation(value[0]);
  },
}));

let renderer: SceneGraphRenderer;
beforeEach(() => {
  vi.useFakeTimers();
  sdk.now = 0;
  sdk.onTranslation = () => {};
  vi.stubGlobal('performance', { now: () => sdk.now });
  vi.stubGlobal('__solidtvNativeRoot', {});
  renderer = new SceneGraphRenderer({ flushBudgetMs: 8 });
  vi.runAllTimers();
});
afterEach(() => {
  renderer.destroy();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('drains a route change over budgeted turns without scanning unfinished nodes after the deadline', () => {
  const writes: number[] = [], deadlines: number[] = [];
  sdk.onTranslation = x => { writes.push(x); sdk.now++; };
  vi.stubGlobal('__viptvSyncOverlays', (deadline: number) => { deadlines.push(deadline); });
  const checks = Array.from({ length: 320 }, (_, i) => {
    const node = renderer.createNode({ x: i, parent: renderer.root });
    node.requestRender();
    return vi.spyOn(node, 'destroyed', 'get');
  });
  vi.runAllTimers();
  expect(deadlines).toEqual(Array.from({ length: 40 }, (_, i) => (i + 1) * 8));
  expect(writes).toEqual(Array.from({ length: 320 }, (_, i) => i));
  for (const check of checks) expect(check).toHaveBeenCalledOnce();
});

it('puts changes from a native write before the unfinished tail and coalesces repeat requests', () => {
  const writes: number[] = [];
  const [first, second, removed, last] = [1, 2, 3, 4].map(x => renderer.createNode({ x, parent: renderer.root }));
  const checkRemoved = vi.spyOn(removed, 'destroyed', 'get');
  sdk.onTranslation = x => {
    writes.push(x);
    sdk.now += 8;
    if (x === 1) {
      last.x = 40;
      first.x = 10;
      first.requestRender();
      removed.destroy();
    }
  };
  vi.advanceTimersToNextTimer();
  expect(writes).toEqual([1]);
  second.x = 20;
  renderer.createNode({ x: 5, parent: renderer.root });
  vi.runAllTimers();
  expect(writes).toEqual([1, 40, 10, 20, 5]);
  expect(checkRemoved).toHaveReturnedWith(true);
});

it('cancels deferred scene writes when the renderer is destroyed', () => {
  const writes: number[] = [];
  sdk.onTranslation = x => { writes.push(x); sdk.now += 8; };
  renderer.createNode({ x: 1, parent: renderer.root });
  renderer.createNode({ x: 2, parent: renderer.root });
  vi.advanceTimersToNextTimer();
  renderer.destroy();
  expect(vi.getTimerCount()).toBe(0);
  expect(writes).toEqual([1]);
});

it('continues native overlay work after the last group consumes the budget', () => {
  const deadlines: number[] = [];
  let pending = 3;
  sdk.onTranslation = () => { sdk.now += 8; };
  vi.stubGlobal('__viptvHasNativeSync', () => pending > 0);
  vi.stubGlobal('__viptvSyncOverlays', (deadline: number) => {
    deadlines.push(deadline);
    while (sdk.now < deadline && pending) {
      sdk.now += 4;
      pending--;
    }
    return pending > 0;
  });
  renderer.createNode({ x: 10, parent: renderer.root });
  vi.runAllTimers();
  expect(deadlines).toEqual([8, 16, 24]);
  expect(pending).toBe(0);
});

it('commits updates triggered by the last animation frame without waiting for further input', () => {
  const card = renderer.createNode({ x: 1, parent: renderer.root });
  const ring = renderer.createNode({ x: 2, parent: renderer.root });
  vi.runAllTimers();
  const writes: number[] = [];
  sdk.onTranslation = x => {
    writes.push(x);
    if (x === 21) ring.x = 22;
  };
  card.animate({ x: 21 }, { duration: 33 }).start();
  sdk.now = 17;
  vi.advanceTimersToNextTimer();
  expect(writes[0]).toBeGreaterThan(1);
  expect(writes[0]).toBeLessThan(21);
  sdk.now = 34;
  vi.runAllTimers();
  expect(writes.slice(1)).toEqual([21, 22]);
});
