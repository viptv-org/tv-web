import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  return { ...solid, memo: solid.createMemo, effect: solid.createRenderEffect, Config: { animationsEnabled: true } };
});
vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: () => null,
  TvText: () => null,
  textScale: () => 1,
  setTextScale: vi.fn(),
}));
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  applyAccentColor: vi.fn(),
  palette: { bg: "#0B0B0C", text: "#F4F2EE", muted: "#B6B4AF", surface: "#171719", accent: "#FFFFFF" },
}));

import { ProviderSubtitles } from "../../src/tv-solid/remote/player/provider-subtitles";
import { preparationEpisodeText } from "../../src/tv-solid/remote/preparation-text";
import { createIntegrationSettings } from "../../src/tv-solid/remote/settings/integrations";
import { createSettingsScene } from "../../src/tv-solid/remote/settings-scene";
import { createSourceIntent } from "../../src/tv-solid/remote/source-picker/intent";
import type { Card } from "../../src/tv-solid/remote/types";
import { landingFixture } from "./landing-fixture";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Roku UX, subtitles, settings, and playback polish", () => {
  it("renders provider subtitles via overlay cue callback on Roku and supports manual offset + reset on Direct Play", async () => {
    const vtt = "WEBVTT\n\n00:00:02.000 --> 00:00:05.000\nHello Roku\n";
    const hash = "a".repeat(64);
    const cues: string[] = [];
    const request = vi.fn(async (path: string) => {
      if (path.endsWith("/subtitles")) return { canonical_vtt: vtt, subtitle_hash: hash };
      throw Object.assign(new Error("Direct Play has no remote auto-sync"), { status: 400 });
    });
    const fakeVideo = {} as HTMLVideoElement; // No addTextTrack (Roku host)
    const subtitles = new ProviderSubtitles(
      fakeVideo,
      request as any,
      "/api/playback/lease-1",
      { id: "sub-1", label: "English", language: "eng" },
      undefined,
      (text) => cues.push(text),
    );
    await subtitles.attach();
    expect(subtitles.ready).toBe(true);

    subtitles.tick(3.0);
    expect(cues.at(-1)).toBe("Hello Roku");

    // Shifting +2.0 s makes the cue appear 2 seconds later (at 4.0..7.0 instead of 2.0..5.0)
    await subtitles.manual(2.0);
    subtitles.tick(3.0);
    expect(cues.at(-1)).toBe("");
    subtitles.tick(5.5);
    expect(cues.at(-1)).toBe("Hello Roku");

    // Resetting timing restores 0.0 s cleanly without throwing when auto-sync is unavailable
    await subtitles.reset();
    expect(subtitles.manualSeconds).toBe(0);
    subtitles.tick(3.0);
    expect(cues.at(-1)).toBe("Hello Roku");

    subtitles.dispose();
    expect(cues.at(-1)).toBe("");
  });

  it("formats episode label for both detail and continue-watching cards without duplicating show names", () => {
    const detailEpisode: Card = {
      identity: { kind: "episode", id: "tt1:2:2", ids: [], episode: { order: "aired", season: 2, episode: 2 } },
      provider_id: "stremio",
      title: "The Door to Hell",
      subtitle: "S2 E2",
      badges: [],
    };
    const parentShow: Card = {
      identity: { kind: "series", id: "tt1", ids: [] },
      provider_id: "stremio",
      title: "Fallout",
      badges: [],
    };
    expect(preparationEpisodeText(detailEpisode, parentShow)).toBe("S2 E2 · The Door to Hell");

    const cwEpisode: Card = {
      identity: { kind: "episode", id: "tt1:2:2", ids: [], episode: { order: "aired", season: 2, episode: 2 } },
      provider_id: "stremio",
      title: "Fallout",
      subtitle: "S2 E2 · The Door to Hell",
      badges: [],
    };
    expect(preparationEpisodeText(cwEpisode)).toBe("S2 E2 · The Door to Hell");

    const movie: Card = {
      identity: { kind: "movie", id: "tt2", ids: [] },
      provider_id: "stremio",
      title: "Dune",
      subtitle: "2024 · 2h 46m",
      badges: [],
    };
    expect(preparationEpisodeText(movie)).toBe("");
  });

  it("shows enabled VIPTV Sources providers and updates the Providers drawer in place", async () => {
    let modal: any;
    const open = vi.fn((value) => { modal = value; });
    const update = vi.fn((value) => { modal = value; });
    const close = vi.fn(() => { modal = undefined; });
    const load = createIntegrationSettings({
      request: vi.fn(async () => ({
        revision: 3,
        schemas: [{
          plugin_id: "vsources",
          name: "VIPTV Sources",
          state: "Ready",
          runtime_enabled: true,
          credential_fields: [],
          connection_id: "vsources:1",
          provider_choices: [
            { id: "vidlink", label: "VidLink" },
            { id: "vixsrc", label: "VixSrc" },
          ],
          maximum_providers: 2,
          saved_provider_count: 1,
          saved_providers: ["vidlink"],
        }],
      })) as any,
      path: (p) => p,
      mayWrite: async () => true,
      dialogs: { open, update, close, dismiss: close },
      prompt: vi.fn(),
      notify: vi.fn(),
      reload: vi.fn(async () => {}),
    });

    const rows = await load(new AbortController().signal);
    expect(rows[0].description).toBe("1 provider enabled");
    rows[0].run();
    const providersRow = modal.items.find((item: any) => item.id === "providers");
    expect(providersRow.value).toBe("1 selected");
    providersRow.run();

    expect(modal.title).toBe("Providers");
    expect(modal.items[0].value).toBe("✓ Enabled");
    expect(modal.items[1].value).toBe("Off");

    // Toggling updates the Providers drawer in place without kicking back to the form
    modal.items[1].run();
    expect(update).toHaveBeenCalledTimes(1);
    expect(modal.title).toBe("Providers");
    expect(modal.items[0].value).toBe("✓ Enabled");
    expect(modal.items[1].value).toBe("✓ Enabled");
  });

  it("caches settings tabs and reloads in place without wiping items or calling preferences for About", async () => {
    const loadingHistory: boolean[] = [];
    let currentScreen: any = "settings";
    let loadedPref: any;
    const preferencesSpy = vi.fn(async () => ({
      revision: 1,
      preferences: {},
      controls: [{ id: "accent_color", group: "display", kind: "swatches", label: "Accent", choices: [{ label: "White", value: "#FFFFFF" }] }],
    }));
    const scene = createSettingsScene({
      landing: landingFixture,
      api: {
        origin: "https://beta.example",
        profile: "p1",
        scoped: (p: string) => p,
        profiles: vi.fn(async () => ({ profiles: [{ id: "p1", name: "Main" }], capabilities: {} })),
        preferences: preferencesSpy,
        canManageAccount: vi.fn(async () => true),
        signOut: vi.fn(async () => {}),
      } as any,
      call: vi.fn(async () => ({ revision: 1, schemas: [], addons: [] })) as any,
      run: async (w) => { await w(); },
      fail: vi.fn(),
      retry: vi.fn(),
      dialogs: { open: vi.fn(), close: vi.fn(), dismiss: vi.fn() },
      prompt: vi.fn(),
      notify: vi.fn(),
      screen: () => currentScreen,
      setScreen: (v) => { currentScreen = v; },
      loading: ((v: boolean) => { loadingHistory.push(v); }) as any,
      preferences: () => loadedPref,
      adoptPreferences: (value: any) => { loadedPref = value; },
      accountEmail: () => "user@example.com",
      management: () => undefined,
      setManagement: vi.fn(),
      canManageAccount: () => true,
      setCanManageAccount: vi.fn(),
      devicePlayback: { ready: Promise.resolve(), autoplay: true, across: () => false, hdrPassthrough: "auto" } as any,
      deviceScope: () => "scope",
      scope: () => new AbortController().signal,
      stopPlayer: vi.fn(async () => {}),
      resetScope: vi.fn(),
      clearProfileView: vi.fn(),
      calibrate: vi.fn() as any,
      navigation: { zone: () => "settings-nav", column: () => 0, setZone: vi.fn() as any, setColumn: vi.fn() as any },
      manageProfile: vi.fn(),
    });

    const displayIdx = scene.tabIndex("Display");
    const aboutIdx = scene.tabIndex("About");

    await scene.load(displayIdx, new AbortController().signal);
    expect(scene.items().length).toBe(1);
    const firstItems = scene.items();
    const firstRow = firstItems[0];
    loadingHistory.length = 0;

    // Preserve-items reload (e.g. after toggling a setting) never sets loading(true)
    await scene.load(displayIdx, new AbortController().signal, { preserveItems: true });
    expect(loadingHistory).not.toContain(true);
    expect(scene.items().length).toBe(1);
    expect(scene.items()).toBe(firstItems);
    expect(scene.items()[0]).toBe(firstRow);

    // Switching to About then back to cached Display never sets loading(true).
    loadingHistory.length = 0;
    await scene.load(aboutIdx, new AbortController().signal);
    await scene.load(displayIdx, new AbortController().signal);
    expect(loadingHistory).not.toContain(true);
    expect(scene.items()).toBe(firstItems);
    expect(scene.items()[0]).toBe(firstRow);
    scene.reset();
  });

  it("keeps a fast tab responsive while an earlier tab request is still pending", async () => {
    let resolvePreferences!: (value: any) => void;
    const preferencesSpy = vi.fn(() => new Promise<any>((resolve) => { resolvePreferences = resolve; }));
    const settings = createSettingsScene({
      landing: landingFixture,
      api: {
        origin: "https://beta.example",
        profile: "p1",
        scoped: (p: string) => p,
        profiles: vi.fn(async () => ({ profiles: [{ id: "p1", name: "Main" }], capabilities: {} })),
        preferences: preferencesSpy,
        canManageAccount: vi.fn(async () => true),
        signOut: vi.fn(async () => {}),
      } as any,
      call: vi.fn(async () => ({ revision: 1, schemas: [], addons: [] })) as any,
      run: async (w) => { await w(); },
      fail: vi.fn(),
      retry: vi.fn(),
      dialogs: { open: vi.fn(), close: vi.fn(), dismiss: vi.fn() },
      prompt: vi.fn(),
      notify: vi.fn(),
      screen: () => "settings",
      setScreen: vi.fn(),
      loading: vi.fn() as any,
      preferences: () => undefined,
      adoptPreferences: vi.fn(),
      accountEmail: () => "user@example.com",
      management: () => undefined,
      setManagement: vi.fn(),
      canManageAccount: () => true,
      setCanManageAccount: vi.fn(),
      devicePlayback: { ready: Promise.resolve(), autoplay: true, across: () => false, hdrPassthrough: "auto" } as any,
      deviceScope: () => "scope",
      scope: () => new AbortController().signal,
      stopPlayer: vi.fn(async () => {}),
      resetScope: vi.fn(),
      clearProfileView: vi.fn(),
      calibrate: vi.fn() as any,
      navigation: { zone: () => "settings-nav", column: () => 0, setZone: vi.fn() as any, setColumn: vi.fn() as any },
      manageProfile: vi.fn(),
    });
    const slowPlayback = settings.load(settings.tabIndex("Playback"), new AbortController().signal);
    const aboutIndex = settings.tabIndex("About");
    await settings.load(aboutIndex, new AbortController().signal);
    expect(settings.tab()).toBe(aboutIndex);
    expect(settings.items()[0]?.id).toBe("about");
    resolvePreferences({ revision: 1, preferences: {}, controls: [] });
    await slowPlayback;
    expect(settings.tab()).toBe(aboutIndex);
    expect(settings.items()[0]?.id).toBe("about");
    settings.reset();
  });

  it("opens the source picker before marking discovering=true so Continue Watching does not flash loading", async () => {
    const events: string[] = [];
    let currentOp: AbortController | undefined;
    const playIntent = createSourceIntent({
      api: {
        preferredSourceDiscoverySupported: false,
        titleAction: vi.fn(async (card) => ({ card, source_selection: "ask" as const, resume_position: 0 })),
        sources: vi.fn(async () => []),
      } as any,
      begin: () => {
        currentOp = new AbortController();
        events.push("begin");
        return { id: 1, epoch: 1, operation: currentOp };
      },
      owner: {
        intent: () => 1,
        epoch: () => 1,
        operation: () => currentOp,
        replace: (op) => { currentOp = op; },
        aborted: () => false,
      },
      position: () => 0,
      manual: () => false,
      playerScreen: () => false,
      memory: async () => {
        events.push("memory");
        return {};
      },
      presentation: {
        capture: () => events.push("capture"),
        hide: () => events.push("hide"),
        show: () => events.push("show"),
      },
      resolve: vi.fn(),
      retry: vi.fn(),
      page: vi.fn() as any,
      ids: vi.fn() as any,
      loading: vi.fn() as any,
      discovering: ((v: boolean) => { if (v) events.push("discovering:true"); }) as any,
      failure: { current: () => "", set: vi.fn() as any },
      rows: () => [],
      reconcile: vi.fn(),
      publish: vi.fn(),
      play: vi.fn(async () => false),
      notify: vi.fn(),
      fail: vi.fn(),
    });

    await playIntent({ identity: { kind: "movie", id: "tt1", ids: [] }, provider_id: "stremio", title: "Test", badges: [] });
    expect(events.indexOf("show")).toBeGreaterThan(-1);
    expect(events.indexOf("discovering:true")).toBeGreaterThan(events.indexOf("show"));
  });
});
