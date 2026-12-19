import { describe, expect, it, vi } from "vitest";
import { RemoteTvApi } from "../../src/tv-solid/remote/api";
import {
  hydrateV4Bootstrap,
  hydrateV4Card,
  hydrateV4Controls,
  hydrateV4Detail,
  type V4BootResponse,
} from "../../src/tv-solid/remote/v4-hydrate";

function memoryStore(initial: { accessToken: string; refreshToken: string } | null = null) {
  let saved = initial;
  return {
    load: async () => saved,
    save: async (tokens: { accessToken: string; refreshToken: string }) => {
      saved = tokens;
    },
    clear: async () => {
      saved = null;
    },
  };
}

describe("tv-web API v4 hydration & single-RTT flows", () => {
  it("hydrates hoisted origins and deterministic card.view without server decoration", () => {
    const origins = [{ provider_id: "stremio", connection_id: "addon:10", incarnation: "abc" }];
    const card = hydrateV4Card(
      {
        identity: { kind: "movie", id: "tt0800369" },
        o: 0,
        provider_id: "addon:10",
        title: "Thor",
        poster: "https://img/p.jpg",
        landscape: "https://img/l.jpg",
        badges: ["+2 New"],
        metadata: { year: 2011, runtime_minutes: 115, rating: 7.0, certification: "PG-13", genres: ["Action", "Fantasy"] },
        action: "play",
        resume_ms: 90000,
      },
      origins,
      new Set(["movie:tt0800369"]),
      true,
    );
    expect(card.metadata_origin).toEqual(origins[0]);
    expect(card.view?.saved).toBe(true);
    expect(card.view?.metadata_parts).toEqual(["2011", "1h 55m", "PG-13", "★ 7.0", "Action", "Fantasy"]);
    expect(card.view?.tile_badge).toEqual({ label: "+2 New", role: "accent" });
    expect(card.view?.preview?.action).toBe("play");
    expect(card.view?.preview?.resume_position_millis).toBe(90000);
  });

  it("expands compact string control choices", () => {
    const controls = hydrateV4Controls({
      media_types: ["movie"],
      controls: [{ id: "genre", label: "Genre", kind: "SingleChoice", required: false, choices: ["Action", { value: "sci-fi", label: "Sci-Fi" }] }],
      catalogs: [],
      discovery: { availability: "available" },
      search: { availability: "available" },
    });
    expect(controls.controls[0]?.choices).toEqual([
      { value: "Action", label: "Action" },
      { value: "sci-fi", label: "Sci-Fi" },
    ]);
  });

  it("performs 1-RTT POST /api/v4/boot, populates freshIdentity without /api/auth/me, and supports 1-RTT browse & detail", async () => {
    const calls: string[] = [];
    const bootPayload: V4BootResponse = {
      contract_version: 4,
      tokens: { access_token: "new-access", refresh_token: "new-refresh", expires_in: 900 },
      identity: {
        profile_id: "5",
        role: "owner",
        profile_setup_required: false,
        can_create_profile: true,
        account: { id: "1", name: "Chayce", username: "chayce" },
        account_capabilities: { manage_account: true },
      },
      profile_management: {
        profiles: [{ id: "5", name: "Main", locked: false, can_delete: false, selection_requires_parent: false }],
        avatar_ids: [],
        capabilities: {},
        parent: { pin_configured: false, unlocked: false, restricted: false },
      },
      revisions: { library: "1", configuration: "1", addons: "a", policy: "0", preferences: "1", profiles: "1" },
      discovery_summary: {
        media_types: ["movie", "series"],
        calendar_available: true,
        discovery_available: true,
        search_available: true,
        home_genres: ["Action"],
      },
      saved_ids: ["movie:tt0800369"],
      origins: [{ provider_id: "stremio", connection_id: "addon:10", incarnation: "inc1" }],
      home_shell: {
        revision: 1,
        complete: true,
        featured: [{ identity: { kind: "movie", id: "tt0800369" }, o: 0, provider_id: "addon:10", title: "Thor" }],
        rows: [{ id: "continue", title: "Continue Watching", state: "Ready", cards: [] }],
        next_row_offset: null,
      },
    };

    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/api/v4/boot")) {
        return new Response(JSON.stringify(bootPayload), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.includes("/api/v4/profiles/5/browse")) {
        const omitControls = url.includes("controls_etag=etag123");
        return new Response(
          JSON.stringify({
            ...(omitControls ? {} : { controls: { media_types: ["movie"], controls: [], catalogs: [], discovery: { availability: "available" }, search: { availability: "available" } } }),
            controls_etag: "etag123",
            cards: [{ identity: { kind: "movie", id: "tt0800369" }, o: 0, provider_id: "addon:10", title: "Thor" }],
            origins: bootPayload.origins,
            complete: true,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/api/v4/profiles/5/detail/movie/tt0800369")) {
        return new Response(
          JSON.stringify({
            item: { identity: { kind: "movie", id: "tt0800369" }, o: 0, provider_id: "addon:10", title: "Thor" },
            saved: true,
            seasons: [],
            episodes: [],
            recommendations: [],
            recommendations_deferred: true,
            viewing_action: { action: "play", target_card: null },
            origins: bootPayload.origins,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    });

    const api = new RemoteTvApi("https://beta-viptv.syek.tech", memoryStore({ accessToken: "old", refreshToken: "ref" }), fetcher as unknown as typeof fetch);
    await api.restore();
    const boot = await api.bootstrap();
    expect(api.v4Supported).toBe(true);
    expect(boot.home?.featured[0]?.view?.saved).toBe(true);
    expect(api.lastDiscoverySummary?.media_types).toEqual(["movie", "series"]);

    // freshIdentity() must resolve from v4 boot WITHOUT calling /api/auth/me!
    const identity = await api.freshIdentity();
    expect(identity.role).toBe("owner");
    expect(identity.manageAccount).toBe(true);
    expect(calls.some((u) => u.includes("/api/auth/me"))).toBe(false);

    // 1-RTT browse + cached controls_etag on 2nd call
    const b1 = await api.browseV4("movie");
    expect(b1.controls).toBeDefined();
    expect(b1.page.cards).toHaveLength(1);
    const b2 = await api.browseV4("movie", { skip: 24 });
    expect(calls[calls.length - 1]).toContain("controls_etag=etag123");
    expect(b2.controls).toBeDefined();

    // 1-RTT detail with embedded viewing_action + deferred recommendations
    const det = await api.detailV4(b1.page.cards[0]!);
    expect(det.saved).toBe(true);
    expect(det.recommendationsDeferred).toBe(true);
    expect(det.viewingAction).toBeDefined();
    expect(hydrateV4Detail).toBeDefined();
    expect(hydrateV4Bootstrap).toBeDefined();
  });
});
