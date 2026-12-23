import { batch, createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import type { Control, LibraryPage, LibraryQuery } from "../types";
import type { DialogActions } from "../feature-ports";
import type { LandingScene } from "../landing-scene";

export function createLibraryControls(options: {
  current: Accessor<LibraryPage | undefined>;
  read: (values: LibraryQuery, signal: AbortSignal) => Promise<LibraryPage>;
  adopt: (page: LibraryPage) => void;
  restart: () => AbortSignal;
  loading: Setter<boolean>;
  landing: Pick<LandingScene, "begin">;
  dialogs: Pick<DialogActions, "open" | "close">;
  selection: {current: Accessor<number>; set: Setter<number>};
}) {
  const {current: library} = options;
  const {open: openOverlay, close: closeOverlay} = options.dialogs;
  const {current: choice, set: setChoice} = options.selection;
  const [asked, setAsked] = createSignal<LibraryQuery>();
  const query = () => asked() ?? library()?.query;
  const libraryType = createMemo(() =>
    library()?.controls?.find((c) => c.id === "type"),
  );
  const librarySort = createMemo(() =>
    library()?.controls?.find((c) => c.id === "sort"),
  );
  const libraryDefaultQuery = () => {
    const base = library()?.default_query ?? library()?.query ?? {};
    const lastWatched = librarySort()?.choices.find(
      (choice) => choice.value === "last_watched",
    );
    return lastWatched ? { ...base, sort: lastWatched.value } : base;
  };
  const libraryFilters = createMemo(() =>
    (library()?.controls ?? []).filter(
      (c) => c.id !== "type" && c.id !== "sort" && c.choices.length,
    ),
  );
  const libraryControlCount = () => 2 + 1;
  async function applyLibrary(values: LibraryQuery) {
    const signal = options.restart();
    setAsked(values);
    options.loading(true);
    const arrival = options.landing.begin(signal, true);
    try {
      const page = await options.read(values, signal);
      if (signal.aborted) return;
      batch(() => { options.adopt(page); arrival.land(); });
    } finally {
      arrival.end();
      setAsked(current => current === values ? undefined : current);
      if (!signal.aborted) options.loading(false);
    }
  }
  function chooseLibrary(control: Control) {
    openOverlay({
      kind: "choices",
      title: control.label,
      items: [
        ...control.choices.map((item) => ({
          id: item.value,
          label: item.label,
          value:
            String(query()?.[control.id] ?? "") === item.value
              ? "✓"
              : "",
          loads: true,
          run: async () => {
            closeOverlay();
            await applyLibrary({ ...query(), [control.id]: item.value });
          },
        })),
        ...(libraryFilters().length
          ? [{ id: "filters", label: "Filters", run: libraryFilterDialog }]
          : []),
      ],
    });
    setChoice(
      Math.max(
        0,
        control.choices.findIndex(
          (item) =>
            item.value === String(query()?.[control.id] ?? ""),
        ),
      ),
    );
  }
  function libraryFilterDialog() {
    let draft = { ...query() };
    const show = (focused = 0) => {
      openOverlay({
        kind: "choices",
        title: "Filters",
        items: [
          ...libraryFilters().map((control) => ({
            id: control.id,
            label: control.label,
            value:
              control.choices.find(
                (item) => item.value === String(draft[control.id] ?? ""),
              )?.label ?? "",
            run: () => {
              const index = choice();
              openOverlay(
                {
                  kind: "choices",
                  title: control.label,
                  items: control.choices.map((item) => ({
                    id: item.value,
                    label: item.label,
                    value:
                      item.value === String(draft[control.id] ?? "")
                        ? "✓"
                        : "",
                    run: () => {
                      draft[control.id] = item.value;
                      show(index);
                    },
                  })),
                },
                true,
              );
              setChoice(
                Math.max(
                  0,
                  control.choices.findIndex(
                    (item) => item.value === String(draft[control.id] ?? ""),
                  ),
                ),
              );
            },
          })),
          ...(library()?.default_query
            ? [
                {
                  id: "clear",
                  label: "Clear",
                  run: () => {
                    draft = { ...library()!.default_query! };
                    show(libraryFilters().length);
                  },
                },
              ]
            : []),
          {
            id: "apply",
            label: "Apply",
            loads: true,
            run: async () => {
              closeOverlay();
              await applyLibrary(draft);
            },
          },
        ],
      });
      setChoice(focused);
    };
    show();
  }
  return {type: libraryType, sort: librarySort, filters: libraryFilters, defaults: libraryDefaultQuery,
    query, count: libraryControlCount, apply: applyLibrary, choose: chooseLibrary};
}
