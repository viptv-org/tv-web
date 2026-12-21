import { afterEach, expect, it, vi } from 'vitest';
import { exitWebos, installWebosLifecycle } from '../../src/tv-solid/webos';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setHidden(hidden: boolean) {
  return vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(hidden ? 'hidden' : 'visible');
}

it('suspends on hidden and pagehide, resumes once on visible, relaunch and pageshow, and disposes', () => {
  const suspend = vi.fn(), resume = vi.fn();
  const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
  const visibility = setHidden(true);
  try {
    const dispose = installWebosLifecycle({ suspend, resume });
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(suspend).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('pagehide'));
    expect(suspend).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(resume).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('webOSRelaunch'));
    expect(focus).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pageshow'));
    expect(suspend).toHaveBeenCalledTimes(2);
    expect(resume).toHaveBeenCalledTimes(3);
    dispose();
    window.dispatchEvent(new Event('pagehide'));
    document.dispatchEvent(new Event('webOSRelaunch'));
    window.dispatchEvent(new Event('pageshow'));
    expect(suspend).toHaveBeenCalledTimes(2);
    expect(resume).toHaveBeenCalledTimes(3);
  } finally {
    visibility.mockRestore();
  }
});

it('uses the host exit behavior at the root', () => {
  const close = vi.spyOn(window, 'close').mockImplementation(() => {});
  exitWebos();
  expect(close).toHaveBeenCalledTimes(1);
  const platformBack = vi.fn();
  vi.stubGlobal('webOS', { platformBack });
  exitWebos();
  expect(platformBack).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
});
