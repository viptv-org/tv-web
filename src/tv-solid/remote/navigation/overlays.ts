import type { Accessor, Setter } from "solid-js";
import type { Overlay } from "../app-types";
import { itemCanFocus, timingSelection } from "../player/timing-overlay";

export function createOverlayNavigation(options: {
  selection: {index: Accessor<number>; set: Setter<number>};
  tracks: {index: Accessor<number>; set: Setter<number>};
  calibration: {value: Accessor<number>; set: Setter<number>; preview: (value: number) => void};
  keyboard: Setter<number>;
  sources: (dx: number, dy: number) => void;
  closeChoice?: () => void;
  avatar: (value: Extract<Overlay, { kind: "avatar" }>, dx: number, dy: number) => void;
}) {
  const {index: choice, set: setChoice} = options.selection;
  const {index: trackColumn, set: setTrackColumn} = options.tracks;
  const {value: calibrationValue, set: setCalibrationValue, preview: applyScreenInset} = options.calibration;
  const {keyboard: setKey, sources: navigateSources} = options;
  let lastTrackColumn = 1;
  const trackRows = [0, 0, 0];
  return (value: Overlay, dx: number, dy: number) => {
    if (
      (value.kind === "choices" || value.kind === "confirm") &&
      value.profile
    ) {
      const avatar = value.items.findIndex((item) => item.id === "avatar"),
        right = value.items
          .map((_, index) => index)
          .filter((index) => index !== avatar);
      if (dx < 0 && avatar >= 0) setChoice(avatar);
      else if (dx > 0) setChoice(right[0] ?? avatar);
      else if (dy) {
        const index = right.indexOf(choice());
        setChoice(
          right[Math.max(0, Math.min(right.length - 1, index + dy))] ??
            avatar,
        );
      }
      return;
    }
    if (value.kind === "choices" && value.id === "subtitle-settings-choice" && dx < 0) {
      options.closeChoice?.();
      return;
    }
    if (value.kind === "next") {
      if (dx) setChoice(i => Math.max(0, Math.min(1, i + dx)));
      return;
    }
    if (value.kind === "episodes") { value.move(dx, dy); return; }
    if (value.kind === "subtitle-timing") {
      const at = choice();
      if (dx && at < 2) return value.press(at, dx);
      value.cancel();
      setChoice(timingSelection(at, dx, dy, value.state));
      return;
    }
    if (value.kind === "tracks") {
      const at = trackColumn();
      const row = choice();
      const movable = (column: number) => (value.columns[column]?.items ?? []).flatMap((item, index) => itemCanFocus(item) ? [index] : []);
      if (at === 4) {
        if (dy > 0) { setTrackColumn(lastTrackColumn); setChoice(trackRows[lastTrackColumn]); }
        return;
      }
      if (at === 3) {
        if (dy < 0) { setTrackColumn(lastTrackColumn); setChoice(trackRows[lastTrackColumn]); }
        if (dx) setChoice(Math.max(0, Math.min(value.footer.length - 1, row + dx)));
        return;
      }
      const rows = movable(at);
      const ordinal = Math.max(0, rows.indexOf(row));
      trackRows[at] = row;
      lastTrackColumn = at;
      if (dx) {
        const next = at + dx;
        if (next < 0 || next >= value.columns.length || !movable(next).length) return;
        setTrackColumn(next);
        setChoice(movable(next)[Math.min(ordinal, movable(next).length - 1)]);
      } else if (dy < 0 && ordinal === 0) {
        setTrackColumn(4); setChoice(0);
      } else if (dy > 0 && ordinal >= rows.length - 1) {
        setTrackColumn(3); setChoice(0);
      } else if (dy && rows.length) {
        setChoice(rows[ordinal + dy] ?? rows[0]);
      }
      return;
    }
    if (value.kind === "sources") { navigateSources(dx, dy); return; }
    if (value.kind === "avatar") { options.avatar(value, dx, dy); return; }
    if (value.kind === "calibration") {
      if (dx) {
        const next = Math.max(
          value.min,
          Math.min(value.max, calibrationValue() + dx),
        );
        setCalibrationValue(next);
        applyScreenInset(next);
      }
      return;
    }
    if (value.kind === "text") {
      setKey((i) =>
        Math.max(
          0,
          Math.min(
            value.numeric ? 11 : 47,
            i + dx + dy * (value.numeric ? 3 : 6),
          ),
        ),
      );
    } else
      setChoice((i) =>
        Math.max(0, Math.min(value.items.length - 1, i + dy)),
      );
  };
}
