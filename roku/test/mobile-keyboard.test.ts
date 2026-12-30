import { afterAll, afterEach, expect, it, vi } from "vitest";
vi.mock("../src/roku/worker-task", () => ({ postRokuTask: vi.fn() }));
import { dispatchNativeKey, installBrowserServices } from "../src/roku/browser-services";
import { createTextInput } from "../../src/tv-solid/remote/input/text";
import type { Overlay, Screen } from "../../src/tv-solid/remote/app-types";

vi.stubGlobal("navigator", undefined);
installBrowserServices();
afterAll(() => vi.unstubAllGlobals());
const disposers: (() => void)[] = [];
afterEach(() => disposers.splice(0).forEach(dispose => dispose()));

function fixture() {
  let query = "", text = "", screen: Screen = "search", zone = "keyboard", overlay: Overlay | undefined;
  const done = vi.fn();
  const input = createTextInput({screen: () => screen, overlay: () => overlay, zone: () => zone,
    text: value => text = typeof value === "function" ? value(text) : value,
    query: () => query, search: value => { query = value; }, done});
  const target = globalThis as any;
  target.addEventListener("viptvtextinput", input);
  disposers.push(() => target.removeEventListener("viptvtextinput", input));
  const key = (value: string) => { dispatchNativeKey(value, true); dispatchNativeKey(value, false); };
  return {key, done, query: () => query, text: () => text,
    screen: (value: Screen) => {screen = value;}, zone: (value: string) => {zone = value;},
    overlay: (value: Overlay | undefined) => {overlay = value;}};
}

it("preserves capture snapshots, aliases and release state across repeated direction keys", () => {
  const events: string[] = [];
  const previous = () => events.push("previous");
  const next = () => events.push("next");
  const capture = () => {
    document.removeEventListener("keydown", previous, true);
    document.addEventListener("keydown", next, true);
  };
  const take = (event: KeyboardEvent) => {
    events.push([event.type, event.key, event.code, event.keyCode, event.which, event.repeat].join("/"));
    Object.defineProperty(event, "repeat", { value: true });
    event.preventDefault();
  };
  document.addEventListener("keydown", capture, true);
  document.addEventListener("keydown", previous, true);
  document.addEventListener("keydown", take);
  document.addEventListener("keyup", take);
  try {
    expect(dispatchNativeKey("Right", true)).toBe(true);
    expect(dispatchNativeKey("right", true)).toBe(true);
    expect(dispatchNativeKey("ArrowRight", false)).toBe(true);
    expect(dispatchNativeKey("right", true)).toBe(true);
    dispatchNativeKey("right", false);
    expect(events).toEqual([
      "previous", "keydown/ArrowRight/ArrowRight/39/39/false",
      "next", "keydown/ArrowRight/ArrowRight/39/39/true",
      "keyup/ArrowRight/ArrowRight/39/39/false",
      "next", "keydown/ArrowRight/ArrowRight/39/39/false",
      "keyup/ArrowRight/ArrowRight/39/39/false",
    ]);
  } finally {
    document.removeEventListener("keydown", capture, true);
    document.removeEventListener("keydown", previous, true);
    document.removeEventListener("keydown", next, true);
    document.removeEventListener("keydown", take);
    document.removeEventListener("keyup", take);
  }
});

it("inserts native phone literal keys once, preserving case, spaces, percent and Unicode", () => {
  const f = fixture();
  for (const key of ["Lit_A", "Lit_ ", "Lit_%", "Lit_é", "Lit_🦊"]) f.key(key);
  expect(f.query()).toBe("A %é🦊");
  f.key("backspace"); expect(f.query()).toBe("A %é");
  dispatchNativeKey("enter", true); dispatchNativeKey("enter", true); dispatchNativeKey("enter", false);
  expect(f.done).toHaveBeenCalledOnce();
  f.key("Lit_\n"); expect(f.query()).toBe("A %é");
  f.key("OK"); expect(f.done).toHaveBeenCalledOnce();
});

it("scopes native text and deletion to the active text target without swallowing app Back", () => {
  const f = fixture();
  f.screen("home"); expect(dispatchNativeKey("Lit_a", true)).toBe(false); dispatchNativeKey("Lit_a", false);
  f.screen("search"); f.zone("content"); f.key("Lit_b"); expect(f.query()).toBe("");
  f.zone("keyboard"); f.key("Lit_c"); expect(f.query()).toBe("c");
  expect(dispatchNativeKey("back", true)).toBe(false); dispatchNativeKey("back", false);
  expect(f.query()).toBe("c");
  f.overlay({kind: "text", numeric: true} as Overlay);
  f.key("Lit_x"); f.key("Lit_123456789"); expect(f.text()).toBe("12345678");
  f.key("backspace"); expect(f.text()).toBe("1234567"); expect(f.query()).toBe("c");
  f.overlay({kind: "choices"} as Overlay); f.key("Lit_d"); expect(f.query()).toBe("c");
});

it("does not duplicate native snapshots with bubbled or reordered literal/deletion/Enter keys", () => {
  const f = fixture();
  vi.stubGlobal("__viptvNativeTextEntry", {ownsInput: () => true});
  try {
    f.key("Lit_queued"); expect(f.query()).toBe("");
    (globalThis as any).dispatchEvent(new Event("viptvtextinput", {inputType: "insertReplacementText", data: "Native pasted value"} as any));
    f.key("Lit_value"); f.key("backspace"); f.key("enter");
    expect(f.query()).toBe("Native pasted value"); expect(f.done).not.toHaveBeenCalled();
    vi.stubGlobal("__viptvNativeTextEntry", {ownsInput: () => false});
    f.key("Lit_!"); expect(f.query()).toBe("Native pasted value!");
  } finally { vi.stubGlobal("__viptvNativeTextEntry", undefined); }
});
