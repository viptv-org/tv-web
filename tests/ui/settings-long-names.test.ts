import { createComponent, createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

type Node = { kind: string; props: Record<string, any>; children: Node[] };

const graphics = vi.hoisted(() => {
  const nodes = [] as Node[];
  const create = (kind: string, props: Record<string, any>): Node => {
    const node: Node = { kind, props, children: [] };
    nodes.push(node);
    return node;
  };
  return { nodes, create };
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
    Config: {},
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
    measureTvText: () => ({ w: 692, h: 0 }),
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
  Label: (props: Record<string, any>) => graphics.create("label", props),
  icon: () => "/icon.svg",
  navIcon: () => "/nav.svg",
  outline: () => "/outline.svg",
}));

import { SettingsView } from "../../src/tv-solid/remote/SettingsView";

const ROW_HEIGHT = 96;
const TITLE_SIZE = 26;
const DESCRIPTION_SIZE = 20;

const SPACED_NAME =
  "Aunt Marguerite and Uncle Theo's Seaside Cottage Household Account for Everyone We Know and Love Best 2026 Now";
const UNBROKEN_NAME =
  "MargueriteThornburyHollowellAshcombeSeasonalShareAccountFamilyArchiveVaultCottageLineTwoThousandTwentySixYears";

const disposals: (() => void)[] = [];
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  graphics.nodes.length = 0;
});

function mountRow(item: Record<string, unknown>, focused: boolean) {
  createRoot(dispose => {
    disposals.push(dispose);
    createComponent(SettingsView, {
      tabs: ["Profiles", "Playback", "Account", "Source integrations"],
      tab: 3,
      items: [item],
      zone: focused ? "settings-content" : "settings-nav",
      column: 0,
      loading: false,
    });
  });
}

const labels = (): Node[] => graphics.nodes.filter(node => node.kind === "label");

const wrappedLines = (props: Record<string, any>) => {
  const size = Number(props.size ?? 32);
  const width = Number(props.maxwidth ?? props.w ?? 0);
  const text = String(props.content ?? "");
  if (props.maxlines === 1 || !width) return 1;
  const advance = size * 0.55;
  let lines = 1;
  let column = 0;
  for (const word of text.split(/\s+/)) {
    const wordWidth = Array.from(word).length * advance;
    const gap = column ? advance : 0;
    if (column + gap + wordWidth <= width) {
      column += gap + wordWidth;
    } else if (wordWidth <= width) {
      lines += 1;
      column = wordWidth;
    } else {
      const rest = wordWidth - Math.max(0, width - column - gap);
      const extra = Math.max(1, Math.ceil(rest / width));
      lines += extra;
      column = rest - (extra - 1) * width;
    }
  }
  return lines;
};

const boxOf = (props: Record<string, any>, lineHeight = 1.25) => {
  const size = Number(props.size ?? 32);
  const lines = wrappedLines(props);
  const height = lines * size * lineHeight;
  const top =
    props.centerY !== undefined
      ? Number(props.centerY) - height / 2
      : Number(props.y ?? 0);
  return { lines, top, bottom: top + height, height };
};

describe("shared settings row with a long user-supplied name", () => {
  for (const [variant, name] of [
    ["spaced", SPACED_NAME],
    ["unbroken", UNBROKEN_NAME],
  ] as const) {
    for (const focused of [false, true]) {
      it(`keeps the ${variant} name inside its row (${focused ? "focused" : "unfocused"})`, () => {
        mountRow(
          {
            id: "iptv:1",
            label: name,
            value: "Active",
            description: "1/3 conn · 1240 live · 8300 movies · 410 series",
          },
          focused,
        );
        const rows = labels();
        const title = rows.find(node => node.props.content === name);
        const description = rows.find(node =>
          String(node.props.content ?? "").startsWith("1/3 conn"),
        );
        expect(title, "title label").toBeTruthy();
        expect(description, "description label").toBeTruthy();

        const titleBox = boxOf(title!.props);
        const descriptionBox = boxOf(description!.props);
        expect(titleBox.lines, "title lines").toBe(1);
        expect(descriptionBox.lines, "description lines").toBe(1);
        expect(titleBox.top, "title above the row").toBeGreaterThanOrEqual(0);
        expect(descriptionBox.top, "title over the description").toBeGreaterThanOrEqual(
          titleBox.bottom,
        );
        expect(descriptionBox.bottom, "description below the row").toBeLessThanOrEqual(
          ROW_HEIGHT,
        );
        expect(title!.props.size).toBe(TITLE_SIZE);
        expect(description!.props.size).toBe(DESCRIPTION_SIZE);
      });
    }
  }
});
