import { batch, createSignal } from "solid-js";
import { createTextKeyboard } from "../text-keyboard";
import { verifyServerHealth } from "../../platform/packaged-host";

export type ServerConnectZone = "keyboard" | "actions";

export interface ServerConnectOptions {
  initialOrigin?: string;
  verify?: (input: string, signal?: AbortSignal) => Promise<string>;
  onConnected: (origin: string) => void | Promise<void>;
  onExit?: () => void;
}

export function createServerConnectScene(options: ServerConnectOptions) {
  const keyboard = createTextKeyboard();
  if (options.initialOrigin) keyboard.setText(options.initialOrigin);
  const [zone, setZone] = createSignal<ServerConnectZone>("keyboard");
  const [action, setAction] = createSignal(0);
  const [checking, setChecking] = createSignal(false);
  const [error, setError] = createSignal("");
  let flight: AbortController | undefined;

  const verify = options.verify ?? ((input, signal) => verifyServerHealth(input, undefined, signal));

  function updateText(next: string) {
    batch(() => {
      keyboard.setText(next.slice(0, 2048));
      if (error()) setError("");
    });
  }

  function appendText(chunk: string) {
    const clean = chunk.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
    if (!clean) return;
    updateText(keyboard.text() + clean);
  }

  function backspace() {
    const current = keyboard.text();
    if (!current) return;
    updateText(Array.from(current).slice(0, -1).join(""));
  }

  function clear() {
    if (checking()) return;
    batch(() => {
      keyboard.setText("");
      setError("");
      setZone("keyboard");
    });
  }

  function cancelCheck() {
    flight?.abort();
    flight = undefined;
    setChecking(false);
  }

  async function submit(): Promise<boolean> {
    if (checking()) return false;
    flight?.abort();
    const controller = new AbortController();
    flight = controller;
    batch(() => {
      setChecking(true);
      setError("");
    });
    try {
      const origin = await verify(keyboard.text(), controller.signal);
      if (controller.signal.aborted) return false;
      flight = undefined;
      setChecking(false);
      await options.onConnected(origin);
      return true;
    } catch (cause) {
      if (controller.signal.aborted) return false;
      flight = undefined;
      batch(() => {
        setChecking(false);
        setError(cause instanceof Error && cause.message ? cause.message : "Could not connect to this server.");
      });
      return false;
    }
  }

  function move(dx: number, dy: number) {
    if (checking()) return;
    if (zone() === "actions") {
      if (dx < 0) {
        setZone("keyboard");
        return;
      }
      if (dy) setAction((index) => Math.max(0, Math.min(1, index + dy)));
      return;
    }
    const index = keyboard.key();
    const col = index % 6;
    const row = Math.floor(index / 6);
    if (dx > 0 && col === 5) {
      batch(() => {
        setZone("actions");
        setAction(0);
      });
      return;
    }
    if (dx < 0 && col === 0) return;
    const nextRow = Math.max(0, Math.min(7, row + dy));
    const nextCol = Math.max(0, Math.min(5, col + dx));
    keyboard.setKey(nextRow * 6 + nextCol);
  }

  async function activate(): Promise<void> {
    if (checking()) return;
    if (zone() === "actions") {
      if (action() === 0) await submit();
      else clear();
      return;
    }
    const index = keyboard.key();
    if (index === 42) {
      keyboard.setUpper((value) => !value);
      return;
    }
    if (index === 43) {
      appendText(" ");
      return;
    }
    if (index === 44) {
      backspace();
      return;
    }
    if (index === 45) {
      keyboard.setSymbols((value) => !value);
      return;
    }
    if (index === 46) {
      await submit();
      return;
    }
    if (index === 47) {
      clear();
      return;
    }
    const char = keyboard.characters()[index];
    if (char) appendText(char);
  }

  function back() {
    if (checking()) {
      cancelCheck();
      return;
    }
    if (zone() === "actions") {
      setZone("keyboard");
      return;
    }
    options.onExit?.();
  }

  function dispose() {
    flight?.abort();
    flight = undefined;
  }

  return {
    text: keyboard.text,
    key: keyboard.key,
    upper: keyboard.upper,
    symbols: keyboard.symbols,
    characters: keyboard.characters,
    zone,
    action,
    checking,
    error,
    setText: updateText,
    appendText,
    backspace,
    clear,
    move,
    activate,
    submit,
    back,
    dispose,
  };
}

export type ServerConnectScene = ReturnType<typeof createServerConnectScene>;
