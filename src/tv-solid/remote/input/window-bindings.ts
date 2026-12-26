import type { Accessor } from "solid-js";
import type { Overlay, Screen } from "../app-types";
import type { TvTextInputEvent } from "./text";

/** The root registers this disposer at the same point as its other host effects. */
export function installWindowInputs(options: {
  keyboard: (event: KeyboardEvent) => void; screen: Accessor<Screen>; overlay: Accessor<Overlay | undefined>;
  handleIdleInput?: () => boolean;
  textInput?: (event: TvTextInputEvent) => void;
  loading: Accessor<boolean>; error: Accessor<string>; pair: () => Promise<void>; create: () => void; changeServer?: () => void; hasCreate?: () => boolean;
  next: {advance: () => Promise<void>; dismiss: () => void};
  playerPanel?: (x: number, y: number) => void | (() => void);
  cancelHold: () => void; cancelCountdown: () => void; visible: (value: boolean) => void; wake: () => void; fail: (error: unknown) => void;
}) {
  const {keyboard: input, screen, overlay, loading, error, pair: beginPairing, visible: setHeroVisible, wake: reloadIdleImages, fail} = options;
  const {advance: advanceEpisode, dismiss: dismissNext} = options.next;
  const cancelHold = options.cancelHold;
  const handleIdleInput = options.handleIdleInput ?? (() => false);
  let suppressWelcomeClick = false;
  let releasePanel: (() => void) | undefined;
  const stopPanel = () => { releasePanel?.(); releasePanel = undefined; };
  const textInput = (event: Event) => {
    // A hardware text event is still a wake press: consume it rather than
    // letting it type into the page behind the saver.
    if (handleIdleInput()) { event.preventDefault(); return; }
    options.textInput?.(event as unknown as TvTextInputEvent);
  };
  const pointer = (event: PointerEvent) => {
    options.cancelCountdown();
    if (handleIdleInput()) {
      // The click that follows this pointerdown must not start pairing on the
      // welcome screen. Remember it for the one click that belongs to it.
      suppressWelcomeClick = true;
      event.preventDefault();
      return;
    }
    suppressWelcomeClick = false;
    const kind = overlay()?.kind;
    if (kind !== "next" && kind !== "tracks" && kind !== "subtitle-timing" && kind !== "episodes") return;
    const bounds = document.getElementById("app")?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * 1920 / bounds.width;
    const y = (event.clientY - bounds.top) * 1080 / bounds.height;
    if (kind !== "next") {
      stopPanel();
      const release = options.playerPanel?.(x, y);
      if (release) releasePanel = release;
      return;
    }
    if (y >= 493 && y <= 565 && x >= 1040 && x <= 1824) {
      if (x <= 1468) void advanceEpisode().catch(fail);
      else if (x >= 1484) dismissNext();
    }
  };
  const cancelCountdown = () => options.cancelCountdown();
  const welcomeClick = (event: MouseEvent) => {
    if (suppressWelcomeClick) {
      suppressWelcomeClick = false;
      event.preventDefault();
      return;
    }
    if (screen() !== "welcome" || loading() || error() || overlay() ||
        document.documentElement.dataset.tvStartup === "failed" || event.button !== 0) return;
    const canvas = document.querySelector<HTMLCanvasElement>("#app canvas");
    const bounds = canvas?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * 1920 / bounds.width;
    const y = (event.clientY - bounds.top) * 1080 / bounds.height;
    if (x >= 780 && x <= 1140 && y >= 584 && y <= 656) {
      event.preventDefault(); void beginPairing();
    } else if (x >= 780 && x <= 1140 && y >= 676 && y <= 748) {
      event.preventDefault();
      if (options.hasCreate ? options.hasCreate() : true) options.create();
      else options.changeServer?.();
    } else if (options.changeServer && x >= 780 && x <= 1140 && y >= 768 && y <= 840) {
      event.preventDefault(); options.changeServer();
    }
  };
  window.addEventListener("pointerdown", pointer);
  window.addEventListener("pointerup", stopPanel);
  window.addEventListener("pointercancel", stopPanel);
  window.addEventListener("blur", stopPanel);
  window.addEventListener("click", welcomeClick);
  window.addEventListener("touchstart", cancelCountdown);
  let hiddenAt = 0,
    awayAt = Date.now();
  const visibility = () => {
    const visible = document.visibilityState === "visible";
    setHeroVisible(visible);
    if (!visible) {
      stopPanel();
      hiddenAt = Date.now();
    } else if (hiddenAt && Date.now() - hiddenAt > 5_000) {
      hiddenAt = 0;
      reloadIdleImages();
    }
  };
  const away = () => {
    awayAt = Date.now();
  };
  const back = () => {
    if (Date.now() - awayAt > 30_000) reloadIdleImages();
    awayAt = Date.now();
  };
  window.addEventListener("blur", cancelHold);
  window.addEventListener("blur", away);
  window.addEventListener("focus", back);
  window.addEventListener("keydown", input, true);
  window.addEventListener("viptvtextinput", textInput);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    window.removeEventListener("pointerdown", pointer);
    window.removeEventListener("pointerup", stopPanel);
    window.removeEventListener("pointercancel", stopPanel);
    window.removeEventListener("blur", stopPanel);
    stopPanel();
    window.removeEventListener("click", welcomeClick);
    window.removeEventListener("touchstart", cancelCountdown);
    window.removeEventListener("keydown", input, true);
    window.removeEventListener("viptvtextinput", textInput);
    window.removeEventListener("blur", cancelHold);
    window.removeEventListener("blur", away);
    window.removeEventListener("focus", back);
    document.removeEventListener("visibilitychange", visibility);
    cancelHold();
  };
}
