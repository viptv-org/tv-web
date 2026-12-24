import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installHeldKeys } from '../../src/tv-solid/platform/held-keys';

const OK = { key: 'Enter', keyCode: 13 }, DOWN = { key: 'ArrowDown', keyCode: 40 };
let remove: () => void;
beforeEach(() => { vi.useFakeTimers(); remove = installHeldKeys(); });
afterEach(() => { remove(); vi.useRealTimers(); });

const send = (type: 'keydown' | 'keyup', key: KeyboardEventInit) => {
  const event = new KeyboardEvent(type, { ...key, bubbles: true });
  document.dispatchEvent(event);
  return event.repeat;
};
const down = (key: KeyboardEventInit, repeat = false) => send('keydown', { ...key, repeat });
const up = (key: KeyboardEventInit) => send('keyup', key);
const tap = (key: KeyboardEventInit) => { const repeat = down(key); up(key); return repeat; };
/** The first key-down, the wait before a key repeats, then its stream. */
const hold = (key: KeyboardEventInit, repeats: boolean) => [0, 600, 100, 100, 100].map((wait, index) => {
  vi.advanceTimersByTime(wait);
  return down(key, repeats && index > 0);
});

it.each([['reports', true], ['does not report', false]])('knows a held key on a TV that %s key repeat', (_, repeats) => {
  expect(tap(DOWN)).toBe(false);
  expect(hold(DOWN, repeats)).toEqual([false, true, true, true, true]);
  up(DOWN);
  expect(hold(DOWN, repeats)).toEqual([false, true, true, true, true]);
});

it.each([true, false])('takes quick taps as presses (reports key repeat: %s)', repeats => {
  tap(OK);
  hold(OK, repeats);
  up(OK);
  expect([tap(OK), tap(OK), tap(OK)]).toEqual([false, false, false]);
});

it('takes every key-down of a key that never sends a key-up as a press', () => {
  tap(DOWN);
  expect(hold(OK, false)).toEqual([false, false, false, false, false]);
});

it('adds nothing to a key that reports its own repeats, also when it loses its key-up', () => {
  tap(OK);
  hold(OK, true);
  vi.advanceTimersByTime(100);
  expect(down(OK)).toBe(false);
});

it('holds two keys apart', () => {
  tap(OK); tap(DOWN);
  expect([down(DOWN), down(OK), down(DOWN), down(OK)]).toEqual([false, false, true, true]);
  up(DOWN);
  expect([down(DOWN), down(OK)]).toEqual([false, true]);
});

it('ends a press by a key-up that names the key differently', () => {
  const back = { key: 'GoBack', keyCode: 461 }, unnamed = { key: 'Unidentified', keyCode: 461 };
  down(back); up(unnamed);
  expect([down(back), down(back)]).toEqual([false, true]);
  up(unnamed);
  expect(down(back)).toBe(false);
});

it('gives up on a key-up that got lost', () => {
  tap(DOWN);
  down(DOWN);
  vi.advanceTimersByTime(1000);
  expect(down(DOWN)).toBe(false);
});

it('forgets what was held when the app is left', () => {
  tap(DOWN);
  down(DOWN);
  window.dispatchEvent(new Event('blur'));
  expect(down(DOWN)).toBe(false);
});
