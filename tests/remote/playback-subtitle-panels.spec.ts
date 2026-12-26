import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { focusPlayerTool, openNavigation } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";
import type { Card } from "../../src/tv-solid/remote/types";

const state = (page: Page) => page.locator("html");
const textLabels = (page: Page) => page.evaluate(() => {
  const values: string[] = [];
  function walk(node: any) {
    if (node.isRenderable && node.viptvText) values.push(node.viptvText);
    node.children?.forEach(walk);
  }
  walk((window as any).__viptvRenderer.stage.root);
  return values;
});
const text = async (page: Page, label: string) => expect.poll(() => textLabels(page)).toContain(label);
const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};
const captionHash = "a".repeat(64);
const cueText = (page: Page) => page.locator("video").evaluate(node => {
  const video = node as HTMLVideoElement;
  const track = Array.from(video.textTracks).find(value => value.label === "Provider subtitles");
  return Array.from(track?.activeCues ?? [], cue => (cue as VTTCue).text).join("\n");
});
async function moveClock(page: Page, seconds: number) {
  await page.locator("video").evaluate((video, time) => { (video as HTMLVideoElement).currentTime = time; }, seconds);
  await expect.poll(() => page.locator("video").evaluate(video => (video as HTMLVideoElement).seeking)).toBe(false);
}
const accepted = {
  version: 1, playback_generation: "fixture-generation", subtitle_hash: captionHash, media_identity: "fixture-media",
  audio_identity: "fixture-audio", algorithm_version: "activity-offset-affine-v1", revision: 2, state: "accepted", manual: false,
  correction: { anchorUs: 0, offsetUs: 2_000_000, scale: 1 },
};

async function start(page: Page) {
  await page.goto("/tv/?focusdebug=1");
  await openPlayback(page);
}

async function openPlayback(page: Page) {
  await expectTvReady(page);
  await press(page, "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  await press(page, "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await page.locator("video").evaluate(video => { (video as HTMLVideoElement).loop = true; });
}

async function pauseAt(page: Page, seconds: number) {
  await page.evaluate(() => {
    for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { key: "MediaPause", keyCode: 19, bubbles: true }));
  });
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "paused");
  await page.locator("video").evaluate((video, time) => { (video as HTMLVideoElement).currentTime = time; }, seconds);
}

test("provider release pending, experimental timing, and subtitle settings retain the current playback", async ({ page, baseURL }, info) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true, selectedAudioLanguage: "en", mediaDurationSeconds: 120, providerCaptions: true,
  });
  const preferences = fixture.bootstrap().preferences!;
  preferences.controls!.push({
    id: "subtitle_lift", group: "subtitles", label: "Position", choices: [{ label: "Bottom", value: 0 }, { label: "High", value: 20 }],
  });
  preferences.preferences.subtitle_lift = 0;
  await page.route("**/api/subtitles/**", route => route.fulfill({ json: { candidates: [
    { id: "provider-web", label: "WEB-DL release", language: "en", provider: "OpenSubtitles v3" },
    { id: "provider-bluray", label: "Blu-ray release", language: "eng", provider: "OpenSubtitles v3" },
  ] } }));
  let releaseAttachment!: () => void;
  const attachment = new Promise<void>(resolve => { releaseAttachment = resolve; });
  const choices: string[] = [];
  await page.route("**/api/playback/*/subtitles", async route => {
    choices.push(route.request().postDataJSON().subtitle_id);
    if (choices.length === 2) await attachment;
    await route.fulfill({ json: {
      subtitle_hash: captionHash,
      canonical_vtt: choices.at(-1) === "provider-web"
        ? "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nFirst web release line\n\n00:00:02.000 --> 00:00:04.000\nSecond web release line\n"
        : "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nFirst Blu-ray line\n\n00:00:06.000 --> 00:00:07.000\nNext Blu-ray line\n",
    } });
  });
  const sync: string[] = [];
  await page.route("**/api/playback/*/subtitle-sync", route => {
    const method = route.request().method();
    sync.push(method);
    return route.fulfill({ json: method === "PUT" ? { ...accepted, manual: true, revision: 3 } : accepted });
  });

  await start(page);
  await pauseAt(page, 0.5);
  await focusPlayerTool(page, "tracks");
  await press(page, "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await text(page, "Select subtitles first");
  await text(page, "Audio timing unavailable here");
  await press(page, "ArrowDown", "Enter");
  await text(page, "English");
  await press(page, "Enter", "Enter");
  await expect.poll(() => choices).toEqual(["provider-web"]);
  await expect.poll(() => cueText(page)).toBe("First web release line");
  await press(page, "ArrowDown", "Enter");
  await expect.poll(() => choices).toEqual(["provider-web", "provider-bluray"]);
  await text(page, "…");
  await moveClock(page, 2.5);
  await expect.poll(() => cueText(page)).toBe("Second web release line");
  expect(sync).toEqual([]);
  releaseAttachment();
  await expect.poll(() => cueText(page)).toBe("First Blu-ray line");
  await moveClock(page, 0.5);
  await text(page, "Original timing · 0.0 s");
  await page.screenshot({ path: info.outputPath("subtitle-tracks.png") });

  await press(page, "ArrowDown", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "subtitle-timing");
  await text(page, "Auto-sync is experimental.");
  await press(page, "ArrowDown", "Enter");
  await text(page, "Applying timing…");
  await text(page, "Applied: 0.0 s");
  await page.screenshot({ path: info.outputPath("subtitle-timing-pending.png") });
  await moveClock(page, 4.1);
  await text(page, "Synced +2.0 s");
  await expect.poll(() => cueText(page)).toBe("First Blu-ray line");
  await page.screenshot({ path: info.outputPath("subtitle-timing.png") });
  await press(page, "ArrowUp", "ArrowRight");
  await text(page, "Manual +2.1 s");
  await press(page, "Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await press(page, "ArrowRight", "ArrowRight", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "settings");
  await text(page, "This is how your subtitles look.");
  await text(page, "Synchronization");
  await page.screenshot({ path: info.outputPath("subtitle-settings.png") });
  await press(page, "Escape");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "paused");
  expect(fixture.requests.filter(request => request.path === "/api/playback" && request.method === "POST")).toHaveLength(1);
});

test("remembers the exact subtitle release and its manual cue timing after reload", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true, selectedAudioLanguage: "en", mediaDurationSeconds: 120, providerCaptions: true, rotateSourceGrants: true,
  });
  let discovery = 0;
  const selectedGrants: string[] = [];
  await page.route("**/api/subtitles/**", route => route.fulfill({ json: { candidates: [
    { id: `caption-grant-${++discovery}`, label: "English release", language: "en", provider_id: "addon:5" },
  ] } }));
  await page.route("**/api/playback/*/subtitles", route => {
    selectedGrants.push(route.request().postDataJSON().subtitle_id);
    return route.fulfill({ json: { subtitle_hash: captionHash,
      canonical_vtt: "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nA remembered cue\n" } });
  });
  const openTiming = async (acknowledgedTiming: string) => {
    await pauseAt(page, 0.15);
    await focusPlayerTool(page, "tracks");
    await press(page, "Enter");
    await expect(state(page)).toHaveAttribute("data-tv-overlay", "tracks");
    await text(page, "Select subtitles first");
    await press(page, "ArrowDown", "Enter");
    await text(page, "English");
    await press(page, "Enter", "Enter");
    await text(page, acknowledgedTiming);
    await press(page, "ArrowDown", "Enter");
    await expect(state(page)).toHaveAttribute("data-tv-overlay", "subtitle-timing");
  };

  await start(page);
  await openTiming("Original timing · 0.0 s");
  await expect.poll(() => cueText(page)).toBe("A remembered cue");
  await press(page, "ArrowRight", "ArrowRight", "ArrowRight");
  await text(page, "Manual +0.3 s");
  await expect.poll(() => cueText(page)).toBe("");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("viptv.subtitle-delay.v1")))
    .toMatch(/^\[\["[a-f0-9]{64}",0\.3\]\]$/);

  await page.reload();
  await openPlayback(page);
  await openTiming("Manual +0.3 s");
  expect(selectedGrants).toEqual(["caption-grant-1", "caption-grant-2"]);
  const grants = fixture.requests.filter(request => request.path === "/api/playback" && request.method === "POST")
    .map(request => request.body.stream_id);
  expect(grants).toEqual(["stream-1-0", "stream-2-0"]);
  await text(page, "Manual +0.3 s");
  await text(page, "Auto paused");
  await expect.poll(() => cueText(page)).toBe("");
  await moveClock(page, 0.45);
  await expect.poll(() => cueText(page)).toBe("A remembered cue");
});

test("episode rows show release and progress facts and Back cancels a late replacement", async ({ page, baseURL }, info) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true });
  fixture.bootstrap().preferences!.preferences.remembered_source_reuse = false;
  const series = { ...fixture.card, title: "A series on the coast", identity: { kind: "series", id: "fixture-series", ids: [] } };
  const cards: Card[] = [1, 2, 3, 4].map(episode => ({
    ...series,
    identity: { kind: "series", id: `episode-${episode}`, ids: [], episode: { order: `s1e${episode}`, season: 1, episode } },
    parent_identity: series.identity, title: `Episode ${episode}`, landscape: episode === 3 ? null : series.landscape,
    progress: episode === 2 ? 0.35 : null, watched: episode === 3,
    released_at_millis: episode === 4 ? Date.now() + 86_400_000 : null,
  }));
  await page.route("**/api/meta/**", route => route.fulfill({
    json: { item: series, episodes: cards, seasons: [{ season: 1, episode_count: 4, offset: 0 }], recommendations: [] },
  }));
  await start(page);
  await pauseAt(page, 0.5);
  await focusPlayerTool(page, "episodes");
  await press(page, "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "episodes");
  await text(page, "A series on the coast");
  await text(page, "Playing");
  await text(page, "Watched");
  await text(page, "Upcoming");
  await page.screenshot({ path: info.outputPath("player-episodes.png") });
  await press(page, "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  const admissions = () => fixture.requests.filter(request => request.path === "/api/playback" && request.method === "POST");
  expect(admissions()).toHaveLength(1);
  await press(page, "Enter", "ArrowDown", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  const late = fixture.holdNextAdmission();
  await press(page, "Enter");
  await expect.poll(() => admissions().length).toBe(2);
  await press(page, "Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "episodes");
  late();
  await text(page, "Playing");
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "paused");
});

test("subtitle settings keeps its preview and a retry when controls are unavailable", async ({ page, baseURL }, info) => {
  await installRemoteBackend(page, baseURL!);
  let prefsUnavailable = false;
  await page.route("**/api/profiles/*/preferences", route => prefsUnavailable
    ? route.fulfill({ status: 503, json: { error: "Preferences are temporarily unavailable" } }) : route.fallback());
  await page.goto("/tv/?focusdebug=1");
  await expectTvReady(page);
  await openNavigation(page, "profiles");
  await press(page, "ArrowDown", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "settings");
  await expectTvReady(page);
  prefsUnavailable = true;
  await press(page, "ArrowDown");
  await text(page, "Couldn't load subtitle settings.");
  await text(page, "This is how your subtitles look.");
  await text(page, "Open a video to adjust timing.");
  await page.screenshot({ path: info.outputPath("subtitle-settings-unavailable.png") });
});

test("an expired subtitle settings save retires the profile session", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { expireOnPreference: true });
  await page.goto("/tv/?focusdebug=1");
  await expectTvReady(page);
  await openNavigation(page, "profiles");
  await press(page, "ArrowDown", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "settings");
  await expectTvReady(page);
  await press(page, "ArrowDown");
  await text(page, "Subtitle language");
  await press(page, "ArrowRight", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "choices");
  await press(page, "ArrowDown", "Enter");
  await expect.poll(() => fixture.requests.some(request => request.method === "PUT" &&
    request.path.endsWith("/preferences") && request.body.preferences.preferred_audio_language === "en")).toBe(true);
  await expect.poll(() => fixture.requests.some(request => request.method === "POST" && request.path === "/api/auth/device/refresh")).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-screen", "welcome");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
});

test("authorization loss while polling provider timing stops playback", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true, selectedAudioLanguage: "en", mediaDurationSeconds: 120,
    providerCaptions: true, expireOnPreference: true,
  });
  await page.route("**/api/subtitles/**", route => route.fulfill({
    json: { candidates: [{ id: "provider-web", label: "WEB-DL release", language: "en" }] },
  }));
  await page.route("**/api/playback/*/subtitles", route => route.fulfill({ json: {
    subtitle_hash: captionHash,
    canonical_vtt: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nFirst spoken line\n",
  } }));
  const requests: string[] = [];
  await page.route("**/api/playback/*/subtitle-sync", route => {
    const method = route.request().method();
    requests.push(method);
    return method === "GET" ? route.fulfill({ status: 401, json: { error: "unauthorized" } }) :
      route.fulfill({ json: { ...accepted, state: "observing", correction: null } });
  });

  await start(page);
  await pauseAt(page, 0.5);
  await focusPlayerTool(page, "tracks");
  await press(page, "Enter", "ArrowDown", "Enter");
  await text(page, "English");
  await press(page, "Enter", "Enter");
  await text(page, "Original timing · 0.0 s");
  await press(page, "ArrowDown", "Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "subtitle-timing");
  await press(page, "ArrowDown", "Enter");
  await expect.poll(() => requests.slice(0, 2)).toEqual(["POST", "GET"]);
  await expect.poll(() => fixture.requests.some(request => request.method === "POST" && request.path === "/api/auth/device/refresh")).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-screen", "welcome");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect.poll(() => cueText(page)).toBe("");
  expect(await page.locator("video").evaluate(video => (video as HTMLVideoElement).paused)).toBe(true);
});
