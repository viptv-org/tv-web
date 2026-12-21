import { expect, it, vi } from "vitest";
import { installWindowInputs } from "../../src/tv-solid/remote/input/window-bindings";

it("disposing host input bindings removes event ownership and cancels a held selection", () => {
  const keyboard = vi.fn(), cancelHold = vi.fn();
  const dispose = installWindowInputs({keyboard, screen: () => "player", overlay: () => undefined,
    loading: () => false, error: () => "", pair: async () => {}, create: () => {},
    next: {advance: async () => {}, dismiss: vi.fn()}, cancelHold, cancelCountdown: vi.fn(), visible: vi.fn(), wake: vi.fn(), fail: vi.fn()});
  window.dispatchEvent(new KeyboardEvent("keydown", {key: "x"}));
  expect(keyboard).toHaveBeenCalledOnce();
  dispose();
  expect(cancelHold).toHaveBeenCalledOnce();
  window.dispatchEvent(new KeyboardEvent("keydown", {key: "x"}));
  expect(keyboard).toHaveBeenCalledOnce();
  expect(cancelHold).toHaveBeenCalledOnce();
});

it("releases native text input ownership when host input bindings are disposed", () => {
  const textInput = vi.fn();
  const dispose = installWindowInputs({keyboard: vi.fn(), textInput, screen: () => "search", overlay: () => undefined,
    loading: () => false, error: () => "", pair: async () => {}, create: () => {},
    next: {advance: async () => {}, dismiss: vi.fn()}, cancelHold: vi.fn(), cancelCountdown: vi.fn(), visible: vi.fn(), wake: vi.fn(), fail: vi.fn()});
  window.dispatchEvent(new Event("viptvtextinput")); expect(textInput).toHaveBeenCalledOnce();
  dispose(); window.dispatchEvent(new Event("viptvtextinput")); expect(textInput).toHaveBeenCalledOnce();
});

it("keeps visibility handling to hero visibility and idle artwork reload", () => {
  const visible = vi.fn(), wake = vi.fn();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  try {
    const dispose = installWindowInputs({keyboard: vi.fn(), screen: () => "player", overlay: () => undefined,
      loading: () => false, error: () => "", pair: async () => {}, create: () => {},
      next: {advance: async () => {}, dismiss: vi.fn()}, cancelHold: vi.fn(), cancelCountdown: vi.fn(), visible, wake, fail: vi.fn()});
    document.dispatchEvent(new Event("visibilitychange"));
    expect(visible).toHaveBeenLastCalledWith(false);
    expect(wake).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(visible).toHaveBeenLastCalledWith(true);
    dispose();
  } finally {
    visibility.mockRestore();
  }
});
