/** Bounds the harm of a key-up that got lost; no TV waits this long between two key-downs of a held key. */
const LOST_RELEASE_MS = 1000;

type KeyId = string | number;
interface KeyHistory { lastDown?: number; releases: boolean; repeats: boolean }

const identities = ({ key, keyCode }: KeyboardEvent): KeyId[] =>
  [key, keyCode].filter(id => id && id !== "Unidentified");

/**
 * Marks the key-downs of a held key as repeats on a TV that doesn't do so itself.
 * Only a key that is known to send a key-up can be told apart from quick taps:
 * webOS, for one, never sends the key-up of OK.
 */
export function installHeldKeys(): () => void {
  const keys = new Map<KeyId, KeyHistory>();
  const history = (event: KeyboardEvent): KeyHistory => {
    const ids = identities(event);
    const known = ids.map(id => keys.get(id)).find(Boolean) ?? { releases: false, repeats: false };
    for (const id of ids) keys.set(id, known);
    return known;
  };
  const down = (event: KeyboardEvent) => {
    const key = history(event), now = performance.now();
    if (event.repeat) key.repeats = true;
    else if (key.releases && !key.repeats && key.lastDown !== undefined && now - key.lastDown < LOST_RELEASE_MS)
      Object.defineProperty(event, "repeat", { value: true });
    key.lastDown = now;
  };
  const up = (event: KeyboardEvent) => {
    const key = history(event);
    key.releases = true;
    key.lastDown = undefined;
  };
  const leave = () => { for (const key of keys.values()) key.lastDown = undefined; };
  window.addEventListener("keydown", down, true);
  window.addEventListener("keyup", up, true);
  window.addEventListener("blur", leave);
  document.addEventListener("visibilitychange", leave);
  return () => {
    window.removeEventListener("keydown", down, true);
    window.removeEventListener("keyup", up, true);
    window.removeEventListener("blur", leave);
    document.removeEventListener("visibilitychange", leave);
  };
}
