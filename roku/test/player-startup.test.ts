import { afterEach, expect, it, vi } from "vitest";
const native = vi.hoisted(() => ({ listeners: new Set<(event: any) => void>(), load: vi.fn(), play: vi.fn() }));
vi.mock("../src/roku/video", () => ({
  subscribe: (listener: any) => { native.listeners.add(listener); return () => native.listeners.delete(listener); },
  init: vi.fn(async () => {}), load: native.load,
  play: native.play, pause: vi.fn(), seek: vi.fn(), destroy: vi.fn(async () => {}),
}));
import { RokuPlayer } from "../../src/tv-solid/platform/roku-player";
const emit = (event: any) => native.listeners.forEach(listener => listener(event));
afterEach(() => { vi.clearAllMocks(); native.listeners.clear(); });
it("rejects decoder startup failure so the caller can execute its gateway recovery", async () => {
  const player = new RokuPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockImplementationOnce(async () => {
    emit({ state: "error", position: 0, duration: 0, error: "no valid bitrates" });
  });
  await expect(player.open({ url: "https://media.example/index.m3u8", kind: "vod" })).rejects.toThrow("no valid bitrates");
  expect(seen.some(snapshot => snapshot.error)).toBe(false);
});
it("continues reporting failures after a stream has opened", async () => {
  const player = new RokuPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  emit({ state: "error", position: 4, duration: 60, error: "Source failed" });
  expect(seen[seen.length - 1].error.message).toBe("Source failed");
});

it("rejects decode errors after prebuffer without emitting a second fatal error", async () => {
  const player = new RokuPlayer(), seen: any[] = [];
  player.subscribe(snapshot => seen.push(snapshot));
  native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  native.play.mockImplementationOnce(() => emit({ state: "error", position: 0, duration: 0, error: "Decode failed" }));
  await expect(player.play()).rejects.toThrow("Decode failed");
  expect(seen.some(snapshot => snapshot.error)).toBe(false);
});
it("waits for actual playing before completing startup", async () => {
  const player = new RokuPlayer();native.load.mockResolvedValueOnce(undefined);
  await player.open({ url: "https://media.example/index.m3u8", kind: "vod" });
  native.play.mockImplementationOnce(() => emit({ state: "playing", position: 0, duration: 60, audioFormat: "aac" }));
  await player.play();
  expect(player.snapshot.state).toBe("playing");
  expect(player.snapshot.diagnostics.firstFrameMs).toBe(0);
});

it("reports the known VOD end even when firmware finishes before its final clock tick",async()=>{
 const player=new RokuPlayer();native.load.mockResolvedValueOnce(undefined);
 await player.open({url:"https://media.example/index.m3u8",kind:"vod",timelineOffsetSeconds:100,timelineDurationSeconds:120});
 await player.seek(115);
 emit({state:"finished",position:19.1,duration:20});
 expect(player.snapshot.state).toBe("ended");expect(player.snapshot.time.positionSeconds).toBe(120);
});

it("passes streamFormat='mp4' and startAtSeconds directly on load for gateway range-proxied MP4s without redundant post-open seek", async () => {
  const player = new RokuPlayer();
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
  const player = new RokuPlayer();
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
    const player = new RokuPlayer();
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
      emit({ state: "playing", position: 0.5, duration: 6000, audioFormat: "eac3" }),
    );
    await expect(player.play()).resolves.toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("does not emit a first frame for silent direct play before it rejects", async () => {
  vi.useFakeTimers();
  try {
    const player = new RokuPlayer();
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
    expect(seen.some((snapshot) => snapshot.diagnostics?.firstFrameMs === 0)).toBe(false);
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
    const rejecting = new RokuPlayer();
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
    await vi.advanceTimersByTimeAsync(1500);
    expect((await failure).message).toContain("audio");

    const resolving = new RokuPlayer();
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
    const explicitNone = new RokuPlayer();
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

    const omitted = new RokuPlayer();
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
  const player = new RokuPlayer();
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
    const expiredPlayer = new RokuPlayer();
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

    const advancingPlayer = new RokuPlayer();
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
  const live = new RokuPlayer();
  native.load.mockResolvedValueOnce(undefined);
  await live.open({
    url: "https://cdn.example/live/stream",
    kind: "live",
    deliveryMode: "direct",
  });
  expect(native.load).toHaveBeenCalledWith(
    expect.objectContaining({ streamFormat: "hls", live: true }),
  );

  const vod = new RokuPlayer();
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
