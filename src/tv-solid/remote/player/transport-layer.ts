import { createEffect, onCleanup } from "solid-js";
import { textScale } from "../../runtime";
import { FRAME, LAYOUT } from "../layout";
import { reducedMotion } from "../motion";
import { expandedWidth, transportSize, type PlayerTool } from "../player-chrome";
import { iconPath } from "../visuals";

const svgNS = "http://www.w3.org/2000/svg";

function chip(parent: HTMLElement) {
  const root = document.createElement("div");
  const capsule = document.createElement("div");
  const label = document.createElement("span");
  const icon = document.createElementNS(svgNS, "svg");
  const path = document.createElementNS(svgNS, "path");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.appendChild(path);
  root.setAttribute("role", "button");
  root.className = "tv-tool";
  capsule.appendChild(label);
  root.appendChild(capsule);
  root.appendChild(icon);
  parent.appendChild(root);
  let priorId = "", priorName = "", priorGlyph = "", priorX = -1, priorFocus: boolean | undefined;
  function update(id: string, name: string, glyph: string, x: number, focused: boolean) {
    if (id !== priorId) {
      const fixed = id === "next" || id === "skip";
      root.classList.toggle("tv-fixed", fixed);
      root.style.setProperty("--tv-tool-width", expandedWidth(id) + "px");
      priorId = id;
    }
    if (priorX !== x) {
      root.style.transform = "translateX(" + x + "px)";
      priorX = x;
    }
    if (name !== priorName) {
      label.textContent = name;
      root.setAttribute("aria-label", name);
      priorName = name;
    }
    if (priorGlyph !== glyph) {
      path.setAttribute("d", iconPath(glyph));
      icon.classList.toggle("tv-play", glyph === "play");
      priorGlyph = glyph;
    }
    if (priorFocus !== focused) {
      root.classList.toggle("tv-focused", focused);
      root.setAttribute("aria-current", String(focused));
      priorFocus = focused;
    }
  }
  return { root, update };
}

function droppedFrames(video: HTMLVideoElement | null) {
  try {
    return video?.getVideoPlaybackQuality?.().droppedVideoFrames ?? 0;
  } catch {
    return 0;
  }
}

export function TransportLayer(props: {
  selected: number;
  playing: boolean;
  tools: readonly PlayerTool[];
}) {
  const host = document.getElementById("app");
  if (!host) return null;
  const video = document.getElementById("tv-video") as HTMLVideoElement | null;
  let drops = droppedFrames(video);
  let lastMove = 0;
  let lastChoice = props.selected;
  let holdStill = false;
  const layer = document.createElement("div");
  layer.className = "tv-transport";
  layer.setAttribute("role", "toolbar");
  layer.setAttribute("aria-label", "Playback");
  const row: ReturnType<typeof chip>[] = [];
  function resize() {
    const scale = Math.min(window.innerWidth / FRAME.width, window.innerHeight / FRAME.height);
    const y = LAYOUT.controlRow - (transportSize - 56) / 2 - FRAME.height / 2;
    layer.style.transform = `scale(${scale}) translate(${-FRAME.width / 2}px,${y}px)`;
  }
  resize();
  window.addEventListener("resize", resize);
  host.appendChild(layer);
  createEffect(() => {
    layer.style.fontSize = 23 * textScale() + "px";
  });
  createEffect(() => {
    const tools = props.tools;
    const selected = props.selected;
    if (selected !== lastChoice) {
      const now = performance.now();
      const current = droppedFrames(video);
      holdStill = now - lastMove < 400 && (holdStill || current > drops);
      lastChoice = selected;
      lastMove = now;
      drops = current;
    }
    layer.classList.toggle("tv-still", reducedMotion() || holdStill);
    while (row.length < tools.length + 1) row.push(chip(layer));
    while (row.length > tools.length + 1) layer.removeChild(row.pop()!.root);
    row[0].update("primary", props.playing ? "Pause" : "Play", props.playing ? "pause" : "play", LAYOUT.inset, selected === 0);
    tools.forEach((tool, index) => {
      const glyph = tool.id === "aspect" ? (tool.icon === "fill" ? "fill" : "player-fit") : "player-" + tool.id;
      row[index + 1].update(tool.id, tool.label, glyph, tool.x, selected === index + 1);
    });
  });
  onCleanup(() => {
    window.removeEventListener("resize", resize);
    if (layer.parentNode === host) host.removeChild(layer);
  });
  return null;
}
