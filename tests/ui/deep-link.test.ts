import { beforeEach, describe, expect, it } from "vitest";
import { deepLinkCard, installDeepLinkHost, parseDeepLink, type DeepLink } from "../../src/tv-solid/remote/deep-link";
import { createDeepLinkRouter } from "../../src/tv-solid/remote/deep-link-route";
import type { Card } from "../../src/tv-solid/remote/types";

const content = (link: DeepLink | undefined) => {
  if (!link || link.kind !== "content") throw new Error("expected content deep link");
  return link;
};

describe("shared deep-link parsing", () => {
  it("parses the Roku launch and ECP movie examples", () => {
    expect(parseDeepLink("contentId=1234&mediaType=movie")).toMatchObject({
      kind: "content",
      mediaType: "movie",
      contentId: "1234",
      autoplay: true,
    });
    expect(parseDeepLink("contentId=loganLucky123&mediaType=movie&source=hs-search")).toMatchObject({
      kind: "content",
      mediaType: "movie",
      contentId: "loganLucky123",
      autoplay: true,
    });
    expect(parseDeepLink("contentId=12345&mediaType=movie&title=The%20Matrix")).toMatchObject({
      kind: "content",
      mediaType: "movie",
      contentId: "12345",
      title: "The Matrix",
      autoplay: true,
    });
  });

  it("parses the Roku Search pipe-separated series example and lowercase runtime keys", () => {
    expect(parseDeepLink("http://192.168.1.114:8060/launch/50000?contentId=myAwesomeShow%7CSeason=1%7CEpisode=1&mediaType=series&source=hs-search")).toMatchObject({
      kind: "content",
      mediaType: "series",
      contentId: "myAwesomeShow",
      season: 1,
      episode: 1,
      autoplay: true,
    });
    expect(parseDeepLink({
      action: "display",
      contentid: "myAwesomeShow|Season=1|Episode=1",
      mediatype: "series",
      source: "hs-search",
    })).toMatchObject({
      kind: "content",
      mediaType: "series",
      contentId: "myAwesomeShow",
      season: 1,
      episode: 1,
      autoplay: true,
    });
    expect(parseDeepLink({
      ContentId: "series=myAwesomeShow|Season=2|Episode=3",
      MediaType: "episode",
      Title: "Episode Three",
    })).toMatchObject({
      kind: "content",
      mediaType: "episode",
      contentId: "myAwesomeShow",
      season: 2,
      episode: 3,
      title: "Episode Three",
      autoplay: true,
    });
  });

  it("does not autoplay the season mediaType and keeps episode IDs parseable", () => {
    expect(parseDeepLink("contentId=myAwesomeShow|Season=1|Episode=1&mediaType=season")).toMatchObject({
      kind: "content",
      mediaType: "season",
      contentId: "myAwesomeShow",
      season: 1,
      episode: 1,
      autoplay: false,
    });
    expect(parseDeepLink({ contentId: "tt1234567:2:4", mediaType: "episode" })).toMatchObject({
      kind: "content",
      mediaType: "episode",
      contentId: "tt1234567",
      season: 2,
      episode: 4,
      autoplay: true,
    });
  });

  it("parses search queries and rejects malformed content links", () => {
    expect(parseDeepLink({ query: "  the matrix  " })).toEqual({ kind: "search", query: "the matrix" });
    expect(parseDeepLink("q=matrix")).toEqual({ kind: "search", query: "matrix" });
    expect(parseDeepLink({})).toBeUndefined();
    expect(parseDeepLink("contentId=1234")).toEqual({ kind: "invalid" });
    expect(parseDeepLink("mediaType=movie")).toEqual({ kind: "invalid" });
    expect(parseDeepLink("contentId=1234&mediaType=game")).toEqual({ kind: "invalid" });
    expect(parseDeepLink("contentId=&mediaType=movie")).toEqual({ kind: "invalid" });
    expect(parseDeepLink(`contentId=${"a".repeat(256)}&mediaType=movie`)).toEqual({ kind: "invalid" });
    expect(parseDeepLink("contentId=myShow|Season=x|Episode=1&mediaType=series")).toEqual({ kind: "invalid" });
    expect(parseDeepLink("contentId=myShow|Season=1|Episode=0&mediaType=series")).toEqual({ kind: "invalid" });
    expect(parseDeepLink("query=")).toEqual({ kind: "invalid" });
  });

  it("builds catalog cards for movies, series and episodes", () => {
    const movie = deepLinkCard(content(parseDeepLink({ contentId: "tt1234567", mediaType: "movie" })));
    expect(movie).toMatchObject({
      identity: { kind: "movie", id: "tt1234567", ids: [{ namespace: "imdb", value: "tt1234567" }] },
      provider_id: "stremio",
    });
    const episode = deepLinkCard(content(parseDeepLink({
      contentId: "myAwesomeShow|Season=1|Episode=1",
      mediaType: "episode",
    })));
    expect(episode).toMatchObject({
      identity: {
        kind: "series",
        id: "myAwesomeShow:1:1",
        episode: { order: "aired", season: 1, episode: 1 },
      },
      parent_identity: { kind: "series", id: "myAwesomeShow" },
      provider_id: "stremio",
    });
    expect(deepLinkCard(content(parseDeepLink({ contentId: "iptv:10:series:77", mediaType: "series" }))).provider_id).toBe("iptv");
    expect(deepLinkCard(content(parseDeepLink({ contentId: "simkl:tv:10", mediaType: "series" }))).provider_id).toBe("simkl");
  });
});

describe("shared deep-link routing", () => {
  function harness(options: { opened?: boolean; target?: Card } = {}) {
    const calls: string[] = [];
    const route = createDeepLinkRouter({
      clearHistory: () => { calls.push("clear"); },
      navigate: async (screen) => { calls.push(`navigate:${screen}`); },
      openDetail: async (card) => {
        calls.push(`open:${card.identity.kind}:${card.identity.id}`);
        return options.opened ?? true;
      },
      play: async (card) => { calls.push(`play:${card.identity.kind}:${card.identity.id}`); },
      detailTarget: () => options.target,
      search: async (query) => { calls.push(`search:${query}`); },
    });
    return { route, calls };
  }

  it("opens a movie detail from Home and plays only when the mediaType requires it", async () => {
    const { route, calls } = harness();
    await route(content(parseDeepLink("contentId=tt1234567&mediaType=movie")));
    expect(calls).toEqual([
      "clear",
      "navigate:home",
      "open:movie:tt1234567",
      "play:movie:tt1234567",
    ]);
  });

  it("opens an episode detail in history and plays the resolved target", async () => {
    const target: Card = {
      identity: { kind: "series", id: "myShow:1:1", ids: [], episode: { order: "aired", season: 1, episode: 1 } },
      parent_identity: { kind: "series", id: "myShow", ids: [] },
      provider_id: "stremio",
      title: "Pilot",
      badges: [],
    };
    const { route, calls } = harness({ target });
    await route(content(parseDeepLink("contentId=myShow|Season=1|Episode=1&mediaType=series")));
    expect(calls).toEqual([
      "clear",
      "navigate:home",
      "open:series:myShow:1:1",
      "play:series:myShow:1:1",
    ]);
  });

  it("opens season details without starting playback", async () => {
    const { route, calls } = harness();
    await route(content(parseDeepLink("contentId=myShow|Season=1|Episode=1&mediaType=season")));
    expect(calls).toEqual([
      "clear",
      "navigate:home",
      "open:series:myShow:1:1",
    ]);
  });

  it("leaves unknown titles on Home and malformed links on Home", async () => {
    const unknown = harness({ opened: false });
    await unknown.route(content(parseDeepLink("contentId=missing&mediaType=movie")));
    expect(unknown.calls).toEqual([
      "clear",
      "navigate:home",
      "open:movie:missing",
    ]);
    const malformed = harness();
    await malformed.route({ kind: "invalid" });
    expect(malformed.calls).toEqual(["clear", "navigate:home"]);
  });

  it("routes search queries to the search screen", async () => {
    const { route, calls } = harness();
    await route({ kind: "search", query: "matrix" });
    expect(calls).toEqual(["clear", "navigate:search", "search:matrix"]);
  });
});

describe("shared deep-link host bridge", () => {
  beforeEach(() => {
    delete (globalThis as any).__viptvDeliverDeepLink;
    delete (globalThis as any).__viptvDeepLinkQueue;
  });

  it("drains queued host parameters and receives later updates until cleanup", () => {
    const received: unknown[] = [];
    (globalThis as any).__viptvDeepLinkQueue = [{ contentId: "1", mediaType: "movie" }];
    const uninstall = installDeepLinkHost((params) => received.push(params));
    expect(received).toEqual([{ contentId: "1", mediaType: "movie" }]);
    (globalThis as any).__viptvDeliverDeepLink({ contentId: "2", mediaType: "episode" });
    expect(received).toEqual([
      { contentId: "1", mediaType: "movie" },
      { contentId: "2", mediaType: "episode" },
    ]);
    uninstall();
    expect((globalThis as any).__viptvDeliverDeepLink).toBeUndefined();
  });
});
