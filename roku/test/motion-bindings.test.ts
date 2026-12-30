import { expect, it, vi } from 'vitest';
import { MotionBindings } from '../src/roku/motion-bindings';
import type { MotionFeedback } from '../src/roku/compositor-animation';

const write = vi.hoisted(() => vi.fn((dom: Record<string, unknown>, key: string, value: unknown) => {
  dom[key] = value;
}));
vi.mock('@roku-sdk/solid', () => ({ setProp: write }));

function mount() {
  const holder = { dom: {} as Record<string, (state: MotionFeedback) => void>, destroyed: false };
  return { holder, bindings: new MotionBindings(holder) };
}

it('keeps one SDK observer per moving axis across repeated remote retargets', () => {
  const { holder, bindings } = mount();
  write.mockClear();
  const reply = vi.fn();
  for (let serial = 1; serial <= 120; serial++) {
    bindings.send('x', { serial, action: 'start', to: -serial * 240, duration: 0.15, easing: 'outQuad' }, reply);
  }
  expect(write.mock.calls.filter(([, key]) => key === 'onXState')).toHaveLength(1);
  expect(write.mock.calls.filter(([, key]) => key === 'xRequest')).toHaveLength(120);
  expect(holder.dom.xRequest).toEqual({ serial: 120, action: 'start', to: -28800, duration: 0.15, easing: 'outQuad' });
  for (let serial = 1; serial < 120; serial++) holder.dom.onXState({ serial, state: 'stopped', value: -serial * 240 });
  holder.dom.onXState({ serial: 120, state: 'paused', value: -28000 });
  expect(reply).not.toHaveBeenCalled();
  holder.dom.onXState({ serial: 120, state: 'stopped', value: -28800 });
  holder.dom.onXState({ serial: 120, state: 'stopped', value: -28800 });
  expect(reply).toHaveBeenCalledExactlyOnceWith({ serial: 120, state: 'stopped', value: -28800 });
});

it('separates pause, cancellation and layer retirement across axes', () => {
  const { holder, bindings } = mount();
  const states: MotionFeedback[] = [];
  const reply = (state: MotionFeedback) => states.push(state);
  const command = { serial: 1, action: 'start' as const, to: 315, duration: 0.2, easing: 'linear' };
  bindings.send('alpha', { ...command, to: 0 }, reply);
  bindings.send('x', { ...command, serial: 2 }, reply);
  bindings.send('y', { ...command, serial: 3 }, reply);
  bindings.send('x', { ...command, serial: 4, action: 'pause' }, reply);
  holder.dom.onXState({ serial: 4, state: 'paused', value: 45 });
  bindings.stop('alpha');
  holder.dom.onAlphaState({ serial: 1, state: 'stopped', value: 0 });
  expect(holder.dom.alphaRequest).toEqual({ serial: -1, action: 'stop' });
  bindings.send('x', { ...command, serial: 5, action: 'resume', to: 90 }, reply);
  holder.destroyed = true;
  bindings.destroy();
  holder.dom.onYState({ serial: 3, state: 'stopped', value: 0 });
  bindings.destroy();
  expect(states).toEqual([
    { serial: 4, state: 'paused', value: 45 },
    { serial: 3, state: 'stopped', value: 315 },
    { serial: 5, state: 'stopped', value: 90 },
  ]);
});
