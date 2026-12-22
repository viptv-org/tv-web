import { createComponent, createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import CanvasTextRenderer from "../../node_modules/@solidtv/renderer-canvas/dist/src/core/text-rendering/CanvasTextRenderer.js";

type Node = { kind: string; props: Record<string, any>; children: Node[] };

const graphics = vi.hoisted(() => ({ nodes: [] as Node[] }));

vi.mock("@solidtv/solid/primitives", () => ({
  useFocusManager: vi.fn(),
  suppressKeyUntilRelease: vi.fn(),
  releaseKeySuppression: vi.fn(),
}));

vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  const { createRenderEffect } = solid;
  const { mapTextLayout, normalizeFontMetrics } = await import(
    "../../node_modules/@solidtv/renderer-canvas/dist/src/core/text-rendering/TextLayoutEngine.js"
  );
  const glyphWidth = (size: number, text: string) =>
    Array.from(text).length * size * 0.55;
  const layout = (spec: Record<string, any>) => {
    const size = spec.fontSize ?? 32;
    const metrics = normalizeFontMetrics(
      { ascender: 800, descender: -200, lineGap: 0, unitsPerEm: 1000 },
      size,
    );
    const measure = (text: string) => glyphWidth(size, text);
    return mapTextLayout(
      measure,
      metrics,
      String(spec.text ?? ""),
      spec.textAlign ?? "left",
      spec.fontFamily ?? "Onest",
      spec.lineHeight ?? 1.2,
      spec.overflowSuffix ?? "…",
      spec.wordBreak ?? "break-word",
      spec.letterSpacing ?? 0,
      spec.maxLines ?? 0,
      spec.maxWidth ?? 0,
      spec.maxHeight ?? 0,
    );
  };
  return {
    ...solid,
    Config: {},
    activeElement: () => undefined,
    createElement: (kind: string) => {
      const node: Node = { kind, props: {}, children: [] };
      graphics.nodes.push(node);
      return node;
    },
    spread: (node: Node, props: Record<string, unknown>) => {
      createRenderEffect(() => {
        for (const key of Object.keys(props)) node.props[key] = props[key];
      });
    },
    insert: (node: Node, read: () => Node | Node[] | undefined) => {
      createRenderEffect(() => {
        const value = read();
        node.children =
          value === undefined ? [] : Array.isArray(value) ? value : [value];
      });
    },
    getRenderer: () => ({
      measureText: (spec: Record<string, any>) => {
        const result = layout(spec);
        return { w: result[5], h: result[6] };
      },
      createTexture: () => ({}),
    }),
  };
});

const drawn: { text: string; x: number; y: number; font: string }[] = [];
let initialized = false;
let renderColor = 0xff000000;

function fakeContext() {
  const context: Record<string, any> = {
    font: "32px sans-serif",
    textBaseline: "alphabetic",
    fillStyle: "",
    globalAlpha: 1,
    setTransform: () => {},
    fillRect: () => {},
    fillText: (text: string, x: number, y: number) => {
      drawn.push({ text, x, y, font: context.font });
    },
    measureText: (text: string) => {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(context.font)?.[1]) || 32;
      return { width: Array.from(text).length * size * 0.55 };
    },
  };
  return context;
}

function fakeCanvas() {
  const canvas: Record<string, any> = {
    width: 0,
    height: 0,
    getContext: () => context,
  };
  const context = fakeContext();
  return canvas;
}

function initRenderer() {
  if (initialized) return;
  initialized = true;
  CanvasTextRenderer.init({
    platform: { createCanvas: () => fakeCanvas() },
    renderer: { mode: "canvas" },
    pixelRatio: 1,
  } as any);
}

function renderLines(nodeProps: Record<string, any>) {
  initRenderer();
  drawn.length = 0;
  renderColor++;
  const fontSize = nodeProps.fontSize ?? 32;
  CanvasTextRenderer.renderText({
    text: String(nodeProps.text ?? ""),
    fontFamily: "sans-serif",
    fontStyle: "normal",
    fontSize,
    textAlign: nodeProps.textAlign ?? "left",
    maxLines: nodeProps.maxLines ?? 0,
    lineHeight: nodeProps.lineHeight ?? 1.2,
    maxWidth: nodeProps.maxWidth ?? 0,
    maxHeight: nodeProps.maxHeight ?? 0,
    wordBreak: nodeProps.wordBreak ?? "break-word",
    overflowSuffix: nodeProps.overflowSuffix ?? "…",
    letterSpacing: nodeProps.letterSpacing ?? 0,
    verticalAlign: "top",
    contain: "none",
    color: renderColor,
  } as any);
  return drawn.map(call => {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(call.font)?.[1]) || fontSize;
    const width = Array.from(call.text).length * size * 0.55;
    const originX = nodeProps.x ?? 0;
    return {
      text: call.text,
      left: originX + call.x,
      right: originX + call.x + width,
      center: originX + call.x + width / 2,
    };
  });
}

const disposals: (() => void)[] = [];
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  graphics.nodes.length = 0;
});

async function mountLabel(props: Record<string, any>) {
  const { TvText } = await import("../../src/tv-solid/runtime");
  const before = graphics.nodes.length;
  let root!: Node;
  createRoot(dispose => {
    disposals.push(dispose);
    root = createComponent(TvText, props) as unknown as Node;
  });
  const node = graphics.nodes.slice(before).find(entry => entry.kind === "text") ?? root;
  return node;
}

function expectCentred(
  lines: { text: string; left: number; right: number; center: number }[],
  centre: number,
) {
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines) {
    expect(Math.abs(line.center - centre), `${line.text} @ ${line.center}`).toBeLessThan(1.6);
  }
}

const glyph = (size: number, text: string) =>
  Array.from(text).length * size * 0.55;

describe("drawn subtitle line alignment", () => {
  const cues = [
    ["two-line", "I didn't hear you come in.\nYou never do, do you?"],
    [
      "three-line",
      "I didn't hear you come in.\nYou never do, do you?\nNot once in ten years.",
    ],
    [
      "wrapped",
      "I didn't hear you come in, and I have been sitting in this room every evening waiting for someone to say something about the weather or the walls or anything at all.",
    ],
  ] as const;

  it("centres every line of a two-line, three-line and wrapped cue", async () => {
    for (const [name, cue] of cues) {
      for (const size of [24, 36, 54]) {
        const node = await mountLabel({
          x: 28,
          y: 14,
          w: 1424,
          align: "center",
          size,
          font: "Onest600",
          lineheight: 1.32,
          maxwidth: 1424,
          maxlines: 3,
          content: cue,
        });
        const lines = renderLines(node.props);
        const unique = new Set(lines.map(line => Math.round(line.left)));
        if (name !== "wrapped" || lines.length > 1)
          expect(unique.size, `${name} ${size} draws uneven lines`).toBeGreaterThan(1);
        expectCentred(lines, 28 + 1424 / 2);
        if (name === "two-line") expect(lines).toHaveLength(2);
        if (name === "three-line") expect(lines).toHaveLength(3);
      }
    }
  });

  it("keeps box and all nine outline layers aligned with the text", async () => {
    const { overlayCaptionStyle } = await import(
      "../../src/tv-solid/remote/player/caption-backing"
    );
    for (const [name, cue] of cues) {
      for (const background of ["rgba(0, 0, 0, 0.8)", "#00000000"]) {
        const style = overlayCaptionStyle({ fontScale: 1, backgroundColor: background });
        const layers = [];
        for (const layer of style.layers) {
          const node = await mountLabel({
            x: 28 + layer.x * style.fontSize,
            y: 14 + layer.y * style.fontSize,
            w: 1424,
            align: "center",
            size: style.fontSize,
            font: "Onest600",
            lineheight: 1.32,
            maxwidth: 1424,
            maxlines: 3,
            content: cue,
          });
          const lines = renderLines(node.props);
          expectCentred(lines, 28 + layer.x * style.fontSize + 1424 / 2);
          layers.push({ layer, lines });
        }
        expect(layers).toHaveLength(background === "#00000000" ? 9 : 1);
        const textLayer = layers.at(-1)!;
        for (const entry of layers) {
          expect(entry.lines).toHaveLength(textLayer.lines.length);
          entry.lines.forEach((line, index) => {
            const expected =
              textLayer.lines[index].center +
              (entry.layer.x - textLayer.layer.x) * style.fontSize;
            expect(
              Math.abs(line.center - expected),
              `${name} ${background} layer ${entry.layer.x},${entry.layer.y} line ${index}`,
            ).toBeLessThan(1.6);
          });
        }
      }
    }
  });

  it("aligns every line to the box edge for right-aligned labels", async () => {
    const node = await mountLabel({
      x: 100,
      w: 900,
      align: "right",
      size: 36,
      font: "Onest600",
      lineheight: 1.32,
      maxwidth: 900,
      maxlines: 3,
      content: cues[0][1],
    });
    const lines = renderLines(node.props);
    expect(lines).toHaveLength(2);
    for (const line of lines)
      expect(Math.abs(line.right - (100 + 900))).toBeLessThan(1.6);
  });

  it("forwards label alignment through Label to the drawn text node", async () => {
    const { Label } = await import("../../src/tv-solid/remote/visuals");
    const before = graphics.nodes.length;
    createRoot(dispose => {
      disposals.push(dispose);
      createComponent(Label, {
        x: 28,
        y: 14,
        w: 1424,
        align: "center",
        size: 36,
        font: "Onest600",
        lineheight: 1.32,
        maxwidth: 1424,
        maxlines: 3,
        content: cues[0][1],
      });
    });
    const node = graphics.nodes.slice(before).find(entry => entry.kind === "text")!;
    const lines = renderLines(node.props);
    expect(lines).toHaveLength(2);
    expectCentred(lines, 28 + 1424 / 2);
  });

  it("places the Roku native label box so every aligned line keeps the shared centre or edge", async () => {
    const { rokuTextPlacement } = await import("../../src/tv-solid/platform/roku-text-placement");
    for (const maxLines of [1, 3]) {
      for (const align of ["left", "center", "right"] as const) {
        const measurement = rokuTextPlacement({ width: 1424, textWidth: 700, maxLines, align });
        expect(measurement.labelWidth).toBe(1432);
        const centre = measurement.offsetX + measurement.labelWidth / 2;
        const right = measurement.offsetX + measurement.labelWidth;
        if (align === "left") expect(measurement.offsetX).toBe(0);
        if (align === "center") expect(Math.abs(centre - 1424 / 2)).toBeLessThan(0.5);
        if (align === "right") expect(right).toBe(1424);
      }
    }
    const auto = rokuTextPlacement({ textWidth: 600, maxLines: 3, align: "center" });
    expect(Math.abs(auto.offsetX + auto.labelWidth / 2 - 300)).toBeLessThan(0.5);
    expect(rokuTextPlacement({ width: 3000, textWidth: 700, maxLines: 3, align: "center" }).labelWidth).toBe(1920);
  });

  it("measures unequal line widths so the centre check cannot pass trivially", () => {
    const lines = cues[0][1].split("\n");
    expect(Math.abs(glyph(36, lines[0]) - glyph(36, lines[1]))).toBeGreaterThan(20);
  });
});
