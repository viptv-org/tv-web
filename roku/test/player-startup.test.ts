import { afterEach, expect, it, vi } from "vitest";
const native = vi.hoisted(() => ({ listeners: new Set<(event: any) => void>(), load: vi.fn(), play: vi.fn() }));
vi.mock("../src/roku/video", () => ({
  subscribe: (listener: any) => { native.listeners.add(listener); return () => native.listeners.delete(listener); },
  init: vi.fn(async () => {}), load: native.load,
  play: native.play, pause: vi.fn(), seek: vi.fn(), destroy: vi.fn(async () => {}),
}));
import { RokuPlayer } from "../../src/tv-solid/platform/roku-player";
const emit = (event: any) => native.listeners.forEach(listener => listener({ videoFormat: "mpeg4_10b", videoPresented: true, ...event }));
const players: RokuPlayer[] = [];
function createPlayer() {
  const player = new RokuPlayer();
  players.push(player);
  return player;
}
afterEach(async () => {
  await Promise.all(players.splice(0).map(player => player.dispose()));
  vi.clearAllMocks();
  native.listeners.clear();
});
it("rejects decoder startup failure so the caller can execute its gateway recovery", async () => {
  const player = createPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockImplementationOnce(async () => {
    emit({ state: "error", position: 0, duration: 0, error: "no valid bitrates" });
  });
  await expect(player.open({ url: "https://media.example/index.m3u8", kind: "vod" })).rejects.toMatchObject({ code: "unknown" });
  expect(seen.some(snapshot => snapshot.error)).toBe(false);
});
it("continues reporting failures after a stream has opened", async () => {
  const player = createPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  emit({ state: "error", position: 4, duration: 60, error: "Source failed" });
  expect(seen[seen.length - 1].error).toMatchObject({ code: "unknown" });
});

it("rejects decode errors after prebuffer without emitting a second fatal error", async () => {
  const player = createPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  native.play.mockImplementationOnce(() => emit({ state: "error", position: 0, duration: 0, error: "Decode failed" }));
  await expect(player.play()).rejects.toMatchObject({ code: "unknown" });
  expect(seen.some(snapshot => snapshot.error)).toBe(false);
});
it("waits for actual playing before completing startup", async () => {
  const player = createPlayer();native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  native.play.mockImplementationOnce(() => emit({ state: "playing", position: 0, duration: 60, audioFormat: "aac" }));
  await player.play();
  expect(player.snapshot.state).toBe("playing");
  expect(player.snapshot.diagnostics?.firstFrameMs).toEqual(expect.any(Number));
});

it("reports the known VOD end even when firmware finishes before its final clock tick",async()=>{
 const player=createPlayer();native.load.mockResolvedValueOnce(undefined);
 await player.open({url:"https://media.example/index.m3u8",kind:"vod",timelineOffsetSeconds:100,timelineDurationSeconds:120});
 await player.seek(115);
 emit({state:"finished",position:19.1,duration:20});
 expect(player.snapshot.state).toBe("ended");expect(player.snapshot.time.positionSeconds).toBe(120);
});

it("passes streamFormat='mp4' and startAtSeconds directly on load for gateway range-proxied MP4s without redundant post-open seek", async () => {
  const player = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await player.open({
    url: "https://gateway.example/media/1/stream.mp4",
    kind: "vod",
    deliveryMode: "managed",
    deliveryFormat: "mp4",
    startAtSeconds: 95,
  });
  expect(native.load).toHaveBeenCalledWith(expect.objectContaining({
    streamUrl: "https://gateway.example/media/1/stream.mp4",
    streamFormat: "mp4",
    startAtSeconds: 95,
  }));
});

it("passes streamFormat='mkv' when deliveryFormat='mkv' even for opaque direct CDN URLs", async () => {
  const player = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await player.open({
    url: "https://cdn.example/d/OPAQUE123/stream",
    kind: "vod",
    deliveryMode: "direct",
    deliveryFormat: "mkv",
  });
  expect(native.load).toHaveBeenCalledWith(expect.objectContaining({
    streamUrl: "https://cdn.example/d/OPAQUE123/stream",
    streamFormat: "mkv",
  }));
});

it("rejects silent direct play (audioFormat='none') so caller falls back to gateway while allowing decodable audio", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await player.open({
      url: "https://cdn.example/movie.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
    });
    native.play.mockImplementationOnce(() =>
      emit({ state: "playing", position: 0.5, duration: 6000, audioFormat: "none" }),
    );
    const silentAttempt = player.play();
    const caught = silentAttempt.catch((e) => e);
    await vi.advanceTimersByTimeAsync(1600);
    expect((await caught).message).toContain("audio");

    native.load.mockResolvedValueOnce(undefined);
    await player.open({
      url: "https://cdn.example/movie2.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
    });
    native.play.mockImplementationOnce(() =>
      emit({ state: "playing", position: 0.5, duration: 6000, audioFormat: "aac" }),
    );
    await expect(player.play()).resolves.toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("reports a first frame separately from audio confirmation", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    const seen: any[] = [];
    player.subscribe((snapshot) => seen.push(snapshot));
    native.load.mockResolvedValueOnce(undefined);
    await player.open({
      url: "https://cdn.example/silent.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
    });
    native.play.mockImplementationOnce(() =>
      emit({ state: "playing", position: 0.4, duration: 600, audioFormat: "none" }),
    );
    const attempt = player.play().catch((error) => error);
    await vi.advanceTimersByTimeAsync(1499);
    expect(seen.some((snapshot) => snapshot.state === "playing")).toBe(false);
    expect(seen.some((snapshot) => snapshot.diagnostics?.firstFrameMs === 0)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect((await attempt).message).toContain("audio");
    expect(seen.some((snapshot) => snapshot.state === "playing")).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it("holds silent playback until a real audio codec arrives", async () => {
  vi.useFakeTimers();
  try {
    const rejecting = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await rejecting.open({
      url: "https://cdn.example/empty-then-none.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
    });
    native.play.mockImplementationOnce(() => {
      emit({ state: "playing", position: 0.4, duration: 600, audioFormat: "" });
      emit({ state: "playing", position: 0.4, duration: 600, audioFormat: "none" });
    });
    const failure = rejecting.play().catch((error) => error);
    await vi.advanceTimersByTimeAsync(2500);
    expect((await failure).message).toContain("audio");

    const resolving = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await resolving.open({
      url: "https://cdn.example/empty-then-aac.mkv",
      kind: "vod",
      deliveryMode: "direct",
      deliveryFormat: "mkv",
    });
    native.play.mockImplementationOnce(() => {
      emit({ state: "playing", position: 0.4, duration: 600, audioFormat: "" });
      emit({ state: "playing", position: 0.4, duration: 600, audioFormat: "aac" });
    });
    await expect(resolving.play()).resolves.toBeUndefined();
    expect(resolving.snapshot.state).toBe("playing");
    expect(resolving.snapshot.diagnostics.firstFrameMs).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("plays managed streams reporting none or no audioFormat without a startup delay", async () => {
  vi.useFakeTimers();
  try {
    const explicitNone = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await explicitNone.open({
      url: "https://gateway.example/media/1/index.m3u8",
      kind: "vod",
      deliveryMode: "managed",
    });
    native.play.mockImplementationOnce(() =>
      emit({ state: "playing", position: 0, duration: 600, audioFormat: "none" }),
    );
    await expect(explicitNone.play()).resolves.toBeUndefined();
    expect(explicitNone.snapshot.state).toBe("playing");
    expect(explicitNone.snapshot.diagnostics.firstFrameMs).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    const omitted = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await omitted.open({
      url: "https://gateway.example/media/2/index.m3u8",
      kind: "vod",
      deliveryMode: "managed",
    });
    native.play.mockImplementationOnce(() =>
      emit({ state: "playing", position: 0, duration: 600, audioFormat: "" }),
    );
    await expect(omitted.play()).resolves.toBeUndefined();
    expect(omitted.snapshot.state).toBe("playing");
    expect(omitted.snapshot.diagnostics.firstFrameMs).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("does not issue a second play command during initial open and play", async () => {
  const player = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  expect(native.play).not.toHaveBeenCalled();
  native.play.mockImplementationOnce(() =>
    emit({ state: "playing", position: 0, duration: 60, audioFormat: "aac" }),
  );
  await player.play();
  expect(native.play).toHaveBeenCalledTimes(1);
});

it("releases a seek latch after the deadline and when time advances monotonically", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(1_000_000);
    const expiredPlayer = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await expiredPlayer.open({
      url: "https://media.example/index.m3u8",
      kind: "vod",
      timelineDurationSeconds: 600,
    });
    await expiredPlayer.seek(100);
    emit({ state: "playing", position: 96, duration: 600, audioFormat: "aac" });
    expect(expiredPlayer.snapshot.time.positionSeconds).toBe(100);
    vi.setSystemTime(1_003_100);
    emit({ state: "buffering", position: 90, duration: 600, audioFormat: "aac" });
    expect(expiredPlayer.snapshot.time.positionSeconds).toBe(100);
    emit({ state: "playing", position: 96.5, duration: 600, audioFormat: "aac" });
    expect(expiredPlayer.snapshot.time.positionSeconds).toBe(96.5);

    const advancingPlayer = createPlayer();
    native.load.mockResolvedValueOnce(undefined);
    await advancingPlayer.open({ url: "https://media.example/live.m3u8", kind: "vod" });
    await advancingPlayer.seek(100);
    emit({ state: "playing", position: 94, duration: 600, audioFormat: "aac" });
    expect(advancingPlayer.snapshot.time.positionSeconds).toBe(100);
    emit({ state: "playing", position: 95, duration: 600, audioFormat: "aac" });
    expect(advancingPlayer.snapshot.time.positionSeconds).toBe(95);
  } finally {
    vi.useRealTimers();
  }
});

it("resolves an extensionless live URL to hls while keeping direct VOD mp4", async () => {
  const live = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await live.open({
    url: "https://cdn.example/live/stream",
    kind: "live",
    deliveryMode: "direct",
  });
  expect(native.load).toHaveBeenCalledWith(
    expect.objectContaining({ streamFormat: "hls", live: true }),
  );

  const vod = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await vod.open({
    url: "https://cdn.example/vod/stream",
    kind: "vod",
    deliveryMode: "direct",
  });
  expect(native.load).toHaveBeenLastCalledWith(
    expect.objectContaining({ streamFormat: "mp4", live: false }),
  );
});

it.each(["direct", "managed"] as const)("rejects %s playback with a picture and no expected audio", async (deliveryMode) => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    const progress: string[] = [];
    player.subscribe(snapshot => progress.push(snapshot.state));
    await player.open({ url: "https://media.example/video", kind: "vod", deliveryMode, expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 100, audioFormat: "none" }));
    const result = player.play().catch(error => error);
    await vi.advanceTimersByTimeAsync(5100);
    expect(await result).toMatchObject({ code: "unsupported-format", reason: "audio-codec" });
    expect(progress).not.toContain("playing");
    expect(player.snapshot.diagnostics?.firstFrameMs).toEqual(expect.any(Number));
    await player.dispose();
  } finally {
    vi.useRealTimers();
  }
});

it("does not need audio confirmation when the inspected stream is video-only", async () => {
  const player = createPlayer();
  await player.open({ url: "https://media.example/video.mp4", kind: "vod", deliveryMode: "direct", expectedAudio: false });
  native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 100, audioFormat: "none" }));
  await expect(player.play()).resolves.toBeUndefined();
  expect(player.snapshot.state).toBe("playing");
  await player.dispose();
});

it("rechecks audio after a seek and remembers a real playback failure", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/video.mp4", kind: "vod", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 100, audioFormat: "aac" }));
    await player.play();
    await player.seek(60);
    emit({ state: "playing", position: 60, duration: 100, audioFormat: "unknown" });
    await vi.advanceTimersByTimeAsync(1100);
    expect(player.snapshot.error).toBeNull();
    emit({ state: "playing", position: 60.5, duration: 100, audioFormat: "none" });
    await vi.advanceTimersByTimeAsync(2600);
    expect(player.snapshot.error).toMatchObject({ reason: "audio-codec" });
    await player.dispose();
  } finally {
    vi.useRealTimers();
  }
});

it("allows a brief live format change, and checks an expected format again after resume", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/live.m3u8", kind: "live", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 0, audioFormat: "aac" }));
    await player.play();
    emit({ state: "playing", position: 2, duration: 0, audioFormat: "unknown" });
    await vi.advanceTimersByTimeAsync(1000);
    emit({ state: "playing", position: 3, duration: 0, audioFormat: "pcm" });
    await vi.advanceTimersByTimeAsync(2600);
    expect(player.snapshot).toMatchObject({ state: "playing", error: null });
    await player.pause();
    emit({ state: "paused", position: 3, duration: 0, audioFormat: "none" });
    await vi.advanceTimersByTimeAsync(2600);
    expect(player.snapshot).toMatchObject({ state: "paused", error: null });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 3, duration: 0, audioFormat: "none" }));
    const result = player.play().catch(error => error);
    await vi.advanceTimersByTimeAsync(2600);
    expect(await result).toMatchObject({ reason: "audio-codec" });
    await player.dispose();
  } finally {
    vi.useRealTimers();
  }
});

it("cancels an audio confirmation immediately when the decoder is stopped", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/live.m3u8", kind: "live", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 0, audioFormat: "none" }));
    const result = player.play().catch(error => error);
    await player.stop();
    expect(await result).toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
    await player.dispose();
  } finally {
    vi.useRealTimers();
  }
});

it("allows a managed stream with audio that begins several seconds after its first frame", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/video", kind: "vod", deliveryMode: "managed", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 100, audioFormat: "none" }));
    const started = player.play();
    await vi.advanceTimersByTimeAsync(3250);
    expect(player.snapshot).toMatchObject({ state: "buffering", error: null });
    emit({ state: "playing", position: 4.25, duration: 100, audioFormat: "aac" });
    await expect(started).resolves.toBeUndefined();
    expect(player.snapshot.state).toBe("playing");
  } finally {
    vi.useRealTimers();
  }
});

it("rechecks an E-AC-3 stream when the sink changes from active eight-channel passthrough to six-channel decode", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    const output = { aac: true, ac3: { decode: true, passthrough: true },
      eac3: { decode_channels: 6, passthrough_channels: 8 }, passthrough_active: true };
    await player.open({ url: "https://media.example/video", kind: "live", expectedAudio: true, audioChannels: 8 });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 0, audioFormat: "eac3", audioOutput: output }));
    await player.play();
    emit({ state: "playing", position: 2, duration: 0, audioFormat: "eac3",
      audioOutput: { ...output, passthrough_active: false } });
    await vi.advanceTimersByTimeAsync(1600);
    expect(player.snapshot.error).toMatchObject({ reason: "audio-codec" });
  } finally {
    vi.useRealTimers();
  }
});

it("does not treat a muted node as a failure or request that it be unmuted", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/video", kind: "live", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 0, audioFormat: "none", muted: true }));
    await player.play();
    await vi.advanceTimersByTimeAsync(6000);
    expect(player.snapshot).toMatchObject({ state: "playing", error: null });
  } finally {
    vi.useRealTimers();
  }
});

it("reports typed native authorization failure without copying media URLs or native details", async () => {
  const player = createPlayer();
  await player.open({ url: "https://media.example/video", kind: "vod" });
  native.play.mockImplementationOnce(() => emit({
    state: "error", position: 0, duration: 0, error: "HTTP 403 https://media.example/private?token=secret",
  }));
  await expect(player.play()).rejects.toMatchObject({
    code: "authorization-failed", reason: "authorization", message: "Roku could not access this stream.",
  });
});

it("does not accept old AAC evidence while the decoder is sampling the arrived seek position", async () => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    await player.open({ url: "https://media.example/video.mp4", kind: "vod", expectedAudio: true });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 2, duration: 100, audioFormat: "aac" }));
    await player.play();
    await player.seek(70);
    emit({ state: "playing", position: 70, duration: 100, audioFormat: "aac", audioObservationPending: true });
    expect(player.snapshot.state).toBe("buffering");
    emit({ state: "playing", position: 71, duration: 100, audioFormat: "none", audioObservationPending: false });
    await vi.advanceTimersByTimeAsync(2600);
    expect(player.snapshot.error).toMatchObject({ reason: "audio-codec" });
  } finally {
    vi.useRealTimers();
  }
});

it.each(["probe missing", "channels unknown"])("does not consider E-AC-3 confirmed with %s", async condition => {
  vi.useFakeTimers();
  try {
    const player = createPlayer();
    const output = condition === "channels unknown" ? {
      aac: true, ac3: { decode: false, passthrough: true },
      eac3: { decode_channels: 0, passthrough_channels: 8 }, passthrough_active: true,
    } : undefined;
    await player.open({ url: "https://media.example/video.mp4", kind: "vod", expectedAudio: true, audioChannels: output ? undefined : 6 });
    native.play.mockImplementationOnce(() => emit({ state: "playing", position: 1, duration: 100, audioFormat: "eac3", audioOutput: output }));
    const playing = player.play().catch(error => error);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await playing).toMatchObject({ reason: "audio-codec" });
  } finally {
    vi.useRealTimers();
  }
});

it("keeps a sound-only stream playing without a reported picture", async () => {
  const player = createPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await player.open({
    url: "https://gateway.example/media/sound/index.m3u8",
    kind: "vod",
    deliveryMode: "managed",
    deliveryFormat: "hls",
    expectedVideo: false,
    expectedAudio: true,
  });
  native.play.mockImplementationOnce(() => emit({
    state: "playing", position: 1, duration: 100, videoFormat: "", videoPresented: false,
    presentationSampling: true, audioFormat: "aac",
  }));
  await expect(player.play()).resolves.toBeUndefined();
  expect(player.snapshot.state).toBe("playing");
  expect(player.snapshot.diagnostics?.firstFrameMs).toBeUndefined();
  emit({
    state: "playing", position: 2, duration: 100, videoFormat: "", videoPresented: false,
    presentationSampling: true, audioFormat: "aac",
  });
  expect(player.snapshot.time.positionSeconds).toBe(2);
});

it("exposes decoder startup before it observes a playing video stream", async () => {
  const player = createPlayer();
  await player.open({ url: "https://media.example/video", kind: "vod", expectedAudio: true });
  native.play.mockImplementationOnce(() => emit({
    state: "playing", position: 0, duration: 100, videoFormat: "", videoPresented: false, audioFormat: "aac",
  }));
  await player.play();
  expect(player.decoderStarted).toBe(true);
  expect(player.snapshot.diagnostics?.firstFrameMs).toBeUndefined();
  emit({ state: "playing", position: 1, duration: 100, videoFormat: "mpeg4_10b", audioFormat: "aac" });
  expect(player.snapshot.diagnostics?.firstFrameMs).toEqual(expect.any(Number));
});
