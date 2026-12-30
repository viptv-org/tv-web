import { createComponent, createRoot } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lineHeightOf, textBox, wrappedLines } from "./row-text-metrics";

type Node = {
  kind: string;
  props: Record<string, any>;
  children: Node[];
  lng?: AnimationSpy;
  animated?: AnimationSpy;
  x?: number;
};

type AnimationCall = { name: string; value: number; settings: Record<string, any> };
type AnimationSpy = {
  calls: AnimationCall[];
  stops: number;
  finishes: (() => void)[];
  finish: () => void;
  animateProp: (name: string, value: number, settings: Record<string, any>) => unknown;
};

const graphics = vi.hoisted(() => {
  const nodes = [] as Node[];
  const create = (kind: string, props: Record<string, any>): Node => {
    const node: Node = { kind, props, children: [] };
    nodes.push(node);
    return node;
  };
  const animation = () => {
    const spy: AnimationSpy = {
      calls: [],
      stops: 0,
      finishes: [] as (() => void)[],
      finish() {
        spy.finishes.splice(0).forEach(done => done());
      },
      animateProp(name, value, settings) {
        spy.calls.push({ name, value, settings: { ...settings } });
        let done = () => {};
        const stopped = new Promise<void>(resolve => {
          done = resolve;
        });
        spy.finishes.push(done);
        return {
          stop: () => {
            spy.stops++;
          },
          waitUntilStopped: () => stopped,
        };
      },
    };
    return spy;
  };
  return { nodes, create, animation };
});

vi.mock("@solidtv/solid/primitives", () => ({
  useFocusManager: vi.fn(),
  suppressKeyUntilRelease: vi.fn(),
  releaseKeySuppression: vi.fn(),
}));

vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  const { createRenderEffect } = solid;
  return {
    ...solid,
    memo: solid.createMemo,
    effect: solid.createRenderEffect,
    Config: { animationsEnabled: true },
    activeElement: () => undefined,
    createElement: (kind: string) => graphics.create(kind, {}),
    spread: (node: Node, props: Record<string, unknown>) => {
      createRenderEffect(() => {
        for (const key of Object.keys(props)) node.props[key] = props[key];
      });
    },
    insert: (node: Node, read: () => Node | Node[] | undefined) => {
      createRenderEffect(() => {
        const value = read();
        node.children = value === undefined ? [] : Array.isArray(value) ? value : [value];
      });
    },
    getRenderer: () => ({
      measureText: () => ({ w: 0, h: 0 }),
      createTexture: () => ({}),
    }),
  };
});

const naturalWidthOf = (props: Record<string, any>) => {
  const size = Number(props.size ?? 32);
  return Array.from(String(props.content ?? "")).length * size * 0.55;
};

vi.mock("../../src/tv-solid/runtime", async () => {
  const solid = await import("solid-js");
  const resolve = (value: any): Node[] =>
    typeof value === "function"
      ? resolve(value())
      : Array.isArray(value)
        ? value.flatMap(resolve)
        : value?.kind
          ? [value]
          : [];
  const create = (kind: string, props: Record<string, any>) => {
    const node = graphics.create(kind, props);
    const children = solid.untrack(() => props.children);
    solid.createRenderEffect(() => {
      node.children = resolve(children);
    });
    if (kind === "view" && props.nodeRef) {
      node.animated = graphics.animation();
      node.lng = node.animated;
      props.nodeRef(node);
    }
    return node;
  };
  return {
    TvView: (props: Record<string, any>) => create("view", props),
    KeyedFor: (props: any) =>
      solid.createComponent(solid.For, {
        get each() {
          return props.each;
        },
        children: (value: any, index: () => number) => props.children(() => value, index),
      }),
    textScale: () => 1,
    measureTvText: (props: Record<string, any>) => {
      const box = Number(props.maxwidth ?? props.w ?? 0);
      const lines = box > 0 && !String(props.content ?? "").includes("\n") && props.maxlines !== 1
        ? wrappedLines(props)
        : 1;
      const lineHeight = lineHeightOf(props);
      const natural = naturalWidthOf(props);
      return { w: box > 0 ? Math.min(natural, box) : natural, h: lines * lineHeight };
    },
  };
});

vi.mock("../../src/tv-solid/remote/visuals", () => ({
  palette: {
    bg: "#0B0B0C",
    text: "#F4F2EE",
    body: "#CFCDC8",
    muted: "#9A9893",
    surface: "#131315",
    buffered: "#444444",
    accent: "#F5C542",
  },
  Label: (props: Record<string, any>) => {
    const node = graphics.create("label", props);
    node.animated = graphics.animation();
    node.lng = node.animated;
    props.nodeRef?.(node);
    return node;
  },
  Logo: (props: Record<string, any>) => graphics.create("logo", props),
  Button: (props: Record<string, any>) => graphics.create("button", props),
  icon: () => "/icon.svg",
  navIcon: () => "/nav.svg",
  outline: () => "/outline.svg",
  cardOutline: () => "/outline.svg",
}));

vi.mock("../../src/tv-solid/remote/text-measure", () => ({
  sdfTextMetrics: () => ({
    measureText: (value: string) => ({ width: Array.from(value).length * 10 }),
  }),
}));

import { createSignal } from "solid-js";
import { setMotionOverride } from "../../src/tv-solid/remote/motion";
import { SettingsView } from "../../src/tv-solid/remote/SettingsView";
import { ChoiceDrawer } from "../../src/tv-solid/remote/ChoiceDrawer";
import { ProfilesScreen } from "../../src/tv-solid/remote/ProfilesScreen";
import { SourceList } from "../../src/tv-solid/remote/source-picker/SourceList";
import { SourceFilters } from "../../src/tv-solid/remote/source-picker/SourceFilters";
import { SourceOptionsMenu } from "../../src/tv-solid/remote/source-picker/SourceOptionsMenu";
import { ProfileEditorView } from "../../src/tv-solid/remote/ProfileEditorView";
import { MediaTile } from "../../src/tv-solid/remote/MediaTile";
import { TracksDrawer } from "../../src/tv-solid/remote/TracksDrawer";
import { TextEntryPanel } from "../../src/tv-solid/remote/TextEntryPanel";
import { PlayerControlsView } from "../../src/tv-solid/remote/PlayerControlsView";
import { SignedIn } from "../../src/tv-solid/remote/SignedIn";
import { NextEpisodePanel } from "../../src/tv-solid/remote/NextEpisodePanel";
import { SourcePicker } from "../../src/tv-solid/remote/source-picker/SourcePicker";

const SPACED_NAME =
  "Aunt Marguerite and Uncle Theo's Seaside Cottage Household Account for Everyone We Know and Love Best 2026 Now";
const UNBROKEN_NAME =
  "MargueriteThornburyHollowellAshcombeSeasonalShareAccountFamilyArchiveVaultCottageLineTwoThousandTwentySixYears";

const disposals: (() => void)[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  if (typeof (globalThis as any).matchMedia !== "function")
    (globalThis as any).matchMedia = () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    });
  if (typeof (globalThis as any).ImageData !== "function")
    (globalThis as any).ImageData = class {
      data: Uint8ClampedArray;
      constructor(public width: number, public height: number) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    };
  setMotionOverride(false);
});

afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  graphics.nodes.length = 0;
  setMotionOverride(null);
  vi.useRealTimers();
});

function mount(component: any, props: Record<string, unknown>) {
  createRoot(dispose => {
    disposals.push(dispose);
    createComponent(component, props);
  });
}

const labelNodes = () => graphics.nodes.filter(node => node.kind === "label");
const parentOf = (node: Node) =>
  graphics.nodes.find(candidate => candidate.children.includes(node));
const scrollFrame = (label: Node) => {
  const inner = parentOf(label);
  if (!inner?.animated) return undefined;
  const clip = parentOf(inner);
  return clip?.props.clipping === true ? { inner, clip } : undefined;
};

const surfaces: {
  name: string;
  content: string;
  size: number;
  box: number;
  mount: (content: string) => void;
  lookup?: (content: string) => string;
}[] = [
  {
    name: "settings row",
    content: SPACED_NAME,
    size: 26,
    box: 730,
    mount: content =>
      mount(SettingsView, {
        tabs: ["Profiles", "Source integrations"],
        tab: 1,
        items: [{ id: "iptv:1", label: content, value: "Active", description: "1/3 conn" }],
        zone: "settings-content",
        column: 0,
        loading: false,
      }),
  },
  {
    name: "panel row",
    content: SPACED_NAME,
    size: 26,
    box: 644,
    mount: content =>
      mount(ChoiceDrawer, {
        dialog: {
          kind: "choices",
          title: "Connection",
          items: [{ id: "sync", label: content, run: () => {} }],
        },
        selected: 0,
        entered: true,
        closing: false,
      }),
  },
  {
    name: "profile tile",
    content: SPACED_NAME,
    size: 28,
    box: 200,
    mount: content =>
      mount(ProfilesScreen, {
        profiles: [{ id: "1", name: content, locked: false }],
        create: false,
        manage: false,
        index: 0,
        zone: "profiles",
      }),
  },
  {
    name: "source row",
    content: SPACED_NAME,
    size: 26,
    box: 420,
    mount: content =>
      mount(SourceList, {
        sources: [
          {
            id: "stream-0",
            presentation: { provider_name: "Supplier A" },
            detail: `[${content}] WEB-DL`,
            quality_height: 2160,
            view: { quality_label: "4K", format_label: "WEB-DL" },
          },
        ],
        selected: 0,
        focused: true,
        failed: new Set<string>(),
      }),
  },
  {
    name: "provider chip",
    content: SPACED_NAME,
    size: 24,
    box: 0,
    mount: content =>
      mount(SourceFilters, { quality: "All", provider: content, focused: 1 }),
  },
  {
    name: "provider option",
    content: SPACED_NAME,
    size: 24,
    box: 520,
    mount: content =>
      mount(SourceOptionsMenu, {
        kind: "provider",
        options: [{ provider: content, label: content, count: 3 } as any],
        selected: 0,
        matches: () => false,
      }),
  },
  {
    name: "edit-profile name",
    content: SPACED_NAME,
    size: 26,
    box: 430,
    mount: content =>
      mount(ProfileEditorView, {
        profile: { id: "1", name: content, locked: false } as any,
        items: [{ id: "rename", label: "Name", run: () => {} }],
        selected: 0,
      }),
    lookup: content => `${content}  ›`,
  },
  {
    name: "catalog caption",
    content: SPACED_NAME,
    size: 24,
    box: 384,
    mount: content =>
      mount(MediaTile, {
        card: {
          identity: { kind: "movie", id: "tt1", ids: [] },
          provider_id: "p",
          title: content,
          badges: [],
          poster: null,
          logo: null,
          landscape: null,
          progress: null,
          view: { saved: false, progress: null },
        },
        x: 0,
        y: 0,
        w: 384,
        h: 216,
        focused: true,
      }),
  },

];

describe("focusable names read in full", () => {
  for (const surface of surfaces) {
    const lookup = (content: string) => (surface.lookup ?? (value => value))(content);

    it(`${surface.name} scrolls a long focused name in a clipped single line`, async () => {
      surface.mount(surface.content);
      const drawn = lookup(surface.content);
      const label = labelNodes().find(node => node.props.content === drawn);
      expect(label, "name label").toBeTruthy();
      const natural = naturalWidthOf({ content: drawn, size: surface.size });
      const frame = scrollFrame(label!);
      expect(frame, `${surface.name} scrolling frame`).toBeTruthy();
      const box = Number(frame!.clip.props.w);
      expect(box, "clip width").toBeGreaterThan(0);
      if (surface.box) expect(box).toBe(surface.box);
      expect(Number(frame!.inner.props.w)).toBeGreaterThanOrEqual(natural);
      expect(Number(label!.props.maxwidth)).toBeGreaterThanOrEqual(natural);
      expect(Number(label!.props.maxlines)).toBe(1);
      expect(label!.animated!.calls, "the label itself does not move").toHaveLength(0);

      const spy = frame!.inner.animated!;
      expect(spy.calls, "nothing animates during the dwell").toHaveLength(0);
      vi.advanceTimersByTime(1200);
      await Promise.resolve();
      expect(spy.calls, "one scroll leg").toHaveLength(1);
      const leg = spy.calls[0];
      expect(leg.name).toBe("x");
      expect(leg.value).toBe(-Math.ceil(natural - box));
      expect(leg.settings.duration).toBe(
        Math.round((Math.ceil(natural - box) / 60) * 1000),
      );
    });

    it(`${surface.name} draws a name that fits as one ellipsized-free line without a clip`, () => {
      const short = "Zayne";
      surface.mount(short);
      const label = labelNodes().find(node => node.props.content === lookup(short));
      expect(label, "name label").toBeTruthy();
      expect(scrollFrame(label!)).toBeUndefined();
      expect(label!.animated!.calls).toHaveLength(0);
      expect(Number(label!.props.maxlines)).toBe(1);
      expect(Number(label!.props.maxwidth)).toBe(surface.box || Number(label!.props.maxwidth));
    });

    it(`${surface.name} stays still under reduced motion`, async () => {
      setMotionOverride(true);
      surface.mount(surface.content);
      const label = labelNodes().find(node => node.props.content === lookup(surface.content));
      expect(label, "name label").toBeTruthy();
      expect(scrollFrame(label!)).toBeUndefined();
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
      expect(label!.animated!.calls).toHaveLength(0);
      expect(Number(label!.props.maxlines)).toBe(1);
    });

    it(`${surface.name} scrolls an unbroken word`, async () => {
      surface.mount(UNBROKEN_NAME);
      const label = labelNodes().find(node => node.props.content === lookup(UNBROKEN_NAME));
      expect(label, "name label").toBeTruthy();
      const frame = scrollFrame(label!);
      expect(frame, "scrolling frame").toBeTruthy();
      vi.advanceTimersByTime(1200);
      await Promise.resolve();
      expect(frame!.inner.animated!.calls).toHaveLength(1);
    });
  }
});

it("keeps focused track labels and metadata within two fixed single lines", () => {
  mount(TracksDrawer, {
    dialog: {
      kind: "tracks", title: "Audio & subtitles",
      columns: [{ title: "Audio", items: [{ id: "a", label: UNBROKEN_NAME, description: "English · Stereo", value: "✓", run: () => {} }] }],
      footer: [], close: () => {}, back: () => false,
    },
    column: 0, selected: 0,
  });
  const rows = labelNodes();
  for (const caption of [UNBROKEN_NAME, "English · Stereo"]) {
    const label = rows.find(node => node.props.content === caption)!;
    expect(label.props.maxlines).toBe(1);
    expect(Number(label.props.maxwidth)).toBeLessThan(538);
    expect(scrollFrame(label)).toBeUndefined();
  }
});

describe("name scroll cost and handoff", () => {
  const settingsRow = (zone: () => string, name: string) =>
    createComponent(SettingsView, {
      tabs: ["Profiles", "Source integrations"],
      tab: 1,
      items: [{ id: "iptv:1", label: name, value: "Active" }],
      get zone() {
        return zone();
      },
      column: 0,
      waiting: false,
    });

  it("stops the scroll and resets the text when the row loses focus", async () => {
    const [zone, setZone] = createSignal("settings-content");
    createRoot(dispose => {
      disposals.push(dispose);
      settingsRow(zone, SPACED_NAME);
    });
    const label = labelNodes().find(node => node.props.content === SPACED_NAME)!;
    const inner = scrollFrame(label)!.inner;
    expect(inner.animated!.calls).toHaveLength(0);
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(inner.animated!.calls).toHaveLength(1);
    setZone("settings-nav");
    await Promise.resolve();
    expect(inner.animated!.stops).toBe(1);
    expect(inner.x ?? 0).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(inner.animated!.calls).toHaveLength(1);
  });

  it("runs at most one scroll at a time", async () => {
    createRoot(dispose => {
      disposals.push(dispose);
      mount(ChoiceDrawer, {
        dialog: {
          kind: "choices",
          title: "First",
          items: [{ id: "a", label: SPACED_NAME, run: () => {} }],
        },
        selected: 0,
        entered: true,
        closing: false,
      });
    });
    const firstLabel = labelNodes().find(node => node.props.content === SPACED_NAME)!;
    const first = scrollFrame(firstLabel)!.inner;
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(first.animated!.calls).toHaveLength(1);
    createRoot(dispose => {
      disposals.push(dispose);
      mount(ChoiceDrawer, {
        dialog: {
          kind: "choices",
          title: "Second",
          items: [{ id: "b", label: SPACED_NAME, run: () => {} }],
        },
        selected: 0,
        entered: true,
        closing: false,
      });
    });
    const secondLabel = labelNodes().filter(node => node.props.content === SPACED_NAME)[1];
    const second = scrollFrame(secondLabel)!.inner;
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(second.animated!.calls).toHaveLength(1);
    expect(first.animated!.stops).toBe(1);
    expect(first.x ?? 0).toBe(0);
  });

  it("does no work and schedules nothing for a name that fits", () => {
    createRoot(dispose => {
      disposals.push(dispose);
      mount(SettingsView, {
        tabs: ["Profiles"],
        tab: 0,
        items: [{ id: "p1", label: "Zayne", value: "Watching" }],
        zone: "settings-content",
        column: 0,
        loading: false,
      });
    });
    const label = labelNodes().find(node => node.props.content === "Zayne")!;
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(scrollFrame(label)).toBeUndefined();
    expect(label.animated!.calls).toHaveLength(0);
    expect(label.animated!.stops).toBe(0);
  });

  it("holds 1.2 s at the start of every pass, scrolls at 60 px per second and stops for 1.2 s at the end", async () => {
    const flush = async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    };
    createRoot(dispose => {
      disposals.push(dispose);
      mount(SettingsView, {
        tabs: ["Profiles"],
        tab: 0,
        items: [{ id: "p1", label: SPACED_NAME, value: "Watching" }],
        zone: "settings-content",
        column: 0,
        loading: false,
      });
    });
    const label = labelNodes().find(node => node.props.content === SPACED_NAME)!;
    const inner = scrollFrame(label)!.inner;
    const spy = inner.animated!;
    const natural = naturalWidthOf({ content: SPACED_NAME, size: 26 });
    const distance = Math.ceil(natural - 730);
    const leg = { duration: Math.round((distance / 60) * 1000), easing: "linear" };
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(1199);
    await flush();
    expect(spy.calls, "the first pass waits its dwell").toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(spy.calls, "first pass").toHaveLength(1);
    expect(spy.calls[0]).toEqual({ name: "x", value: -distance, settings: leg });
    expect(vi.getTimerCount(), "no timer runs while a pass scrolls").toBe(0);

    spy.finish();
    await flush();
    await vi.advanceTimersByTimeAsync(1199);
    await flush();
    expect(spy.calls, "holds at the end").toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(inner.x, "returns to the start").toBe(0);
    expect(spy.calls, "the second pass waits its start dwell").toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1199);
    await flush();
    expect(spy.calls, "still waiting at the start").toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(spy.calls, "second pass").toHaveLength(2);
    expect(spy.calls[1]).toEqual({ name: "x", value: -distance, settings: leg });

    spy.finish();
    await flush();
    await vi.advanceTimersByTimeAsync(1200);
    await flush();
    await vi.advanceTimersByTimeAsync(1200);
    await flush();
    expect(spy.calls, "third pass").toHaveLength(3);
  });
});

describe("text fields show the end of a long value", () => {
  it("shifts the profile name field so the end of the value stays visible while typing", () => {
    mount(TextEntryPanel, {
      title: "Profile name",
      numeric: false,
      secret: false,
      text: SPACED_NAME,
      children: null,
    });
    const label = labelNodes().find(node => node.props.content === SPACED_NAME)!;
    expect(label, "field label").toBeTruthy();
    const natural = naturalWidthOf({ content: SPACED_NAME, size: 32 });
    expect(Number(label.props.x)).toBe(24 - (natural - 1680));
    expect(Number(label.props.maxwidth)).toBeGreaterThanOrEqual(natural);
    expect(parentOf(label)?.props.clipping).toBe(true);
  });

  it("keeps a short value at the field's left inset", () => {
    mount(TextEntryPanel, {
      title: "Profile name",
      numeric: false,
      secret: false,
      text: "Zayne",
      children: null,
    });
    const label = labelNodes().find(node => node.props.content === "Zayne")!;
    expect(Number(label.props.x)).toBe(24);
    expect(Number(label.props.maxwidth)).toBe(1680);
  });
});

describe("player title and signed-in splash stay inside the safe area", () => {
  const card = (title: string) => ({
    identity: { kind: "movie", id: "m1", ids: [] },
    provider_id: "p",
    title,
    badges: [],
    poster: null,
    logo: null,
    landscape: null,
    progress: null,
    view: { saved: false, progress: null },
  });

  it("keeps the compact VOD caption below the fallback logo and clear of the badge", () => {
    mount(PlayerControlsView, {
      playback: {
        snapshot: () => undefined,
        card: () => card(UNBROKEN_NAME),
        live: () => false,
        canSeek: () => true,
        tools: () => [],
        deliveryBadge: () => "Gateway",
      },
      focus: { selected: () => 0, timeline: () => false, preview: () => undefined },
    });
    const title = labelNodes().find(node => node.props.content === UNBROKEN_NAME)!;
    expect(title, "title").toBeTruthy();
    const brand = graphics.nodes.find(node => node.children.includes(title))!;
    expect(brand.props.x).toBe(96);
    expect(brand.props.w).toBe(1368);
    expect(title.props.maxwidth).toBe(brand.props.w);
    expect(title.props.maxlines).toBe(1);
    expect(title.props.y).toBeGreaterThanOrEqual(12);
    const badge = labelNodes().find(node => node.props.content === "Gateway")!;
    expect(badge, "delivery badge").toBeTruthy();
    expect(Number(badge.props.x) + Number(badge.props.w)).toBe(1824);
    expect(Number(badge.props.y)).toBe(64);
    expect(Number(brand.props.x) + Number(brand.props.w)).toBeLessThanOrEqual(Number(badge.props.x));
  });

  it("wraps the signed-in welcome inside the safe area and keeps the progress bar below it", () => {
    mount(SignedIn, {
      bootstrap: {
        identity: {
          profile_id: null,
          account: { id: "1", name: UNBROKEN_NAME, username: SPACED_NAME },
        },
        profile_management: { profiles: [] },
      },
      onComplete: () => {},
    });
    const welcome = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("Welcome back, "),
    )!;
    const username = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("Signed in as "),
    )!;
    expect(welcome, "welcome").toBeTruthy();
    expect(username, "username").toBeTruthy();
    expect(Number(welcome.props.x)).toBe(96);
    expect(Number(welcome.props.maxwidth)).toBe(1728);
    expect(Number(welcome.props.maxlines)).toBe(2);
    expect(Number(username.props.x)).toBe(96);
    expect(Number(username.props.maxwidth)).toBe(1728);
    expect(Number(username.props.maxlines)).toBe(2);
    const bar = graphics.nodes.find(
      node => node.kind === "view" && node.props.w === 200 && node.props.h === 4,
    )!;
    expect(bar, "progress bar").toBeTruthy();
    const usernameParent = parentOf(username)!;
    const usernameY = Number(usernameParent.props.y);
    expect(Number(bar.props.y)).toBeGreaterThan(usernameY);
  });
});

const absoluteY = (node: Node) => {
  let y = 0;
  let current: Node | undefined = node;
  while (current) {
    y += Number(current.props.y ?? 0);
    current = parentOf(current);
  }
  return y;
};

const viewsWithShape = (shape: string) =>
  graphics.nodes.filter(node => node.kind === "view" && node.props.shape === shape);

describe("next episode panel title", () => {
  const episode = (title: string) => ({
    identity: { kind: "series", id: "ep-2", ids: [], episode: { order: "s1e2", season: 1, episode: 2 } },
    provider_id: "p",
    title,
    description: "The Platt family bands together to navigate their new surroundings after a cosmic event.",
    badges: [],
    poster: null,
    logo: null,
    landscape: null,
    progress: null,
    view: { saved: false, progress: null },
  });
  const mountPanel = (title: string) =>
    mount(NextEpisodePanel, {
      episode: episode(title) as any,
      countdown: { running: false, remaining: null, progress: 0 },
      selected: 0,
      entered: true,
    });

  it("keeps the short-title geometry and allows two lines", () => {
    mountPanel("The Quietly Approaching Threat");
    const panel = viewsWithShape("panel")[0];
    expect(Number(panel.props.y)).toBe(716);
    expect(Number(panel.props.h)).toBe(310);
    const title = labelNodes().find(node => node.props.content === "2. The Quietly Approaching Threat")!;
    expect(title, "title").toBeTruthy();
    expect(Number(title.props.maxlines)).toBe(2);
    expect(Number(title.props.w)).toBe(1180);
    expect(absoluteY(title)).toBe(716 + 32 + 34);
    const description = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("The Platt family"),
    )!;
    expect(absoluteY(description)).toBe(716 + 32 + 88);
    const button = graphics.nodes.find(node => node.kind === "button")!;
    expect(absoluteY(button)).toBe(716 + 32 + 170);
  });

  it("wraps a long title to two lines and moves the description and buttons down inside the safe bottom", () => {
    mountPanel(UNBROKEN_NAME);
    const panel = viewsWithShape("panel")[0];
    const extra = 46;
    expect(Number(panel.props.h)).toBe(310 + extra);
    expect(Number(panel.props.y)).toBe(716 - extra);
    expect(Number(panel.props.y) + Number(panel.props.h)).toBe(1026);
    const title = labelNodes().find(node => node.props.content === `2. ${UNBROKEN_NAME}`)!;
    expect(Number(title.props.maxlines)).toBe(2);
    const titleBox = textBox(title.props);
    expect(titleBox.lines, "the long title takes two lines").toBe(2);
    const description = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("The Platt family"),
    )!;
    expect(absoluteY(description)).toBeGreaterThanOrEqual(
      absoluteY(title) + titleBox.height,
    );
    const button = graphics.nodes.find(node => node.kind === "button")!;
    expect(absoluteY(button)).toBeGreaterThanOrEqual(absoluteY(description) + 63);
    expect(absoluteY(button) + 68).toBeLessThanOrEqual(1026);
  });
});

describe("source picker heading", () => {
  const src = (provider: string) => ({
    id: "stream-0",
    presentation: { provider_name: provider },
    detail: "WEB-DL",
    quality_height: 1080,
    view: { quality_label: "1080p", format_label: "WEB-DL" },
  });
  const mountPicker = (title: string) =>
    mount(SourcePicker, {
      title,
      loading: false,
      sources: [src("Supplier A")] as any,
      visibleSources: [src("Supplier A")] as any,
      page: { total: 1, best_match_id: "stream-0" } as any,
      addonCount: 1,
      quality: "All",
      provider: "All sources",
      filterFocus: false,
      facet: 0,
      selected: 0,
      bestMatch: "stream-0",
      failed: new Set<string>(),
      menu: undefined,
      menuOptions: [],
      menuChoice: 0,
      matches: () => false,
      actions: false,
      focusedSource: undefined,
      actionChoice: 0,
      spread: "ready",
      failure: "",
    });

  it("keeps the short heading and the content below it in place", () => {
    mountPicker("The End of Oak Street");
    const heading = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("The End of Oak Street · 1 sources"),
    )!;
    expect(heading, "heading line").toBeTruthy();
    expect(Number(heading.props.maxlines)).toBe(2);
    expect(Number(heading.props.maxwidth)).toBe(800);
    expect(absoluteY(heading)).toBe(138);
    const hint = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("Hold OK on a source"),
    )!;
    expect(absoluteY(hint)).toBe(174);
    const list = labelNodes().find(node => node.props.content === "BEST MATCHES")!;
    expect(absoluteY(list)).toBe(288);
    const row = viewsWithShape("settingsRow")[0];
    expect(absoluteY(row)).toBe(320);
  });

  it("wraps a long heading title to two lines and moves everything below it down", () => {
    mountPicker(UNBROKEN_NAME);
    const extra = 30;
    const heading = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith(`${UNBROKEN_NAME} · 1 sources`),
    )!;
    expect(heading, "heading line").toBeTruthy();
    expect(Number(heading.props.maxlines)).toBe(2);
    const headingBox = textBox(heading.props);
    expect(headingBox.lines, "two lines").toBe(2);
    expect(absoluteY(heading)).toBe(138);
    const hint = labelNodes().find(node =>
      String(node.props.content ?? "").startsWith("Hold OK on a source"),
    )!;
    expect(absoluteY(hint)).toBe(174 + extra);
    const list = labelNodes().find(node => node.props.content === "BEST MATCHES")!;
    expect(absoluteY(list)).toBe(288 + extra);
    const row = viewsWithShape("settingsRow")[0];
    expect(absoluteY(row)).toBe(320 + extra);
    expect(absoluteY(row)).toBeGreaterThanOrEqual(absoluteY(heading) + headingBox.height);
    const status = labelNodes().find(node => String(node.props.content ?? "").includes("sources"));
    expect(status).toBeTruthy();
  });
});
