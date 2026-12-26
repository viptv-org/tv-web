import { beforeEach, expect, it, vi } from "vitest";
const host = vi.hoisted(() => ({
  videos: [] as any[],
  evidence: [] as any[],
  controls: [] as string[],
  captionMode: "Off" as string,
  captionError: null as unknown,
  audioProbe: undefined as (() => Promise<unknown>) | undefined,
  workers: [] as any[],
}));
vi.mock("@roku-sdk/solid", () => ({
  createElement: (type: string) => { const node: any = { t: type, r: {}, props: {} }; if (type === "video") host.videos.push(node);
    if (type === "ViptvVideoEvidence") host.evidence.push(node);
    if (type === "WorkerTask") host.workers.push(node);
    return node; },
  insertNode: vi.fn(),
  setProp: (node: any, key: string, value: any) => { node.props[key] = value; if (key === "url" && value) host.videos[host.videos.length - 1]?.props.onState?.("buffering");
    if (node.t === "video" && key === "control") { host.controls.push(value); if (value === "play" || value === "pause") node.props.onState?.(value === "play" ? "playing" : "paused"); } },
  tmTransaction: { removeNode: vi.fn() },
}));
vi.mock("../src/roku/worker-task", () => ({
  postRokuTask: (request: { op: string }) => ({
    result: request.op === "audio-output" && host.audioProbe ? host.audioProbe() : host.captionError
      ? Promise.reject(host.captionError)
      : Promise.resolve(host.captionMode),
    cancel: vi.fn(),
  }),
}));
import * as video from "../src/roku/video";
beforeEach(() => {
  host.controls = [];
  host.captionMode = "Off";
  host.captionError = null;
  host.audioProbe = undefined;
});
it("ignores segment and error callbacks from a retired native Video node", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const old = host.videos[0];
  await video.destroy(); await video.init();
  old.props.onDownloadedSegment({ Status: 0, SegStart: 0, SegDuration: 4000, SegType: 0 });
  old.props.onErrorMsg("Retired decoder");
  expect(video.playbackStats()).toMatchObject({ state: "loading", segmentEvents: 0, lastSegment: null });
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("restores the system caption mode after a server-selected caption stream", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true });
  const node = host.videos[host.videos.length - 1];
  expect(node.props.globalCaptionMode).toBe("On");
  expect(node.props.suppressCaptions).toBe(false);
  await video.destroy();
  expect(node.props.globalCaptionMode).toBe("Off");
  delete (globalThis as any).__viptvVideoLayer;
});

it("warms a paused stream muted, then confirms a real native pause", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", paused: true });
  const node = host.videos[host.videos.length - 1];
  expect(video.playbackStats().state).toBe("paused");
  expect(node.props.control).toBe("pause");
  expect(node.props.mute).toBe(false);
  expect(node.props.autoplayAfterSeek).toBe(false);
  await video.destroy();delete (globalThis as any).__viptvVideoLayer;
});

it("keeps SDK time in milliseconds for short initial HLS windows", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();const node = host.videos[host.videos.length - 1];
  node.props.onDuration(9000);node.props.onPosition(1000);
  expect(video.playbackStats()).toMatchObject({ duration: 9, position: 1 });
  node.props.onDuration(61000);node.props.onPosition(2000);
  expect(video.playbackStats()).toMatchObject({ duration: 61, position: 2 });
  await video.destroy();delete (globalThis as any).__viptvVideoLayer;
});

it("applies streamFormat and PlayStart on ContentNode for gateway MP4 playback", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://gateway.example/media/1/stream.mp4", streamFormat: "mp4", startAtSeconds: 120.7 });
  const node = host.videos[host.videos.length - 1];
  expect(node.props.content.props.streamFormat).toBe("mp4");
  expect(node.props.content.props.PlayStart).toBe(120);
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("prebuffers on load and starts with a single play when playback begins", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8" });
  expect(host.controls).toEqual(["stop", "prebuffer"]);
  video.play();
  expect(host.controls).toEqual(["stop", "prebuffer", "play"]);
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("sends resume instead of play when restarting a paused stream", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", paused: true });
  host.controls = [];
  video.pause();
  video.play();
  expect(host.controls).toEqual(["pause", "resume"]);
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("restores the original caption mode after selecting a text track", async () => {
  host.captionMode = "When mute";
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const node = host.videos[host.videos.length - 1];
  await video.selectTextTrack("English.vtt");
  expect(node.props.globalCaptionMode).toBe("On");
  expect(node.props.subtitleTrack).toBe("English.vtt");
  await video.destroy();
  expect(node.props.globalCaptionMode).toBe("When mute");
  delete (globalThis as any).__viptvVideoLayer;
});

it("restores the original caption mode when native captions are disabled first", async () => {
  host.captionMode = "When mute";
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const node = host.videos[host.videos.length - 1];
  await video.selectTextTrack(null);
  expect(node.props.globalCaptionMode).toBe("Off");
  await video.destroy();
  expect(node.props.globalCaptionMode).toBe("When mute");
  delete (globalThis as any).__viptvVideoLayer;
});

it("does not overwrite the Roku caption setting when reading it fails", async () => {
  host.captionError = new Error("caption task timed out");
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const node = host.videos[host.videos.length - 1];
  node.props.globalCaptionMode = "When mute";
  await expect(
    video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true }),
  ).resolves.toBeUndefined();
  expect(node.props.globalCaptionMode).toBe("When mute");
  await video.selectTextTrack(null);
  expect(node.props.globalCaptionMode).toBe("When mute");
  await video.destroy();
  expect(node.props.globalCaptionMode).toBe("When mute");
  delete (globalThis as any).__viptvVideoLayer;
});

it("marks live content and clears reused ContentNode flags", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({
    streamUrl: "https://media.example/live.m3u8",
    streamFormat: "hls",
    live: true,
  });
  const node = host.videos[host.videos.length - 1];
  expect(node.props.content.props.live).toBe(true);
  expect(node.props.content.props.streamFormat).toBe("hls");
  await video.load({ streamUrl: "https://media.example/vod.m3u8" });
  expect(node.props.content.props.live).toBe(false);
  expect(node.props.content.props.streamFormat).toBe("");
  expect(node.props.content.props.PlayStart).toBe(0);
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("does not fail an otherwise playable stream when caption mode cannot be read", async () => {
  host.captionError = new Error("caption task timed out");
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await expect(
    video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true }),
  ).resolves.toBeUndefined();
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("tolerates an unrecognized caption mode string", async () => {
  host.captionMode = "Unexpected mode";
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await expect(
    video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true }),
  ).resolves.toBeUndefined();
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("ignores non-fatal Roku error info but still fails real errors", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const node = host.videos[host.videos.length - 1];
  node.props.onErrorInfo({ ignored: true, dbgmsg: "Retrying the segment" });
  expect(video.playbackStats().state).not.toBe("error");
  node.props.onErrorInfo({ httpstatus: 403, dbgmsg: "Forbidden" });
  expect(video.playbackStats().state).toBe("error");
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("waits for the structured Roku failure when state and error code arrive first", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  const failures: (string | undefined)[] = [];
  const off = video.subscribe(event => { if (event.state === "error") failures.push(event.error); });
  const node = host.videos[host.videos.length - 1];
  node.props.onState("error");
  node.props.onErrorCode(-3);
  node.props.onPosition(2500);
  node.props.onErrorInfo({ httpstatus: 403 });
  expect(failures).toEqual(["HTTP 403"]);
  off();
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("disables native captions when the text track is cleared", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true });
  const node = host.videos[host.videos.length - 1];
  expect(node.props.globalCaptionMode).toBe("On");
  await video.selectTextTrack(null);
  expect(node.props.globalCaptionMode).toBe("Off");
  expect(node.props.suppressCaptions).toBe(true);
  expect(node.props.subtitleTrack).toBe("");
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("prefers a WebVTT caption track over embedded CEA-608", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true });
  const node = host.videos[host.videos.length - 1];
  node.props.onAvailableSubtitleTracks([
    { TrackName: "eia608/1", TrackType: "CC608" },
    { TrackName: "English.vtt", TrackType: "WebVTT" },
  ]);
  expect(node.props.subtitleTrack).toBe("English.vtt");
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("selects the requested subtitle language and publishes native tracks", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({
    streamUrl: "https://media.example/index.m3u8",
    captionsEnabled: true,
    preferredSubtitleLanguage: "spa",
  });
  const node = host.videos[host.videos.length - 1];
  node.props.onAvailableSubtitleTracks([
    { TrackName: "English.vtt", TrackType: "WebVTT", Language: "eng", Description: "English" },
    { TrackName: "Spanish.vtt", TrackType: "WebVTT", Language: "spa", Description: "Spanish" },
  ]);
  expect(node.props.subtitleTrack).toBe("Spanish.vtt");
  expect(video.availableTracks()).toMatchObject({
    selectedTextId: "Spanish.vtt",
    text: [
      { id: "English.vtt", name: "English.vtt", label: "English", language: "eng" },
      { id: "Spanish.vtt", name: "Spanish.vtt", label: "Spanish", language: "spa" },
    ],
  });
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("falls back to the first WebVTT track and honors an explicit subtitle id", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({
    streamUrl: "https://media.example/index.m3u8",
    captionsEnabled: true,
    textTrackId: "Spanish.vtt",
  });
  const node = host.videos[host.videos.length - 1];
  node.props.onAvailableSubtitleTracks([
    { TrackName: "English.vtt", TrackType: "WebVTT", Language: "eng" },
    { TrackName: "Spanish.vtt", TrackType: "WebVTT", Language: "spa" },
  ]);
  expect(node.props.subtitleTrack).toBe("Spanish.vtt");
  await video.destroy();

  await video.init();
  await video.load({ streamUrl: "https://media.example/index.m3u8", captionsEnabled: true });
  const second = host.videos[host.videos.length - 1];
  second.props.onAvailableSubtitleTracks([
    { TrackName: "eia608/1", TrackType: "CC608" },
    { TrackName: "English.vtt", TrackType: "WebVTT" },
  ]);
  expect(second.props.subtitleTrack).toBe("English.vtt");
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("publishes and switches native audio tracks", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({
    streamUrl: "https://media.example/index.m3u8",
    preferredAudioLanguage: "jpn",
  });
  const node = host.videos[host.videos.length - 1];
  node.props.onAvailableAudioTracks([
    { Track: "eng-1", Language: "eng", Name: "English", Format: "AAC" },
    { Track: "jpn-1", Language: "jpn", Name: "Japanese", Format: "AAC" },
  ]);
  expect(node.props.audioTrack).toBe("jpn-1");
  expect(video.availableTracks().selectedAudioId).toBeNull();
  node.props.onCurrentAudioTrack("jpn-1");
  expect(video.availableTracks()).toMatchObject({
    selectedAudioId: "jpn-1",
    audio: [
      { id: "eng-1", name: "eng-1", label: "English", language: "eng" },
      { id: "jpn-1", name: "jpn-1", label: "Japanese", language: "jpn" },
    ],
  });
  await video.selectAudioTrack("eng-1");
  expect(node.props.audioTrack).toBe("eng-1");
  expect(video.availableTracks().selectedAudioId).toBe("jpn-1");
  node.props.onCurrentAudioTrack("eng-1");
  expect(video.availableTracks().selectedAudioId).toBe("eng-1");
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("clears native subtitles without dropping the published track list", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({
    streamUrl: "https://media.example/index.m3u8",
    captionsEnabled: true,
    preferredSubtitleLanguage: "eng",
  });
  const node = host.videos[host.videos.length - 1];
  node.props.onAvailableSubtitleTracks([
    { TrackName: "English.vtt", TrackType: "WebVTT", Language: "eng" },
  ]);
  expect(node.props.subtitleTrack).toBe("English.vtt");
  await video.selectTextTrack(null);
  expect(node.props.suppressCaptions).toBe(true);
  expect(node.props.subtitleTrack).toBe("");
  expect(video.availableTracks().selectedTextId).toBeNull();
  expect(video.availableTracks().text).toHaveLength(1);
  await video.destroy();
  delete (globalThis as any).__viptvVideoLayer;
});

it("samples the decoder after the new seek position without waiting for an audio format change", async () => {
  const root = { r: {}, t: "group" };
  (globalThis as any).__viptvVideoLayer = root;
  await video.init(root);
  await video.load({ streamUrl: "https://media.example/video.mp4" });
  const node = host.videos.at(-1)!;
  node.props.onAudioFormat("aac");
  node.props.onPosition(10000);
  const events: video.VideoEvent[] = [];
  const off = video.subscribe(event => events.push(event));
  video.seek(75);
  expect(events.at(-1)).toMatchObject({ audioObservationPending: true });
  node.props.onPosition(11000);
  const evidence = host.evidence.at(-1)!;
  expect(evidence.props.sample).toBeUndefined();
  node.props.onPosition(75000);
  evidence.props.onEvidence({ sequence: evidence.props.sample, state: "playing", positionseconds: 75,
    audioformat: "aac", currentaudiotrack: "eng", videoformat: "mpeg4_10b",
    positioninfosupported: true, audioposition: 75, videoposition: 75 });
  expect(events.at(-1)).toMatchObject({ audioObservationPending: true });
  node.props.onPosition(76000);
  evidence.props.onEvidence({ sequence: evidence.props.sample, state: "playing", positionseconds: 76,
    audioformat: "aac", currentaudiotrack: "eng", videoformat: "mpeg4_10b",
    positioninfosupported: true, audioposition: 76, videoposition: 76 });
  expect(events.at(-1)).toMatchObject({ audioFormat: "aac", audioObservationPending: false });
  off();
  await video.destroy();
});

it("samples the actual selected track and ignores a stale track observation", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/video.m3u8" });
  const node = host.videos.at(-1)!;
  node.props.onCurrentAudioTrack("surround");
  const events: video.VideoEvent[] = [];
  const off = video.subscribe(event => events.push(event));
  await video.selectAudioTrack("stereo");
  const evidence = host.evidence.at(-1)!;
  node.props.onPosition(1000);
  const receive = evidence.props.onEvidence;
  receive({ sequence: evidence.props.sample, state: "playing", positionseconds: 1,
    audioformat: "eac3", currentaudiotrack: "surround", positioninfosupported: true, audioposition: 1, videoposition: 1 });
  expect(events.at(-1)).toMatchObject({ audioObservationPending: true });
  node.props.onPosition(2000);
  receive({ sequence: evidence.props.sample, state: "playing", positionseconds: 2,
    audioformat: "aac", currentaudiotrack: "stereo", positioninfosupported: true, audioposition: 1, videoposition: 2 });
  expect(events.at(-1)).toMatchObject({ audioObservationPending: true });
  node.props.onPosition(3000);
  receive({ sequence: evidence.props.sample, state: "playing", positionseconds: 3,
    audioformat: "aac", currentaudiotrack: "stereo", positioninfosupported: true, audioposition: 3, videoposition: 3 });
  expect(events.at(-1)).toMatchObject({ audioObservationPending: false, audioFormat: "aac", tracks: { selectedAudioId: "stereo" } });
  off();
  await video.destroy();
});

it.each([true, false])("requires audio to advance after resume with presentation sampling %s", async positioninfosupported => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/video.mp4" });
  const node = host.videos.at(-1)!;
  const evidence = host.evidence.at(-1)!;
  const events: video.VideoEvent[] = [];
  const off = video.subscribe(event => events.push(event));
  node.props.onState("playing");
  const read = (position: number, audioPosition: number) => evidence.props.onEvidence({
    sequence: evidence.props.sample, state: "playing", positionseconds: position, audioformat: "aac",
    positioninfosupported, audioposition: audioPosition, videoposition: position,
  });
  read(8, 8);
  node.props.onState("paused");
  video.play();
  node.props.onState("playing");
  read(8, 8);
  expect(events.at(-1)?.audioObservationPending).toBe(true);
  node.props.onPosition(positioninfosupported ? 9000 : 8000);
  read(positioninfosupported ? 9 : 8, 8);
  expect(events.at(-1)?.audioObservationPending).toBe(true);
  node.props.onPosition(10000);
  read(10, 10);
  expect(events.at(-1)).toMatchObject({ audioObservationPending: false, audioFormat: "aac" });
  off();
  await video.destroy();
});

it("forgets the old surround sink when a fresh route probe fails", async () => {
  (globalThis as any).__viptvVideoLayer = { r: {}, t: "group" };
  await video.init();
  await video.load({ streamUrl: "https://media.example/video.m3u8" });
  const node = host.videos.at(-1)!;
  const worker = host.workers.at(-1)!;
  const events: video.VideoEvent[] = [];
  const off = video.subscribe(event => events.push(event));
  const output = {
    aac: true, ac3: { decode: false, passthrough: true },
    eac3: { decode_channels: 0, passthrough_channels: 8 }, passthrough_active: true,
  };
  worker.props.onResponse({ ok: true, result: output });
  expect(events.at(-1)?.audioOutput).toEqual(output);
  host.audioProbe = () => Promise.reject(new Error("Probe unavailable"));
  node.props.onAudioFormat("eac3");
  await vi.waitFor(() => expect(events.at(-1)?.audioOutputChecking).toBe(false));
  expect(events.at(-1)?.audioOutput).toBeUndefined();
  off();
  await video.destroy();
});
