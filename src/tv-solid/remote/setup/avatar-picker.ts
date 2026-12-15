import { avatarCount, avatarWorldIndex, avatarWorlds, DEFAULT_AVATAR, isCatalogAvatar, type AvatarChoice } from "./avatar-catalog";

export const PICKER_COLUMNS = 6;
export const PICKER_ROWS = 3;
export const PICKER_PAGE = PICKER_COLUMNS * PICKER_ROWS;

export type PagerAction = "previous" | "next" | "skip" | "done";
export type PickerRegion = "chips" | "grid" | "pager";

export interface PickerState {
  world: number;
  page: number;
  region: PickerRegion;
  cell: number;
  pager: number;
  selected?: AvatarChoice;
  marked: AvatarChoice;
  actions: readonly PagerAction[];
}

export type PickerResult =
  | { kind: "moved"; state: PickerState }
  | { kind: "picked"; state: PickerState; avatar: AvatarChoice }
  | { kind: "skip" | "done"; state: PickerState };

export const pickerHeader = () => `${avatarCount} avatars. Pick a world, then pick your character.`;
export const pageCount = (world: number) => Math.max(1, Math.ceil((avatarWorlds[world]?.images.length ?? 0) / PICKER_PAGE));
export const pageSize = (world: number, page: number) =>
  Math.max(0, Math.min(PICKER_PAGE, (avatarWorlds[world]?.images.length ?? 0) - page * PICKER_PAGE));
export const pagerLabel = (state: PickerState) =>
  `${avatarWorlds[state.world]?.name ?? ""} · ${state.page + 1} / ${pageCount(state.world)}`;
export const cellChoice = (state: PickerState, cell = state.cell): AvatarChoice => ({
  style: avatarWorlds[state.world]!.style,
  choice: state.page * PICKER_PAGE + cell + 1,
});

export function openPicker(selected: AvatarChoice | undefined, actions: readonly PagerAction[]): PickerState {
  const marked = isCatalogAvatar(selected) ? selected : DEFAULT_AVATAR;
  const world = Math.max(0, avatarWorldIndex(marked.style));
  const index = marked.choice - 1;
  return {
    world,
    page: Math.floor(index / PICKER_PAGE),
    region: "grid",
    cell: index % PICKER_PAGE,
    pager: actions.indexOf("next"),
    selected: isCatalogAvatar(selected) ? selected : undefined,
    marked,
    actions,
  };
}

const wrapPage = (world: number, page: number) => (page + pageCount(world)) % pageCount(world);

function landInRow(world: number, page: number, row: number, column: number) {
  return Math.min(row * PICKER_COLUMNS + column, pageSize(world, page) - 1);
}

function cellOnPage(state: PickerState, world: number, page: number) {
  const marked = state.marked;
  if (avatarWorlds[world]?.style === marked.style) {
    const index = marked.choice - 1;
    if (Math.floor(index / PICKER_PAGE) === page) return index % PICKER_PAGE;
  }
  return 0;
}

function turnPage(state: PickerState, step: number): PickerState {
  const page = wrapPage(state.world, state.page + step);
  return { ...state, page, cell: Math.min(state.cell, pageSize(state.world, page) - 1) };
}

export function movePicker(state: PickerState, dx: number, dy: number): PickerState {
  if (state.region === "chips") {
    if (dy > 0) return { ...state, region: "grid", cell: cellOnPage(state, state.world, state.page) };
    if (!dx) return state;
    const world = Math.max(0, Math.min(avatarWorlds.length - 1, state.world + dx));
    if (world === state.world) return state;
    const page = avatarWorlds[world]!.style === state.marked.style ? Math.floor((state.marked.choice - 1) / PICKER_PAGE) : 0;
    return { ...state, world, page, cell: cellOnPage(state, world, page) };
  }
  if (state.region === "pager") {
    if (dy < 0) {
      const size = pageSize(state.world, state.page);
      const lastRow = Math.floor((size - 1) / PICKER_COLUMNS);
      return { ...state, region: "grid", cell: landInRow(state.world, state.page, lastRow, 0) };
    }
    if (!dx) return state;
    return { ...state, pager: Math.max(0, Math.min(state.actions.length - 1, state.pager + dx)) };
  }
  const size = pageSize(state.world, state.page);
  const row = Math.floor(state.cell / PICKER_COLUMNS);
  const column = state.cell % PICKER_COLUMNS;
  const lastRow = Math.floor((size - 1) / PICKER_COLUMNS);
  if (dx < 0) {
    if (column > 0) return { ...state, cell: state.cell - 1 };
    const page = wrapPage(state.world, state.page - 1);
    return { ...state, page, cell: landInRow(state.world, page, row, PICKER_COLUMNS - 1) };
  }
  if (dx > 0) {
    if (column < PICKER_COLUMNS - 1 && state.cell + 1 < size) return { ...state, cell: state.cell + 1 };
    const page = wrapPage(state.world, state.page + 1);
    return { ...state, page, cell: landInRow(state.world, page, row, 0) };
  }
  if (dy < 0) {
    if (row === 0) return { ...state, region: "chips" };
    return { ...state, cell: state.cell - PICKER_COLUMNS };
  }
  if (dy > 0) {
    if (row >= lastRow) return { ...state, region: "pager", pager: Math.max(0, state.actions.indexOf("next")) };
    return { ...state, cell: Math.min(size - 1, state.cell + PICKER_COLUMNS) };
  }
  return state;
}

export function activatePicker(state: PickerState): PickerResult {
  if (state.region === "chips") return { kind: "moved", state: movePicker(state, 0, 1) };
  if (state.region === "grid") {
    const avatar = cellChoice(state);
    return { kind: "picked", avatar, state: { ...state, selected: avatar, marked: avatar } };
  }
  const action = state.actions[state.pager];
  if (action === "previous") return { kind: "moved", state: turnPage(state, -1) };
  if (action === "next") return { kind: "moved", state: turnPage(state, 1) };
  return { kind: action ?? "done", state };
}

export function chipWindow(widths: readonly number[], focused: number, view: number, gap: number) {
  const offsets: number[] = [];
  let x = 0;
  for (const width of widths) { offsets.push(x); x += width + gap; }
  const total = Math.max(0, x - gap);
  const center = (offsets[focused] ?? 0) + (widths[focused] ?? 0) / 2;
  const offset = Math.round(Math.max(0, Math.min(Math.max(0, total - view), center - view / 2)));
  return { offsets, offset, fadeLeft: offset > 0, fadeRight: offset < total - view - 1 };
}
