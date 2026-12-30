import { FRAME } from "./layout";

interface ProgressLayer {
  moveTo: (left: number) => void;
  play: (startWidth: number, endWidth: number, duration: number, color: string) => void;
  dispose: () => void;
}

// The CSS box includes letterboxing and may differ from the backing resolution.
export function heroProgressLayer(x: number, y: number, width: number, height: number): ProgressLayer | undefined {
  const canvas = document.querySelector<HTMLCanvasElement>("#app > canvas");
  if (!canvas || !canvas.parentElement || typeof canvas.animate !== "function" ||
      !Number.isFinite(x) || !Number.isFinite(y)) return;
  const fill = document.createElement("div");
  fill.setAttribute("aria-hidden", "true");
  fill.id = "tv-hero-progress";
  Object.assign(fill.style, {
    position: "fixed", pointerEvents: "none", transformOrigin: "left center",
    willChange: "transform",
  });
  const place = () => {
    const box = canvas.getBoundingClientRect();
    const sx = box.width / FRAME.width, sy = box.height / FRAME.height;
    fill.style.left = box.left + x * sx + "px";
    fill.style.top = box.top + y * sy + "px";
    fill.style.width = width * sx + "px";
    fill.style.height = height * sy + "px";
  };
  place();
  canvas.parentElement.appendChild(fill);
  window.addEventListener("resize", place);
  let animation: Animation | undefined;
  return {
    moveTo(left) {
      if (left === x) return;
      x = left;
      place();
    },
    play(from, to, duration, color) {
      animation?.cancel();
      fill.style.backgroundColor = color;
      animation = fill.animate(
        [{ transform: `scaleX(${from / width})` }, { transform: `scaleX(${to / width})` }],
        { duration, easing: "linear", fill: "both" },
      );
    },
    dispose() {
      window.removeEventListener("resize", place);
      animation?.cancel();
      fill.remove();
    },
  };
}
