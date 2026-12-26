/**
 * Native Roku SceneGraph video adapter with the same surface as the shared
 * `src/video.js` (shaka/DOM) module. Playback is a single `Video` node whose
 * `content` is a `ContentNode`; it is added as the bottom-most child of the
 * shared app root so the SolidTV UI renders on top of it.
 */

import { createElement, insertNode, setProp, tmTransaction } from "@roku-sdk/solid";

import { DownloadedSegments, type BufferedRange } from "./buffered-segments";

import { nativeCaptionStyle, type CaptionAppearance } from "./caption-style";
import { chooseRokuTrack, normalizeRokuTracks, type RokuTrack } from "./tracks";
import { probeRokuAudioOutput, watchRokuAudioOutput, type RokuAudioOutput } from "./capabilities";
import { postRokuTask, type RokuTaskHandle } from "./worker-task";

let captionAppearance: CaptionAppearance = {};
let appliedCaptionStyle = "";
export function applyCaptionAppearance(appearance: CaptionAppearance): void {
  captionAppearance = appearance;
  const style = nativeCaptionStyle(appearance), key = JSON.stringify(style);
  if (video && key !== appliedCaptionStyle) {
    setProp(video, "captionStyle", style);
    appliedCaptionStyle = key;
  }
}
const downloads = new DownloadedSegments();
let segmentEvents = 0;
let lastSegment: (BufferedRange & { kind: number }) | null = null;
/** Read-only decoder timing diagnostics. Contains no URLs or credentials. */
export function playbackStats() {
  return { state: lastState, position: currentPosition, duration: currentDuration,
    segmentEvents, lastSegment, downloaded: downloads.ranges() };
}
const LOG = "ROKU_VIDEO";
const WIDTH = 1920;
const HEIGHT = 1080;
/** How long load() waits for the node to acknowledge a new content URL. */
const ACCEPT_TIMEOUT_MS = 3000;
const ERROR_INFO_GRACE_MS = 80;
const CAPTION_MODES = ["off", "on", "instant replay", "when mute", "text"];

export const state = {
  playingState: false
};

export type VideoTracks = {
  audio: readonly RokuTrack[];
  text: readonly RokuTrack[];
  selectedAudioId: string | null;
  selectedTextId: string | null;
};
export type VideoEvent = {
  state: string;
  position: number;
  duration: number;
  audioFormat?: string;
  audioObservationPending?: boolean;
  videoFormat?: string;
  videoPresented?: boolean;
  presentationSampling?: boolean;
  audioOutput?: RokuAudioOutput;
  audioOutputChecking?: boolean;
  muted?: boolean;
  decoderStarted?: boolean;
  bufferedRanges?: BufferedRange[];
  tracks?: VideoTracks;
  error?: string;
};
const listeners = new Set<(event: VideoEvent) => void>();
function currentTracks(): VideoTracks {
  const selectedText = selectedTextTrackName
    ? availableTextTracks.find(track => track.name === selectedTextTrackName || track.id === selectedTextTrackName)?.id ?? selectedTextTrackName
    : null;
  const selectedAudio = selectedAudioTrackName
    ? availableAudioTracks.find(track => track.name === selectedAudioTrackName || track.id === selectedAudioTrackName)?.id ?? selectedAudioTrackName
    : null;
  return {
    audio: availableAudioTracks,
    text: availableTextTracks,
    selectedAudioId: selectedAudio,
    selectedTextId: selectedText,
  };
}
export function availableTracks(): VideoTracks {
  return currentTracks();
}
function observation(error?: string): VideoEvent {
  return {
    state: lastState,
    position: currentPosition,
    duration: currentDuration,
    audioFormat: currentAudioFormat,
    audioObservationPending: audioObservation !== undefined,
    videoFormat: currentVideoFormat,
    videoPresented: videoSampleObserved,
    presentationSampling,
    audioOutput,
    audioOutputChecking: !!audioProbe,
    muted: userMuted,
    decoderStarted,
    bufferedRanges: downloads.ranges().map(range => ({ ...range, start: Math.max(currentPosition, range.start) })).filter(range => range.end > range.start),
    tracks: currentTracks(),
    error,
  };
}

export function subscribe(listener: (event: VideoEvent) => void): () => void {
  listeners.add(listener);
  listener(observation());
  return () => listeners.delete(listener);
}

function notify(error?: string) {
  if (lastState === "error" && error === undefined) return;
  const event = observation(error);
  listeners.forEach((listener) => {
    try { listener(event); } catch (failure) { console.error(LOG + " subscriber failure " + String(failure)); }
  });
}

let video: any = null;
let content: any = null;
let captionsEnabled = false;
let originalCaptionMode: string | undefined;
let captionModeChecked = false;
let captionModeModified = false;
let pauseOnStart = false;
let warmingPaused = false;
let parent: any = null;
let rootOverride: any = null;
let currentPosition = 0;
let currentDuration = 0;
let currentAudioFormat = "";
let audioOutput: RokuAudioOutput | undefined;
let audioProbe: RokuTaskHandle<RokuAudioOutput> | undefined;
let unwatchAudioOutput: (() => void) | undefined;
let decoderStarted = false;
let currentVideoFormat = "";
let videoSampleObserved = false;
let presentationSampling: boolean | undefined;
let evidenceNode: ReturnType<typeof createElement> | undefined;
let evidenceSequence = 0;
let audioObservation: {
  sequence?: number; seek?: number; track?: string; buffering?: boolean;
  resume?: boolean; previousPosition?: number;
  previousAudioSample?: number; previousClockSample?: number;
} | undefined;
let userMuted = false;
let playbackExpectsAudio: boolean | undefined;
let lastState = "none";
let activeSession = false;
let backdrop: any = null;
let pendingAccept: (() => void) | null = null;
let failureTimer: ReturnType<typeof setTimeout> | undefined;
let failureMessage: string | undefined;
let failed = false;
let availableTextTracks: RokuTrack[] = [];
let availableAudioTracks: RokuTrack[] = [];
let selectedTextTrackName = "";
let selectedAudioTrackName = "";
let requestedTextTrackId: string | undefined;
let requestedTextLanguage: string | undefined;
let requestedAudioTrackId: string | undefined;
let requestedAudioLanguage: string | undefined;

/** Attach the Video node to an explicit SceneGraph group instead of the app root. */
export function setVideoRoot(root: any): void {
  rootOverride = root || null;
  if (rootOverride && video) attach(rootOverride);
}

/** Event handlers must never throw into the SceneGraph field-change bridge. */
/** This firmware reports position/duration in milliseconds. */
function toSeconds(value: any): number {
  const n = Number(value);
  if (!isFinite(n) || n < 0) return 0;
  return n / 1000;
}

function safe(handler: (value: any) => void) {
  const owner = video;
  return (value: any) => {
    if (video !== owner || !activeSession) return;
    try {
      handler(value);
    } catch (error) {
      console.error(LOG + " handler failure " + String(error));
    }
  };
}

function accept(): void {
  const resolve = pendingAccept;
  pendingAccept = null;
  if (resolve) resolve();
}

function clearFailure() {
  clearTimeout(failureTimer);
  failureTimer = undefined;
  failureMessage = undefined;
  failed = false;
}

function reportFailure(message?: string, complete = false) {
  if (failed) return;
  state.playingState = false;
  lastState = "error";
  if (message) failureMessage = message;
  const emit = () => {
    clearTimeout(failureTimer);
    failureTimer = undefined;
    failed = true;
    notify(failureMessage ?? "Playback error");
    accept();
  };
  if (complete) emit();
  else if (failureTimer === undefined) failureTimer = setTimeout(emit, ERROR_INFO_GRACE_MS);
}

function attach(target: any): void {
  parent = target || null;
  if (!video || !parent) return;
  // The shared Player is a full-screen video with no controls. Put the black
  // backdrop and the Video last so they paint over the page background (which
  // otherwise hides the video). The Player unmounts destroy()s them.
  if (backdrop) insertNode(parent, backdrop);
  insertNode(parent, video);
  if (evidenceNode) insertNode(parent, evidenceNode);
}

function appRoot(): any {
  return (
    rootOverride ||
    (globalThis as any).__viptvVideoLayer ||
    (globalThis as any).__solidtvNativeRoot ||
    null
  );
}

function ensureAttached(): void {
  const target = appRoot();
  if (target && parent !== target) attach(target);
}

/** Only accept a passed-in element if it is a SceneGraph node (an r/t pair). */
function asScenegraphNode(element: any): any {
  return element && element.r !== undefined && typeof element.t === "string" ? element : null;
}

function preferCaptionTrack(tracks: readonly RokuTrack[]): RokuTrack | undefined {
  const isWebVtt = (track: RokuTrack) => {
    const kind = [track.type, track.description, track.name, track.label].filter(Boolean).join(" ");
    return /webvtt|\bvtt\b|\.vtt\b/i.test(kind);
  };
  return tracks.find(isWebVtt) ?? tracks[0];
}

function applySubtitleTracks(value: unknown): void {
  availableTextTracks = normalizeRokuTracks(value, "text");
  if (!captionsEnabled || availableTextTracks.length === 0) {
    if (!captionsEnabled) selectedTextTrackName = "";
    notify();
    return;
  }
  const chosen = chooseRokuTrack(availableTextTracks, requestedTextTrackId, requestedTextLanguage, preferCaptionTrack);
  if (chosen) {
    selectedTextTrackName = chosen.name;
    setProp(video, "subtitleTrack", chosen.name);
  }
  notify();
}

function applyAudioTracks(value: unknown): void {
  availableAudioTracks = normalizeRokuTracks(value, "audio");
  const chosen = chooseRokuTrack(availableAudioTracks, requestedAudioTrackId, requestedAudioLanguage);
  if (chosen && chosen.name !== selectedAudioTrackName) setProp(video, "audioTrack", chosen.name);
  notify();
}

export async function init(element?: any): Promise<void> {
  if (video) {
    ensureAttached();
    return;
  }

  video = createElement("video");
  appliedCaptionStyle = "";
  applyCaptionAppearance(captionAppearance);
  content = createElement("contentNode");
  backdrop = createElement("rectangle");
  setProp(backdrop, "width", WIDTH);
  setProp(backdrop, "height", HEIGHT);
  setProp(backdrop, "translation", [0, 0]);
  setProp(backdrop, "color", "0x000000FF");
  activeSession = true;
  (globalThis as any).__rokuPosLog = 0;

  setProp(video, "width", WIDTH);
  setProp(video, "height", HEIGHT);
  setProp(video, "translation", [0, 0]);
  setProp(video, "enableUI", false);
  setProp(video, "notificationInterval", 1);
  setProp(content, "url", "");
  setProp(video, "content", content);
  ensureAttached();
  setProp(video, "onDownloadedSegment", safe((value: any) => {
    segmentEvents++;
    const range = downloads.observe(value);
    lastSegment = range ? { ...range, kind: Number(value?.segType ?? value?.SegType) } : null;
    notify();
  }));
  setProp(video, "onAvailableSubtitleTracks", safe((tracks: any) => {
    applySubtitleTracks(tracks);
  }));
  setProp(video, "onCurrentSubtitleTrack", safe((value: any) => {
    selectedTextTrackName = typeof value === "string" ? value : "";
    notify();
  }));
  setProp(video, "onAvailableAudioTracks", safe((tracks: any) => {
    applyAudioTracks(tracks);
  }));
  setProp(video, "onCurrentAudioTrack", safe((value: any) => {
    selectedAudioTrackName = typeof value === "string" ? value : "";
    notify();
  }));
  setProp(video, "seamlessAudioTrackSelection", true);
  setProp(video, "onAudioFormat", safe((value: any) => {
    if (audioObservation) {
      sampleAudio();
      return;
    }
    currentAudioFormat = String(value ?? "").trim().toLowerCase();
    refreshAudioOutput();
    notify();
  }));
  setProp(video, "onVideoFormat", safe((value: any) => {
    currentVideoFormat = String(value ?? "").trim().toLowerCase();
    notify();
  }));

  setProp(
    video,
    "onState",
    safe((value: any) => {
      if (String(value) === "error") {
        reportFailure();
        return;
      }
      const previous = lastState;
      lastState = String(value);
      if (lastState === "buffering" && audioObservation) audioObservation.buffering = true;
      if (lastState === "playing") {
        if (!decoderStarted) audioObservation ??= {};
        decoderStarted = true;
        if (previous !== "playing" && !audioObservation) refreshAudioOutput();
      }
      if (lastState === "playing" && pauseOnStart) {
        pauseOnStart = false;
        lastState = "buffering";
        state.playingState = false;
        setProp(video, "control", "pause");
        return;
      }
      state.playingState = lastState === "playing";
      if (lastState === "paused" && warmingPaused) {
        warmingPaused = false;
        setProp(video, "mute", userMuted);
      }
      if ((lastState === "playing" || lastState === "paused") && audioObservation?.seek === undefined) sampleAudio();
      if ((!warmingPaused && (lastState === "buffering" || lastState === "playing")) || lastState === "paused") accept();
      notify();
    })
  );
  setProp(
    video,
    "onPosition",
    safe((value: any) => {
      currentPosition = toSeconds(value);
      sampleAudio();
      notify();
    })
  );
  setProp(
    video,
    "onDuration",
    safe((value: any) => {
      currentDuration = toSeconds(value);
      notify();
    })
  );
  setProp(video, "onErrorCode", safe((value: any) => {
    const code = Number(value);
    if (Number.isInteger(code) && code !== 0) reportFailure("Playback error " + String(code));
  }));
  setProp(video, "onErrorInfo", safe((value: any) => {
    if (!value || typeof value !== "object" || value.ignored === true) return;
    const status = Number(value.httpstatus ?? value.httpStatus ?? value.status ?? value.statusCode);
    const detail = String(value.dbgmsg ?? value.errorMsg ?? value.message ?? "");
    if (status >= 400 && status <= 599) reportFailure(`HTTP ${status} ${detail}`.trim(), true);
    else if (detail) reportFailure(detail, true);
  }));
  setProp(video, "onErrorMsg", safe((value: any) => {
    if (value) reportFailure(String(value));
  }));

  const target = rootOverride || asScenegraphNode(element) || appRoot();
  if (!target) {
    console.error(LOG + " init: no SceneGraph root available");
    return;
  }
  evidenceNode = createElement("ViptvVideoEvidence");
  setProp(evidenceNode, "target", video);
  setProp(evidenceNode, "onEvidence", safe(receiveAudioObservation));
  attach(target);
  unwatchAudioOutput = watchRokuAudioOutput(target, safe((output: RokuAudioOutput) => {
    audioProbe?.cancel();
    audioProbe = undefined;
    audioOutput = output;
    notify();
  }));
}

function landedAfterSeek(check: NonNullable<typeof audioObservation>, position: number) {
  return check.seek === undefined || Math.abs(position - check.seek) <= 2.5 ||
    (check.buffering === true && Math.abs(position - (check.previousPosition ?? position)) > 0.25);
}

function sampleAudio() {
  if (!evidenceNode || !audioObservation || !landedAfterSeek(audioObservation, currentPosition)) return;
  audioObservation.sequence = ++evidenceSequence;
  setProp(evidenceNode, "sample", evidenceSequence);
}

function receiveAudioObservation(evidence: {
  sequence: number; state: string; positionseconds: number;
  audioformat?: string; currentaudiotrack?: string; videoformat?: string;
  positioninfosupported?: boolean; audioposition?: number; videoposition?: number;
}) {
  const check = audioObservation;
  if (!check || check.sequence !== evidence?.sequence ||
      (evidence.state !== "playing" && evidence.state !== "paused") ||
      !landedAfterSeek(check, Number(evidence.positionseconds))) return;
  presentationSampling = evidence.positioninfosupported === true;
  const videoPosition = evidence.videoposition;
  if (typeof videoPosition === "number" && Number.isFinite(videoPosition) && videoPosition >= 0) {
    videoSampleObserved = true;
  }
  currentVideoFormat = String(evidence.videoformat ?? "").trim().toLowerCase();
  const audioPosition = evidence.audioposition;
  const audio = String(evidence.audioformat ?? "").trim().toLowerCase();
  const selected = evidence.currentaudiotrack ?? "";
  const hasAudioSample = typeof audioPosition === "number" && Number.isFinite(audioPosition) && audioPosition >= 0;
  const mustAdvance = check.resume || check.track !== undefined || check.seek !== undefined;
  const clock = Number(evidence.positionseconds);
  const clockAdvanced = check.previousClockSample !== undefined && Math.abs(clock - check.previousClockSample) > 0.25;
  const observedNoAudio = playbackExpectsAudio === false ||
    (playbackExpectsAudio === undefined && !selected && availableAudioTracks.length === 0 && audio === "none");
  const canConfirm = observedNoAudio || (presentationSampling ? hasAudioSample &&
    (videoPosition === undefined || Math.abs(audioPosition - videoPosition) <= 2.5) &&
    (!mustAdvance || (check.previousAudioSample !== undefined && audioPosition !== check.previousAudioSample))
    : !mustAdvance || clockAdvanced);
  if (mustAdvance && check.previousAudioSample === undefined && hasAudioSample) check.previousAudioSample = audioPosition;
  if (mustAdvance && check.previousClockSample === undefined && Number.isFinite(clock)) check.previousClockSample = clock;
  if (!audio || audio === "none" || audio === "unknown") currentAudioFormat = audio;
  if ((!check.track || check.track === selected) && canConfirm) {
    audioObservation = undefined;
    currentAudioFormat = audio;
    selectedAudioTrackName = selected;
    refreshAudioOutput();
  }
  notify();
}

function refreshAudioOutput() {
  if (currentAudioFormat !== "ac3" && currentAudioFormat !== "eac3") return;
  const target = appRoot();
  if (!target) return;
  audioProbe?.cancel();
  const probe = probeRokuAudioOutput(target);
  audioProbe = probe;
  void probe.result.then(output => {
    if (audioProbe === probe) audioOutput = output;
  }).catch(() => {
    if (audioProbe === probe) audioOutput = undefined;
  }).finally(() => {
    if (audioProbe !== probe) return;
    audioProbe = undefined;
    notify();
  });
}

async function captureOriginalCaptionMode(owner: any): Promise<string | undefined> {
  if (originalCaptionMode !== undefined) return originalCaptionMode;
  if (captionModeChecked) return undefined;
  let mode = "";
  try {
    mode = String(await postRokuTask<string>({ op: "caption-mode" }, { timeoutMs: 2500, parent: appRoot() }).result ?? "");
  } catch (error) {
    if (video !== owner) throw new DOMException("Playback replaced", "AbortError");
    captionModeChecked = true;
    console.warn(LOG + " caption mode read failed: " + String(error));
    return undefined;
  }
  if (video !== owner || !activeSession) throw new DOMException("Playback replaced", "AbortError");
  captionModeChecked = true;
  const trimmed = mode.trim();
  if (CAPTION_MODES.includes(trimmed.toLowerCase())) {
    originalCaptionMode = trimmed;
    return trimmed;
  }
  if (mode) console.warn(LOG + " unrecognized caption mode: " + mode);
  return undefined;
}

export async function load(config: {
  streamUrl: string;
  streamFormat?: string;
  startAtSeconds?: number;
  captionsEnabled?: boolean;
  paused?: boolean;
  expectedAudio?: boolean;
  live?: boolean;
  preferredSubtitleLanguage?: string;
  textTrackId?: string | null;
  preferredAudioLanguage?: string;
  audioTrackId?: string;
}): Promise<void> {
  const streamUrl = config && config.streamUrl;
  if (!streamUrl) {
    console.error(LOG + " load: missing streamUrl");
    throw new Error(LOG + " load: missing streamUrl");
  }
  if (!video || !content) {
    console.error(LOG + " load: player not initialized");
    throw new Error("Player not initialized yet");
  }

  ensureAttached();
  const owner = video;
  if (config.captionsEnabled) {
    await captureOriginalCaptionMode(owner);
    if (video !== owner || !activeSession) throw new DOMException("Playback replaced", "AbortError");
  }
  // Stop the previous stream first, otherwise the node keeps the old manifest.
  setProp(video, "control", "stop");

  clearFailure();
  downloads.clear();
  segmentEvents = 0;
  lastSegment = null;
  currentPosition = 0;
  currentDuration = 0;
  currentAudioFormat = "";
  playbackExpectsAudio = config.expectedAudio;
  decoderStarted = false;
  currentVideoFormat = "";
  videoSampleObserved = false;
  presentationSampling = undefined;
  audioObservation = undefined;
  audioProbe?.cancel();
  audioProbe = undefined;
  availableTextTracks = [];
  availableAudioTracks = [];
  selectedTextTrackName = "";
  selectedAudioTrackName = "";
  requestedTextTrackId = config.textTrackId ?? undefined;
  requestedTextLanguage = config.preferredSubtitleLanguage;
  requestedAudioTrackId = config.audioTrackId;
  requestedAudioLanguage = config.preferredAudioLanguage;
  lastState = "loading";
  state.playingState = false;
  notify();

  const accepted = new Promise<void>(resolve => {
    pendingAccept = resolve;
  });
  captionsEnabled = config.captionsEnabled === true;
  setProp(video, "suppressCaptions", !captionsEnabled);
  if (captionsEnabled && originalCaptionMode !== undefined) {
    setProp(video, "globalCaptionMode", "On");
    captionModeModified = true;
  } else if (!captionsEnabled && captionModeModified) {
    if (originalCaptionMode !== undefined) setProp(video, "globalCaptionMode", originalCaptionMode);
    originalCaptionMode = undefined;
    captionModeChecked = false;
    captionModeModified = false;
  }
  pauseOnStart = config.paused === true;
  warmingPaused = pauseOnStart;
  setProp(video, "autoplayAfterSeek", !pauseOnStart);
  setProp(video, "mute", pauseOnStart || userMuted);
  setProp(content, "url", streamUrl);
  setProp(content, "streamFormat", config.streamFormat || "");
  setProp(content, "live", config.live === true);
  setProp(
    content,
    "PlayStart",
    typeof config.startAtSeconds === "number" && isFinite(config.startAtSeconds) && config.startAtSeconds > 0
      ? Math.floor(config.startAtSeconds)
      : 0,
  );
  // Prebuffer immediately instead of waiting three seconds before the first
  // play command. A paused replacement must initialize the decoder first.
  setProp(video, "control", pauseOnStart ? "play" : "prebuffer");
  const timer: any = setTimeout(accept, warmingPaused ? 15000 : ACCEPT_TIMEOUT_MS);
  await accepted;
  if (typeof clearTimeout === "function") clearTimeout(timer);
  if (video !== owner || !activeSession) throw new DOMException("Playback replaced", "AbortError");
  if (config.paused && lastState !== "paused" && lastState !== "error")
    throw new Error("Roku did not acknowledge paused playback.");
}

export function play(): void {
  if (!video) {
    console.error(LOG + " play: player not initialized");
    return;
  }
  ensureAttached();
  // Roku restarts from PlayStart on "play"; paused nodes need "resume".
  const resume = lastState === "paused";
  if (resume) {
    audioObservation = {
      ...audioObservation, resume: true,
      sequence: undefined, previousAudioSample: undefined, previousClockSample: undefined,
    };
    notify();
  }
  setProp(video, "control", resume ? "resume" : "play");
  state.playingState = true;
}

export function setMuted(muted: boolean): void {
  userMuted = muted;
  if (video) setProp(video, "mute", warmingPaused || muted);
  notify();
}

export function pause(): void {
  if (!video) {
    console.error(LOG + " pause: player not initialized");
    return;
  }
  setProp(video, "control", "pause");
  state.playingState = false;
}

export function seek(seconds: number): void {
  downloads.clear();
  if (!video) return;
  const target = typeof seconds === "number" && isFinite(seconds) && seconds > 0 ? seconds : 0;
  audioObservation = { seek: target, previousPosition: currentPosition };
  setProp(video, "seek", target);
  notify();
}

export async function selectTextTrack(name: string | null): Promise<void> {
  if (!video) return;
  const owner = video;
  let original: string | undefined;
  try {
    original = await captureOriginalCaptionMode(owner);
  } catch {
    return;
  }
  if (video !== owner || !activeSession) return;
  if (name) {
    const track = availableTextTracks.find(candidate => candidate.id === name || candidate.name === name);
    const target = track?.name || name;
    captionsEnabled = true;
    requestedTextTrackId = track?.id ?? name;
    requestedTextLanguage = track?.language;
    selectedTextTrackName = target;
    setProp(video, "suppressCaptions", false);
    if (original !== undefined) {
      setProp(video, "globalCaptionMode", "On");
      captionModeModified = true;
    }
    setProp(video, "subtitleTrack", target);
    notify();
    return;
  }
  captionsEnabled = false;
  requestedTextTrackId = undefined;
  requestedTextLanguage = undefined;
  selectedTextTrackName = "";
  setProp(video, "subtitleTrack", "");
  setProp(video, "suppressCaptions", true);
  if (original !== undefined) {
    setProp(video, "globalCaptionMode", "Off");
    captionModeModified = true;
  }
  notify();
}

export async function selectAudioTrack(id: string): Promise<void> {
  if (!video) return;
  const track = availableAudioTracks.find(candidate => candidate.id === id || candidate.name === id);
  const target = track?.name || id;
  if (!target) return;
  requestedAudioTrackId = track?.id ?? id;
  requestedAudioLanguage = track?.language;
  audioObservation = { track: target };
  setProp(video, "audioTrack", target);
  notify();
}

export async function destroy(): Promise<void> {
  activeSession = false;
  clearFailure();
  unwatchAudioOutput?.();
  unwatchAudioOutput = undefined;
  audioProbe?.cancel();
  audioProbe = undefined;
  audioOutput = undefined;
  decoderStarted = false;
  currentVideoFormat = "";
  videoSampleObserved = false;
  presentationSampling = undefined;
  audioObservation = undefined;
  downloads.clear();
  currentAudioFormat = "";
  pauseOnStart = false;
  warmingPaused = false;
  availableTextTracks = [];
  availableAudioTracks = [];
  selectedTextTrackName = "";
  selectedAudioTrackName = "";
  requestedTextTrackId = undefined;
  requestedTextLanguage = undefined;
  requestedAudioTrackId = undefined;
  requestedAudioLanguage = undefined;
  if (video && captionModeModified && originalCaptionMode !== undefined)
    setProp(video, "globalCaptionMode", originalCaptionMode);
  originalCaptionMode = undefined;
  captionModeChecked = false;
  captionModeModified = false;
  if (video) {
    // Clearing `control` starts a transaction, so the removal below is flushed.
    setProp(video, "control", "stop");
    if (parent) tmTransaction.removeNode(parent, video);
  }
  if (backdrop && parent) tmTransaction.removeNode(parent, backdrop);
  if (evidenceNode && parent) tmTransaction.removeNode(parent, evidenceNode);
  evidenceNode = undefined;
  backdrop = null;
  activeSession = false;
  lastState = "stopped";
  state.playingState = false;
  notify();
  accept();
  video = null;
  content = null;
  parent = null;
  downloads.clear();
  segmentEvents = 0;
  lastSegment = null;
  currentPosition = 0;
  currentDuration = 0;
  currentAudioFormat = "";
  lastState = "loading";
  state.playingState = false;
  notify();
}

export default {
  init,
  load,
  play,
  pause,
  seek,
  selectTextTrack,
  selectAudioTrack,
  state,
  destroy
};
