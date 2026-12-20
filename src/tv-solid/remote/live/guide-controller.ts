import { batch, type Accessor, type Setter } from "solid-js";
import type { Channel, Guide, Program } from "../types";
import { LIVE_GUIDE_KEEP_AHEAD, LIVE_GUIDE_KEEP_BEHIND, LIVE_GUIDE_ROWS } from "./guide-geometry";

/** Bounded Live guide requests and cache retention, independent of page routing. */
export function createLiveGuideController(options: {
  scope: Accessor<AbortController>;
  channels: Accessor<Channel[]>;
  channelIndex: Accessor<number>;
  rowStart: Accessor<number>;
  programs: {current: Accessor<Record<string, Program[]>>; set: Setter<Record<string, Program[]>>};
  info: {set: Setter<Record<string, Guide["view"]>>};
  selection: {current: Accessor<Program | undefined>; set: Setter<number>};
  request: (channel: string, signal: AbortSignal) => Promise<Guide>;
  requestBatch?: (channels: string[], signal: AbortSignal) => Promise<Record<string, Guide>>;
  notify: (message: string) => void;
}) {
  const {channels, channelIndex: liveChannelIndex, rowStart: guideRowStart, notify} = options;
  const {current: programs, set: setPrograms} = options.programs;
  const setGuideInfo = options.info.set;
  const {current: currentProgram, set: setProgramIndex} = options.selection;
  const guideFlights = new Map<string, AbortController>();
  const guideTimes = new Map<string, number>();
  let guideGeneration = 0;
  let batchFlight: AbortController | undefined;
  let visibleTimer: ReturnType<typeof setTimeout> | undefined;
  function clearVisibleTimer() {
    if (visibleTimer !== undefined) {
      clearTimeout(visibleTimer);
      visibleTimer = undefined;
    }
  }
  function retireLiveGuides() {
    clearVisibleTimer();
    guideGeneration++;
    batchFlight?.abort();
    batchFlight = undefined;
    for (const flight of guideFlights.values()) flight.abort();
    guideFlights.clear();
    guideTimes.clear();
    setPrograms({});
    setGuideInfo({});
    setProgramIndex(0);
  }
  const guideKeep = () =>
    new Set(
      channels()
        .slice(Math.max(0, liveChannelIndex() - LIVE_GUIDE_KEEP_BEHIND), liveChannelIndex() + LIVE_GUIDE_KEEP_AHEAD)
        .map((channel) => channel.id),
    );
  function trimGuides() {
    const keep = guideKeep();
    const prune = <T>(old: Record<string, T>) => {
      const entries = Object.entries(old);
      return entries.every(([id]) => keep.has(id))
        ? old
        : Object.fromEntries(entries.filter(([id]) => keep.has(id)));
    };
    batch(() => {
      setPrograms(prune);
      setGuideInfo(prune);
    });
    for (const id of guideTimes.keys())
      if (!keep.has(id)) guideTimes.delete(id);
  }
  async function loadGuide(index: number, force = false) {
    const channel = channels()[index];
    if (
      !channel ||
      (!force &&
        programs()[channel.id] &&
        Date.now() - (guideTimes.get(channel.id) ?? 0) < 30_000) ||
      (guideFlights.has(channel.id) &&
        !guideFlights.get(channel.id)!.signal.aborted)
    )
      return;
    const owner = options.scope();
    const request = new AbortController();
    const cancel = () => request.abort();
    if (owner.signal.aborted) return;
    owner.signal.addEventListener("abort", cancel, { once: true });
    guideFlights.set(channel.id, request);
    const focusedProgram =
      channels()[liveChannelIndex()]?.id === channel.id
        ? currentProgram()?.id
        : undefined;
    try {
      const result = await options.request(channel.id, request.signal);
      if (
        options.scope() !== owner ||
        request.signal.aborted ||
        !guideKeep().has(channel.id)
      )
        return;
      guideTimes.set(channel.id, Date.now());
      batch(() => {
        setPrograms((old) => ({ ...old, [channel.id]: result.programs }));
        setGuideInfo((old) => ({ ...old, [channel.id]: result.view }));
        if (channels()[liveChannelIndex()]?.id === channel.id) {
          const retained = result.programs.findIndex(
            (program) => program.id === focusedProgram,
          );
          setProgramIndex(
            retained >= 0
              ? retained
              : Math.max(
                  0,
                  result.programs.findIndex(
                    (program) =>
                      program.id === result.view?.current_program_id,
                  ),
                ),
          );
        }
      });
      trimGuides();
    } catch (e) {
      if (
        options.scope() === owner &&
        !request.signal.aborted &&
        !(e instanceof DOMException)
      )
        notify("Programme information is unavailable.");
    } finally {
      owner.signal.removeEventListener("abort", cancel);
      if (guideFlights.get(channel.id) === request)
        guideFlights.delete(channel.id);
    }
  }
  function scheduleVisibleGuides(force = false) {
    clearVisibleTimer();
    visibleTimer = setTimeout(() => {
      visibleTimer = undefined;
      void loadVisibleGuides(force);
    }, 140);
  }
  async function loadVisibleGuides(force = false) {
    clearVisibleTimer();
    batchFlight?.abort();
    batchFlight = undefined;
    const owner = options.scope(),
      ticket = ++guideGeneration;
    const start = Math.max(0, guideRowStart()),
      end = guideRowStart() + LIVE_GUIDE_ROWS;
    const visible = new Set(
      channels()
        .slice(start, end)
        .map((channel) => channel.id),
    );
    for (const [id, flight] of guideFlights)
      if (!visible.has(id)) flight.abort();
    trimGuides();
    const pendingIndexes: number[] = [];
    const now = Date.now();
    for (let i = start; i < Math.min(channels().length, end); i++) {
      const ch = channels()[i];
      if (!ch) continue;
      if (
        !force &&
        programs()[ch.id] !== undefined &&
        now - (guideTimes.get(ch.id) ?? 0) < 300_000
      ) {
        continue;
      }
      pendingIndexes.push(i);
    }
    if (!pendingIndexes.length) return;
    if (options.requestBatch && pendingIndexes.length > 1) {
      const batchIds = pendingIndexes.map((i) => channels()[i]!.id);
      const batchControl = new AbortController();
      const cancelBatch = () => batchControl.abort();
      owner.signal.addEventListener("abort", cancelBatch, { once: true });
      batchFlight = batchControl;
      try {
        const results = await options.requestBatch(batchIds, batchControl.signal);
        if (batchControl.signal.aborted || owner !== options.scope() || owner.signal.aborted || ticket !== guideGeneration)
          return;
        const fetchedAt = Date.now();
        const focusedProgram = currentProgram()?.id;
        const missing: number[] = [];
        batch(() => {
          for (const index of pendingIndexes) {
            const id = channels()[index]!.id;
            const result = results[id];
            if (!result) {
              missing.push(index);
              continue;
            }
            guideTimes.set(id, fetchedAt);
            setPrograms((old) => ({ ...old, [id]: result.programs }));
            setGuideInfo((old) => ({ ...old, [id]: result.view }));
            if (channels()[liveChannelIndex()]?.id === id) {
              const retained = result.programs.findIndex((p) => p.id === focusedProgram);
              setProgramIndex(
                retained >= 0
                  ? retained
                  : Math.max(
                      0,
                      result.programs.findIndex(
                        (p) => p.id === result.view?.current_program_id,
                      ),
                    ),
              );
            }
          }
        });
        trimGuides();
        for (let i = 0; i < missing.length; i += 3) {
          if (owner !== options.scope() || owner.signal.aborted || ticket !== guideGeneration)
            return;
          await Promise.all(
            missing.slice(i, i + 3).map((index) => loadGuide(index, force)),
          );
        }
        return;
      } catch {
        if (batchControl.signal.aborted || owner !== options.scope() || owner.signal.aborted || ticket !== guideGeneration)
          return;
        // Fall back gracefully to per-channel guide fetches on legacy/mock servers.
      } finally {
        owner.signal.removeEventListener("abort", cancelBatch);
        if (batchFlight === batchControl) batchFlight = undefined;
      }
    }
    for (let i = start; i < Math.min(channels().length, end); i += 3) {
      if (owner !== options.scope() || owner.signal.aborted || ticket !== guideGeneration)
        return;
      await Promise.all(
        Array.from(
          { length: Math.min(3, channels().length - i, end - i) },
          (_, n) => loadGuide(i + n, force),
        ),
      );
    }
  }
  function dispose() {
    clearVisibleTimer();
    batchFlight?.abort();
    batchFlight = undefined;
    guideTimes.clear();
    for (const flight of guideFlights.values()) flight.abort();
    guideFlights.clear();
  }
  return {retire: retireLiveGuides, load: loadGuide, loadVisible: loadVisibleGuides, schedule: scheduleVisibleGuides, dispose,
    inFlight: () => [...guideFlights.values()].filter(request => !request.signal.aborted).length + (batchFlight && !batchFlight.signal.aborted ? 1 : 0)};
}
