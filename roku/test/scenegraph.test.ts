import { afterAll, expect, it, vi } from 'vitest';
import { createElement } from '@roku-sdk/solid';
import { render } from '@roku-sdk/testing-library';
import { SceneGraphRenderer, type RokuNode } from '../src/roku/renderer';
import { MotionBindings } from '../src/roku/motion-bindings';

vi.hoisted(() => {
  vi.stubGlobal('__BASE_LOG_LEVEL__', 'INFO');
  vi.stubGlobal('__CURRENT_LOG_LEVEL__', 'ERROR');
  vi.stubGlobal('__DEV__', false);
  vi.stubGlobal('roku', {
    getRuntimeSingletonSync: () => ({ getLoggerRef: () => ({}), logDevConsole: console.error }),
    LogLevel: { TRACE: 0, DEBUG: 1, INFO: 2, WARN: 3, ERROR: 4, FATAL: 5 },
  });
});
vi.mock('@roku-sdk/rsg-ts/runtime', () => ({ getAppMemoryMonitor: async () => null }));
afterAll(() => vi.unstubAllGlobals());

it('delivers successive native completions through the same SDK motion observer', async () => {
  let bindings!: MotionBindings;
  const reply = vi.fn();
  const command = { serial: 1, action: 'start' as const, to: 120, duration: 0.15, easing: 'outQuad' };
  const scene = await render(() => {
    const dom = createElement('SolidMotionGroup');
    bindings = new MotionBindings({ dom, destroyed: false });
    bindings.send('x', command, reply);
    return dom;
  });
  try {
    const group = scene.getByTag('SolidMotionGroup');
    await scene.fireEvent(group, 'onXState', { serial: 1, state: 'stopped', value: 120 });
    bindings.send('x', { ...command, serial: 2, to: 320 }, reply);
    await scene.transaction();
    await scene.fireEvent(group, 'onXState', { serial: 1, state: 'stopped', value: 120 });
    await scene.fireEvent(group, 'onXState', { serial: 2, state: 'stopped', value: 320 });
    expect(reply.mock.calls).toEqual([
      [{ serial: 1, state: 'stopped', value: 120 }],
      [{ serial: 2, state: 'stopped', value: 320 }],
    ]);
  } finally {
    bindings.destroy();
    await scene.dispose();
  }
});

it('commits mounted motion, clipping and opacity through the Roku SDK scene tree', async () => {
  let renderer!: SceneGraphRenderer, card!: RokuNode;
  const scene = await render(() => {
    const root = createElement('group');
    vi.stubGlobal('__solidtvNativeRoot', root);
    renderer = new SceneGraphRenderer({ flushBudgetMs: 1000 });
    const shelf = renderer.createNode({ parent: renderer.root, w: 800, h: 300, rtl: true });
    card = renderer.createNode({
      parent: shelf, x: 20, y: 80, w: 200, h: 120, mountX: 0.5, mountY: 0.5,
      color: 0x7488aaff, clipping: true, alpha: 0.8,
    });
    renderer.flush();
    return root;
  });
  try {
    const group = scene.getByProp('opacity', 0.8);
    expect(group.props).toMatchObject({
      translation: [480, 20], scale: [1, 1], scaleRotateCenter: [100, 60],
      clippingRect: [0, 0, 200, 120],
    });
    expect(group.children[0].props).toMatchObject({ width: 200, height: 120, color: '0x7488AAFF' });
    card.x = 220;
    card.y = 110;
    card.scale = 1.25;
    card.pivotX = 0.25;
    card.alpha = 0.5;
    renderer.flush();
    await scene.transaction();
    expect(group.props).toMatchObject({
      translation: [280, 50], scale: [1.25, 1.25], scaleRotateCenter: [50, 60],
      clippingRect: [0, 0, 200, 120], opacity: 0.5,
    });
  } finally {
    renderer.destroy();
    await scene.dispose();
  }
});
