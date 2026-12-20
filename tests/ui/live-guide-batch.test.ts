import { createSignal } from "solid-js";
import { expect, it, vi } from "vitest";
import { parseBatchGuides } from "../../src/tv-solid/remote/live/guide-batch";
import { createLiveGuideController } from "../../src/tv-solid/remote/live/guide-controller";
import type { Channel, Guide, Program } from "../../src/tv-solid/remote/types";

const guide = (id: string, start = 1000): Guide => ({
  programs: [{ id, title: id, start_millis: start, end_millis: start + 1800000 }],
  view: { current_program_id: id, now_millis: start + 1000, window_start_millis: start, window_end_millis: start + 7200000 },
});

it("normalizes array and map batch responses and synthesizes a missing view", () => {
  const windowStart = 1_800_000;
  const now = windowStart + 600_000;
  const parsed = parseBatchGuides({
    guides: [
      {
        channel_id: "a",
        programs: [
          { id: "old", title: "Old", start_millis: windowStart - 3_600_000, end_millis: windowStart + 100_000 },
          { id: "now", title: "Now", start_millis: windowStart + 100_000, end_millis: windowStart + 1_900_000 },
        ],
      },
      { channel_id: "b", programs: [], view: { now_millis: now, window_start_millis: windowStart, window_end_millis: windowStart + 7200000 } },
    ],
  }, windowStart, now);
  expect(parsed.a.programs.map((program) => program.id)).toEqual(["old", "now"]);
  expect(parsed.a.view).toEqual({
    current_program_id: "now",
    now_millis: now,
    window_start_millis: windowStart,
    window_end_millis: windowStart + 7200000,
  });
  expect(parsed.b.view?.now_millis).toBe(now);
  const asMap = parseBatchGuides({ guides: { c: guide("c") } }, windowStart, now);
  expect(asMap.c.programs[0].id).toBe("c");
});

it("loads the visible guide window in one batch request and keeps an unchanged cache", async () => {
  let scope = new AbortController();
  const channels: Channel[] = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), connection_id: "fixture",
    card: { identity: { kind: "channel", id: String(i), ids: [] }, provider_id: "fixture", title: String(i), badges: [] },
  }));
  const [programs, setPrograms] = createSignal<Record<string, Program[]>>({});
  const [info, setInfo] = createSignal<Record<string, Guide["view"]>>({});
  const [selection, setSelection] = createSignal(0);
  const request = vi.fn();
  const requestBatch = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, guide(id)])));
  const controller = createLiveGuideController({
    scope: () => scope, channels: () => channels, channelIndex: () => 0, rowStart: () => 0,
    programs: { current: programs, set: setPrograms }, info: { set: setInfo },
    selection: { current: () => programs()["0"]?.[selection()], set: setSelection },
    request, requestBatch, notify: vi.fn(),
  });
  await controller.loadVisible();
  expect(requestBatch).toHaveBeenCalledTimes(1);
  expect(requestBatch.mock.calls[0][0]).toEqual(channels.slice(0, 8).map((channel) => channel.id));
  expect(request).not.toHaveBeenCalled();
  expect(Object.keys(programs())).toHaveLength(8);
  expect(Object.keys(info())).toHaveLength(8);
  const before = programs();
  await controller.loadVisible();
  expect(requestBatch).toHaveBeenCalledTimes(1);
  expect(programs()).toBe(before);
  controller.dispose();
});

it("falls back per missing channel when a batch response omits one", async () => {
  let scope = new AbortController();
  const channels: Channel[] = Array.from({ length: 4 }, (_, i) => ({
    id: String(i), connection_id: "fixture",
    card: { identity: { kind: "channel", id: String(i), ids: [] }, provider_id: "fixture", title: String(i), badges: [] },
  }));
  const [programs, setPrograms] = createSignal<Record<string, Program[]>>({});
  const [info, setInfo] = createSignal<Record<string, Guide["view"]>>({});
  const [selection, setSelection] = createSignal(0);
  const request = vi.fn(async (id: string) => guide(id));
  const requestBatch = vi.fn(async (ids: string[]) =>
    Object.fromEntries(ids.filter((id) => id !== "2").map((id) => [id, guide(id)])));
  const controller = createLiveGuideController({
    scope: () => scope, channels: () => channels, channelIndex: () => 0, rowStart: () => 0,
    programs: { current: programs, set: setPrograms }, info: { set: setInfo },
    selection: { current: () => programs()["0"]?.[selection()], set: setSelection },
    request, requestBatch, notify: vi.fn(),
  });
  await controller.loadVisible();
  expect(requestBatch).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith("2", expect.any(AbortSignal));
  expect(Object.keys(programs()).sort()).toEqual(["0", "1", "2", "3"]);
  expect(Object.keys(info()).sort()).toEqual(["0", "1", "2", "3"]);
  controller.dispose();
});

it("keeps all eight visible rows when the guide row starts before the loaded window", async () => {
  let scope = new AbortController();
  const channels: Channel[] = Array.from({ length: 10 }, (_, i) => ({
    id: String(i), connection_id: "fixture",
    card: { identity: { kind: "channel", id: String(i), ids: [] }, provider_id: "fixture", title: String(i), badges: [] },
  }));
  const [programs, setPrograms] = createSignal<Record<string, Program[]>>({});
  const [info, setInfo] = createSignal<Record<string, Guide["view"]>>({});
  const [selection, setSelection] = createSignal(0);
  const requestBatch = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, guide(id)])));
  const controller = createLiveGuideController({
    scope: () => scope, channels: () => channels, channelIndex: () => 0, rowStart: () => -2,
    programs: { current: programs, set: setPrograms }, info: { set: setInfo },
    selection: { current: () => programs()["0"]?.[selection()], set: setSelection },
    request: vi.fn(), requestBatch, notify: vi.fn(),
  });
  await controller.loadVisible();
  expect(requestBatch.mock.calls[0][0]).toEqual(channels.slice(0, 8).map((channel) => channel.id));
  expect(Object.keys(programs())).toHaveLength(8);
  expect(Object.keys(info())).toHaveLength(8);
  controller.dispose();
});
