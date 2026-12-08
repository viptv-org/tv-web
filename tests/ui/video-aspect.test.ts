import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoot, createSignal } from "solid-js";

vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: () => null,
  TvText: () => null,
  imageReady: () => true,
  isRokuUi: false,
  textScale: () => 1,
}));

import {
  applyVideoBox,
  bindVideoAspect,
  computeVideoBox,
  resetVideoBox,
  syncVideoAspect,
  type VideoAspectMode,
} from "../../src/tv-solid/remote/player/video-aspect";
import { createPlayerChrome } from "../../src/tv-solid/remote/player-chrome";
import { createPlayerNavigation } from "../../src/tv-solid/remote/navigation/player";
import { createPlayerActivation } from "../../src/tv-solid/remote/activation/player";
import { LAYOUT } from "../../src/tv-solid/remote/layout";
import { SKIP_BUTTON } from "../../src/tv-solid/remote/player/skip-intro";
import { icon } from "../../src/tv-solid/remote/visuals";
import { RemotePlayback } from "../../src/tv-solid/remote/playback";
import type { RemoteTvApi } from "../../src/tv-solid/remote/api";
import type { Card, Lease } from "../../src/tv-solid/remote/types";
import { IDLE_SNAPSHOT, type Player } from "../../vendor/video/src/types";

function setIntrinsicSize(video: HTMLVideoElement, width: number, height: number): void {
  Object.defineProperty(video, "videoWidth", { configurable: true, value: width });
  Object.defineProperty(video, "videoHeight", { configurable: true, value: height });
}

function setLayerSize(layer: HTMLElement, width: number, height: number): void {
  Object.defineProperty(layer, "clientWidth", { configurable: true, value: width });
  Object.defineProperty(layer, "clientHeight", { configurable: true, value: height });
}

const cleanups: (() => void)[] = [];
const controllers: RemotePlayback[] = [];

afterEach(async () => {
  while (cleanups.length) cleanups.pop()?.();
  await Promise.all(controllers.splice(0).map((controller) => controller.dispose()));
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("computeVideoBox aspect math", () => {
  const cases: {
    name: string;
    vw: number;
    vh: number;
    mw: number;
    mh: number;
    fit: { left: number; top: number; width: number; height: number };
    fill: { left: number; top: number; width: number; height: number };
  }[] = [
    {
      name: "16:9 media in 1920x1080",
      vw: 1920,
      vh: 1080,
      mw: 1920,
      mh: 1080,
      fit: { left: 0, top: 0, width: 1920, height: 1080 },
      fill: { left: 0, top: 0, width: 1920, height: 1080 },
    },
    {
      name: "2.39:1 cinemascope (1920x804) in 1920x1080",
      vw: 1920,
      vh: 1080,
      mw: 1920,
      mh: 804,
      fit: { left: 0, top: 138, width: 1920, height: 804 },
      fill: {
        left: (1920 - 1080 * (1920 / 804)) / 2,
        top: 0,
        width: 1080 * (1920 / 804),
        height: 1080,
      },
    },
    {
      name: "4:3 classic (1440x1080) in 1920x1080",
      vw: 1920,
      vh: 1080,
      mw: 1440,
      mh: 1080,
      fit: { left: 240, top: 0, width: 1440, height: 1080 },
      fill: { left: 0, top: -180, width: 1920, height: 1440 },
    },
    {
      name: "portrait (1080x1920) in 1920x1080",
      vw: 1920,
      vh: 1080,
      mw: 1080,
      mh: 1920,
      fit: { left: 656.25, top: 0, width: 607.5, height: 1080 },
      fill: { left: 0, top: (1080 - 1920 / (1080 / 1920)) / 2, width: 1920, height: 1920 / (1080 / 1920) },
    },
    {
      name: "16:9 media in ultrawide viewport (2560x1080)",
      vw: 2560,
      vh: 1080,
      mw: 1920,
      mh: 1080,
      fit: { left: 320, top: 0, width: 1920, height: 1080 },
      fill: { left: 0, top: -180, width: 2560, height: 1440 },
    },
    {
      name: "2.39:1 media (1920x804) in ultrawide viewport (2560x1080)",
      vw: 2560,
      vh: 1080,
      mw: 1920,
      mh: 804,
      fit: { left: 0, top: 4, width: 2560, height: 1072 },
      fill: {
        left: (2560 - 1080 * (1920 / 804)) / 2,
        top: 0,
        width: 1080 * (1920 / 804),
        height: 1080,
      },
    },
  ];

  for (const item of cases) {
    it(`preserves exact aspect ratio without stretching for ${item.name}`, () => {
      const expectedAspect = item.mw / item.mh;

      const fit = computeVideoBox(item.vw, item.vh, item.mw, item.mh, "fit");
      expect(fit.explicit).toBe(true);
      expect(fit.objectFit).toBe("contain");
      expect(fit.width / fit.height).toBeCloseTo(expectedAspect, 9);
      expect(fit.left).toBeCloseTo(item.fit.left, 6);
      expect(fit.top).toBeCloseTo(item.fit.top, 6);
      expect(fit.width).toBeCloseTo(item.fit.width, 6);
      expect(fit.height).toBeCloseTo(item.fit.height, 6);
      expect(fit.left).toBeGreaterThanOrEqual(-1e-9);
      expect(fit.top).toBeGreaterThanOrEqual(-1e-9);
      expect(fit.width).toBeLessThanOrEqual(item.vw + 1e-9);
      expect(fit.height).toBeLessThanOrEqual(item.vh + 1e-9);

      const fill = computeVideoBox(item.vw, item.vh, item.mw, item.mh, "fill");
      expect(fill.explicit).toBe(true);
      expect(fill.objectFit).toBe("cover");
      expect(fill.width / fill.height).toBeCloseTo(expectedAspect, 9);
      expect(fill.left).toBeCloseTo(item.fill.left, 6);
      expect(fill.top).toBeCloseTo(item.fill.top, 6);
      expect(fill.width).toBeCloseTo(item.fill.width, 6);
      expect(fill.height).toBeCloseTo(item.fill.height, 6);
      expect(fill.left).toBeLessThanOrEqual(1e-9);
      expect(fill.top).toBeLessThanOrEqual(1e-9);
      expect(fill.width).toBeGreaterThanOrEqual(item.vw - 1e-9);
      expect(fill.height).toBeGreaterThanOrEqual(item.vh - 1e-9);
    });
  }

  it("falls back to full-viewport box + object-fit when intrinsic video dimensions are unknown", () => {
    const fit = computeVideoBox(1920, 1080, 0, 0, "fit");
    expect(fit).toEqual({
      left: 0,
      top: 0,
      width: 1920,
      height: 1080,
      objectFit: "contain",
      explicit: false,
    });
    const fill = computeVideoBox(1920, 1080, 1920, 0, "fill");
    expect(fill).toEqual({
      left: 0,
      top: 0,
      width: 1920,
      height: 1080,
      objectFit: "cover",
      explicit: false,
    });
  });

  it("falls back safely when viewport dimensions are zero or invalid", () => {
    expect(computeVideoBox(0, 1080, 1920, 804, "fit")).toEqual({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      objectFit: "contain",
      explicit: false,
    });
  });
});

describe("DOM video aspect binding and lifecycle", () => {
  it("applies geometry on loadedmetadata, video resize, window resize, and mode toggle", () => {
    const layer = document.createElement("div");
    layer.id = "video-layer";
    setLayerSize(layer, 1920, 1080);
    const video = document.createElement("video");
    video.id = "tv-video";
    setIntrinsicSize(video, 0, 0);
    layer.appendChild(video);
    document.body.appendChild(layer);

    const onChange = vi.fn();
    const binding = bindVideoAspect(video, { onChange });
    cleanups.push(() => binding.dispose());

    binding.sync();
    expect(video.style.left).toBe("0px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("100%");
    expect(video.style.height).toBe("100%");
    expect(video.style.objectFit).toBe("contain");

    setIntrinsicSize(video, 1920, 804);
    video.dispatchEvent(new Event("loadedmetadata"));
    expect(video.style.left).toBe("0px");
    expect(video.style.top).toBe("138px");
    expect(video.style.width).toBe("1920px");
    expect(video.style.height).toBe("804px");
    expect(video.style.objectFit).toBe("contain");

    expect(binding.toggle()).toBe("fill");
    expect(onChange).toHaveBeenLastCalledWith("fill");
    expect(video.style.left).toBe("-329.55px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("2579.1px");
    expect(video.style.height).toBe("1080px");
    expect(video.style.objectFit).toBe("cover");

    setIntrinsicSize(video, 1440, 1080);
    video.dispatchEvent(new Event("resize"));
    expect(video.style.left).toBe("0px");
    expect(video.style.top).toBe("-180px");
    expect(video.style.width).toBe("1920px");
    expect(video.style.height).toBe("1440px");
    expect(video.style.objectFit).toBe("cover");

    expect(binding.toggle()).toBe("fit");
    expect(onChange).toHaveBeenLastCalledWith("fit");
    expect(video.style.left).toBe("240px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("1440px");
    expect(video.style.height).toBe("1080px");
    expect(video.style.objectFit).toBe("contain");

    setLayerSize(layer, 1280, 720);
    window.dispatchEvent(new Event("resize"));
    expect(video.style.left).toBe("160px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("960px");
    expect(video.style.height).toBe("720px");
    expect(video.style.objectFit).toBe("contain");

    binding.reset(true);
    expect(video.style.left).toBe("0px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("100%");
    expect(video.style.height).toBe("100%");
    expect(video.style.objectFit).toBe("contain");
  });

  it("handles Roku and non-DOM video objects gracefully without crashing", () => {
    expect(() => applyVideoBox(null, computeVideoBox(1920, 1080, 1920, 804, "fit"))).not.toThrow();
    expect(() => resetVideoBox(undefined)).not.toThrow();
    expect(() => syncVideoAspect({ videoWidth: 1920, videoHeight: 804 } as Partial<HTMLVideoElement>)).not.toThrow();
    const binding = bindVideoAspect({} as Partial<HTMLVideoElement>);
    expect(binding.mode()).toBe("fit");
    expect(binding.toggle()).toBe("fill");
    expect(() => binding.reset(true)).not.toThrow();
    expect(() => binding.dispose()).not.toThrow();
  });

  it("syncs RemotePlayback aspect mode across toggle, metadata updates, and stop reset", async () => {
    const layer = document.createElement("div");
    layer.id = "video-layer";
    setLayerSize(layer, 1920, 1080);
    const video = document.createElement("video");
    video.id = "tv-video";
    setIntrinsicSize(video, 0, 0);
    layer.appendChild(video);
    document.body.appendChild(layer);

    const setPictureMode = vi.fn(async () => {});
    const mockPlayer = {
      snapshot: { ...IDLE_SNAPSHOT },
      capabilities: { platform: "html5" },
      subscribe: vi.fn(() => () => {}),
      open: vi.fn(async () => {}),
      play: vi.fn(async () => {}),
      pause: vi.fn(async () => {}),
      selectTextTrack: vi.fn(async () => {}),
      setPictureMode,
      stop: vi.fn(async () => {}),
      dispose: vi.fn(async () => {}),
    };
    vi.stubGlobal("__viptvCreatePlayer", () => mockPlayer as unknown as Player);

    const card: Card = {
      identity: { kind: "movie", id: "cinema", ids: [] },
      provider_id: "stremio",
      title: "Cinema",
      badges: [],
    };
    const lease: Lease = {
      id: "lease-1",
      status: "ready",
      expires_at: Date.now() / 1000 + 3600,
      renew_after_seconds: 1200,
      actions: {
        pause: true,
        seek: true,
        restart: true,
        change_source: true,
        episodes: false,
        next_episode: false,
        tracks: true,
        subtitle_style: false,
        report_progress: false,
      },
      delivery: { kind: "gateway", url: "https://media.example/cinema.m3u8", format: "hls" },
    };
    const api = {
      admit: vi.fn(async () => lease),
      release: vi.fn(async () => {}),
      call: vi.fn(async () => ({})),
      serverNow: Date.now(),
    };
    const modes: VideoAspectMode[] = [];
    const playback = new RemotePlayback(
      api as unknown as RemoteTvApi,
      "webos",
      video,
      vi.fn(),
      vi.fn(),
      undefined,
      undefined,
      (mode) => modes.push(mode),
    );
    controllers.push(playback);

    expect(playback.supportsVideoAspect).toBe(true);
    expect(playback.aspectMode).toBe("fit");

    await playback.start(card, { id: "s1" }, false);
    setIntrinsicSize(video, 1920, 804);
    video.dispatchEvent(new Event("loadedmetadata"));
    expect(video.style.top).toBe("138px");
    expect(video.style.height).toBe("804px");
    expect(video.style.objectFit).toBe("contain");

    expect(playback.toggleAspectMode()).toBe("fill");
    expect(modes).toEqual(["fill"]);
    expect(setPictureMode).toHaveBeenLastCalledWith("fill");
    expect(video.style.left).toBe("-329.55px");
    expect(video.style.width).toBe("2579.1px");
    expect(video.style.objectFit).toBe("cover");

    await playback.stop();
    expect(playback.aspectMode).toBe("fit");
    expect(modes).toEqual(["fill", "fit"]);
    expect(setPictureMode).toHaveBeenLastCalledWith("fit");
    expect(video.style.left).toBe("0px");
    expect(video.style.top).toBe("0px");
    expect(video.style.width).toBe("100%");
    expect(video.style.height).toBe("100%");
    expect(video.style.objectFit).toBe("contain");
  });
});

describe("player controls Fit/Fill button, layout, navigation, and activation", () => {
  it("lays out every player control without overlap or overflow on 1920x1080 and updates Fit/Fill label and icon", () => {
    const dispose = createRoot((end) => {
      const [choice, setChoice] = createSignal(0);
      const [seek, setSeek] = createSignal<number | undefined>(undefined);
      const [, setShowControls] = createSignal(true);
      const [aspectMode, setAspectMode] = createSignal<VideoAspectMode>("fit");
      const [canAspect, setCanAspect] = createSignal(true);

      const chrome = createPlayerChrome({
        screen: () => "player",
        overlay: () => undefined,
        choice,
        setChoice,
        seek,
        setSeek,
        setShowControls,
        canPause: () => true,
        canSeek: () => true,
        canEpisodes: () => true,
        canTracks: () => true,
        canChangeSource: () => true,
        canAspect,
        aspectMode,
        nextAvailable: () => true,
        segment: () => ({ kind: "intro", start_ms: 0, end_ms: 30000 }),
        skipEnabled: () => true,
        skipText: () => "Skip intro",
        seekBusy: () => false,
        pauseRequested: () => false,
        loading: () => false,
        error: () => "",
        playing: () => true,
      });

      const tools = chrome.tools();
      expect(tools.map((tool) => tool.id)).toEqual([
        "episodes",
        "tracks",
        "sources",
        "aspect",
        "next",
        "skip",
      ]);
      const aspectTool = tools.find((tool) => tool.id === "aspect")!;
      expect(aspectTool.label).toBe("Fit");
      expect(aspectTool.icon).toBe("fit");

      const bounds = chrome.buttonBounds();
      expect(bounds).toHaveLength(7);
      for (let i = 0; i < bounds.length; i++) {
        expect(bounds[i].x).toBeGreaterThanOrEqual(LAYOUT.inset);
        expect(bounds[i].x + bounds[i].width).toBeLessThanOrEqual(LAYOUT.rightEdge);
        if (i > 0) {
          expect(bounds[i - 1].x + bounds[i - 1].width + LAYOUT.controlGap).toBeLessThanOrEqual(bounds[i].x);
        }
      }
      const skipTool = tools.find((tool) => tool.id === "skip")!;
      expect(skipTool.x).toBe(SKIP_BUTTON.x);
      expect(skipTool.x + skipTool.width).toBe(LAYOUT.rightEdge);

      setAspectMode("fill");
      const fillTool = chrome.tools().find((tool) => tool.id === "aspect")!;
      expect(fillTool.label).toBe("Fill");
      expect(fillTool.icon).toBe("fill");
      expect(fillTool.x).toBe(aspectTool.x);
      expect(fillTool.width).toBe(aspectTool.width);

      setCanAspect(false);
      expect(chrome.tools().map((tool) => tool.id)).not.toContain("aspect");
      return end;
    });
    cleanups.push(dispose);
  });

  it("navigates with D-pad to the Fit/Fill button and toggles aspect mode on OK/Enter", async () => {
    let dispose!: () => void;
    let move!: (dx: number, dy: number) => void;
    let activate!: () => Promise<void>;
    let getChoice!: () => number;
    let getAspect!: () => VideoAspectMode;
    const hideControls = vi.fn();
    const setPlaying = vi.fn(async () => {});

    createRoot((end) => {
      dispose = end;
      const [choice, setChoice] = createSignal(0);
      const [seek, setSeek] = createSignal<number | undefined>(undefined);
      const [showControls, setShowControls] = createSignal(true);
      const [aspectMode, setAspectMode] = createSignal<VideoAspectMode>("fit");
      getChoice = choice;
      getAspect = aspectMode;

      const chrome = createPlayerChrome({
        screen: () => "player",
        overlay: () => undefined,
        choice,
        setChoice,
        seek,
        setSeek,
        setShowControls,
        canPause: () => true,
        canSeek: () => true,
        canEpisodes: () => false,
        canTracks: () => true,
        canChangeSource: () => true,
        canAspect: () => true,
        aspectMode,
        nextAvailable: () => true,
        segment: () => undefined,
        skipEnabled: () => true,
        skipText: () => "Skip intro",
        seekBusy: () => false,
        pauseRequested: () => false,
        loading: () => false,
        error: () => "",
        playing: () => true,
      });

      const nav = createPlayerNavigation({
        selection: {
          index: choice,
          set: setChoice,
          timeline: chrome.timelineFocused,
          setTimeline: chrome.setTimelineFocused,
        },
        timeline: {
          seeking: () => false,
          allowed: () => true,
          duration: () => 100,
          position: () => 0,
          preview: seek,
          setPreview: setSeek,
        },
        controls: {
          count: () => chrome.buttons().length,
          bounds: chrome.buttonBounds,
          show: () => setShowControls(true),
          activity: hideControls,
        },
        scope: () => 1,
      });
      move = nav.move;

      activate = createPlayerActivation({
        player: {
          seek: vi.fn(async () => {}),
          player: { pause: vi.fn(async () => {}), play: vi.fn(async () => {}) },
        } as unknown as Parameters<typeof createPlayerActivation>[0]["player"],
        snapshot: () => ({ state: "playing", time: { positionSeconds: 10, durationSeconds: 100, bufferedRanges: [] } } as never),
        actions: () => ({ pause: true, seek: true, restart: true, change_source: true, episodes: false, next_episode: true, tracks: true, subtitle_style: false, report_progress: false }),
        action: () => undefined,
        channel: () => undefined,
        choice,
        buttons: chrome.buttons,
        timeline: { value: seek, set: setSeek, seeking: vi.fn() },
        chrome: { visible: showControls, set: setShowControls, hide: hideControls },
        segments: { active: () => undefined, clear: vi.fn(), refresh: vi.fn(async () => {}) },
        setPlaying,
        skipEnabled: () => true,
        next: vi.fn(async () => {}),
        tracks: vi.fn(),
        play: vi.fn() as never,
        toggleAspect: () => setAspectMode((mode) => (mode === "fit" ? "fill" : "fit")),
        details: vi.fn() as never,
        dialogs: { open: vi.fn() },
      });
    });
    cleanups.push(dispose);

    move(0, -1);
    expect(getChoice()).toBe(0);
    move(1, 0);
    move(1, 0);
    move(1, 0);
    expect(getChoice()).toBe(3);

    await activate();
    expect(getAspect()).toBe("fill");
    expect(setPlaying).not.toHaveBeenCalled();
    expect(hideControls).toHaveBeenCalled();

    await activate();
    expect(getAspect()).toBe("fit");
  });

  it("renders valid SVG data URIs for fit and fill icons", () => {
    for (const name of ["fit", "fill"]) {
      const uri = icon(name, false);
      expect(uri.startsWith("data:image/svg+xml,")).toBe(true);
      const svg = decodeURIComponent(uri.slice("data:image/svg+xml,".length));
      expect(svg).toContain(`data-icon="${name}"`);
      expect(svg).toContain("<path d=");
    }
  });
});
