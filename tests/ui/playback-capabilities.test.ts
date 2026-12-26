import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyHdrPassthroughMode,
  canAttemptAutoDirectPlay,
  probePlaybackCapabilities,
  resetPlaybackCapabilitiesCache,
  SAFE_BASELINE_CAPABILITIES,
  toRankingDeviceCapability,
} from "../../src/tv-solid/platform/playback-capabilities";

function stubMediaSource(supported: (mime: string) => boolean) {
  vi.stubGlobal("MediaSource", {
    isTypeSupported: vi.fn((mime: string) => supported(mime)),
  });
}

function stubUserAgent(ua: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
}

function stubScreen(width: number, height: number, dpr = 1) {
  vi.stubGlobal("screen", { width, height });
  vi.stubGlobal("devicePixelRatio", dpr);
}

function stubDynamicRange(high: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(dynamic-range: high)" ? high : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  resetPlaybackCapabilitiesCache();
});

afterEach(() => {
  resetPlaybackCapabilitiesCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Roku hardware & live EDID probe", () => {
  it("reports 4K HDR10+HLG HEVC Main 10, H.264, VP9, AV1 and AC3/EAC3 on a 4K HDR Roku TV", async () => {
    const probe = vi.fn(async () => ({
      videoMode: "2160p60",
      display: { hdr10: true, hlg: true, dolbyVision: false },
      video: {
        h264: { supported: true, max_level: 42, ten_bit: false, disphres: 1920, dispvres: 1080 },
        hevc: { supported: true, max_level: 153, ten_bit: true, disphres: 3840, dispvres: 2160 },
        vp9: { supported: true, ten_bit: true },
        av1: { supported: true, ten_bit: true },
      },
      audio: { aac: true, ac3: true, eac3: { decode_channels: 6, passthrough_channels: 8 } },
    }));
    vi.stubGlobal("__viptvProbeRokuCapabilities", probe);

    const autoCaps = await probePlaybackCapabilities("roku", "auto");
    expect(autoCaps.enhanced).toBe(true);
    expect(autoCaps.containers).toEqual(["hls_fmp4", "hls_ts", "mp4", "mkv"]);
    expect(autoCaps.max_width).toBe(3840);
    expect(autoCaps.max_height).toBe(2160);
    expect(autoCaps.video_codecs).toEqual(["h264", "hevc", "vp9", "av1"]);
    expect(autoCaps.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
    expect(autoCaps.video).toEqual([
      { codec: "h264", max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
      { codec: "hevc", max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10", "hlg"] },
      { codec: "vp9", max_width: 3840, max_height: 2160, ten_bit: true, hdr: ["hdr10", "hlg"] },
      { codec: "av1", max_width: 3840, max_height: 2160, ten_bit: true, hdr: ["hdr10", "hlg"] },
    ]);

    // Switching HDR mode uses the memoized hardware probe without re-invoking BrightScript.
    const offCaps = await probePlaybackCapabilities("roku", "off");
    expect(probe).toHaveBeenCalledOnce();
    expect(offCaps.video.every((v) => v.hdr.length === 0)).toBe(true);
    expect(offCaps.enhanced).toBe(true);
  });

  it("reports 3840x2160 video capability for a 4K Roku with a 1080p UI display size", async () => {
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => ({
        videoMode: "2160p60",
        display: {
          hdr10: true,
          hlg: true,
          dolbyVision: false,
          width: 1920,
          height: 1080,
          refreshRate: 60,
        },
        video: {
          h264: { supported: true, max_level: 51, ten_bit: false },
          hevc: { supported: true, max_level: 153, ten_bit: true },
          vp9: { supported: true, ten_bit: true },
          av1: { supported: false, ten_bit: false },
        },
        audio: { aac: true, ac3: true, eac3: { decode_channels: 6, passthrough_channels: 8 } },
      })),
    );

    const caps = await probePlaybackCapabilities("roku", "auto");
    expect(caps.max_width).toBe(3840);
    expect(caps.max_height).toBe(2160);
    expect(caps.video.find((v) => v.codec === "hevc")).toMatchObject({
      max_width: 3840,
      max_height: 2160,
    });
    expect(caps.video.find((v) => v.codec === "h264")).toMatchObject({
      max_width: 3840,
      max_height: 2160,
    });
  });

  it("handles BrightScript lowercase AA keys (videomode/dolbyvision) for 4K and Dolby Vision", async () => {
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => ({
        videomode: "2160p60",
        display: { hdr10: true, hlg: true, dolbyvision: true },
        video: {
          h264: { supported: true, max_level: 42, ten_bit: false, disphres: 3840, dispvres: 2160 },
          hevc: { supported: true, max_level: 153, ten_bit: true, dolby_vision: true, disphres: 3840, dispvres: 2160 },
          vp9: { supported: true, ten_bit: true },
          av1: { supported: false, ten_bit: false },
        },
        audio: { aac: true, ac3: true, eac3: { decode_channels: 6, passthrough_channels: 8 } },
      })),
    );

    const caps = await probePlaybackCapabilities("roku", "auto");
    expect(caps.max_width).toBe(3840);
    expect(caps.max_height).toBe(2160);
    expect(caps.video.find((v) => v.codec === "hevc")).toEqual({
      codec: "hevc",
      max_width: 3840,
      max_height: 2160,
      max_level: 153,
      ten_bit: true,
      hdr: ["hdr10", "hlg", "dolby_vision"],
    });
  });

  it("does not advertise Dolby Vision from the Roku display EDID without a DV decoder probe", async () => {
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => ({
        videoMode: "2160p60",
        display: { hdr10: true, hlg: true, dolbyVision: true },
        video: {
          h264: { supported: true, max_level: 51, ten_bit: false, disphres: 3840, dispvres: 2160 },
          hevc: { supported: true, max_level: 153, ten_bit: true, disphres: 3840, dispvres: 2160 },
          vp9: { supported: true, ten_bit: true },
          av1: { supported: false, ten_bit: false },
        },
        audio: { aac: true, ac3: true, eac3: { decode_channels: 6, passthrough_channels: 8 } },
      })),
    );

    const caps = await probePlaybackCapabilities("roku", "auto");
    const hevc = caps.video.find((v) => v.codec === "hevc");
    expect(hevc?.hdr).toEqual(["hdr10", "hlg"]);
    expect(toRankingDeviceCapability(caps, "roku").dolby_vision).toBe("unsupported");
    expect(
      canAttemptAutoDirectPlay(
        "roku",
        { delivery: "direct", video_codec: "hevc", dynamic_range: ["DV"] },
        caps,
      ),
    ).toBe(false);

    resetPlaybackCapabilitiesCache();
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => ({
        videoMode: "2160p60",
        display: { hdr10: true, hlg: true, dolbyVision: false },
        video: {
          hevc: { supported: true, max_level: 153, ten_bit: true, dolby_vision: true },
        },
        audio: { aac: true },
      })),
    );
    const noDvDisplay = await probePlaybackCapabilities("roku", "auto");
    expect(noDvDisplay.video.find((v) => v.codec === "hevc")?.hdr).toEqual(["hdr10", "hlg"]);
  });

  it("caps a 4K Roku Stick connected to a non-HDR 1080p TV via live HDMI EDID", async () => {
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => ({
        videoMode: "1080p",
        display: { hdr10: false, hlg: false, dolbyVision: false },
        video: {
          h264: { supported: true, max_level: 51, ten_bit: false, disphres: 3840, dispvres: 2160 },
          hevc: { supported: true, max_level: 153, ten_bit: true, disphres: 3840, dispvres: 2160 },
          vp9: { supported: false, ten_bit: false },
          av1: { supported: false, ten_bit: false },
        },
        audio: { aac: true, ac3: true, eac3: false },
      })),
    );

    const caps = await probePlaybackCapabilities("roku", "auto");
    expect(caps.enhanced).toBe(true);
    expect(caps.max_width).toBe(1920);
    expect(caps.max_height).toBe(1080);
    expect(caps.audio_codecs).toEqual(["aac", "ac3"]);
    expect(caps.video).toEqual([
      { codec: "h264", max_width: 1920, max_height: 1080, max_level: 51, ten_bit: false, hdr: [] },
      { codec: "hevc", max_width: 1920, max_height: 1080, max_level: 153, ten_bit: true, hdr: [] },
    ]);
  });

  it("falls back to SAFE_BASELINE_CAPABILITIES when the Roku probe rejects or is unavailable", async () => {
    vi.stubGlobal(
      "__viptvProbeRokuCapabilities",
      vi.fn(async () => {
        throw new Error("WorkerTask failed");
      }),
    );
    const caps = await probePlaybackCapabilities("roku", "auto");
    expect(caps).toEqual(SAFE_BASELINE_CAPABILITIES);
  });
});

describe("LG webOS capability probe", () => {
  it("reports a 1080p SDR panel from stubbed SDK deviceInfo answers", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) =>
        cb({ uhd: false, hdr10: false, dolbyVision: false, screenWidth: 1920, screenHeight: 1080 }),
    });
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
        'audio/mp4; codecs="ac-3"',
        'audio/mp4; codecs="ec-3"',
      ].includes(mime),
    );

    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps.max_width).toBe(1920);
    expect(caps.max_height).toBe(1080);
    expect(caps.video).toEqual([
      { codec: "h264", max_width: 1920, max_height: 1080, max_level: 51, ten_bit: false, hdr: [] },
      { codec: "hevc", max_width: 1920, max_height: 1080, max_level: 150, ten_bit: true, hdr: [] },
    ]);
    expect(caps.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
  });

  it("keeps the 1080p SDR fallback when the webOS SDK is absent", async () => {
    stubMediaSource((mime) =>
      ['video/mp4; codecs="avc1.640029"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime),
    );

    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps).toEqual(SAFE_BASELINE_CAPABILITIES);
  });

  it("keeps the 1080p SDR fallback when webOS.deviceInfo throws", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: () => { throw new Error("PalmServiceBridge unavailable"); },
    });
    stubMediaSource((mime) =>
      ['video/mp4; codecs="avc1.640029"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime),
    );

    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps).toEqual(SAFE_BASELINE_CAPABILITIES);
  });

  it("keeps the 1080p SDR fallback when webOS.deviceInfo never answers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("webOS", { deviceInfo: () => {} });
    stubMediaSource((mime) =>
      ['video/mp4; codecs="avc1.640029"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime),
    );

    const pending = probePlaybackCapabilities("webos", "auto");
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await pending).toEqual(SAFE_BASELINE_CAPABILITIES);
  });

  it("combines webOS.deviceInfo UHD + Dolby Vision + HDR10 with MSE codecs and respects HDR overrides", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) =>
        cb({ uhd: true, hdr10: true, dolbyVision: true, hdr10Plus: false }),
    });
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'video/mp4; codecs="dvh1.05.06"',
        'video/mp4; codecs="vp09.02.10.10"',
        'video/mp4; codecs="av01.0.08M.10"',
        'audio/mp4; codecs="mp4a.40.2"',
        'audio/mp4; codecs="ac-3"',
        'audio/mp4; codecs="ec-3"',
      ].includes(mime),
    );

    const autoCaps = await probePlaybackCapabilities("webos", "auto");
    expect(autoCaps.enhanced).toBe(true);
    expect(autoCaps.containers).toEqual(["hls_fmp4", "hls_ts", "mp4"]);
    expect(autoCaps.max_width).toBe(3840);
    expect(autoCaps.max_height).toBe(2160);
    expect(autoCaps.video_codecs).toEqual(["h264", "hevc", "vp9", "av1"]);
    expect(autoCaps.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
    const hevcAuto = autoCaps.video.find((v) => v.codec === "hevc")!;
    expect(hevcAuto).toEqual({
      codec: "hevc",
      max_width: 3840,
      max_height: 2160,
      max_level: 150,
      ten_bit: true,
      hdr: ["hdr10", "dolby_vision"],
    });

    // "on" ensures HDR10 + HLG while preserving hardware-reported Dolby Vision.
    const onCaps = await probePlaybackCapabilities("webos", "on");
    expect(onCaps.video.find((v) => v.codec === "hevc")?.hdr).toEqual([
      "hdr10",
      "hlg",
      "dolby_vision",
    ]);

    // "off" strips HDR from every codec.
    const offCaps = await probePlaybackCapabilities("webos", "off");
    expect(offCaps.video.every((v) => v.hdr.length === 0)).toBe(true);
  });

  it("does not advertise Dolby Vision from webOS deviceInfo alone when no DV decoder is reported", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) =>
        cb({ uhd: true, hdr10: true, dolbyVision: true, hdr10Plus: false }),
    });
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
      ].includes(mime),
    );

    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps.video.find((v) => v.codec === "hevc")?.hdr).toEqual(["hdr10"]);
    expect(toRankingDeviceCapability(caps, "webos").dolby_vision).toBe("unsupported");
    expect(
      canAttemptAutoDirectPlay(
        "webos",
        { delivery: "direct", video_codec: "hevc", dynamic_range: ["DV"] },
        caps,
      ),
    ).toBe(false);
  });

  it("advertises webOS Dolby Vision when the DV profile decoding query answers for the panel", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) =>
        cb({ uhd: false, hdr10: true, dolbyVision: true }),
    });
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
      ].includes(mime),
    );
    const decodingInfo = vi.fn(async (config: MediaDecodingConfiguration) => ({
      supported: config.video?.contentType === 'video/mp4; codecs="dvh1.05.06"',
      smooth: true,
    }));
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: { decodingInfo },
    });

    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps.video.find((v) => v.codec === "hevc")?.hdr).toEqual(["hdr10", "dolby_vision"]);
    expect(toRankingDeviceCapability(caps, "webos").dolby_vision).toBe("supported");
    const dvCalls = decodingInfo.mock.calls.filter(
      ([config]) => config.video?.contentType?.includes("dvh1.05.06"),
    );
    expect(dvCalls.length).toBeGreaterThan(0);
    expect(dvCalls.every(([config]) => config.video?.height === 1080)).toBe(true);
  });
});

describe("Samsung Tizen capability probe", () => {
  it("reports 4K HEVC Main 10 + H.264, HDR10/HLG, and AC3/EAC3 when AVPlay UHD+HDR is active", async () => {
    vi.stubGlobal("webapis", {
      avplay: {},
      productinfo: { isUdPanelSupported: () => true },
      avinfo: { isHdrTvSupport: () => true },
    });

    const autoCaps = await probePlaybackCapabilities("tizen", "auto");
    expect(autoCaps.enhanced).toBe(true);
    expect(autoCaps.containers).toEqual(["hls_fmp4", "hls_ts", "mp4", "mkv"]);
    expect(autoCaps.max_width).toBe(3840);
    expect(autoCaps.max_height).toBe(2160);
    expect(autoCaps.video_codecs).toEqual(["h264", "hevc"]);
    expect(autoCaps.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
    expect(autoCaps.video).toEqual([
      { codec: "h264", max_width: 3840, max_height: 2160, max_level: 51, ten_bit: false, hdr: [] },
      { codec: "hevc", max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10", "hlg"] },
    ]);

    const offCaps = await probePlaybackCapabilities("tizen", "off");
    expect(offCaps.video.find((v) => v.codec === "hevc")?.hdr).toEqual([]);
  });

  it("reports 1080p HEVC 10-bit L5.0 and mp4+mkv containers on non-UHD Tizen AVPlay TVs", async () => {
    vi.stubGlobal("webapis", {
      avplay: {},
      productinfo: { isUdPanelSupported: () => false },
      avinfo: { isHdrTvSupport: () => false },
    });

    const caps = await probePlaybackCapabilities("tizen", "auto");
    expect(caps.enhanced).toBe(true);
    expect(caps.containers).toEqual(["hls_fmp4", "hls_ts", "mp4", "mkv"]);
    expect(caps.video.find((v) => v.codec === "hevc")).toEqual({
      codec: "hevc",
      max_width: 1920,
      max_height: 1080,
      max_level: 150,
      ten_bit: true,
      hdr: [],
    });
  });
});

describe("Vizio SmartCast Chrome 85 capability probe", () => {
  const vizioUa =
    "Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 Chrome/85.0.4183.121 Safari/537.36 Model/V655-G9 FW/2.600.596.0-10 Conjure/MTKB-7.600.259.0-prod";

  it("gives V655-G9 4K HEVC Main 10 + 1080p H.264 with safe SDR in Auto, HDR10/HLG in On, and SDR in Off", async () => {
    stubUserAgent(vizioUa);
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.64002a"',
        'video/mp4; codecs="avc1.640028"',
        'video/mp4; codecs="hvc1.1.6.L150.B0"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
        'audio/mp4; codecs="ac-3"',
        'audio/mp4; codecs="ec-3"',
      ].includes(mime),
    );

    const autoCaps = await probePlaybackCapabilities("vizio", "auto");
    expect(autoCaps.enhanced).toBe(true);
    expect(autoCaps.containers).toEqual(["hls_fmp4", "hls_ts", "mp4"]);
    expect(autoCaps.max_width).toBe(3840);
    expect(autoCaps.max_height).toBe(2160);
    expect(autoCaps.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
    expect(autoCaps.video).toEqual([
      { codec: "h264", max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
      { codec: "hevc", max_width: 3840, max_height: 2160, max_level: 150, ten_bit: true, hdr: [] },
    ]);

    const onCaps = await probePlaybackCapabilities("vizio", "on");
    expect(onCaps.video.find((v) => v.codec === "hevc")?.hdr).toEqual(["hdr10", "hlg"]);
    expect(onCaps.video.find((v) => v.codec === "h264")?.hdr).toEqual([]);

    const offCaps = await probePlaybackCapabilities("vizio", "off");
    expect(offCaps.video.find((v) => v.codec === "hevc")?.hdr).toEqual([]);
  });
});

describe("Generic Web browser capability probe", () => {
  it("stays SDR in Auto mode when dynamic-range: high is false even if decodingInfo supports PQ", async () => {
    stubScreen(3840, 2160);
    stubDynamicRange(false);
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
      ].includes(mime),
    );
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: {
        decodingInfo: vi.fn(async () => ({ supported: true, smooth: true, powerEfficient: true })),
      },
    });

    const caps = await probePlaybackCapabilities("web", "auto");
    expect(caps.enhanced).toBe(true);
    expect(caps.max_height).toBe(2160);
    expect(caps.video.find((v) => v.codec === "hevc")?.hdr).toEqual([]);
  });

  it("enables HDR10/HLG in Auto mode only when BOTH dynamic-range: high AND decodingInfo confirm PQ/HLG", async () => {
    stubScreen(3840, 2160);
    stubDynamicRange(true);
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'video/mp4; codecs="hvc1.2.4.L150.B0"',
        'audio/mp4; codecs="mp4a.40.2"',
      ].includes(mime),
    );
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: {
        decodingInfo: vi.fn(async (cfg: MediaDecodingConfiguration) => ({
          supported:
            cfg.video?.transferFunction === undefined ||
            cfg.video.transferFunction === "pq" ||
            cfg.video.transferFunction === "hlg",
          smooth: true,
          powerEfficient: true,
        })),
      },
    });

    const caps = await probePlaybackCapabilities("web", "auto");
    expect(caps.video.find((v) => v.codec === "hevc")?.hdr).toEqual(["hdr10", "hlg"]);

    const offCaps = await probePlaybackCapabilities("web", "off");
    expect(offCaps.video.find((v) => v.codec === "hevc")?.hdr).toEqual([]);
  });

  it("returns SAFE_BASELINE_CAPABILITIES when a browser only supports 1080p SDR H.264 + AAC", async () => {
    stubScreen(1920, 1080);
    stubDynamicRange(false);
    stubMediaSource((mime) =>
      ['video/mp4; codecs="avc1.640029"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime),
    );
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: undefined,
    });

    const caps = await probePlaybackCapabilities("web", "auto");
    expect(caps).toEqual(SAFE_BASELINE_CAPABILITIES);
  });

  it("falls back to video.canPlayType AC-3/E-AC-3 on webOS and Tizen", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) => cb({ uhd: true }),
    });
    vi.stubGlobal("webapis", {});
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'audio/mp4; codecs="mp4a.40.2"',
        'audio/webm; codecs="opus"',
        'audio/mp4; codecs="flac"',
        "audio/mpeg",
      ].includes(mime),
    );
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
      const el = origCreate(tag);
      if (tag === "video") {
        (el as HTMLVideoElement).canPlayType = (mime: string) =>
          mime.includes("ac-3") || mime.includes("ec-3") ? "probably" : "";
      }
      return el;
    }) as typeof document.createElement);

    const webos = await probePlaybackCapabilities("webos", "auto");
    expect(webos.audio_codecs).toEqual(["aac", "ac3", "eac3", "opus", "flac", "mp3"]);
    const tizen = await probePlaybackCapabilities("tizen", "auto");
    expect(tizen.audio_codecs).toEqual(["aac", "ac3", "eac3", "opus", "flac", "mp3"]);
  });

  it("does not advertise Opus from an MP4-only decoder without WebM support", async () => {
    vi.stubGlobal("webOS", {
      deviceInfo: (cb: (info: Record<string, unknown>) => void) => cb({ uhd: true }),
    });
    stubMediaSource((mime) =>
      [
        'video/mp4; codecs="avc1.640033"',
        'audio/mp4; codecs="mp4a.40.2"',
        'audio/mp4; codecs="opus"',
      ].includes(mime),
    );
    const caps = await probePlaybackCapabilities("webos", "auto");
    expect(caps.audio_codecs).toEqual(["aac"]);
  });

  it("never invents Dolby Vision in On mode when hardware did not report it", () => {
    const base = {
      containers: ["hls_fmp4", "hls_ts"] as ("hls_fmp4" | "hls_ts")[],
      video: [
        { codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 150, ten_bit: true, hdr: [] },
      ],
      video_codecs: ["hevc"],
      audio_codecs: ["aac"],
      max_width: 3840,
      max_height: 2160,
      enhanced: true,
    };
    const forced = applyHdrPassthroughMode(base, "on");
    expect(forced.video[0].hdr).toEqual(["hdr10", "hlg"]);
  });
});

describe("toRankingDeviceCapability and canAttemptAutoDirectPlay", () => {
  const roku4kHdr = {
    containers: ["hls_fmp4", "hls_ts", "mp4"] as ("hls_fmp4" | "hls_ts" | "mp4")[],
    video: [
      { codec: "h264" as const, max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
      { codec: "hevc" as const, max_width: 3840, max_height: 2160, max_level: 153, ten_bit: true, hdr: ["hdr10" as const, "hlg" as const] },
      { codec: "vp9" as const, max_width: 3840, max_height: 2160, ten_bit: true, hdr: ["hdr10" as const, "hlg" as const] },
    ],
    video_codecs: ["h264", "hevc", "vp9"],
    audio_codecs: ["aac", "ac3", "eac3"],
    max_width: 3840,
    max_height: 2160,
    enhanced: true,
  };

  it("maps enhanced capabilities to backend RankingDeviceCapability and keeps baseline minimal", () => {
    expect(toRankingDeviceCapability(SAFE_BASELINE_CAPABILITIES)).toEqual({ max_height: 1080 });
    expect(toRankingDeviceCapability(roku4kHdr, "roku")).toEqual({
      max_height: 2160,
      video_codecs: [
        { codec: "avc", support: "supported", max_height: 1080 },
        { codec: "hevc", support: "supported", max_height: 2160 },
        { codec: "vp9", support: "supported", max_height: 2160 },
        { codec: "av1", support: "unsupported" },
      ],
      dolby_vision: "unsupported",
      display_hdr: [
        { hdr: "hdr10", support: "supported" },
        { hdr: "hlg", support: "supported" },
        { hdr: "dv", support: "unsupported" },
      ],
      audio_codecs: [
        { codec: "ac3", support: "supported" },
        { codec: "eac3", support: "supported" },
        { codec: "dts", support: "unsupported" },
      ],
      containers: ["hls_fmp4", "hls_ts", "mp4"],
      can_play_direct: false,
      max_bitrate_mbps: 65,
    });
    expect(toRankingDeviceCapability(roku4kHdr, "vizio")).toMatchObject({
      can_play_direct: false,
      max_bitrate_mbps: 35,
    });
    expect(toRankingDeviceCapability(roku4kHdr, "web").max_bitrate_mbps).toBeUndefined();
    expect(toRankingDeviceCapability(roku4kHdr, "web").can_play_direct).toBe(true);
  });

  it("keeps automatic direct playback for qualified webOS, Tizen and Web sources", () => {
    expect(
      canAttemptAutoDirectPlay(
        "roku",
        { delivery: "direct", video_codec: "HEVC", audio_codecs: ["DD+"], dynamic_range: ["HDR10"] },
        roku4kHdr,
      ),
    ).toBe(false);
    expect(canAttemptAutoDirectPlay("webos", { delivery: "direct" }, roku4kHdr)).toBe(true);
    expect(canAttemptAutoDirectPlay("tizen", { delivery: "direct" }, roku4kHdr)).toBe(true);
    expect(canAttemptAutoDirectPlay("web", { delivery: "direct" }, roku4kHdr)).toBe(true);

    // Even hybrid HDR labels cannot establish an inspected Roku rendition.
    expect(
      canAttemptAutoDirectPlay(
        "roku",
        { delivery: "direct", video_codec: "hevc", audio_codecs: ["eac3"], dynamic_range: ["DV", "HDR10"] },
        roku4kHdr,
      ),
    ).toBe(false);

    // Vizio, baseline, torrent, explicit track selection, DV-only without DV display, HDR when off, unsupported video/audio.
    expect(canAttemptAutoDirectPlay("vizio", { delivery: "direct" }, roku4kHdr)).toBe(false);
    expect(canAttemptAutoDirectPlay("web", { delivery: "direct" }, SAFE_BASELINE_CAPABILITIES)).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "torrent" }, roku4kHdr)).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct" }, roku4kHdr, { audio_track: 1 })).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct", dynamic_range: ["DV"] }, roku4kHdr)).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct", dynamic_range: ["HDR10"] }, roku4kHdr, {}, "off")).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct", video_codec: "av1" }, roku4kHdr)).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct", audio_codecs: ["dts"] }, roku4kHdr)).toBe(false);
    expect(canAttemptAutoDirectPlay("roku", { delivery: "direct", live: true }, roku4kHdr)).toBe(false);
  });
});

describe("Roku probe freshness, fallbacks and scaling", () => {
  const roku1080 = () => ({
    videoMode: "1080p60",
    display: { hdr10: false, lts: false, hlg: false, dolbyVision: false },
    video: {
      h264: { supported: true, max_level: 42, ten_bit: false, disphres: 1920, dispvres: 1080 },
      hevc: { supported: true, max_level: 150, ten_bit: false, disphres: 1920, dispvres: 1080 },
    },
    audio: { aac: true, ac3: true, eac3: false },
  });

  it("re-probes after the 30-second TTL instead of caching hardware forever", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const probe = vi.fn(async () => roku1080());
    vi.stubGlobal("__viptvProbeRokuCapabilities", probe);
    await probePlaybackCapabilities("roku");
    await probePlaybackCapabilities("roku");
    expect(probe).toHaveBeenCalledTimes(1);
    vi.setSystemTime(30_001);
    await probePlaybackCapabilities("roku");
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent capability probes", async () => {
    let resolveProbe!: (value: unknown) => void;
    const probe = vi.fn(() => new Promise((resolve) => { resolveProbe = resolve; }));
    vi.stubGlobal("__viptvProbeRokuCapabilities", probe);
    const first = probePlaybackCapabilities("roku");
    const second = probePlaybackCapabilities("roku", "off");
    await Promise.resolve();
    expect(probe).toHaveBeenCalledTimes(1);
    resolveProbe(roku1080());
    const [caps, offCaps] = await Promise.all([first, second]);
    expect(caps.max_height).toBe(1080);
    expect(offCaps.video.every((fact) => fact.hdr.length === 0)).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("caches a timed-out probe until the TTL", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const probe = vi.fn()
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValueOnce(roku1080());
    vi.stubGlobal("__viptvProbeRokuCapabilities", probe);
    const timedOut = probePlaybackCapabilities("roku");
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await timedOut).toEqual(SAFE_BASELINE_CAPABILITIES);
    expect(await probePlaybackCapabilities("roku")).toEqual(SAFE_BASELINE_CAPABILITIES);
    expect(probe).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 30_001);
    const recovered = await probePlaybackCapabilities("roku");
    expect(probe).toHaveBeenCalledTimes(2);
    expect(recovered.enhanced).toBe(true);
    expect(recovered.max_height).toBe(1080);
    expect(recovered.video_codecs).toEqual(["h264", "hevc"]);
    expect(toRankingDeviceCapability(recovered, "roku").max_bitrate_mbps).toBe(25);
  });

  it("caches a rejected probe until the TTL", async () => {
    const probe = vi.fn(async () => {
      throw new Error("WorkerTask failed");
    });
    vi.stubGlobal("__viptvProbeRokuCapabilities", probe);
    expect(await probePlaybackCapabilities("roku")).toEqual(SAFE_BASELINE_CAPABILITIES);
    expect(await probePlaybackCapabilities("roku")).toEqual(SAFE_BASELINE_CAPABILITIES);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("keeps a stereo 720p Roku at 720p instead of collapsing into the 1080p baseline", async () => {
    vi.stubGlobal("__viptvProbeRokuCapabilities", vi.fn(async () => ({
      videoMode: "720p",
      video: { h264: { supported: true, max_level: 40, ten_bit: false } },
      audio: { aac: true, ac3: false, eac3: false },
    })));
    const caps = await probePlaybackCapabilities("roku");
    expect(caps.max_width).toBe(1280);
    expect(caps.max_height).toBe(720);
    expect(caps.enhanced).toBe(false);
    expect(caps.video).toEqual([
      { codec: "h264", max_width: 1280, max_height: 720, max_level: 40, ten_bit: false, hdr: [] },
    ]);
    expect(caps.audio_codecs).toEqual(["aac"]);
    expect(toRankingDeviceCapability(caps, "roku").max_height).toBe(720);
  });

  it("guarantees H.264 and AAC in a Roku fallback even when the probe omits them", async () => {
    vi.stubGlobal("__viptvProbeRokuCapabilities", vi.fn(async () => ({
      videoMode: "2160p60",
      video: { hevc: { supported: true, max_level: 153, ten_bit: true, disphres: 3840, dispvres: 2160 } },
      audio: { aac: false, ac3: false, eac3: false },
    })));
    const caps = await probePlaybackCapabilities("roku");
    expect(caps.video_codecs).toContain("h264");
    expect(caps.video_codecs).toContain("hevc");
    expect(caps.audio_codecs).toContain("aac");
    expect(caps.video.find((fact) => fact.codec === "h264")).toMatchObject({
      max_width: 1920,
      max_height: 1080,
      ten_bit: false,
    });
    expect(toRankingDeviceCapability(caps, "roku").max_bitrate_mbps).toBe(65);
  });

  it("propagates the probed E-AC-3 channel limit", async () => {
    vi.stubGlobal("__viptvProbeRokuCapabilities", vi.fn(async () => ({
      ...roku1080(),
      audio: { aac: true, ac3: true, eac3: { supported: true, max_channels: 6 } },
    })));
    const six = await probePlaybackCapabilities("roku");
    expect(six.audio_codecs).toEqual(["aac", "ac3", "eac3"]);
    expect(six.eac3_max_channels).toBe(6);

    resetPlaybackCapabilitiesCache();
    vi.stubGlobal("__viptvProbeRokuCapabilities", vi.fn(async () => ({
      ...roku1080(),
      audio: { aac: true, ac3: true, eac3: { supported: true, max_channels: 8 } },
    })));
    expect((await probePlaybackCapabilities("roku")).eac3_max_channels).toBe(8);
  });
});

describe("Web probe resolution and zoom guards", () => {
  it("keeps a 1080p browser zoomed to 200% at 1080p instead of a false 4K panel", async () => {
    stubScreen(1920, 1080, 2);
    stubDynamicRange(false);
    stubMediaSource((mime) => ['video/mp4; codecs="avc1.640033"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime));
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: { decodingInfo: vi.fn(async () => ({ supported: true, smooth: true })) },
    });
    const caps = await probePlaybackCapabilities("web");
    expect(caps.max_height).toBe(1080);
    expect(caps.max_width).toBe(1920);
  });

  it("does not promote a 4K panel when the 4K decode probe returns no answer", async () => {
    stubScreen(3840, 2160);
    stubDynamicRange(false);
    stubMediaSource((mime) => ['video/mp4; codecs="avc1.640033"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime));
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: {
        decodingInfo: vi.fn(async (config: MediaDecodingConfiguration) =>
          config.video?.height === 2160 ? null : { supported: true, smooth: true }),
      },
    });
    const caps = await probePlaybackCapabilities("web");
    expect(caps.max_height).toBe(1080);
  });

  it("rejects software-only decodes that report smooth: false", async () => {
    stubScreen(1920, 1080);
    stubDynamicRange(false);
    stubMediaSource((mime) => ['video/mp4; codecs="avc1.640033"', 'audio/mp4; codecs="mp4a.40.2"'].includes(mime));
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: { decodingInfo: vi.fn(async () => ({ supported: true, smooth: false })) },
    });
    const caps = await probePlaybackCapabilities("web");
    expect(caps).toEqual(SAFE_BASELINE_CAPABILITIES);
  });

  it("probes HDR at the resolved target resolution, preferring hvc1", async () => {
    stubScreen(3840, 2160);
    stubDynamicRange(true);
    stubMediaSource((mime) => [
      'video/mp4; codecs="avc1.640033"',
      'video/mp4; codecs="hvc1.2.4.L150.B0"',
      'audio/mp4; codecs="mp4a.40.2"',
    ].includes(mime));
    const decodingInfo = vi.fn(async (_config: MediaDecodingConfiguration) => ({
      supported: true,
      smooth: true,
    }));
    Object.defineProperty(navigator, "mediaCapabilities", {
      configurable: true,
      value: { decodingInfo },
    });
    const caps = await probePlaybackCapabilities("web");
    expect(caps.video.find((fact) => fact.codec === "hevc")?.hdr).toEqual(["hdr10", "hlg"]);
    const pqConfigs = decodingInfo.mock.calls
      .map(([config]) => config)
      .filter((config) => config.video?.transferFunction === "pq");
    expect(pqConfigs.length).toBeGreaterThan(0);
    expect(pqConfigs.every((config) => config.video?.width === 3840 && config.video?.height === 2160)).toBe(true);
  });
});

describe("Vizio model evidence", () => {
  it("does not hardcode 4K HEVC on a SmartCast model without qualified evidence", async () => {
    stubUserAgent("Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 Chrome/85.0.4183.121 Safari/537.36 VIZIO SmartCast");
    stubMediaSource((mime) => [
      'video/mp4; codecs="avc1.64002a"',
      'video/mp4; codecs="hvc1.1.6.L150.B0"',
      'audio/mp4; codecs="mp4a.40.2"',
    ].includes(mime));
    const caps = await probePlaybackCapabilities("vizio");
    expect(caps.video.find((fact) => fact.codec === "hevc")).toMatchObject({
      max_width: 1920,
      max_height: 1080,
      ten_bit: false,
    });
    expect(caps.max_height).toBe(1080);
  });
});

describe("client Direct Play guardrails", () => {
  const caps1080 = {
    containers: ["hls_fmp4", "hls_ts", "mp4"] as ("hls_fmp4" | "hls_ts" | "mp4")[],
    video: [
      { codec: "h264" as const, max_width: 1920, max_height: 1080, max_level: 42, ten_bit: false, hdr: [] },
      { codec: "hevc" as const, max_width: 1920, max_height: 1080, max_level: 150, ten_bit: false, hdr: [] },
    ],
    video_codecs: ["h264", "hevc"],
    audio_codecs: ["aac", "ac3"],
    max_width: 1920,
    max_height: 1080,
    enhanced: true,
  };

  it("requires every source audio codec to be supported regardless of order", () => {
    expect(canAttemptAutoDirectPlay(
      "webos",
      { delivery: "direct", video_codec: "h264", audio_codecs: ["truehd", "ac3"] },
      caps1080,
    )).toBe(false);
    expect(canAttemptAutoDirectPlay(
      "webos",
      { delivery: "direct", video_codec: "h264", audio_codecs: ["ac3", "truehd"] },
      caps1080,
    )).toBe(false);
    expect(canAttemptAutoDirectPlay(
      "webos",
      { delivery: "direct", video_codec: "h264", audio_codecs: ["ac3", "aac"] },
      caps1080,
    )).toBe(true);
  });

  it("rejects a source that exceeds the known panel height", () => {
    expect(canAttemptAutoDirectPlay("webos", { delivery: "direct", quality_height: 2160 }, caps1080)).toBe(false);
    expect(canAttemptAutoDirectPlay(
      "webos",
      { delivery: "direct", presentation: { quality: "4K" } },
      caps1080,
    )).toBe(false);
    expect(canAttemptAutoDirectPlay("webos", { delivery: "direct", quality_height: 1080 }, caps1080)).toBe(true);
  });

  it("reads sibling audio.eac3_channels emitted by WorkerTask.brs", async () => {
    const g = globalThis as { __viptvProbeRokuCapabilities?: () => Promise<unknown> };
    const previous = g.__viptvProbeRokuCapabilities;
    resetPlaybackCapabilitiesCache();
    g.__viptvProbeRokuCapabilities = async () => ({
      videoMode: "2160p60",
      display: { hdr10: true, hlg: false, dolbyVision: false },
      video: {
        h264: { supported: true, max_level: 51, ten_bit: false },
        hevc: { supported: true, max_level: 153, ten_bit: true },
      },
      audio: { aac: true, ac3: true, eac3: true, eac3_channels: 8 },
    });
    try {
      const caps = await probePlaybackCapabilities("roku", "auto");
      expect(caps.eac3_max_channels).toBe(8);
    } finally {
      g.__viptvProbeRokuCapabilities = previous;
      resetPlaybackCapabilitiesCache();
    }
  });
});
