import { afterEach, expect, it, vi } from "vitest";
import { createKeyboardInput } from "../../src/tv-solid/remote/input/keyboard";
import { createPlayerMediaKeys } from "../../src/tv-solid/remote/input/player-media";
import { installWebosLifecycle, exitWebos } from "../../src/tv-solid/webos";
import { installTizenLifecycle, exitTizen } from "../../src/tv-solid/platform/tizen-host";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function playerMediaHarness() {
  const setPlaying = vi.fn(async () => {});
  const stop = vi.fn(async () => {});
  const preview = { current: () => undefined as number | undefined, set: vi.fn() };
  const show = vi.fn();
  const keyboard = createKeyboardInput({
    screen: () => "player", overlay: () => undefined, zone: () => "player",
    cancelCountdown: vi.fn(), hideControls: vi.fn(), pair: async () => {}, stop,
    handleIdleInput: () => false,
    media: createPlayerMediaKeys({
      player: { player: { pause: vi.fn(async () => {}), play: vi.fn(async () => {}) }, seek: vi.fn(async () => {}) } as never,
      snapshot: () => ({ state: "paused", time: { positionSeconds: 100, durationSeconds: 600 } }) as never,
      actions: () => ({ pause: true, seek: true }) as never,
      active: () => undefined, seeking: { current: () => false, set: vi.fn() }, preview,
      revealEnded: () => false, play: vi.fn() as never,
      setPlaying, chrome: { show, hide: vi.fn() },
      segments: { clear: vi.fn(), refresh: async () => {}, active: () => undefined, skipEnabled: () => true },
      fail: vi.fn(),
    }),
    text: vi.fn() as never, query: () => "", search: vi.fn(), fail: vi.fn(),
  });
  window.addEventListener("keydown", keyboard, true);
  return { setPlaying, stop, preview, show, dispose: () => window.removeEventListener("keydown", keyboard, true) };
}

it("routes webOS media key codes through the shared player key handling", () => {
  const harness = playerMediaHarness();
  const lifecycle = installWebosLifecycle({ suspend: vi.fn(), resume: vi.fn() });
  try {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", keyCode: 415 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", keyCode: 19 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", keyCode: 413 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", keyCode: 417 }));
    expect(harness.setPlaying.mock.calls).toEqual([[true], [false]]);
    expect(harness.stop).toHaveBeenCalledOnce();
    expect(harness.preview.set).toHaveBeenCalledWith(110);
  } finally {
    harness.dispose();
    lifecycle();
  }
});

it("routes Tizen registered media key names through the shared player key handling", () => {
  const harness = playerMediaHarness();
  const lifecycle = installTizenLifecycle({ suspend: vi.fn(), resume: vi.fn() });
  try {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaPlay", keyCode: 415 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaPause", keyCode: 19 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaStop", keyCode: 413 }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaRewind", keyCode: 412 }));
    expect(harness.setPlaying.mock.calls).toEqual([[true], [false]]);
    expect(harness.stop).toHaveBeenCalledOnce();
    expect(harness.preview.set).toHaveBeenCalledWith(90);
  } finally {
    harness.dispose();
    lifecycle();
  }
});

it("keeps the packaged host exit paths", () => {
  const close = vi.spyOn(window, "close").mockImplementation(() => {});
  const exit = vi.fn();
  const platformBack = vi.fn();
  vi.stubGlobal("tizen", { application: { getCurrentApplication: () => ({ exit }) } });
  vi.stubGlobal("webOS", { platformBack });
  exitTizen();
  exitWebos();
  expect(exit).toHaveBeenCalledOnce();
  expect(platformBack).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
});
