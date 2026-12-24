import { RemoteError } from "../api";
import { withLowerRows, type LowerRows } from "../card-collection";
import type { Bootstrap } from "../types";

type Revision = Record<string, number | string>;
export function createRevisionPoller(options: {
  ready: () => boolean; playing: () => boolean; blocked: () => boolean; alive: () => boolean;
  profile: () => string | undefined; signal: () => AbortSignal;
  read: (signal: AbortSignal) => Promise<Revision>; bootstrap: (signal: AbortSignal) => Promise<Bootstrap>;
  lowerRows?: (signal: AbortSignal) => Promise<LowerRows> | undefined;
  playback: () => Promise<void>; reset: () => void; adoptBootstrap: (value: Bootstrap) => void;
  apply: (value: Bootstrap, signal: AbortSignal, profile: string, commit: () => void) => Promise<void>;
  fail: (error: unknown) => void;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined, observed = "";
  const stop = () => clearTimeout(timer);
  const adopt = (value: Revision) => {observed = JSON.stringify(value);};
  const onlyMoved = (key: string, next: Revision = {}) => {
    if (!observed) return false;
    const before = JSON.parse(observed) as Revision;
    return Object.keys({...before, ...next}).every(id => id === key || String(before[id]) === String(next[id]));
  };
  async function wholeHome(fresh: Bootstrap, signal: AbortSignal): Promise<{ value: Bootstrap; whole: boolean }> {
    if (!fresh.home || onlyMoved("library", fresh.revisions)) return {value: fresh, whole: true};
    try {
      const lower = await options.lowerRows?.(signal);
      return {value: lower ? {...fresh, home: withLowerRows(fresh.home, lower)} : fresh, whole: true};
    } catch (error) {
      if (signal.aborted || (error instanceof RemoteError && [401, 403].includes(error.status))) throw error;
      return {value: fresh, whole: false};
    }
  }
  function schedule() {
    stop();
    timer = setTimeout(async () => {
      try {
        if (!options.ready()) return;
        if (options.playing()) {await options.playback();return;}
        const signal = options.signal(), profile = options.profile()!;
        const revision = await options.read(signal);
        if (JSON.stringify(revision) === observed) return;
        const fresh = await options.bootstrap(signal);
        if (options.profile() !== profile) {options.reset();options.adoptBootstrap(fresh);return;}
        if (options.blocked()) return;
        const {value, whole} = await wholeHome(fresh, signal);
        if (options.blocked()) return;
        await options.apply(value, signal, profile, () => {if (whole) adopt(fresh.revisions ?? revision);});
      } catch (error) {
        if (error instanceof RemoteError && error.status === 401) options.fail(error);
        else if (error instanceof RemoteError && error.status === 403) {
          try {const fresh = await options.bootstrap(options.signal());options.reset();options.adoptBootstrap(fresh);}
          catch (next) {options.fail(next);}
        }
      } finally {if (options.alive()) schedule();}
    }, 15000);
  }
  return {schedule, stop, adopt, onlyMoved};
}
