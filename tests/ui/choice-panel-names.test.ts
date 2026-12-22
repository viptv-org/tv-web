import { createComponent, createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { textBox, textMetrics } from "./row-text-metrics";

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
    textScale: () => 1,
    measureTvText: (props: Record<string, any>) => {
      const metrics = textMetrics(props);
      return { w: metrics.width, h: metrics.height };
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
  Label: (props: Record<string, any>) => graphics.create("label", props),
  icon: () => "/icon.svg",
}));

vi.mock("../../src/tv-solid/remote/SlidingDrawer", async () => {
  const solid = await import("solid-js");
  const resolve = (value: any): Node[] =>
    typeof value === "function"
      ? resolve(value())
      : Array.isArray(value)
        ? value.flatMap(resolve)
        : value?.kind
          ? [value]
          : [];
  return {
    SlidingDrawer: (props: Record<string, any>) => {
      const node = graphics.create("drawer", props);
      const children = solid.untrack(() => props.children);
      solid.createRenderEffect(() => {
        node.children = resolve(children);
      });
      return node;
    },
  };
});

import { ChoiceDrawer } from "../../src/tv-solid/remote/ChoiceDrawer";

const SPACED_NAME =
  "Aunt Marguerite and Uncle Theo's Seaside Cottage Household Account for Everyone We Know and Love Best 2026 Now";
const UNBROKEN_NAME =
  "MargueriteThornburyHollowellAshcombeSeasonalShareAccountFamilyArchiveVaultCottageLineTwoThousandTwentySixYears";
const DRAWER_HEIGHT = 1080;

const disposals: (() => void)[] = [];
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  graphics.nodes.length = 0;
});

function mountPanel(title: string, description?: string, count = 10, selected = 0) {
  createRoot(dispose => {
    disposals.push(dispose);
    createComponent(ChoiceDrawer, {
      dialog: {
        kind: "choices",
        title,
        ...(description ? { description } : {}),
        items: Array.from({ length: count }, (_, i) => ({
          id: `item-${i}`,
          label: `Action ${i + 1}`,
          run: () => {},
        })),
      },
      selected,
      entered: true,
      closing: false,
    });
  });
}

const labels = () => graphics.nodes.filter(node => node.kind === "label");
const rows = () =>
  graphics.nodes.filter(node => node.kind === "view" && node.props.shape === "row");

describe("choice panel title", () => {
  for (const [variant, name] of [
    ["spaced", SPACED_NAME],
    ["unbroken", UNBROKEN_NAME],
  ] as const) {
    it(`shows the whole ${variant} name and keeps the panel content inside the drawer`, () => {
      mountPanel(name, "Connected · 1240 live", 10);
      const title = labels().find(node => node.props.content === name);
      expect(title, "title label").toBeTruthy();
      const uncapped = { ...title!.props, maxlines: 0 };
      const titleBox = textBox(uncapped);
      expect(titleBox.lines, "the name needs several lines").toBeGreaterThan(2);
      const cap = Number(title!.props.maxlines ?? 0);
      expect(cap === 0 || cap >= titleBox.lines, `title lines cut to ${cap}`).toBe(true);
      expect(titleBox.top, "title above the panel").toBeGreaterThanOrEqual(0);

      const description = labels().find(node =>
        String(node.props.content ?? "").startsWith("Connected"),
      );
      expect(description, "description label").toBeTruthy();
      const descriptionBox = textBox(description!.props);
      expect(descriptionBox.top, "title over the description").toBeGreaterThanOrEqual(
        titleBox.bottom,
      );

      const items = rows();
      expect(items.length).toBeGreaterThan(0);
      const firstTop = Math.min(...items.map(node => Number(node.props.y)));
      expect(firstTop, "description over the first row").toBeGreaterThanOrEqual(
        descriptionBox.bottom,
      );
      const lastBottom = Math.max(
        ...items.map(node => Number(node.props.y) + Number(node.props.h)),
      );
      expect(lastBottom, "rows below the drawer").toBeLessThanOrEqual(DRAWER_HEIGHT);
    });
  }

  it("keeps at least one row and stays inside the drawer for a very long title", () => {
    const name = Array.from({ length: 120 }, (_, i) => `Word${i + 1}`).join(" ");
    mountPanel(name, "Connected", 10);
    const title = labels().find(node => node.props.content === name);
    expect(title, "title label").toBeTruthy();
    const description = labels().find(node => node.props.content === "Connected");
    const titleBox = textBox(title!.props);
    const descriptionBox = textBox(description!.props);
    expect(descriptionBox.top, "title over the description").toBeGreaterThanOrEqual(
      titleBox.bottom,
    );
    const items = rows();
    expect(items.length, "visible rows").toBeGreaterThanOrEqual(1);
    const firstTop = Math.min(...items.map(node => Number(node.props.y)));
    expect(firstTop, "description over the first row").toBeGreaterThanOrEqual(
      descriptionBox.bottom,
    );
    const lastBottom = Math.max(
      ...items.map(node => Number(node.props.y) + Number(node.props.h)),
    );
    expect(lastBottom, "rows below the drawer").toBeLessThanOrEqual(DRAWER_HEIGHT);
  });

  it("keeps the one-line panel geometry unchanged", () => {
    mountPanel("Sign out of this TV?", "Your profiles stay on your account.");
    const title = labels().find(node => node.props.content === "Sign out of this TV?");
    const description = labels().find(node => node.props.content === "Your profiles stay on your account.");
    expect(Number(title!.props.y)).toBe(72);
    expect(Number(description!.props.y)).toBe(150);
    const items = rows();
    expect(items.length).toBe(7);
    expect(Number(items[0].props.y)).toBe(230);
    expect(Number(items[6].props.y)).toBe(230 + 6 * 104);
  });
});

describe("choice panel row window", () => {
  const titles = ["Sign out of this TV?"]
    .concat(
      [4, 8, 12, 15, 18].map(words =>
        Array.from({ length: words * 8 }, (_, i) => `Word${i + 1}`).join(" "),
      ),
    );
  for (const [t, title] of titles.entries()) {
    for (const selected of [0, 1, 4, 9]) {
      it(`draws the focused row for title ${t} with row ${selected} selected`, () => {
        mountPanel(title, undefined, 10, selected);
        const drawn = rows();
        expect(drawn.length).toBeGreaterThanOrEqual(1);
        expect(drawn.length).toBeLessThanOrEqual(7);
        const focusedLabel = labels().find(
          node =>
            node.props.content === `Action ${selected + 1}` &&
            node.props.color === "#111113",
        );
        expect(
          focusedLabel,
          `selected row ${selected + 1} drawn in the ${drawn.length}-row window`,
        ).toBeTruthy();
      });
    }
  }
});
