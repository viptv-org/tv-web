import { expect, it, vi } from "vitest";
import { startAutomaticSources } from "../../src/tv-solid/remote/source-picker/automatic-start";
import type { Source, SourcePage, TitleAction } from "../../src/tv-solid/remote/types";

const card = { identity: { kind: "series", id: "episode-1", ids: [] }, provider_id: "fixture", title: "Episode 1", badges: [] };
const action: TitleAction = { card, label: "Play", resume: false, source_selection: "ask" };
const row = (id: string, supplier: string): Source => ({
  id, name: id, source_addon_id: "addon:fixture", presentation: { source_id: supplier, provider_name: supplier },
} as Source);

it("automatic startup stops after three failed suppliers", async () => {
  const rows = ["a", "b", "c", "d"].map((supplier, index) => row(`stream-${index}`, `supplier-${supplier}`));
  const page = { streams: rows, automatic_source_ids: rows.map(source => source.id) } as SourcePage;
  const played: string[] = [];
  const result = await startAutomaticSources({
    api: { preferredSourceDiscoverySupported: false, sources: vi.fn() as never },
    page, rows, action: () => action, memory: {}, hasMemory: false,
    active: () => true, intent: () => true, owns: () => true, fallback: vi.fn(), publish: vi.fn(), ready: vi.fn(),
    play: async source => { played.push(source.id); return false; }, notify: vi.fn(),
  });
  expect(result).toBe("exhausted");
  expect(played).toEqual(["stream-0", "stream-1", "stream-2"]);
});

it("a live channel stops automatic retries after its first failed source", async () => {
  const rows = ["a", "b", "c"].map((supplier, index) => row(`stream-${index}`, `supplier-${supplier}`));
  const page = { streams: rows, automatic_source_ids: rows.map(source => source.id) } as SourcePage;
  const played: string[] = [];
  const result = await startAutomaticSources({
    api: { preferredSourceDiscoverySupported: false, sources: vi.fn() as never },
    page, rows, action: () => action, memory: {}, hasMemory: false, maxAttempts: 1,
    active: () => true, intent: () => true, owns: () => true, fallback: vi.fn(), publish: vi.fn(), ready: vi.fn(),
    play: async source => { played.push(source.id); return false; }, notify: vi.fn(),
  });
  expect(result).toBe("exhausted");
  expect(played).toEqual(["stream-0"]);
});

it("a failed preferred supplier falls back to excluding it without waiting for the preferred discovery to finish", async () => {
  const preferred = row("stream-0", "supplier-a");
  const fallbackRow = row("stream-1", "supplier-b");
  const preferredPage: SourcePage = {
    streams: [preferred], discovery_phase: "preferred", source_reuse_supported: true, source_reuse_ready: true,
    source_reuse_ids: ["stream-0"],
  } as SourcePage;
  const fallbackPage: SourcePage = {
    streams: [fallbackRow], discovery_phase: "fallback", source_reuse_supported: true, source_reuse_ready: true,
    source_reuse_ids: ["stream-1"], automatic_source_ids: ["stream-1"],
  } as SourcePage;
  const excluded: boolean[] = [];
  const sources = vi.fn(async (_card: unknown, publish: (rows: Source[], page: SourcePage, ids: string[]) => void,
    _signal: AbortSignal, _channel?: string, _quality?: unknown, _reuse?: unknown, excludePreferred = false) => {
    excluded.push(excludePreferred);
    publish([fallbackRow], fallbackPage, ["stream-1"]);
    return [fallbackRow];
  });
  const waitForMore = vi.fn(() => new Promise<undefined>(() => {}));
  const played: string[] = [];
  const result = await startAutomaticSources({
    api: { preferredSourceDiscoverySupported: true, sources: sources as never },
    page: preferredPage, rows: [preferred], action: () => action, memory: {}, hasMemory: true,
    waitForMore,
    active: () => true, intent: () => true, owns: () => true, fallback: vi.fn(), publish: vi.fn(), ready: vi.fn(),
    play: async source => { played.push(source.id); return source.id === "stream-1"; }, notify: vi.fn(),
  });
  expect(result).toBe("started");
  expect(played).toEqual(["stream-0", "stream-1"]);
  expect(waitForMore).not.toHaveBeenCalled();
  expect(excluded).toEqual([true]);
});
