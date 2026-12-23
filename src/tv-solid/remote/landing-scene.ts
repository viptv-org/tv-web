import { batch, createSignal, type Accessor } from "solid-js";
import { suppressKeyUntilRelease } from "@solidtv/solid/primitives";
import { isCatalogScreen } from "./app-types";

const PAGE_CONTROLS: Record<string, readonly string[]> = {
  home: ["nav", "hero"],
  live: ["nav", "live-groups"],
  library: ["nav", "library-controls"],
  calendar: ["nav", "calendar-days"],
  search: ["nav", "keyboard", "search-retry", "search-channel-retry"],
  detail: ["hero", "seasons"],
  settings: ["settings-nav"],
};
const CATALOG_CONTROLS = ["nav", "filters"];
const CONTENT_ON_THE_RIGHT = ["keyboard", "settings-nav", "calendar-days"];
const GROWS_TO_THE_RIGHT = ["filters"];
const NOTHING_BELOW = ["keyboard", "settings-nav"];

interface Arrow { dx: number; dy: number; event?: KeyboardEvent }
interface Place { zone: string; column: number }

interface Wait {
  signal: AbortSignal;
  screen: string;
  start: string;
  replaces: boolean;
  kept?: Arrow & { inside: boolean };
}

export interface Arrival {
  moved: () => boolean;
  land: (place?: () => void) => void;
  end: () => void;
}

export function createLandingScene(options: {
  screen: Accessor<string>;
  zone: Accessor<string>;
  setZone: (value: string) => void;
  column: Accessor<number>;
  setColumn: (value: number) => void;
  position: () => string;
  count: (zone: string) => number;
  drawn: (control: string) => boolean;
  pageControl: () => Place;
  paging: () => boolean;
  covered: () => boolean;
  route: (dx: number, dy: number) => void;
}) {
  const [wait, setWait] = createSignal<Wait>();
  let lastArrow: Arrow | undefined;

  const active = () => { const current = wait(); return current?.signal.aborted ? undefined : current; };
  const retire = (arrival: Wait) => { setWait(current => current === arrival ? undefined : current); };

  const isControl = (zone: string) =>
    (isCatalogScreen(options.screen()) ? CATALOG_CONTROLS : PAGE_CONTROLS[options.screen()] ?? []).includes(zone);

  function pointsAtContent(zone: string, { dx, dy }: Arrow): boolean {
    return dy > 0 ? !NOTHING_BELOW.includes(zone) : dx > 0 && [...CONTENT_ON_THE_RIGHT, ...GROWS_TO_THE_RIGHT].includes(zone);
  }

  function focus(place: Place): void {
    batch(() => { options.setZone(place.zone); options.setColumn(place.column); });
  }

  function moveIf(arrow: Arrow, accepted: () => boolean): boolean {
    const origin = { zone: options.zone(), column: options.column() }, before = options.position();
    return batch(() => {
      options.route(arrow.dx, arrow.dy);
      if (options.position() === before) return false;
      if (accepted()) return true;
      focus(origin);
      return false;
    });
  }

  function press(dx: number, dy: number, event?: KeyboardEvent): void {
    const arrow = lastArrow = { dx, dy, event };
    const current = active();
    if (!current) { options.route(dx, dy); return; }
    const missing = (zone: string) => isControl(zone) ? !options.drawn(zone) : current.replaces || !options.count(zone);
    const from = options.zone(), control = options.pageControl();
    if (missing(from)) {
      if (dy < 0 || (dx < 0 && CONTENT_ON_THE_RIGHT.includes(control.zone))) focus(control);
      else current.kept = { ...arrow, inside: true };
      return;
    }
    if (moveIf(arrow, () => !missing(options.zone()))) return;
    if (active() !== current || options.paging() || !pointsAtContent(from, arrow)) return;
    if (dx > 0 && GROWS_TO_THE_RIGHT.includes(from) && options.count(from) > 1) return;
    if (from === "nav" && control.zone !== "nav") focus(control);
    else current.kept = { ...arrow, inside: false };
  }

  function land(arrival: Wait, place: () => void): void {
    if (active() !== arrival) return;
    retire(arrival);
    const from = options.zone(), before = options.position();
    const kept = options.covered() || options.screen() !== arrival.screen ? undefined : arrival.kept;
    const enters = from === "nav" && !!kept;
    const stays = before !== arrival.start && isControl(from) && options.drawn(from) && !enters;
    if (!stays) place();
    if (lastArrow?.event &&
      (kept || options.position() !== before || (isControl(from) && pointsAtContent(from, lastArrow))))
      suppressKeyUntilRelease(lastArrow.event);
    const zone = options.zone();
    if (!kept || !pointsAtContent(zone, kept) || (!isControl(zone) && (kept.inside || zone !== from))) return;
    const entered = moveIf(kept, () => options.zone() === zone || options.count(options.zone()) > 0);
    if (!entered && stays) place();
  }

  function begin(signal: AbortSignal, replaces = false): Arrival {
    const arrival: Wait = { signal, screen: options.screen(), start: options.position(), replaces };
    setWait(arrival);
    signal.addEventListener("abort", () => retire(arrival), { once: true });
    return {
      moved: () => options.position() !== arrival.start,
      land: (place = () => {}) => land(arrival, place),
      end: () => retire(arrival),
    };
  }

  return {
    begin, press,
    waiting: () => !!active(),
    drop: () => { const current = wait(); if (current) current.kept = undefined; },
  };
}

export type LandingScene = ReturnType<typeof createLandingScene>;
