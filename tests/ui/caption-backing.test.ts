import { createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAPTION_OVERLAY_STEPS,
  CAPTION_OUTLINE_EM,
  CAPTION_SHADOW_EM,
  browserCueLine,
  captionBacking,
  captionCssColor,
  captionEdge,
  captionLift,
  captionOutlineOffsets,
  captionOutlineShadows,
  captionShadow,
  MAX_CAPTION_LIFT,
  overlayCaptionStyle,
  parseCaptionColor,
  resolveCaptionAppearance,
} from "../../src/tv-solid/remote/player/caption-backing";
import {
  appliedCaptionAppearance,
  bindCaptionAppearance,
  browserCaptionDeclarations,
  placeBrowserCues,
} from "../../src/tv-solid/remote/player/caption-appearance";

const none = ["#00000000", "#00FFFFFF", "transparent", "rgba(0,0,0,0)", "", "not-a-colour", "red;}body{display:none"];
const boxes: [string, string][] = [
  ["#CC000000", "rgba(0, 0, 0, 0.8)"],
  ["#BF000000", "rgba(0, 0, 0, 0.749)"],
  ["#80000000", "rgba(0, 0, 0, 0.502)"],
  ["#000000", "rgba(0, 0, 0, 1)"],
  ["rgba(11,11,12,.78)", "rgba(11, 11, 12, 0.78)"],
  ["#80FFFFFF", "rgba(255, 255, 255, 0.502)"],
];

afterEach(() => {
  delete (globalThis as any).__viptvApplyCaptionAppearance;
  document.getElementById("tv-caption-style")?.remove();
  document.getElementById("tv-video")?.remove();
});

describe("shared caption backing decision", () => {
  it("treats a transparent or unreadable background as no box", () => {
    none.forEach(value => expect(captionBacking(value), value).toEqual({ kind: "none" }));
  });

  it("treats a visible readable background as a box", () => {
    boxes.forEach(([value, css]) => {
      const backing = captionBacking(value);
      expect(backing.kind, value).toBe("box");
      if (backing.kind === "box") expect(captionCssColor(backing.color), value).toBe(css);
    });
  });

  it("reads eight-digit profile and control colours as #AARRGGBB", () => {
    expect(parseCaptionColor("#BF000000")).toEqual({ r: 0, g: 0, b: 0, a: 191 / 255 });
    expect(parseCaptionColor("#CC000000")).toEqual({ r: 0, g: 0, b: 0, a: 204 / 255 });
    expect(parseCaptionColor("#000000CC")).toEqual({ r: 0, g: 0, b: 204, a: 0 });
    expect(parseCaptionColor("#FF123456")).toEqual({ r: 18, g: 52, b: 86, a: 1 });
    const roundTrip = parseCaptionColor(captionCssColor({ r: 18, g: 52, b: 86, a: 0.75 }))!;
    expect(roundTrip).toEqual({ r: 18, g: 52, b: 86, a: 0.75 });
  });

  it("parses hex, alpha, named and functional colours and rejects other text", () => {
    expect(parseCaptionColor("#ABC")).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parseCaptionColor("#abcd")).toEqual({ r: 187, g: 204, b: 221, a: 170 / 255 });
    expect(parseCaptionColor("#11223380")).toEqual({ r: 34, g: 51, b: 128, a: 17 / 255 });
    expect(parseCaptionColor("red")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCaptionColor("rgb(1, 2, 3)")).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(parseCaptionColor("rgba(1,2,3,50%)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    ["", "#12", "#GGGGGG", "rgb(1,2)", "not-a-colour", "url(x)"].forEach(value => expect(parseCaptionColor(value), value).toBeNull());
  });

  it("resolves auto as an outline without a box and no edge with one", () => {
    expect(captionEdge(undefined, false)).toBe("outline");
    expect(captionEdge("auto", false)).toBe("outline");
    expect(captionEdge("auto", true)).toBe("none");
    expect(captionEdge("glow", true)).toBe("none");
    expect(captionEdge(" outline ", true)).toBe("outline");
    expect(captionEdge("shadow", false)).toBe("shadow");
    expect(captionEdge("none", false)).toBe("none");
  });

  it("resolves lift as a bounded share of the player height", () => {
    expect([undefined, null, NaN, "bad", -5, 0, 10, 15, 20, 40, 90].map(captionLift)).toEqual([
      0, 0, 0, 0, 0, 0, .1, .15, .2, .4, MAX_CAPTION_LIFT / 100,
    ]);
  });

  it("resolves appearance over preferences with the same defaults", () => {
    const resolved = resolveCaptionAppearance(undefined, undefined);
    expect(resolved.fontScale).toBe(1);
    expect(captionCssColor(resolved.textColor)).toBe("rgba(255, 255, 255, 1)");
    expect(resolved.backing.kind).toBe("none");
    expect(resolved.edge).toBe("outline");
    expect(resolved.lift).toBe(0);
    const boxed = resolveCaptionAppearance({ background_color: "#CC000000", font_scale: 1.25 }, { subtitle_background_color: "#00000000", subtitle_font_scale: 0.75 });
    expect(boxed.fontScale).toBe(1.25);
    expect(boxed.backing.kind).toBe("box");
    expect(boxed.edge).toBe("none");
    const styled = resolveCaptionAppearance(
      { edge_style: "shadow", lift: 20 },
      { subtitle_edge_style: "none", subtitle_lift: 10, subtitle_text_color: "#FFE16B" },
    );
    expect(captionCssColor(styled.textColor)).toBe("rgba(255, 225, 107, 1)");
    expect(styled.edge).toBe("shadow");
    expect(styled.lift).toBe(.2);
    const preferred = resolveCaptionAppearance(undefined, { subtitle_edge_style: "outline", subtitle_background_color: "#BF000000", subtitle_lift: 10 });
    expect(preferred.edge).toBe("outline");
    expect(preferred.lift).toBe(.1);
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

  it("draws the box and no edge for every default box colour", () => {
    boxes.forEach(([value, css]) => {
      const rule = browserCaptionDeclarations({ background_color: value } as any, undefined);
      expect(rule, value).toContain(`background-color: ${css}`);
      expect(rule, value).not.toContain("text-shadow");
    });
  });

  it("draws the chosen edge with and without a box", () => {
    expect(browserCaptionDeclarations({ edge_style: "shadow" } as any, undefined))
      .toContain(`text-shadow: ${CAPTION_SHADOW_EM}em ${CAPTION_SHADOW_EM}em ${CAPTION_SHADOW_EM}em #000`);
    expect(browserCaptionDeclarations({ edge_style: "none" } as any, undefined)).not.toContain("text-shadow");
    const boxedOutline = browserCaptionDeclarations({ edge_style: "outline", background_color: "#CC000000" } as any, undefined);
    expect(boxedOutline).toContain("background-color: rgba(0, 0, 0, 0.8)");
    expect(boxedOutline).toContain("text-shadow: ");
    const boxedShadow = browserCaptionDeclarations({ edge_style: "shadow", background_color: "#CC000000" } as any, undefined);
    expect(boxedShadow).toContain("background-color: rgba(0, 0, 0, 0.8)");
    expect(boxedShadow).toContain(`text-shadow: ${captionShadow()}`);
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
      bindCaptionAppearance(() => ({ background_color: "#00000000" } as any), () => undefined, () => 0);
      const style = document.getElementById("tv-caption-style");
      expect(style?.textContent).toBe(`#tv-video::cue { ${browserCaptionDeclarations({ background_color: "#00000000" } as any, undefined)}; }`);
      expect(style?.textContent).toContain("text-shadow:");
      dispose();
    });
  });
});

describe("browser cue position", () => {
  it("keeps the browser place with no lift and no controls, and snaps raised and high lifts", () => {
    expect(browserCueLine(undefined, undefined, 0)).toBeNull();
    expect(browserCueLine({ edge_style: "outline" }, undefined, 0)).toBeNull();
    expect(browserCueLine({ lift: 10 } as any, undefined, 0)).toBe(-3);
    expect(browserCueLine({ lift: 20 } as any, undefined, 0)).toBe(-5);
    expect(browserCueLine({ lift: 40 } as any, undefined, 0)).toBe(-10);
  });

  it("clears the controls and the subtitle panel without leaving the screen", () => {
    const controls = (1080 - 846) / 1080;
    expect(browserCueLine(undefined, undefined, controls)).toBe(-6);
    expect(browserCueLine({ lift: 20 } as any, undefined, controls)).toBe(-6);
    expect(browserCueLine({ lift: 40 } as any, undefined, controls)).toBe(-10);
    expect(browserCueLine(undefined, undefined, 0.5)).toBe(-11);
    expect(browserCueLine({ font_scale: 2, lift: 40 } as any, undefined, 0.5)).toBe(-6);
  });

  it("moves only cues whose own line is automatic and restores them", () => {
    const auto = { line: "auto" } as { line: number | string; viptvLifted?: boolean };
    const placed = { line: 5 } as { line: number | string; viptvLifted?: boolean };
    const later = { line: "auto" } as { line: number | string; viptvLifted?: boolean };
    let cueChange: (() => void) | undefined;
    let addTrack: ((event: { track: any }) => void) | undefined;
    const track = {
      cues: [auto, placed], activeCues: [auto, placed],
      addEventListener: (type: string, listener: () => void) => { if (type === "cuechange") cueChange = listener; },
    };
    const nextTrack = {
      cues: [later], activeCues: [later],
      addEventListener: (type: string, listener: () => void) => { if (type === "cuechange") cueChange = listener; },
    };
    const tracks: any[] = [track];
    const video = {
      textTracks: Object.assign(tracks, {
        addEventListener: (type: string, listener: (event: { track: any }) => void) => { if (type === "addtrack") addTrack = listener; },
      }),
    };
    placeBrowserCues(video as any, -3);
    expect(auto.line).toBe(-3);
    expect(placed.line).toBe(5);
    tracks.push(nextTrack);
    addTrack?.({ track: nextTrack });
    expect(later.line).toBe(-3);
    const fresh = { line: "auto" } as { line: number | string; viptvLifted?: boolean };
    nextTrack.cues = [later, fresh];
    nextTrack.activeCues = [later, fresh];
    cueChange?.();
    expect(fresh.line).toBe(-3);
    placeBrowserCues(video as any, null);
    expect([auto.line, later.line, fresh.line]).toEqual(["auto", "auto", "auto"]);
    expect(placed.line).toBe(5);
    placeBrowserCues(video as any, -2);
    expect([auto.line, later.line, fresh.line]).toEqual([-2, -2, -2]);
    expect(placed.line).toBe(5);
  });

  it("re-adds an active cue when its line changes so the browser repaints it", () => {
    const cue = { line: "auto", startTime: 0, endTime: 5 } as { line: number | string; viptvLifted?: boolean; startTime: number; endTime: number };
    const removeCue = vi.fn();
    const addCue = vi.fn();
    const track = { cues: [cue], activeCues: [cue], removeCue, addCue };
    const video = {
      currentTime: 1,
      textTracks: Object.assign([track] as any, { addEventListener: () => {} }),
    };
    placeBrowserCues(video as any, -3);
    expect(cue.line).toBe(-3);
    expect([removeCue.mock.calls.length, addCue.mock.calls.length]).toEqual([1, 1]);
    placeBrowserCues(video as any, -5);
    expect(cue.line).toBe(-5);
    expect([removeCue.mock.calls.length, addCue.mock.calls.length]).toEqual([2, 2]);
    video.currentTime = 7;
    placeBrowserCues(video as any, null);
    expect(cue.line).toBe("auto");
    expect([removeCue.mock.calls.length, addCue.mock.calls.length]).toEqual([2, 2]);
    video.currentTime = 1;
    placeBrowserCues(video as any, -3);
    expect(cue.line).toBe(-3);
    expect([removeCue.mock.calls.length, addCue.mock.calls.length]).toEqual([3, 3]);
  });

  it("leaves an unchanged update alone and only touches active and near cues on a controls toggle", () => {
    const stats = { reads: 0, writes: 0, indexes: 0 };
    const values: (number | string)[] = [];
    const raw = Array.from({ length: 2000 }, (_, index) => {
      const start = index * 2;
      let line: number | string = "auto";
      values.push(line);
      const cue: any = {
        startTime: start,
        endTime: start + 1.5,
        viptvLifted: false,
        get line() { stats.reads++; return line; },
        set line(value: number | string) { stats.writes++; line = value; values[index] = value; },
      };
      const startTime = cue.startTime;
      const endTime = cue.endTime;
      Object.defineProperty(cue, "startTime", { get() { stats.reads++; return startTime; } });
      Object.defineProperty(cue, "endTime", { get() { stats.reads++; return endTime; } });
      return cue;
    });
    const cues = new Proxy(raw, {
      get(target, key, receiver) {
        if (typeof key === "string" && /^\d+$/.test(key)) stats.indexes++;
        return Reflect.get(target, key, receiver);
      },
    });
    const active = [raw[1500]];
    const track = {
      cues, activeCues: active,
      addCue: vi.fn(), removeCue: vi.fn(), addEventListener: vi.fn(),
    };
    const video = {
      currentTime: 3000,
      textTracks: Object.assign([track] as any, { addEventListener: () => {} }),
    };
    placeBrowserCues(video as any, -6);
    expect(values[1500]).toBe(-6);
    expect(values[1501]).toBe(-6);
    expect(values[1531]).toBe("auto");
    stats.reads = 0; stats.writes = 0; stats.indexes = 0;
    placeBrowserCues(video as any, -6);
    expect(stats).toEqual({ reads: 0, writes: 0, indexes: 0 });
    placeBrowserCues(video as any, null);
    expect(values[1500]).toBe("auto");
    expect(values[1530]).toBe("auto");
    expect(values[1531]).toBe("auto");
    expect(stats).toEqual({ reads: 135, writes: 31, indexes: 42 });
  });

  it("hands the cue line to the player video on the same style update", () => {
    const auto = { line: "auto" } as { line: number | string };
    const track = { cues: [auto], activeCues: [auto] };
    const video = document.createElement("div");
    video.id = "tv-video";
    Object.defineProperty(video, "textTracks", { value: Object.assign([track] as any, { addEventListener: () => {} }) });
    document.body.append(video);
    createRoot(dispose => {
      bindCaptionAppearance(() => ({ edge_style: "shadow", lift: 20 } as any), () => undefined, () => 0);
      expect(auto.line).toBe(-5);
      dispose();
    });
  });
});

describe("native caption appearance", () => {
  it("passes the resolved edge and lift as well as colour, box and size", () => {
    expect(appliedCaptionAppearance({ background_color: "not-a-colour" } as any, undefined)).toMatchObject({
      font_scale: 1,
      text_color: "rgba(255, 255, 255, 1)",
      background_color: "#00000000",
      edge_style: "outline",
      lift: 0,
    });
    expect(appliedCaptionAppearance({ background_color: "#CC000000", font_scale: 1.25, edge_style: "shadow", lift: 20 } as any, undefined)).toMatchObject({
      font_scale: 1.25,
      background_color: "rgba(0, 0, 0, 0.8)",
      edge_style: "shadow",
      lift: 20,
    });
  });

  it("hands the resolved appearance to the native host instead of a css rule", () => {
    const host = vi.fn();
    (globalThis as any).__viptvApplyCaptionAppearance = host;
    bindCaptionAppearance(() => ({ background_color: "#00000000", text_color: "#FFFF00", font_scale: 0.8 }), () => undefined, () => 0);
    expect(host).toHaveBeenCalledWith({
      font_scale: 0.8,
      text_color: "rgba(255, 255, 0, 1)",
      background_color: "#00000000",
      edge_style: "outline",
      lift: 0,
    });
    expect(document.getElementById("tv-caption-style")).toBeNull();
  });
});

describe("drawn caption overlay", () => {
  it("draws an outline ring of 5% of the text size at small and large sizes", () => {
    for (const scale of [0.5, 0.8, 1, 1.5, 2]) {
      const style = overlayCaptionStyle({ fontScale: scale, backgroundColor: "transparent" });
      expect(style.boxColor).toBeUndefined();
      expect(style.layers).toHaveLength(CAPTION_OVERLAY_STEPS + 1);
      const outlines = style.layers.filter(layer => layer.kind === "outline");
      expect(outlines).toHaveLength(CAPTION_OVERLAY_STEPS);
      outlines.forEach(({ x, y }) => expect(Math.hypot(x, y)).toBeCloseTo(CAPTION_OUTLINE_EM, 3));
      expect(style.layers.at(-1)).toEqual({ x: 0, y: 0, kind: "text" });
    }
  });

  it("draws a shadow below and to the right, and draws nothing for None", () => {
    const shadow = overlayCaptionStyle({ fontScale: 1, edgeStyle: "shadow" });
    expect(shadow.edge).toBe("shadow");
    expect(shadow.layers).toEqual([
      { x: CAPTION_SHADOW_EM, y: CAPTION_SHADOW_EM, kind: "shadow" },
      { x: 0, y: 0, kind: "text" },
    ]);
    const boxed = overlayCaptionStyle({ fontScale: 1, backgroundColor: "rgba(0, 0, 0, 0.8)", edgeStyle: "shadow" });
    expect(boxed.boxColor).toBe("rgba(0, 0, 0, 0.8)");
    expect(boxed.layers).toHaveLength(2);
    expect(overlayCaptionStyle({ edgeStyle: "none" }).layers).toEqual([{ x: 0, y: 0, kind: "text" }]);
  });

  it("draws the box and no outline when backed by a box colour and no edge is chosen", () => {
    const style = overlayCaptionStyle({ fontScale: 1, backgroundColor: "rgba(0, 0, 0, 0.8)" });
    expect(style.boxColor).toBe("rgba(0, 0, 0, 0.8)");
    expect(style.layers).toEqual([{ x: 0, y: 0, kind: "text" }]);
  });

  it("keeps the outline when the background is unreadable or fully transparent", () => {
    for (const value of none) {
      const style = overlayCaptionStyle({ backgroundColor: value, fontScale: 1 });
      expect(style.boxColor, value).toBeUndefined();
      expect(style.layers, value).toHaveLength(CAPTION_OVERLAY_STEPS + 1);
    }
  });

  it("keeps lift bounded in the overlay style", () => {
    expect([undefined, -0.2, 0.1, 0.2, 0.4, 0.9, Number.NaN].map(lift => overlayCaptionStyle({ lift }).lift))
      .toEqual([0, 0, 0.1, 0.2, 0.4, 0.4, 0]);
  });

  it("shares one outline ring radius with the browser rule", () => {
    const shadows = captionOutlineShadows().split(", ").map(shadow => shadow.split(" ").slice(0, 2).map(value => Number(value.replace(/em$/, ""))));
    const offsets = captionOutlineOffsets(1, 16);
    expect(offsets).toEqual(shadows.map(([x, y]) => ({ x, y })));
    expect(captionOutlineOffsets(1)).toHaveLength(CAPTION_OVERLAY_STEPS);
  });
});
