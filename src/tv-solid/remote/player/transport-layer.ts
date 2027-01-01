import { createEffect, createRenderEffect, onCleanup } from "solid-js";
import { textScale } from "../../runtime";
import { screenInset } from "../display";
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

export function TransportLayer(props: {
  selected: number;
  playing: boolean;
  live?: boolean;
  tools: readonly PlayerTool[];
}) {
  const host = document.getElementById("app");
  if (!host) return null;
  const layer = document.createElement("div");
  layer.className = "tv-transport";
  layer.setAttribute("role", "toolbar");
  layer.setAttribute("aria-label", "Playback");
  const row: ReturnType<typeof chip>[] = [];
  function resize() {
    const scale = Math.min(window.innerWidth / FRAME.width, window.innerHeight / FRAME.height);
    // On fractional scales Chrome 85 resamples a promoted label, softening its text and icon.
    const dpr = window.devicePixelRatio || 1;
    const aligned = screenInset() === 0 && scale > 0 && Number.isInteger(scale * dpr) &&
      Number.isInteger(window.innerWidth * dpr / 2) && Number.isInteger(window.innerHeight * dpr / 2);
    layer.classList.toggle("tv-aligned", aligned);
    const y = LAYOUT.controlRow - (transportSize - 56) / 2 - FRAME.height / 2;
    layer.style.transform = `scale(${scale}) translate(${-FRAME.width / 2}px,${y}px)`;
  }
  createRenderEffect(resize);
  window.addEventListener("resize", resize);
  host.appendChild(layer);
  createEffect(() => {
    layer.style.fontSize = 23 * textScale() + "px";
  });
  createEffect(() => {
    const tools = props.tools;
    const selected = props.selected;
    const live = props.live === true;
    // Switching off a transition mid-press snaps the whole row to its endpoint.
    layer.classList.toggle("tv-still", reducedMotion());
    const count = live ? tools.length : tools.length + 1;
    while (row.length < count) row.push(chip(layer));
    while (row.length > count) layer.removeChild(row.pop()!.root);
    if (!live) {
      row[0].update("primary", props.playing ? "Pause" : "Play", props.playing ? "pause" : "play", LAYOUT.inset, selected === 0);
    }
    tools.forEach((tool, index) => {
      const glyph = tool.id === "aspect" ? (tool.icon === "fill" ? "fill" : "player-fit") : "player-" + tool.id;
      const slot = live ? index : index + 1;
      row[slot].update(tool.id, tool.label, glyph, tool.x, selected === slot);
    });
  });
  onCleanup(() => {
    window.removeEventListener("resize", resize);
    if (layer.parentNode === host) host.removeChild(layer);
  });
  return null;
}
