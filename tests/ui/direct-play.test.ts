import { expect, it, vi } from "vitest";
import { isDirectPlay, isIptvProvider } from "../../src/tv-solid/remote/direct-play";
import { createEpisodeDiscovery } from "../../src/tv-solid/remote/source-picker/prepare-episode";
import type { Card, SourcePage, TitleAction } from "../../src/tv-solid/remote/types";

const origin = { provider_id: "iptv", connection_id: "iptv:10", incarnation: null };
const iptvMovie: Card = {
  identity: { kind: "movie", id: "iptv:10:movie:1", ids: [] },
  provider_id: "iptv:10",
  title: "Harbor",
  badges: [],
  metadata_origin: origin,
  direct_play: true,
};
const iptvEpisode: Card = {
  identity: {
    kind: "series",
    id: "iptv:10:series:77:1:1",
    ids: [{ namespace: "xtream_episode", value: "9001" }],
    episode: { order: "aired", season: 1, episode: 1 },
  },
  parent_identity: { kind: "series", id: "iptv:10:series:77", ids: [] },
  provider_id: "iptv:10",
  title: "Harbor",
  badges: [],
  metadata_origin: origin,
  direct_play: true,
};

it("identifies IPTV providers and direct-play cards from cards or viewing actions", () => {
  expect(isIptvProvider("iptv")).toBe(true);
  expect(isIptvProvider("iptv:10")).toBe(true);
  expect(isIptvProvider("iptv:0")).toBe(false);
  expect(isIptvProvider("stremio")).toBe(false);
  expect(isDirectPlay(iptvMovie)).toBe(true);
  expect(isDirectPlay(iptvEpisode)).toBe(true);
  expect(isDirectPlay({ ...iptvMovie, direct_play: undefined })).toBe(true);
  expect(isDirectPlay({ ...iptvMovie, direct_play: false })).toBe(false);
  expect(isDirectPlay({ ...iptvMovie, identity: { ...iptvMovie.identity, id: "tt1234567" }, direct_play: undefined })).toBe(false);
  expect(isDirectPlay({ ...iptvMovie, provider_id: "stremio", metadata_origin: null, direct_play: undefined })).toBe(false);
  expect(isDirectPlay(
    { ...iptvMovie, provider_id: "stremio", metadata_origin: null, direct_play: undefined },
    { card: iptvMovie, label: "Play", resume: false, source_selection: "ask", direct_play: true },
  )).toBe(true);
});

it("prepares a direct IPTV episode without remembered-source reuse and keeps automatic source IDs", async () => {
  const row = { id: "direct-episode", delivery: "direct", title: "Provider source" };
  const page: SourcePage = {
    streams: [row], best_match_id: "direct-episode", best_match_fully_matches: true,
    automatic_source_ids: ["direct-episode"], quality_filters: [], total: 1,
  };
  const action: TitleAction = { card: iptvEpisode, label: "Play S1 E1", resume: false, source_selection: "ask", direct_play: true };
  const titleAction = vi.fn(async () => action);
  const sources = vi.fn(async (_card: Card, publish: (rows: any[], page: SourcePage, ids: string[]) => void) => {
    publish([row], page, ["direct-episode"]);
    return [row];
  });
  const memory = vi.fn(async () => ({}));
  const discover = createEpisodeDiscovery({ api: { titleAction, sources } as any, memory });
  const prepared = await discover(iptvEpisode, new AbortController().signal);
  expect(memory).not.toHaveBeenCalled();
  expect(prepared.memory).toBe(false);
  expect(prepared.ids).toEqual(["direct-episode"]);
  expect(prepared.action.direct_play).toBe(true);
  expect(sources).toHaveBeenCalledOnce();
});
