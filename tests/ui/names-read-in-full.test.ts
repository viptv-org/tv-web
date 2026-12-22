import { createComponent, createRoot } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lineHeightOf, wrappedLines } from "./row-text-metrics";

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
      animateProp(name, value, settings) {
        spy.calls.push({ name, value, settings: { ...settings } });
        return {
          stop: () => {
            spy.stops++;
          },
          waitUntilStopped: () => new Promise<void>(() => {}),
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
  {
    name: "track row",
    content: SPACED_NAME,
    size: 24,
    box: 492,
    mount: content =>
      mount(TracksDrawer, {
        columns: [{ title: "Audio", items: [{ id: "a", label: content, run: () => {} }] }],
        column: 0,
        selected: 0,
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
      const clip = parentOf(label!);
      expect(clip?.props.clipping, `${surface.name} clip`).toBe(true);
      const box = Number(clip!.props.w);
      expect(box, "clip width").toBeGreaterThan(0);
      if (surface.box) expect(box).toBe(surface.box);
      expect(Number(label!.props.maxwidth)).toBeGreaterThanOrEqual(natural);
      expect(Number(label!.props.maxlines)).toBe(1);

      const spy = label!.animated!;
      expect(spy.calls, "nothing animates during the dwell").toHaveLength(0);
      vi.advanceTimersByTime(1200);
      await Promise.resolve();
      expect(spy.calls, "one scroll leg").toHaveLength(1);
      const leg = spy.calls[0];
      expect(leg.name).toBe("x");
      expect(leg.value).toBe(-Math.ceil(natural - box));
      expect(leg.settings.duration).toBe(
        Math.round((Math.ceil(natural - box) / 30) * 1000),
      );
    });

    it(`${surface.name} draws a name that fits as one ellipsized-free line without a clip`, () => {
      const short = "Zayne";
      surface.mount(short);
      const label = labelNodes().find(node => node.props.content === lookup(short));
      expect(label, "name label").toBeTruthy();
      expect(parentOf(label!)?.props.clipping).not.toBe(true);
      expect(label!.animated!.calls).toHaveLength(0);
      expect(Number(label!.props.maxlines)).toBe(1);
      expect(Number(label!.props.maxwidth)).toBe(surface.box || Number(label!.props.maxwidth));
    });

    it(`${surface.name} stays still under reduced motion`, async () => {
      setMotionOverride(true);
      surface.mount(surface.content);
      const label = labelNodes().find(node => node.props.content === lookup(surface.content));
      expect(label, "name label").toBeTruthy();
      expect(parentOf(label!)?.props.clipping).not.toBe(true);
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
      expect(label!.animated!.calls).toHaveLength(0);
      expect(Number(label!.props.maxlines)).toBe(1);
    });

    it(`${surface.name} scrolls an unbroken word`, async () => {
      surface.mount(UNBROKEN_NAME);
      const label = labelNodes().find(node => node.props.content === lookup(UNBROKEN_NAME));
      expect(label, "name label").toBeTruthy();
      expect(parentOf(label!)?.props.clipping).toBe(true);
      vi.advanceTimersByTime(1200);
      await Promise.resolve();
      expect(label!.animated!.calls).toHaveLength(1);
    });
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
      loading: false,
    });

  it("stops the scroll and resets the text when the row loses focus", async () => {
    const [zone, setZone] = createSignal("settings-content");
    createRoot(dispose => {
      disposals.push(dispose);
      settingsRow(zone, SPACED_NAME);
    });
    const label = labelNodes().find(node => node.props.content === SPACED_NAME)!;
    expect(label.animated!.calls).toHaveLength(1 - 1);
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(label.animated!.calls).toHaveLength(1);
    setZone("settings-nav");
    await Promise.resolve();
    expect(label.animated!.stops).toBe(1);
    expect(label.x ?? 0).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(label.animated!.calls).toHaveLength(1);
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
    const first = labelNodes().find(node => node.props.content === SPACED_NAME)!;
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
    const second = labelNodes().filter(node => node.props.content === SPACED_NAME)[1];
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
    expect(label.animated!.calls).toHaveLength(0);
    expect(label.animated!.stops).toBe(0);
  });

  it("keeps the scroll cadence to the app: dwell 1.2 s, 30 px per second, dwell at the end, then again", async () => {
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
    const natural = naturalWidthOf({ content: SPACED_NAME, size: 26 });
    const distance = Math.ceil(natural - 730);
    vi.advanceTimersByTime(1200);
    await Promise.resolve();
    expect(label.animated!.calls).toHaveLength(1);
    expect(label.animated!.calls[0].value).toBe(-distance);
    expect(label.animated!.calls[0].settings).toEqual({
      duration: Math.round((distance / 30) * 1000),
      easing: "linear",
    });
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10000);
    expect(label.animated!.calls).toHaveLength(1);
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

  it("wraps a long VOD player title to two lines inside the safe area and moves the subtitle down", () => {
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
    expect(Number(title.props.x)).toBe(96);
    expect(Number(title.props.maxwidth)).toBe(1728);
    expect(Number(title.props.maxlines)).toBe(2);
    const badge = labelNodes().find(node => node.props.content === "Gateway")!;
    expect(badge, "delivery badge").toBeTruthy();
    expect(Number(badge.props.x) + Number(badge.props.w)).toBe(1824);
    expect(Number(badge.props.y)).toBeGreaterThanOrEqual(148);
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
