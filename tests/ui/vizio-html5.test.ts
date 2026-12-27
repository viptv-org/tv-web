import { afterEach, describe, expect, it, vi } from "vitest";
import { FetchLoader, XhrLoader } from "hls.js";
import {
  hlsBufferLimits,
  isAutoplayBlocked,
  selectHlsLoader,
  shouldRequestAnonymousCors,
  VizioHtml5Adapter,
  type HtmlMediaLike,
} from "../../vendor/video/src/vizio-html5";
import type { OpenPlayerRequest } from "../../vendor/video/src/types";

type FakeMedia = HtmlMediaLike & {
  fire(type: string): void;
  playbackQuality: { totalVideoFrames: number; droppedVideoFrames?: number };
  paused: boolean;
  readyState: number;
  videoWidth: number;
  seeking: boolean;
};

function fakeMedia(overrides: Partial<FakeMedia> = {}): FakeMedia {
  const listeners = new Map<string, Set<() => void>>();
  const fire = (type: string) => {
    for (const listener of [...(listeners.get(type) ?? [])]) listener();
  };
  const media = {
    src: "",
    crossOrigin: null as string | null,
    volume: 1,
    muted: false,
    videoWidth: 0,
    videoHeight: 0,
    readyState: 0,
    seeking: false,
    paused: true,
    ended: false,
    error: null,
    currentTime: 0,
    duration: Number.NaN,
    playbackQuality: { totalVideoFrames: 0, droppedVideoFrames: 0 },
    textTracks: Object.assign([], { addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    getVideoPlaybackQuality() { return media.playbackQuality; },
    play: vi.fn(async () => { media.paused = false; fire("play"); }),
    pause: vi.fn(() => { media.paused = true; fire("pause"); }),
    load: vi.fn(),
    canPlayType: vi.fn(() => ""),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      const set = listeners.get(type) ?? new Set<() => void>();
      set.add(listener);
      listeners.set(type, set);
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      listeners.get(type)?.delete(listener);
    }),
    removeAttribute: vi.fn(),
    fire,
    ...overrides,
  } as unknown as FakeMedia;
  return media;
}

const request: OpenPlayerRequest = {
  url: "https://cdn.example/movie.mp4",
  kind: "vod",
  deliveryFormat: "mp4",
};

const adapters: VizioHtml5Adapter[] = [];
function adapter(media: FakeMedia, options: { unreliableFrameReporting?: boolean } = {}) {
  const instance = new VizioHtml5Adapter(media as unknown as HtmlMediaLike, options);
  adapters.push(instance);
  return instance;
}

afterEach(async () => {
  await Promise.all(adapters.splice(0).map(instance => instance.dispose()));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Vizio HTML5 recovery evidence", () => {
  it("verifies forward media progress on every platform, not only PS4", () => {
    const media = fakeMedia({ paused: false });
    const player = adapter(media) as unknown as {
      observeMediaProgress(): boolean;
      frameProgressVerified: boolean;
    };
    const now = vi.spyOn(performance, "now");
    now.mockReturnValueOnce(1_000);
    media.currentTime = 10;
    expect(player.observeMediaProgress()).toBe(false);
    expect(player.frameProgressVerified).toBe(false);
    now.mockReturnValueOnce(1_700);
    media.currentTime = 10.7;
    expect(player.observeMediaProgress()).toBe(true);
    expect(player.frameProgressVerified).toBe(true);
  });

  it("marks progress verified when decoded frame counters advance", () => {
    const media = fakeMedia({ paused: false });
    const player = adapter(media) as unknown as {
      frameDiagnostics(): { videoFrameProgress?: string };
      frameProgressVerified: boolean;
    };
    media.playbackQuality = { totalVideoFrames: 10, droppedVideoFrames: 0 };
    player.frameDiagnostics();
    media.playbackQuality = { totalVideoFrames: 42, droppedVideoFrames: 0 };
    expect(player.frameDiagnostics().videoFrameProgress).toBe("advancing");
    expect(player.frameProgressVerified).toBe(true);
  });

  it("treats a hardware-overlay zero frame count as a picture when the clock advances", () => {
    const media = fakeMedia({
      paused: false,
      videoWidth: 1920,
      videoHeight: 1080,
      readyState: 2,
      playbackQuality: { totalVideoFrames: 0, droppedVideoFrames: 0 },
    });
    const player = adapter(media) as unknown as {
      hasVideoFrame(): boolean;
      frameProgressVerified: boolean;
    };
    expect(player.hasVideoFrame()).toBe(false);
    player.frameProgressVerified = true;
    expect(player.hasVideoFrame()).toBe(true);
    media.readyState = 0;
    expect(player.hasVideoFrame()).toBe(false);
  });
});

describe("Vizio HTML5 autoplay and CORS classification", () => {
  it("classifies NotAllowedError and pauses instead of emitting a fatal prepare error", async () => {
    const media = fakeMedia({
      play: vi.fn(async () => {
        throw new DOMException("Autoplay denied", "NotAllowedError");
      }),
    });
    const player = adapter(media);
    const opening = player.open(request);
    media.src = "https://cdn.example/movie.mp4";
    media.fire("loadedmetadata");
    await expect(opening).resolves.toBeUndefined();
    expect(player.snapshot.state).toBe("paused");
    expect(player.snapshot.error).toBeNull();
    expect(player.snapshot.notice).toBe("Select Play to enable playback.");
    expect(media.crossOrigin).toBeNull();
    expect(isAutoplayBlocked(new DOMException("x", "NotAllowedError"))).toBe(true);
    expect(isAutoplayBlocked(new DOMException("x", "AbortError"))).toBe(false);
  });

  it("keeps the media element free of CORS on direct third-party files but requires it for text/gateway playback", () => {
    const thirdParty = new URL("https://cdn.example/movie.mp4");
    expect(shouldRequestAnonymousCors(thirdParty, request)).toBe(false);
    expect(shouldRequestAnonymousCors(thirdParty, { ...request, preferredSubtitleLanguage: "en" })).toBe(true);
    expect(shouldRequestAnonymousCors(thirdParty, { ...request, textTrackId: "text:0" })).toBe(true);
    expect(shouldRequestAnonymousCors(new URL("https://tv.example/media/movie.mp4"), request)).toBe(true);
    expect(shouldRequestAnonymousCors(new URL(`${location.origin}/movie.mp4`), request)).toBe(true);
  });
});

describe("Vizio HTML5 sound-only first-picture guard", () => {
  function nativeHlsMedia() {
    return fakeMedia({ canPlayType: vi.fn((type: string) => /mpegurl/i.test(type) ? "maybe" : "") });
  }

  it("keeps a sound-only request playing past eight seconds without a decoded picture", async () => {
    vi.useFakeTimers();
    try {
      const media = nativeHlsMedia();
      const player = adapter(media);
      const opening = player.open({
        url: "https://media.example/sound/index.m3u8",
        kind: "vod",
        deliveryFormat: "hls",
        expectedVideo: false,
      });
      media.fire("loadedmetadata");
      await opening;
      expect(player.snapshot.state).toBe("playing");
      await vi.advanceTimersByTimeAsync(8_100);
      expect(player.snapshot.state).toBe("playing");
      expect(player.snapshot.error).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("still fails a copied lease with no picture after eight seconds", async () => {
    vi.useFakeTimers();
    try {
      const media = nativeHlsMedia();
      const player = adapter(media);
      const opening = player.open({
        url: "https://media.example/copy/index.m3u8",
        kind: "vod",
        deliveryFormat: "hls",
      });
      media.fire("loadedmetadata");
      await opening;
      expect(player.snapshot.state).toBe("playing");
      await vi.advanceTimersByTimeAsync(8_000);
      expect(player.snapshot.state).toBe("error");
      expect(player.snapshot.error?.message).toBe("The selected source did not produce a decoded video frame.");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Vizio HTML5 hls.js engine tuning", () => {
  it("uses conservative buffers on low-RAM Smart TVs and keeps the desktop budget", () => {
    expect(hlsBufferLimits(true)).toEqual({ maxBufferLength: 20, maxMaxBufferLength: 30, backBufferLength: 15 });
    expect(hlsBufferLimits(false)).toEqual({ maxBufferLength: 45, maxMaxBufferLength: 75, backBufferLength: 30 });
  });

  it("falls back to the XHR loader before Chromium 66 exposes streamed fetch bodies", () => {
    expect(selectHlsLoader(true)).toBe(FetchLoader);
    expect(selectHlsLoader(false)).toBe(XhrLoader);
  });
});
