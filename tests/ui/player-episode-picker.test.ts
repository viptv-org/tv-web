import { expect, it, vi } from "vitest";
import { createEpisodePicker, EPISODE_HEADER_CLOSE } from "../../src/tv-solid/remote/player/episode-picker";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import type { Card, Detail } from "../../src/tv-solid/remote/types";

const series: Card = { identity: { kind: "series", id: "show", ids: [] }, title: "Series title", provider_id: "demo", badges: [] };
const episode = (number: number, extra: Partial<Card> = {}): Card => ({
  ...series, identity: { kind: "episode", id: `show:1:${number}`, ids: [], episode: { order: "aired", season: 1, episode: number } },
  parent_identity: series.identity, title: `Episode ${number}`, ...extra,
});
const playing = episode(2);
const answer: Detail = {
  item: series, recommendations: [], seasons: [{ season: 1, episode_count: 4, offset: 0 }],
  episodes: [episode(1, { watched: true }), playing, episode(3, { progress: 0.4 }), episode(4, { released_at_millis: 3_000 })],
};

function fixture() {
  let modal: Overlay | undefined;
  let choice = 0;
  const detail = vi.fn(async (_card: Card, _cursor: string, _signal: AbortSignal) => answer);
  const play = vi.fn(async (_card: Card, _signal: AbortSignal): Promise<boolean | undefined> => true);
  const picker = createEpisodePicker({
    card: () => playing, lease: () => "lease", selected: () => choice,
    select: (next: any) => choice = typeof next === "function" ? next(choice) : next,
    current: () => modal, open: next => { modal = next; }, close: () => { modal = undefined; },
    detail, play, now: () => 2_000,
  });
  const panel = () => {
    if (modal?.kind !== "episodes") throw new Error("Episode picker missing");
    return modal;
  };
  return { picker, panel, modal: () => modal, focus: () => choice, detail, play };
}

it("focuses the current episode after loading and closes it without opening a source", async () => {
  const f = fixture();
  f.picker.open();
  expect(f.focus()).toBe(EPISODE_HEADER_CLOSE);
  expect(f.panel().loadStatus).toBe("loading");
  await vi.waitFor(() => expect(f.panel().loadStatus).toBe("ready"));
  expect(f.panel().series).toBe("Series title");
  expect(f.panel().rows.map(row => [row.coordinates, row.playing, row.progress, row.watched, row.upcoming])).toEqual([
    ["S1 E1", false, null, true, false], ["S1 E2", true, null, false, false],
    ["S1 E3", false, 0.4, false, false], ["S1 E4", false, null, false, true],
  ]);
  expect(f.panel().hasSeasons).toBe(false);
  expect(f.focus()).toBe(1);
  await f.panel().activate();
  expect(f.play).not.toHaveBeenCalled();
  expect(f.modal()).toBeUndefined();
});

it("opens on the current episode when its season starts at zero and spans multiple pages", async () => {
  const f = fixture();
  const seasons = [{ season: 1, episode_count: 50, offset: 0 }];
  f.detail
    .mockResolvedValueOnce({ ...answer, seasons, episodes: [episode(1)], next_cursor: "24" })
    .mockResolvedValueOnce({ ...answer, seasons, episodes: [episode(3)], next_cursor: "48" })
    .mockResolvedValueOnce({ ...answer, seasons, episodes: [playing], next_cursor: null });
  f.picker.open();
  await vi.waitFor(() => expect(f.panel().loadStatus).toBe("ready"));
  expect(f.detail.mock.calls.map(([, cursor]) => cursor)).toEqual(["0", "24", "48"]);
  expect(f.panel().rows[f.focus()].playing).toBe(true);
});

it("keeps the current row during pending, fences late completion on Back, and offers retry", async () => {
  const f = fixture();
  f.detail.mockRejectedValueOnce(new Error("metadata unavailable"));
  f.picker.open();
  await vi.waitFor(() => expect(f.panel().loadStatus).toBe("failed"));
  await f.panel().activate();
  await vi.waitFor(() => expect(f.panel().loadStatus).toBe("ready"));
  let finish!: (value: boolean) => void;
  f.play.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  f.panel().move(0, 1);
  const pending = f.panel().activate();
  expect(f.panel().rows[1].playing).toBe(true);
  expect(f.panel().rows[2].pending).toBe(true);
  await f.panel().activate();
  expect(f.play).toHaveBeenCalledTimes(1);
  expect(f.panel().back()).toBe(true);
  expect(f.play.mock.calls[0][1].aborted).toBe(true);
  finish(true);
  await pending;
  expect(f.focus()).toBe(2);
  expect(f.panel().rows[2].pending).toBe(false);
  f.play.mockResolvedValueOnce(false);
  await f.panel().activate();
  expect(f.panel().rows[2].error).toBe("Couldn't play this episode. Try again.");
  f.panel().move(0, 1);
  await f.panel().activate();
  expect(f.panel().rows[3].error).toBe("This episode isn't out yet.");
  expect(f.play).toHaveBeenCalledTimes(2);
});
