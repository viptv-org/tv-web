import { createRoot, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RemoteError } from "../../src/tv-solid/remote/api";
import { createListLifecycle } from "../../src/tv-solid/remote/list-lifecycle";
import { createRevisionApply } from "../../src/tv-solid/remote/revision-apply";
import { createShell } from "../../src/tv-solid/remote/shell";
import { createTvState } from "../../src/tv-solid/remote/state";
import { cardKey, type Bootstrap, type Home, type Row } from "../../src/tv-solid/remote/types";
import { stubs } from "./landing-fixture";

const POLL = 15_000;
const LOWER = 4;
let dispose = () => {};
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("document", { visibilityState: "visible" }); });
afterEach(() => { dispose(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const shelf = (id: number, names: string, count = 12) => ({
  id: `shelf-${id}`, title: `Shelf ${id}`, state: "Ready", next_cursor: String(count),
  cards: Array.from({ length: count }, (_, index) => ({ identity: { kind: "movie", id: `${names}-${id}-${index}`, ids: [] }, provider_id: "addon:7", title: `${names} ${id}.${index}`, badges: [] })),
  browse: { target: "Discover", query: [{ id: "type", values: ["movie"] }, { id: "catalog", values: [`shelf-${id}`] }] },
}) as unknown as Row;
const shelves = (names: string, ids = [0, 1, 2, 3, 4, 5]) => ids.map(id => shelf(id, names));
const homeOf = (rows: Row[]) => ({ hero: null, featured: [], rows, complete: true, revision: 0 }) as Home;

function television() {
  return createRoot(stop => {
    dispose = stop;
    const tv = createTvState({ initialLoading: false });
    tv.setScreen("home");
    const [zone, setZone] = createSignal("rows"), [row, setRow] = createSignal(5), [column, setColumn] = createSignal(3);
    const [home, setHome] = createSignal<Home | undefined>(homeOf(shelves("any")));
    const server = {
      rows: shelves("any"),
      revisions: { library: "1", addons: "1", policy: "1", preferences: "1" } as Record<string, string>,
      lower: async () => ({ rows: server.rows.slice(LOWER), nextOffset: null, complete: true }),
    };
    const homeRowsV4 = vi.fn((_offset: number, _signal?: AbortSignal) => server.lower());
    const api = stubs<never>({
      profile: "1", scopeEpoch: 0, setHdrModeProvider: undefined, scoped: (path: string) => path,
      call: async () => server.revisions, controls: async () => ({}), homeRowsV4,
      get nextHomeRowOffset() { return server.rows.length > LOWER ? LOWER : null; },
      bootstrap: async () => ({ revisions: server.revisions, home: homeOf(server.rows.slice(0, LOWER)) }) as unknown as Bootstrap,
    });
    const applied = vi.fn();
    const list = createListLifecycle(stubs({
      api, screen: tv.screen, zone, row, column, setRow, setColumn, home, setHome, cardKey, overlay: () => undefined,
      isSaved: () => false, previewCard: () => undefined, setPreviewCard: () => {}, rememberHomeRow: () => {}, clampCycle: () => {},
    }));
    const refresh = createRevisionApply(stubs({
      api, screen: tv.screen, zone, column, navs: () => [], navIndex: () => 0,
      replaceHome: (value: Home | undefined, keep: boolean) => {
        applied();
        list.replaceHome(value, keep ? { partial: typeof (api as { nextHomeRowOffset: unknown }).nextHomeRowOffset === "number" } : undefined);
      },
      onlyLibraryMoved: (fresh: Bootstrap) => shell.revisions.onlyMoved("library", fresh.revisions),
    }));
    const shell = createShell(stubs({
      api, tv, overlay: () => undefined, overlayClosing: () => false, retry: () => {}, applyRevision: refresh.applyRevision,
    }));
    shell.revisions.adopt(server.revisions);
    shell.revisions.schedule();
    return {
      server, tv, setZone, setHome, homeRowsV4, applied, home, abort: shell.abort,
      ids: () => home()?.rows.map(value => value.id),
      focused: () => `${row()}:${column()}:${home()?.rows[row()]?.cards[column()]?.title}`,
      async change(what: Record<string, string>) {
        server.revisions = { ...server.revisions, ...what };
        await vi.advanceTimersByTimeAsync(POLL);
      },
    };
  });
}

describe("Home after the server changed", () => {
  const all = shelves("any").map(row => row.id);

  it.each([["a setting", { preferences: "2" }], ["an add-on", { addons: "2" }], ["a kids limit", { policy: "2" }], ["the library", { library: "2" }]])(
    "still has every row when %s changed, and the focus stays on a lower one", async (_, what) => {
      const page = television();
      await page.change(what);
      expect(page.applied).toHaveBeenCalledOnce();
      expect(page.ids()).toEqual(all);
      expect(page.focused()).toBe("5:3:any 5.3");
    });

  it("asks for the lower rows only when more than the library changed", async () => {
    const page = television();
    await page.change({ library: "2" });
    expect(page.homeRowsV4).not.toHaveBeenCalled();
    await page.change({ library: "3", preferences: "2" });
    expect(page.homeRowsV4.mock.calls.map(([offset]) => offset)).toEqual([LOWER]);
  });

  it("holds nothing but the server's titles after a kids limit changed", async () => {
    const page = television();
    page.setHome(homeOf(shelves("any").map((row, id) => ({ ...shelf(id, "any", 40), paged: "more" }) as Row)));
    page.server.rows = shelves("kids", [0, 1, 2, 3, 5]);
    await page.change({ policy: "2" });
    expect(page.ids()).toEqual(["shelf-0", "shelf-1", "shelf-2", "shelf-3", "shelf-5"]);
    expect(page.home()!.rows.map(row => row.cards.length)).toEqual([12, 12, 12, 12, 12]);
    expect(page.home()!.rows.flatMap(row => row.cards).filter(card => !card.title.startsWith("kids"))).toEqual([]);
    expect(page.focused()).toBe("4:3:kids 5.3");
  });

  it("changes all rows at once", async () => {
    const page = television();
    let answer!: () => void;
    page.server.rows = shelves("new");
    page.server.lower = () => new Promise(resolve => { answer = () => { resolve({ rows: page.server.rows.slice(LOWER), nextOffset: null, complete: true }); }; });
    await page.change({ addons: "2" });
    expect([page.ids(), page.focused()]).toEqual([all, "5:3:any 5.3"]);
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect([page.ids(), page.focused()]).toEqual([all, "5:3:new 5.3"]);
  });

  it("shows the rows it has when the lower ones fail, and reads both again at the next check", async () => {
    const page = television();
    const { lower } = page.server;
    page.server.rows = shelves("kids");
    page.server.lower = async () => { throw new RemoteError(503, "unavailable", "Couldn't load."); };
    await page.change({ policy: "2" });
    expect(page.ids()).toEqual(all.slice(0, LOWER));
    expect(page.home()!.rows[0].cards[0].title).toBe("kids 0.0");
    page.server.lower = lower;
    await page.change({});
    expect(page.ids()).toEqual(all);
    await page.change({});
    expect(page.applied).toHaveBeenCalledTimes(2);
  });

  it("leaves Home alone when the viewer went elsewhere meanwhile", async () => {
    const page = television();
    page.server.lower = () => new Promise((_, fail) => { page.homeRowsV4.mock.lastCall![1]!.addEventListener("abort", () => { fail(new DOMException("Aborted", "AbortError")); }); });
    await page.change({ addons: "2" });
    page.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(page.applied).not.toHaveBeenCalled();
  });

  it("waits for the next check when a dialog opened meanwhile", async () => {
    const page = television();
    const { lower } = page.server;
    let answer!: () => void;
    page.server.lower = () => new Promise(resolve => { answer = () => { void lower().then(resolve); }; });
    await page.change({ addons: "2" });
    page.tv.setPending(true);
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(page.applied).not.toHaveBeenCalled();
    page.tv.setPending(false);
    page.server.lower = lower;
    await page.change({});
    expect(page.applied).toHaveBeenCalledOnce();
  });
});
