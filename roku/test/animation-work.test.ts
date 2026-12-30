import { afterEach, expect, it, vi } from 'vitest';
import { Animation, Animator, resolveEasing } from '../src/roku/animation';

afterEach(() => vi.restoreAllMocks());

it('shares equal curve samples without rounding off a nearby frame or caching a custom easing', () => {
  const curve = resolveEasing('cubic-bezier(.2,0,0,1)');
  expect([0.1, 0.1, 0.100001, 0.099998, 0.1].map(curve)).toEqual([
    0.15627059986813635, 0.15627059986813635, 0.15627153739206318,
    0.1562069283770291, 0.15627059986813635,
  ]);
  let calls = 0;
  const custom = resolveEasing(t => t * ++calls);
  expect([0.5, 0.5].map(custom)).toEqual([0.5, 1]);
});

it('interpolates all four color channels in both directions with unchanged rounding', () => {
  const animator = new Animator();
  const card = { color: 0xff00ff00, requestRender() {} };
  animator.create(card, { color: 0x00ff00ff }, { duration: 100 }, () => {}).start();
  const samples = [25, 25, 25, 25].map(delta => {
    animator.tick(delta);
    return card.color;
  });
  expect(samples).toEqual([0xbf40bf40, 0x80808080, 0x40bf40bf, 0x00ff00ff]);
});

it('runs a focus transition without polling every settled card on each frame', () => {
  const animator = new Animator();
  const cards = Array.from({ length: 96 }, () => ({ x: 0, requestRender() {} }));
  const controls = cards.map(card => animator.create(card, { x: 80 }, { duration: 150 }, () => {}).start());
  animator.tick(150);
  expect(cards.every(card => card.x === 80)).toBe(true);
  controls[95].retarget(130);
  const done = vi.spyOn(Animation.prototype, 'done', 'get');
  const running = vi.spyOn(Animation.prototype, 'running', 'get');
  for (let frame = 1; frame <= 5; frame++) {
    expect(animator.running).toBe(true);
    animator.tick(30);
    expect(cards[95].x).toBeCloseTo(80 + 10 * frame);
  }
  expect(animator.running).toBe(false);
  expect(done.mock.calls.length + running.mock.calls.length).toBeLessThanOrEqual(15);
});

it('preserves node and property order across reversed retargets and completion callbacks', () => {
  const animator = new Animator(), writes: string[] = [];
  const nodes = ['a', 'b', 'c'].map(name => ({
    x: 0, y: 0,
    requestRender() { writes.push(name + ':' + this.x + ',' + this.y); },
  }));
  const controls = nodes.map(node => animator.create(node, { x: 10 }, { duration: 10 }, () => {}).start());
  const otherAxis = animator.create(nodes[1], { y: 20 }, { duration: 10 }, () => {}).start();
  animator.tick(10);
  expect(writes).toEqual(['a:10,0', 'b:10,0', 'b:10,20', 'c:10,0']);
  writes.length = 0;
  controls[2].retarget(30);
  otherAxis.retarget(40);
  controls[1].retarget(50);
  controls[1].once('stopped', () => controls[0].retarget(70));
  animator.tick(10);
  expect(writes).toEqual(['b:50,20', 'b:50,40', 'c:30,0']);
  expect(animator.running).toBe(true);
  animator.tick(10);
  expect(writes.at(-1)).toBe('a:70,0');
  expect(animator.running).toBe(false);
});

it('retains frame timing through pause, reverse, one-shot removal and non-numeric waits', () => {
  const animator = new Animator();
  const node = { x: 0, alpha: 1, requestRender() {}, destroy: vi.fn() };
  const move = animator.create(node, { x: 100 }, { duration: 100, stopMethod: 'reverse' }, () => {}).start();
  animator.tick(40);
  move.pause();
  animator.tick(100);
  expect(node.x).toBe(40);
  move.start().stop();
  animator.tick(20);
  expect(node.x).toBe(20);
  animator.tick(20);
  expect(node.x).toBe(0);
  expect(animator.running).toBe(false);
  const wait = animator.create(node, { shaderProps: {} }, { duration: 80 }, () => {}).start();
  animator.create(node, { alpha: 0 }, { duration: 40, remove: true }, () => {}).start();
  animator.tick(40);
  expect(node.destroy).toHaveBeenCalledOnce();
  expect(wait.state).toBe('running');
  animator.tick(40);
  expect(wait.state).toBe('stopped');
  expect(animator.running).toBe(false);
});

it('keeps the next transition when a retiring animation is replaced in its completion callback', () => {
  const animator = new Animator();
  const node = { x: 0, requestRender() {} };
  const first = animator.create(node, { x: 10 }, { duration: 10, remove: true }, () => {}).start();
  first.once('stopped', () => animator.create(node, { x: 40 }, { duration: 20 }, () => {}).start());
  animator.tick(10);
  animator.tick(10);
  expect(node.x).toBe(25);
  animator.tick(10);
  expect(node.x).toBe(40);
  expect(animator.running).toBe(false);
});
