import { createSignal, onCleanup, type Accessor } from "solid-js";

export function createIdleScreenSaver(options: {
  minutes: Accessor<number>;
  playing: Accessor<boolean>;
  onWake: () => void;
}) {
  const [active, setActive] = createSignal(false);
  let lastActivity = Date.now();
  const timer = setInterval(() => {
    const minutes = options.minutes();
    if (!minutes || active() || options.playing()) return;
    if (Date.now() - lastActivity >= minutes * 60_000) setActive(true);
  }, 15_000);
  onCleanup(() => clearInterval(timer));
  /** Any deliberate input restarts the idle window. Pausing or leaving the
   * player calls this too, so the saver counts from the pause rather than
   * firing immediately on the next timer tick. */
  function touch(): void {
    lastActivity = Date.now();
  }
  function dismiss(): boolean {
    if (active()) {
      setActive(false);
      lastActivity = Date.now();
      options.onWake();
      return true;
    }
    lastActivity = Date.now();
    return false;
  }
  return { active, dismiss, touch, lastActivity: () => lastActivity };
}
