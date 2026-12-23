import { createComponent, createEffect, createRoot, createSignal, For } from "solid-js";
import { expect, it } from "vitest";
import { createPlayerChrome } from "../../src/tv-solid/remote/player-chrome";
import type { VideoAspectMode } from "../../src/tv-solid/remote/player/video-aspect";

function harness(live: boolean) {
  let chrome!: ReturnType<typeof createPlayerChrome>;
  let setSnapshot!: (value: { kind: string; state: string; time: { positionSeconds: number; durationSeconds: number } }) => void;
  let updateSnapshot!: (value: { kind: string; state: string; time: { positionSeconds: number; durationSeconds: number } }) => void;
  let setAspectMode!: (value: VideoAspectMode) => void;
  let setCanTracks!: (value: boolean) => void;
  let setCanAspect!: (value: boolean) => void;
  let dispose!: () => void;
  const mounted: string[] = [];
  createRoot(d => {
    dispose = d;
    const [snapshot, set] = createSignal<{ kind: string; state: string; time: { positionSeconds: number; durationSeconds: number } }>({
      kind: live ? "live" : "movie", state: "playing", time: { positionSeconds: 0, durationSeconds: 600 },
    });
    setSnapshot = value => set(() => value);
    updateSnapshot = value => set(value);
    const [aspectMode, setAspect] = createSignal<VideoAspectMode>("fit");
    const [canTracks, setTracks] = createSignal(true);
    const [canAspect, setAspectAvailable] = createSignal(true);
    const [choice, setChoice] = createSignal(0);
    const [seek, setSeek] = createSignal<number | undefined>(undefined);
    setAspectMode = setAspect;
    setCanTracks = setTracks;
    setCanAspect = setAspectAvailable;
    chrome = createPlayerChrome({
      screen: () => "player", overlay: () => undefined, choice, setChoice, seek, setSeek, setShowControls: () => {},
      live: () => snapshot().kind === "live",
      canPause: () => true, canSeek: () => true, canEpisodes: () => true, canTracks, canChangeSource: () => true,
      canAspect, aspectMode, nextAvailable: () => false, segment: () => undefined, skipEnabled: () => false,
      skipText: () => "", seekBusy: () => false, pauseRequested: () => false, loading: () => false, error: () => "",
      playing: () => snapshot().state === "playing",
    });
    const List = () => createComponent(For as any, {
      get each() { return chrome.tools(); },
      children: (tool: { id: string }) => {
        mounted.push(tool.id);
        return { id: tool.id };
      },
    }) as unknown;
    const list = createComponent(List as any, {});
    const read = (value: unknown): void => {
      if (typeof value === "function") read(value());
      else if (Array.isArray(value)) value.forEach(read);
    };
    createEffect(() => read(list));
  });
  return {
    chrome, mounted, setSnapshot, setAspectMode, setCanTracks, setCanAspect,
    updatePosition(position: number) {
      updateSnapshot({ kind: live ? "live" : "movie", state: "playing", time: { positionSeconds: position, durationSeconds: 600 } });
    },
    dispose,
  };
}

it("keeps VOD tool buttons mounted across ten timeupdate snapshots", () => {
  const h = harness(false);
  try {
    expect(h.mounted).toEqual(["episodes", "tracks", "sources", "aspect"]);
    const initial = h.mounted.length;
    for (let i = 1; i <= 10; i++) h.updatePosition(i);
    expect(h.mounted).toHaveLength(initial);
  } finally {
    h.dispose();
  }
});

it("keeps live tool buttons mounted across ten timeupdate snapshots", () => {
  const h = harness(true);
  try {
    expect(h.mounted).toEqual(["tracks", "sources"]);
    const initial = h.mounted.length;
    for (let i = 1; i <= 10; i++) h.updatePosition(i);
    expect(h.mounted).toHaveLength(initial);
  } finally {
    h.dispose();
  }
});

it("updates labels and enabled tools without remounting unchanged tools", () => {
  const h = harness(false);
  try {
    const before = h.chrome.tools();
    h.setAspectMode("fill");
    const after = h.chrome.tools();
    expect(after.find(tool => tool.id === "aspect")).toMatchObject({ label: "Fill", icon: "fill" });
    for (const id of ["episodes", "tracks", "sources"])
      expect(after.find(tool => tool.id === id)).toBe(before.find(tool => tool.id === id));
    expect(h.mounted).toHaveLength(5);

    h.setCanAspect(false);
    expect(h.chrome.tools().map(tool => tool.id)).not.toContain("aspect");
    expect(h.mounted).toHaveLength(5);
    const withoutAspect = h.chrome.tools();

    h.setCanTracks(false);
    const withoutTracks = h.chrome.tools();
    expect(withoutTracks.map(tool => tool.id)).not.toContain("tracks");
    expect(withoutTracks.find(tool => tool.id === "episodes")).toBe(withoutAspect.find(tool => tool.id === "episodes"));
    expect(withoutTracks.find(tool => tool.id === "sources")).not.toBe(withoutAspect.find(tool => tool.id === "sources"));
    expect(h.mounted).toHaveLength(6);
  } finally {
    h.dispose();
  }
});
