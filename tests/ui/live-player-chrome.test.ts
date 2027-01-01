import { createRoot, createSignal } from "solid-js";
import { expect, it } from "vitest";
import { createPlayerChrome, expandedWidth, transportSize } from "../../src/tv-solid/remote/player-chrome";
import { liveHeaderInfo } from "../../src/tv-solid/remote/player/live-header";
import type { Card, Channel, Program } from "../../src/tv-solid/remote/types";

function chrome(canTracks: boolean, canChangeSource = true) {
  const [choice, setChoice] = createSignal(0);
  const [seek, setSeek] = createSignal<number | undefined>(undefined);
  const instance = createPlayerChrome({
    screen: () => "player", overlay: () => undefined, choice, setChoice, seek, setSeek, setShowControls: () => {},
    live: () => true,
    canPause: () => false, canSeek: () => false, canEpisodes: () => false,
    canTracks: () => canTracks, canChangeSource: () => canChangeSource,
    nextAvailable: () => false, segment: () => undefined, skipEnabled: () => false,
    skipText: () => "", seekBusy: () => false, pauseRequested: () => false,
    loading: () => false, error: () => "", playing: () => true,
  });
  return { ...instance, choice, setChoice };
}

it("omits empty Audio & subtitles on live and keeps Source first as an expanding pill", () => {
  createRoot((dispose) => {
    const tools = chrome(false).tools();
    expect(tools.map((tool) => tool.id)).toEqual(["sources"]);
    expect(tools[0].x).toBe(96);
    expect(tools[0].width).toBe(expandedWidth("sources"));
    dispose();
  });
});

it("precomputes expanding/collapsing pill layouts for live controls matching VOD", () => {
  createRoot((dispose) => {
    const c = chrome(true);
    expect(c.tools().map((tool) => tool.id)).toEqual(["tracks", "sources"]);
    // Focus 0 (Audio & subtitles): tracks expanded, sources collapsed
    const focus0 = c.tools();
    expect(focus0[0]).toMatchObject({ id: "tracks", x: 96, width: expandedWidth("tracks") });
    expect(focus0[1]).toMatchObject({ id: "sources", x: 96 + expandedWidth("tracks") + 12, width: transportSize });

    // Focus 1 (Source): tracks collapsed, sources expanded
    c.setChoice(1);
    const focus1 = c.tools();
    expect(focus1[0]).toMatchObject({ id: "tracks", x: 96, width: transportSize });
    expect(focus1[1]).toMatchObject({ id: "sources", x: 96 + transportSize + 12, width: expandedWidth("sources") });

    // Switching back returns the exact precomputed cached references
    c.setChoice(0);
    expect(c.tools()).toBe(focus0);
    c.setChoice(1);
    expect(c.tools()).toBe(focus1);
    dispose();
  });
});

const liveCard = (title: string, subtitle?: string | null): Card => ({
  identity: { kind: "channel", id: "ch:1", ids: [] },
  provider_id: "iptv:1",
  title,
  subtitle: subtitle ?? null,
  logo: "https://example.invalid/abc.png",
  landscape: null,
  poster: null,
  badges: [],
});

it("formats live header smartly without redundant Live TV filler text", () => {
  // No EPG and no group/number: clean channel title only, empty subline (never "Live TV")
  const bare = liveHeaderInfo(liveCard("ABC News Live"), undefined, undefined, 1000);
  expect(bare.headline).toBe("ABC News Live");
  expect(bare.subline).toBe("");
  expect(bare.progress).toBe(1);
  expect(bare.endsText).toBe("");

  // Even if card subtitle says "Live TV" or "Live", suppress the filler
  const filler = liveHeaderInfo(liveCard("ESPN", "Live TV"), undefined, undefined, 1000);
  expect(filler.headline).toBe("ESPN");
  expect(filler.subline).toBe("");

  // Channel with number & group but no EPG: clean channel title + Ch. number & group
  const ch: Channel = { id: "ch:1", connection_id: "iptv:1", card: liveCard("ABC News Live"), number: "204", group_name: "News" };
  const withCh = liveHeaderInfo(ch.card, ch, undefined, 1000);
  expect(withCh.headline).toBe("ABC News Live");
  expect(withCh.subline).toBe("Ch. 204  ·  News");
  expect(withCh.progress).toBe(1);

  // Channel with active EPG program: program headline, channel + times subline, static progress fraction
  const start = new Date("2026-12-31T19:00:00").getTime();
  const end = new Date("2026-12-31T20:00:00").getTime();
  const prog: Program = { id: "p:1", title: "World News Tonight", start_millis: start, end_millis: end };
  const withProg = liveHeaderInfo(ch.card, ch, prog, start + (end - start) / 2);
  expect(withProg.headline).toBe("World News Tonight");
  expect(withProg.subline).toContain("204 · ABC News Live");
  expect(withProg.progress).toBeCloseTo(0.5, 2);
  expect(withProg.endsText).toMatch(/^Ends /);
});
