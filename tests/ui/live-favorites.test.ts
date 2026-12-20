import { expect, it, vi } from "vitest";
import { createLiveMenu } from "../../src/tv-solid/remote/menus/live";
import { LIVE_FAVORITES_GROUP, withLiveFavorites } from "../../src/tv-solid/remote/live/favorites";
import type { Channel } from "../../src/tv-solid/remote/types";

const channel = (favorite = false): Channel => ({
  id: "channel-1", connection_id: "m3u:1", source_count: 2, favorite,
  card: { identity: { kind: "live", id: "channel-1", ids: [] }, provider_id: "m3u:1", title: "News", badges: [] },
});

it("prepends one Favourites group without duplicating it", () => {
  expect(withLiveFavorites([{ id: "group-1", label: "News" }])).toEqual([
    { id: LIVE_FAVORITES_GROUP, label: "Favourites" },
    { id: "group-1", label: "News" },
  ]);
  expect(withLiveFavorites(withLiveFavorites([]))).toHaveLength(1);
});

it("opens the live channel menu immediately with favourite state instead of waiting on a request", async () => {
  const open = vi.fn();
  const close = vi.fn();
  const call = vi.fn(async (..._args: unknown[]) => ({ channel_ids: [] as string[] }));
  const changed = vi.fn();
  const show = createLiveMenu({
    request: call as never, path: (path) => `/api/profiles/1${path}`,
    dialogs: { open, close }, play: vi.fn(async () => {}), favoriteChanged: changed,
  });
  show(channel(true));
  expect(call).not.toHaveBeenCalled();
  expect(open).toHaveBeenCalledTimes(1);
  const overlay = open.mock.calls[0][0] as { items: { id: string; label: string; run: () => Promise<void> }[] };
  expect(overlay.items.map((item) => item.id)).toEqual(["play", "sources", "favorite"]);
  expect(overlay.items.find((item) => item.id === "favorite")?.label).toBe("Remove from favourites");
  await overlay.items.find((item) => item.id === "favorite")!.run();
  expect(call).toHaveBeenCalledWith("/api/profiles/1/live/channel-1/favorite", "DELETE", {});
  expect(changed).toHaveBeenCalledWith("channel-1", false);
  expect(close).toHaveBeenCalled();
});
