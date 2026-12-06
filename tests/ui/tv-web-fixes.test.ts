import { describe, expect, it, vi } from "vitest";
vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: () => null,
  TvText: () => null,
  imageReady: () => true,
  isRokuUi: false,
  textScale: () => 1,
}));
import { navIcon } from "../../src/tv-solid/remote/visuals";
import { spatialControlIndex } from "../../src/tv-solid/remote/navigation/player";
import { timelineSegments } from "../../src/tv-solid/remote/playerTimeline";
import { presentationCard } from "../../src/tv-solid/remote/presentation-card";
import { SourceHealth, supplierKey } from "../../src/tv-solid/remote/source-health";
import { createHeroNavigation } from "../../src/tv-solid/remote/navigation/hero";
import type { Card, Source } from "../../src/tv-solid/remote/types";

describe("TV Web bugfix regressions", () => {
  it("encodes valid XML data-icon slug for Subtitles & audio without raw ampersand", () => {
    const uri = navIcon("Subtitles & audio", false, false);
    expect(uri.startsWith("data:image/svg+xml,")).toBe(true);
    const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
    expect(svg).toContain('data-icon="subtitles-audio"');
    expect(svg).not.toContain("& ");
  });

  it("matches seekbar thumb X spatially to the aligned player control button", () => {
    const bounds = [
      { x: 96, width: 160 },   // Play/Pause
      { x: 268, width: 228 },  // Episodes
      { x: 508, width: 304 },  // Audio & subtitles
      { x: 824, width: 228 },  // Source
      { x: 1584, width: 240 }, // Next episode
    ];
    expect(spatialControlIndex(96, bounds)).toBe(0);
    expect(spatialControlIndex(350, bounds)).toBe(1);
    expect(spatialControlIndex(650, bounds)).toBe(2);
    expect(spatialControlIndex(900, bounds)).toBe(3);
    expect(spatialControlIndex(1700, bounds)).toBe(4);
  });

  it("normalizes and clamps intro, recap, and credits markers for the timeline", () => {
    const markers = timelineSegments(
      [
        { kind: "recap", start_ms: 0, end_ms: 30_000 },
        { kind: "intro", start_ms: 90_000, end_ms: 180_000 },
        { kind: "credits", start_ms: 1_200_000, end_ms: 1_500_000 },
      ],
      1400,
    );
    expect(markers).toHaveLength(3);
    expect(markers[0]).toEqual({ kind: "recap", left: 0, width: 30 / 1400 });
    expect(markers[1]).toEqual({ kind: "intro", left: 90 / 1400, width: 90 / 1400 });
    expect(markers[2]).toEqual({ kind: "credits", left: 1200 / 1400, width: 200 / 1400 });
  });

  it("retains series clearlogo and landscape when resolving a series card to an episode", () => {
    const series: Card = {
      identity: { kind: "series", id: "tt0409591", ids: [] },
      provider_id: "metadata",
      title: "Naruto",
      logo: "https://art.example/naruto-logo.png",
      landscape: "https://art.example/naruto-bg.jpg",
      badges: [],
    };
    const episode: Card = {
      identity: { kind: "series", id: "tt0409591:1:1", ids: [], episode: { order: "aired", season: 1, episode: 1 } },
      parent_identity: { kind: "series", id: "tt0409591", ids: [] },
      provider_id: "metadata",
      title: "Naruto",
      subtitle: "S1 · E1",
      badges: [],
    };
    const merged = presentationCard(series, episode);
    expect(merged.logo).toBe("https://art.example/naruto-logo.png");
    expect(merged.landscape).toBe("https://art.example/naruto-bg.jpg");
  });

  it("excludes failed sources per media, prefers distinct healthy providers, and demotes globally broken providers", () => {
    let stored: string | null = null;
    const health = new SourceHealth({ load: () => stored, save: v => { stored = v; } });
    const torrent1: Source = { id: "t1", title: "Torrentio 1080p", source_addon_id: "addon:torrentio", presentation: { provider_name: "Torrentio" } };
    const torrent2: Source = { id: "t2", title: "Torrentio 720p", source_addon_id: "addon:torrentio", presentation: { provider_name: "Torrentio" } };
    const vidlink: Source = { id: "v1", title: "VidLink HD", source_addon_id: "vsources:1", presentation: { source_id: "vidlink2", provider_name: "VidLink" } };
    const rows = [torrent1, torrent2, vidlink];
    const ids = ["t1", "t2", "v1"];
    const now = 1_700_000_000_000;

    // After torrent1 fails on Hexed, next pick jumps straight to VidLink (distinct healthy provider)
    health.recordFailure("title:hexed", torrent1, now);
    expect(health.isExcludedForTitle("title:hexed", torrent1, now + 1000)).toBe(true);
    expect(health.isDegraded(torrent1, now + 1000)).toBe(false);
    const next = health.pickNextCandidate("title:hexed", rows, ids, new Set(["t1"]), new Set([supplierKey(torrent1)]), now + 1000);
    expect(next).toBe("v1");

    // Single-title failures never globally degrade Torrentio for another show
    health.recordFailure("title:hexed", torrent2, now + 2000);
    expect(health.isDegraded(torrent1, now + 3000)).toBe(false);

    // Failures across a second distinct title trigger the global circuit breaker
    health.recordFailure("title:other", torrent1, now + 4000);
    expect(health.isDegraded(torrent1, now + 5000)).toBe(true);
    const pickOnThirdTitle = health.pickNextCandidate("title:third", rows, ids, new Set(), new Set(), now + 5000);
    expect(pickOnThirdTitle).toBe("v1");

    // Manual success immediately restores provider health
    health.recordSuccess("title:third", torrent1, now + 6000);
    expect(health.isDegraded(torrent1, now + 7000)).toBe(false);
  });

  it("lands directly on episodes when pressing Down from Detail hero even when seasons exist", () => {
    let zone = "hero";
    let column = 0;
    let row = 0;
    const nav = createHeroNavigation({
      focus: { zone: () => zone, setZone: (v: any) => { zone = typeof v === "function" ? v(zone) : v; }, column: () => column, setColumn: (v: any) => { column = typeof v === "function" ? v(column) : v; } },
      action: vi.fn() as any,
      row: ((v: any) => { row = typeof v === "function" ? v(row) : v; }) as any,
      homeNavIndex: () => 0,
      home: { rows: () => [], resolve: () => 0, remember: () => {} },
      detail: { hasEpisodes: () => true, recommendations: () => 5, seasons: () => 3, remembered: () => 2 },
    });
    nav(0, 1, "detail");
    expect(zone).toBe("episodes");
    expect(column).toBe(2);
  });
});
