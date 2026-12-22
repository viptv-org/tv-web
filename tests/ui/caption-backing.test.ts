import { createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAPTION_OUTLINE_EM,
  CAPTION_OVERLAY_STEPS,
  captionBacking,
  captionCssColor,
  captionOutlineOffsets,
  captionOutlineShadows,
  overlayCaptionStyle,
  parseCaptionColor,
  resolveCaptionAppearance,
} from "../../src/tv-solid/remote/player/caption-backing";
import {
  appliedCaptionAppearance,
  applyCaptionAppearance,
  browserCaptionDeclarations,
} from "../../src/tv-solid/remote/player/caption-appearance";

const none = ["#00000000", "#FFFFFF00", "transparent", "rgba(0,0,0,0)", "", "not-a-colour", "red;}body{display:none"];
const boxes: [string, string][] = [
  ["#000000CC", "rgba(0, 0, 0, 0.8)"],
  ["#000000", "rgba(0, 0, 0, 1)"],
  ["rgba(11,11,12,.78)", "rgba(11, 11, 12, 0.78)"],
  ["#FFFFFF80", "rgba(255, 255, 255, 0.502)"],
];

afterEach(() => {
  delete (globalThis as any).__viptvApplyCaptionAppearance;
  document.getElementById("tv-caption-style")?.remove();
});

describe("shared caption backing decision", () => {
  it("treats a transparent or unreadable background as an outline", () => {
    none.forEach(value => expect(captionBacking(value), value).toEqual({ kind: "outline" }));
  });

  it("treats a visible readable background as a box", () => {
    boxes.forEach(([value, css]) => {
      const backing = captionBacking(value);
      expect(backing.kind, value).toBe("box");
      if (backing.kind === "box") expect(captionCssColor(backing.color), value).toBe(css);
    });
  });

  it("parses css hex, alpha and named colours and rejects other text", () => {
    expect(parseCaptionColor("#ABC")).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parseCaptionColor("#abcd")).toEqual({ r: 170, g: 187, b: 204, a: 221 / 255 });
    expect(parseCaptionColor("#11223380")).toEqual({ r: 17, g: 34, b: 51, a: 128 / 255 });
    expect(parseCaptionColor("red")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCaptionColor("rgb(1, 2, 3)")).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(parseCaptionColor("rgba(1,2,3,50%)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    ["", "#12", "#GGGGGG", "rgb(1,2)", "not-a-colour", "url(x)"].forEach(value => expect(parseCaptionColor(value), value).toBeNull());
  });

  it("resolves appearance over preferences with the same defaults", () => {
    const resolved = resolveCaptionAppearance(undefined, undefined);
    expect(resolved.fontScale).toBe(1);
    expect(captionCssColor(resolved.textColor)).toBe("rgba(255, 255, 255, 1)");
    expect(resolved.backing.kind).toBe("outline");
    const boxed = resolveCaptionAppearance({ background_color: "#000000CC", font_scale: 1.25 }, { subtitle_background_color: "#00000000", subtitle_font_scale: 0.75 });
    expect(boxed.fontScale).toBe(1.25);
    expect(boxed.backing.kind).toBe("box");
  });
});

describe("browser cue rule", () => {
  it("rings outlined text on every side with unblurred black shadows and cancels the browser box", () => {
    const css = browserCaptionDeclarations(undefined, undefined);
    expect(css).toContain("background-color: transparent");
    expect(css).not.toContain("background-color: rgba");
    const ring = css.split("text-shadow: ")[1].split(",").map(shadow => shadow.trim().split(/\s+/));
    expect(ring).toHaveLength(16);
    expect(ring.every(parts => parts.length === 4 && parts[2] === "0" && parts[3] === "#000")).toBe(true);
    const offsets = ring.map(parts => [Number(parts[0].replace(/em$/, "")), Number(parts[1].replace(/em$/, ""))]);
    offsets.forEach(([x, y]) => expect(Math.hypot(x, y)).toBeCloseTo(CAPTION_OUTLINE_EM, 3));
    expect(offsets.reduce((sum, [x]) => sum + x, 0)).toBeCloseTo(0, 6);
    expect(offsets.reduce((sum, [, y]) => sum + y, 0)).toBeCloseTo(0, 6);
  });

  it("draws the box and no outline for every box colour", () => {
    boxes.forEach(([value, css]) => {
      const rule = browserCaptionDeclarations({ background_color: value } as any, undefined);
      expect(rule, value).toContain(`background-color: ${css}`);
      expect(rule, value).not.toContain("text-shadow");
    });
  });

  it("treats every transparent or unreadable background as an outline and injects no css", () => {
    none.forEach(value => {
      const rule = browserCaptionDeclarations({ background_color: value, text_color: "not-a-colour", font_scale: 1.25 } as any, undefined);
      expect(rule, value).toContain("background-color: transparent");
      expect(rule, value).toContain("text-shadow:");
      expect(rule, value).toContain("color: rgba(255, 255, 255, 1)");
      expect(rule, value).not.toContain("display:none");
      expect(rule, value).not.toContain("url(");
      expect(rule, value).not.toContain("red;");
    });
  });

  it("keeps size clamped and scaled", () => {
    expect(browserCaptionDeclarations({ font_scale: 1.25 } as any, undefined)).toContain("font-size: 2.75vw");
    expect(browserCaptionDeclarations({ font_scale: 99 } as any, undefined)).toContain("font-size: 4.4vw");
    expect(browserCaptionDeclarations({ font_scale: Number.NaN } as any, undefined)).toContain("font-size: 2.2vw");
  });

  it("installs the same rule in the video style element", () => {
    createRoot(dispose => {
      applyCaptionAppearance({ background_color: "#00000000" } as any, undefined);
      const style = document.getElementById("tv-caption-style");
      expect(style?.textContent).toBe(`#tv-video::cue { ${browserCaptionDeclarations({ background_color: "#00000000" } as any, undefined)}; }`);
      expect(style?.textContent).toContain("text-shadow:");
      dispose();
    });
  });
});

describe("native caption appearance", () => {
  it("passes an outline as no box and a box as its validated colour", () => {
    expect(appliedCaptionAppearance({ background_color: "not-a-colour" } as any, undefined)).toMatchObject({
      font_scale: 1,
      text_color: "rgba(255, 255, 255, 1)",
      background_color: "#00000000",
    });
    expect(appliedCaptionAppearance({ background_color: "#000000CC", font_scale: 1.25 } as any, undefined)).toMatchObject({
      font_scale: 1.25,
      background_color: "rgba(0, 0, 0, 0.8)",
    });
  });

  it("hands the resolved appearance to the native host instead of a css rule", () => {
    const host = vi.fn();
    (globalThis as any).__viptvApplyCaptionAppearance = host;
    applyCaptionAppearance({ background_color: "#00000000", text_color: "#FFFF00", font_scale: 0.8 } as any, undefined);
    expect(host).toHaveBeenCalledWith({ font_scale: 0.8, text_color: "rgba(255, 255, 0, 1)", background_color: "#00000000" });
    expect(document.getElementById("tv-caption-style")).toBeNull();
  });
});

describe("drawn caption overlay", () => {
  it("draws an outline ring of 5% of the text size at small and large sizes", () => {
    for (const scale of [0.5, 0.8, 1, 1.5, 2]) {
      const style = overlayCaptionStyle({ fontScale: scale, backgroundColor: "transparent" });
      expect(style.boxColor).toBeUndefined();
      expect(style.layers).toHaveLength(CAPTION_OVERLAY_STEPS + 1);
      const outlines = style.layers.filter(layer => layer.outline);
      expect(outlines).toHaveLength(CAPTION_OVERLAY_STEPS);
      outlines.forEach(({ x, y }) => expect(Math.hypot(x, y)).toBeCloseTo(CAPTION_OUTLINE_EM, 3));
      expect(style.layers.at(-1)).toEqual({ x: 0, y: 0, outline: false });
    }
  });

  it("draws the box and no outline when backed by a box colour", () => {
    const style = overlayCaptionStyle({ fontScale: 1, backgroundColor: "rgba(0, 0, 0, 0.8)" });
    expect(style.boxColor).toBe("rgba(0, 0, 0, 0.8)");
    expect(style.layers).toEqual([{ x: 0, y: 0, outline: false }]);
  });

  it("keeps the outline when the background is unreadable or fully transparent", () => {
    for (const value of none) {
      const style = overlayCaptionStyle({ backgroundColor: value, fontScale: 1 });
      expect(style.boxColor, value).toBeUndefined();
      expect(style.layers, value).toHaveLength(CAPTION_OVERLAY_STEPS + 1);
    }
  });

  it("shares one outline ring radius with the browser rule", () => {
    const shadows = captionOutlineShadows().split(", ").map(shadow => shadow.split(" ").slice(0, 2).map(value => Number(value.replace(/em$/, ""))));
    const offsets = captionOutlineOffsets(1, 16);
    expect(offsets).toEqual(shadows.map(([x, y]) => ({ x, y })));
    expect(captionOutlineOffsets(1)).toHaveLength(CAPTION_OVERLAY_STEPS);
  });
});
