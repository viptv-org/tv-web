import { expect, it, vi } from 'vitest';
import { createRoot, createSignal } from 'solid-js';
import { createKeyboardInput } from '../../src/tv-solid/remote/input/keyboard';

function keyboard() {
  const cancelCountdown = vi.fn();
  const handler = createRoot(() => {
    const [screen] = createSignal<any>('player'), [overlay] = createSignal<any>({ kind: 'next' }), [zone] = createSignal('content');
    return createKeyboardInput({ screen, overlay, zone, cancelCountdown, hideControls: vi.fn(), pair: async () => {}, stop: async () => {},
      handleIdleInput: () => false, media: () => false, text: vi.fn() as any, query: () => '', search: vi.fn(), fail: vi.fn() });
  });
  return { cancelCountdown, press: (key: string, keyCode: number) => handler(new KeyboardEvent('keydown', { key, keyCode })) };
}

it('keeps the countdown running while focus moves or the focused action is selected', () => {
  const { cancelCountdown, press } = keyboard();
  for (const [key, code] of [['ArrowLeft', 37], ['ArrowRight', 39], ['ArrowUp', 38], ['ArrowDown', 40], ['Enter', 13], ['Tab', 9], ['Unidentified', 37]] as const) press(key, code);
  expect(cancelCountdown).not.toHaveBeenCalled();
});

it('cancels the countdown for Back, play/pause, media keys and any other key', () => {
  for (const [key, code] of [['Escape', 27], ['Backspace', 8], ['GoBack', 461], ['XF86Back', 10009], ['MediaPlayPause', 179], ['MediaPause', 19], ['MediaFastForward', 417], ['ColorF0Red', 403], ['a', 65]] as const) {
    const { cancelCountdown, press } = keyboard();
    press(key, code);
    expect(cancelCountdown, key).toHaveBeenCalledOnce();
  }
});
