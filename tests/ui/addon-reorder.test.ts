import { expect, it, vi } from "vitest";
import { RemoteError } from "../../src/tv-solid/remote/api";
import type { Item, Overlay } from "../../src/tv-solid/remote/app-types";
import { ADDON_ORDER_FAILED, createAddonSettings } from "../../src/tv-solid/remote/settings/addons";

const addons = [{id: 3, name: "Cinemeta"}, {id: 5, name: "Torrentio"}, {id: 9, name: "OpenSubtitles"}];

function setup(mayWrite: boolean, save: (ids: number[]) => Promise<unknown> = async ids => ({items: ids.map(id => addons.find(addon => addon.id === id))})) {
  let overlay: Overlay | undefined;
  const shown: {rows: Item[]; focus: string}[] = [];
  const puts: number[][] = [];
  const events: string[] = [];
  const notify = vi.fn();
  const load = createAddonSettings({
    request: async <T>(path: string, method = "GET", body?: unknown): Promise<T> => {
      if (method === "GET") return (path.startsWith("/api/addons")
        ? {items: addons}
        : {addons: addons.map(addon => ({connection_id: `addon:${addon.id}`, enabled: true}))}) as T;
      const ids = (body as {addon_ids: number[]}).addon_ids;
      puts.push(ids); events.push(`${method} ${path}`);
      return await save(ids) as T;
    },
    path: path => `/profile${path}`, mayWrite: async () => mayWrite,
    dialogs: {open: value => {overlay = value;}, close: () => {events.push("close");}, dismiss: vi.fn()},
    prompt: vi.fn(), notify, reload: async () => {events.push("reload");},
    present: (rows, focus) => {events.push(`present ${focus}`);shown.push({rows, focus});},
  });
  const actions = async (rows: Item[], id: number) => {
    await rows.find(row => row.id === String(id))!.run();
    if (overlay?.kind !== "choices") throw new Error("Expected choices");
    return overlay.items;
  };
  const choose = async (rows: Item[], id: number, action: string) => {
    const item = (await actions(rows, id)).find(entry => entry.id === action);
    if (!item) throw new Error(`No ${action}`);
    item.run();
  };
  const order = (rows: Item[]) => rows.filter(row => row.id !== "add").map(row => Number(row.id));
  return {load: () => load(new AbortController().signal), actions, choose, order, shown, puts, events, notify};
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

it("offers move up and move down only where the add-on can move", async () => {
  const fixture = setup(true);
  const rows = await fixture.load();
  expect((await fixture.actions(rows, 3)).map(item => item.id)).toEqual(["enabled", "move-down", "remove"]);
  expect((await fixture.actions(rows, 5)).map(item => item.id)).toEqual(["enabled", "move-up", "move-down", "remove"]);
  expect((await fixture.actions(rows, 9)).map(item => item.id)).toEqual(["enabled", "move-up", "remove"]);
});

it("restricted sessions see no reorder actions", async () => {
  const fixture = setup(false);
  const rows = await fixture.load();
  expect((await fixture.actions(rows, 5)).map(item => item.id)).toEqual(["enabled"]);
});

it("move up redraws the list in the same frame, keeps focus on the add-on and saves the full order", async () => {
  const fixture = setup(true);
  const rows = await fixture.load();
  const moveUp = (await fixture.actions(rows, 5)).find(item => item.id === "move-up")!;
  moveUp.run();
  expect(fixture.events).toEqual(["close", "present 5"]);
  expect(fixture.order(fixture.shown[0].rows)).toEqual([5, 3, 9]);
  await settle();
  expect(fixture.puts).toEqual([[5, 3, 9]]);
  expect(fixture.events).toEqual(["close", "present 5", "PUT /api/addons/order"]);
  expect(fixture.notify).not.toHaveBeenCalled();
});

it("move down chains from the redrawn list", async () => {
  const fixture = setup(true);
  const rows = await fixture.load();
  await fixture.choose(rows, 3, "move-down");
  await fixture.choose(fixture.shown[0].rows, 3, "move-down");
  expect(fixture.order(fixture.shown[1].rows)).toEqual([5, 9, 3]);
  expect(fixture.shown[1].focus).toBe("3");
  expect((await fixture.actions(fixture.shown[1].rows, 3)).map(item => item.id)).toEqual(["enabled", "move-up", "remove"]);
  await settle();
  expect(fixture.puts).toEqual([[5, 3, 9], [5, 9, 3]]);
});

it("a refused save restores the previous order and says why", async () => {
  const fixture = setup(true, async () => {throw new RemoteError(500, "internal", "Couldn’t connect. Try again.");});
  const rows = await fixture.load();
  await fixture.choose(rows, 9, "move-up");
  expect(fixture.order(fixture.shown[0].rows)).toEqual([3, 9, 5]);
  await settle();
  expect(fixture.order(fixture.shown[1].rows)).toEqual([3, 5, 9]);
  expect(fixture.shown[1].focus).toBe("9");
  expect(fixture.notify).toHaveBeenCalledWith(ADDON_ORDER_FAILED);
});

it("a locked kids profile gets the parent refusal", async () => {
  const fixture = setup(true, async () => {throw new RemoteError(403, "parent_required", "Unlock the parent PIN to continue.");});
  const rows = await fixture.load();
  await fixture.choose(rows, 5, "move-down");
  await settle();
  expect(fixture.order(fixture.shown.at(-1)!.rows)).toEqual([3, 5, 9]);
  expect(fixture.notify).toHaveBeenCalledWith("Unlock the parent PIN to continue.");
});

it("a failure behind a later move rolls back to the last saved order once", async () => {
  let calls = 0;
  const fixture = setup(true, async ids => {
    calls += 1;
    if (calls === 2) throw new RemoteError(400, "invalid_addon_order", "Couldn’t connect. Try again.");
    return {items: ids.map(id => addons.find(addon => addon.id === id))};
  });
  const rows = await fixture.load();
  await fixture.choose(rows, 3, "move-down");
  await fixture.choose(fixture.shown[0].rows, 3, "move-down");
  await settle();
  expect(fixture.order(fixture.shown.at(-1)!.rows)).toEqual([5, 3, 9]);
  expect(fixture.notify).toHaveBeenCalledTimes(1);
});
