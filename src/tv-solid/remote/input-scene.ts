import { batch, type Accessor } from "solid-js";
import { liveKeepsToday, liveNoSourceActions } from "./liveEmpty";
import { isCatalogScreen, type Overlay } from "./app-types";
import type { LiveScene } from "./live-scene";
import type { PagingScene } from "./paging-scene";
import type { LandingScene } from "./landing-scene";

/** The D-pad: which controller owns the press, in one order.
 *
 * Every screen with its own focus model registers one controller, and `move`
 * decides between them by the pair (screen, zone) — never by guessing from the
 * zone alone, because `content` means four different things on four screens.
 * The navigation bar is the exception: it is a zone on every screen, so it is
 * resolved here rather than in a controller.
 */
export function createMoveScene(options: {
  screen: Accessor<string>;
  zone: Accessor<string>;
  setZone: (value: string) => void;
  setColumn: (value: number | ((value: number) => number)) => void;
  overlay: Accessor<Overlay | undefined>;
  openingSource: Accessor<unknown>;
  notReady: Accessor<boolean>;
  choice: Accessor<number>;
  setChoice: (value: number | ((value: number) => number)) => void;
  error: Accessor<string>;
  loading: Accessor<boolean>;
  countdown: { cancel: () => void };
  paging: Pick<PagingScene, "channelPending" | "cancelFocus">;
  landing: Pick<LandingScene, "press" | "drop">;
  liveScene: Pick<LiveScene, "focusSpread"> & { spread: Accessor<string>; viewer: Accessor<unknown>; recovery: Accessor<unknown[]> };
  restartHeroCycling: () => void;
  revealEndedControls: () => boolean;
  rememberContentFocus: () => void;
  rememberDetailFocus: () => void;
  setPairingFocused: (value: boolean) => void;
  pairingChoices?: () => number;
  navs: Accessor<readonly { id: string }[]>;
  contentFocus: { resolve: (row: never) => number };
  contentRow: () => never;
  libraryControlCount: () => number;
  navigateOverlay: (overlay: Overlay, dx: number, dy: number) => void | (() => void);
  playerNavigation: { move: (dx: number, dy: number) => void };
  navigateProfiles: (dx: number, dy: number) => void;
  navigateSetup: (dx: number, dy: number) => void;
  welcomeChoices: () => number;
  navigateSettings: (dx: number, dy: number) => void;
  navigateDetail: (dx: number, dy: number) => boolean;
  navigateCalendar: (dx: number, dy: number) => void;
  navigateHero: (dx: number, dy: number, screen: string) => void;
  navigateHomeRows: (dx: number, dy: number) => void;
  navigateSearch: (dx: number, dy: number) => boolean;
  navigateLive: (dx: number, dy: number) => boolean;
  enterCollection?: () => boolean;
  navigateContent: (dx: number, dy: number) => void;
}) {
  function move(dx: number, dy: number, event?: KeyboardEvent): void | (() => void) {
    options.landing.drop();
    options.rememberContentFocus();
    options.rememberDetailFocus();
    options.paging.channelPending.set(undefined);
    if (options.screen() === "pairing") {
      const choices = options.pairingChoices?.() ?? 1;
      if (choices > 1 && dx) {
        options.setColumn(i => Math.max(0, Math.min(choices - 1, Math.min(i, choices - 1) + dx)));
      }
      options.setPairingFocused(true);
      return;
    }
    if (options.screen() === "signed-in") {
      // The confirmation exposes a single focusable acknowledgement; Left and
      // Right still move the reported focus for remote parity without acting.
      if (dx) options.setColumn(i => Math.max(0, Math.min(1, i + dx)));
      return;
    }
    if (options.error()) return;
    // The picker is terminal while the chosen stream opens.
    const dialog = options.overlay();
    if (options.openingSource() && !(dialog?.kind === "choices" && dialog.id === "sound-recovery")) return;
    if (options.revealEndedControls()) return;
    options.paging.cancelFocus();
    options.restartHeroCycling();
    if (options.loading() && options.screen() === "welcome") return;
    if (dialog) return options.navigateOverlay(dialog, dx, dy);
    if (options.screen() === "welcome") {
      options.setColumn(i => Math.max(0, Math.min(options.welcomeChoices() - 1, Math.min(i, options.welcomeChoices() - 1) + (dy || dx))));
      return;
    }
    if (options.screen() === "setup") { options.navigateSetup(dx, dy); return; }
    if (options.screen() === "player") {
      if (options.notReady()) {
        if (dx) options.setChoice(i => Math.max(0, Math.min(2, i + dx)));
        return;
      }
      options.playerNavigation.move(dx, dy); return;
    }
    if (options.screen() === "profiles") { options.navigateProfiles(dx, dy); return; }
    options.landing.press(dx, dy, event);
  }

  function route(dx: number, dy: number): void {
    if (options.zone() === "nav") {
      options.setColumn(i => Math.max(0, Math.min(options.navs().length - 1, i + dx)));
      if (dy > 0) {
        // The empty and failed Live forms own the whole page: Down enters them
        // only when there is an action to land on (LIVE-EMPTY-01, -05, -14).
        if (options.screen() === "live" && !liveKeepsToday(options.liveScene.spread() as never)) {
          const actions = options.liveScene.spread() === "no-source"
            ? liveNoSourceActions(options.liveScene.viewer() as never)
            : options.liveScene.recovery();
          if (actions.length) { options.setZone("live-empty"); options.setColumn(0); }
          return;
        }
        if (options.screen() === "live") { options.liveScene.focusSpread(); return; }
        if (options.enterCollection?.()) return;
        options.setColumn(isCatalogScreen(options.screen())
          ? options.contentFocus.resolve(options.contentRow() as never)
          : 0);
        options.setZone(
          options.screen() === "home" || options.screen() === "detail" ? "hero"
            : options.screen() === "settings" ? "settings-nav"
              : options.screen() === "calendar" ? "calendar-days"
                : options.screen() === "search" ? "keyboard"
                  : options.screen() === "library" && options.libraryControlCount() ? "library-controls"
                    : "content",
        );
      }
      return;
    }
    if (options.screen() === "settings") { options.navigateSettings(dx, dy); return; }
    if (options.screen() === "detail" && options.navigateDetail(dx, dy)) return;
    if (options.screen() === "calendar") { options.navigateCalendar(dx, dy); return; }
    if (options.zone() === "hero") { options.navigateHero(dx, dy, options.screen()); return; }
    if (options.screen() === "home" && options.zone() === "rows") { options.navigateHomeRows(dx, dy); return; }
    if (options.screen() === "search" && options.navigateSearch(dx, dy)) return;
    if (options.screen() === "live" && options.navigateLive(dx, dy)) return;
    options.navigateContent(dx, dy);
  }
  return { move, route };
}

/** The on-screen keyboard and the hardware text path.
 *
 * One rule: the same key index means the same thing whether the keyboard is
 * drawn over a text prompt or under the search field, so the two paths share
 * `completeTextInput` and differ only in where the text goes.
 */
export function createKeyboardScene(options: {
  overlay: Accessor<Overlay | undefined>;
  text: Accessor<string>;
  setText: (value: string | ((value: string) => string)) => void;
  key: Accessor<number>;
  search: Accessor<string>;
  updateSearch: (value: string, immediate?: boolean) => void;
  keyboardCharacters: Accessor<readonly string[]>;
  setKeyboardUpper: (value: (value: boolean) => boolean) => void;
  setKeyboardSymbols: (value: (value: boolean) => boolean) => void;
  setZone: (value: string) => void;
  setColumn: (value: number) => void;
  run: (work: () => Promise<void>) => Promise<void>;
  dismissOverlay: () => void;
}) {
  function completeTextInput(isOverlay: boolean): void {
    const modal = options.overlay();
    if (isOverlay && modal?.kind === "text") void options.run(() => modal.submit(options.text()));
    else { options.setZone("content"); options.setColumn(0); }
  }

  function keyboardActivate(isOverlay: boolean): void {
    const index = options.key();
    const modal = options.overlay();
    if (isOverlay && modal?.kind === "text" && modal.numeric) {
      if (index === 11) void options.run(() => modal.submit(options.text()));
      else if (index === 9) options.setText(value => value.slice(0, -1));
      else options.setText(value => (value + (index === 10 ? "0" : String(index + 1))).slice(0, 8));
      return;
    }
    if (index === 42) { options.setKeyboardUpper(value => !value); return; }
    if (index === 45) { options.setKeyboardSymbols(value => !value); return; }
    if (index === 46) { completeTextInput(isOverlay); return; }
    if (index === 47) {
      if (isOverlay) options.dismissOverlay();
      else options.updateSearch("");
      return;
    }
    const value = isOverlay ? options.text() : options.search();
    const next =
      index < 42 ? value + options.keyboardCharacters()[index]
        : index === 43 ? value + " "
          : index === 44 ? Array.from(value).slice(0, -1).join("")
            : value;
    if (isOverlay) options.setText(next.slice(0, 2048));
    else options.updateSearch(next);
  }

  return { completeTextInput, keyboardActivate };
}

/** The screen's raw key bindings.
 *
 * Every direction lets the idle saver eat the press first, so no key can
 * dismiss the saver *and* move underneath it. Enter is the only handler with a
 * second rule: a key *repeat* must not re-arm the 700 ms hold timer, which is
 * why the repeat check sits after the saver and before the hold.
 */
export function createRootInput(options: {
  countdown: { cancel: () => void };
  handleIdleInput: () => boolean;
  move: (dx: number, dy: number, event?: KeyboardEvent) => void | (() => void);
  landing: Pick<LandingScene, "drop">;
  back: () => Promise<void>;
  menu: () => void;
  fail: (error: unknown) => void;
  revealEndedControls: () => boolean;
  restartHeroCycling: () => void;
  playerNavigation: { cancel: () => void };
  overlay: Accessor<Overlay | undefined>;
  choice?: Accessor<number>;
  passOverlay: () => void;
  manualSourceSelection: () => void;
  press: () => unknown;
}) {
  let directionalTimer: ReturnType<typeof setTimeout> | undefined;
  let directionalGesture = 0;
  const cancelDirection = () => { directionalGesture++; clearTimeout(directionalTimer); };
  const arrow = (dx: number, dy: number) => (event?: KeyboardEvent) => batch(() => {
    if (options.handleIdleInput()) return;
    options.passOverlay();
    const modal = options.overlay();
    if (modal?.kind !== "tracks" && modal?.kind !== "episodes") return options.move(dx, dy, event);
    if (event?.repeat) return;
    cancelDirection();
    const gesture = directionalGesture;
    options.move(dx, dy, event);
    const repeat = () => {
      if (gesture !== directionalGesture || options.overlay() !== modal || document.visibilityState === "hidden") return;
      options.move(dx, dy);
      directionalTimer = setTimeout(repeat, 100);
    };
    directionalTimer = setTimeout(repeat, 400);
    return () => { if (gesture === directionalGesture) cancelDirection(); };
  });
  return {
    left: arrow(-1, 0),
    right: arrow(1, 0),
    cancelDirection,
    up: arrow(0, -1),
    down: arrow(0, 1),
    back(event?: KeyboardEvent) {
      if (event?.repeat) return;
      cancelDirection();
      options.landing.drop();
      options.countdown.cancel();
      if (options.handleIdleInput()) return;
      options.passOverlay();
      const modal = options.overlay();
      if (modal?.kind === "tracks" || modal?.kind === "subtitle-timing" || modal?.kind === "episodes") {
        return () => {
          if (options.overlay() !== modal) return;
          if (event?.key === "Escape") modal.close();
          else void options.back().catch(options.fail);
        };
      }
      void options.back().catch(options.fail);
    },
    menu() {
      cancelDirection();
      options.landing.drop();
      options.playerNavigation.cancel();
      options.countdown.cancel();
      if (options.handleIdleInput()) return;
      options.passOverlay();
      options.menu();
    },
    enter(event?: KeyboardEvent) {
      cancelDirection();
      options.landing.drop();
      options.playerNavigation.cancel();
      if (options.revealEndedControls()) return undefined;
      if (options.handleIdleInput()) return;
      // A held Enter auto-repeats; only the first keydown arms the hold timer, so
      // repeats must not reset it or the 700ms menu never fires.
      if (event?.repeat) return undefined;
      options.restartHeroCycling();
      const modal = options.overlay();
      if (modal?.kind === "subtitle-timing") return modal.press(options.choice?.() ?? 0);
      if (modal?.kind === "sources") options.manualSourceSelection();
      return options.press();
    },
  };
}
