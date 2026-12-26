import type { Accessor, Setter } from "solid-js";
import type { Overlay, Screen } from "../app-types";

const NAVIGATION_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Left", "Right", "Up", "Down", "Enter", "Tab"]);
const NAVIGATION_KEY_CODES = new Set([9, 13, 37, 38, 39, 40]);

function isNavigationKey(event: Pick<KeyboardEvent, "key" | "keyCode">): boolean {
  return NAVIGATION_KEYS.has(event.key) || NAVIGATION_KEY_CODES.has(event.keyCode);
}

export function createKeyboardInput(options: {
  screen: Accessor<Screen>; overlay: Accessor<Overlay | undefined>; zone: Accessor<string>;
  cancelCountdown: () => void; hideControls: () => void; pair: () => Promise<void>; stop: () => Promise<void>;
  handleIdleInput: () => boolean;
  playerPanel?: (event: KeyboardEvent) => boolean;
  media: (event: KeyboardEvent) => boolean; text: Setter<string>; query: Accessor<string>; search: (value: string) => void;
  fail: (error: unknown) => void;
}) {
  const {screen, overlay, zone, hideControls, pair: beginPairing, stop: leavePlayer, text: setText, query: search, search: updateSearch, fail} = options;
  return (event: KeyboardEvent) => {
    if (!isNavigationKey(event)) options.cancelCountdown();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (screen() === "player" && !overlay()) hideControls();
    // Wake first: no wake press may also start pairing, resume playback or
    // reach the page underneath the saver. The capture binding in
    // window-bindings.ts runs before SolidTV's document listener.
    if (options.handleIdleInput()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (
      screen() === "welcome" &&
      (event.key === "Enter" || event.keyCode === 13)
    ) {
      event.preventDefault();
      event.stopPropagation();
      void beginPairing();
      return;
    }
    if (
      screen() === "player" &&
      (event.key === "MediaStop" || event.keyCode === 413)
    ) {
      event.preventDefault();
      if (!event.repeat) void leavePlayer().catch(fail);
      return;
    }
    if (screen() === "player" && options.playerPanel?.(event)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (screen() === "player" && !overlay() && options.media(event)) return;
    if (
      (overlay()?.kind === "text" ||
        (screen() === "search" && zone() === "keyboard")) &&
      event.key.length === 1
    ) {
      event.preventDefault();
      if (overlay()?.kind === "text")
        setText((value) => (value + event.key).slice(0, 2048));
      else updateSearch(search() + event.key);
    }
  };
}
