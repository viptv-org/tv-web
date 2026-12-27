import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { expectTvReady } from "./startup-ready";
import { remoteTvEntry } from "../preview/platform-entry";
import { focusPlayerTool } from "./navigation-helpers";
import type { OpenPlayerRequest, PlayerSnapshot } from "../../vendor/video/src/types";

async function playWithEmptyTracks(page: Page, origin: string) {
  await page.addInitScript(() => {
    let emit: (snapshot: PlayerSnapshot) => void = () => {};
    let snapshot: PlayerSnapshot = {
      sessionId: 1, kind: "vod", state: "idle",
      error: null,
      time: { positionSeconds: 0, durationSeconds: 600 },
      tracks: { audio: [], text: [], selectedAudioId: null, selectedTextId: null },
    };
    const publish = (next: Partial<PlayerSnapshot>) => {
      snapshot = { ...snapshot, ...next };
      emit(snapshot);
    };
    (window as typeof window & { __viptvCreatePlayer: () => unknown }).__viptvCreatePlayer = () => ({
      get snapshot() { return snapshot; },
      get decoderStarted() { return snapshot.diagnostics?.firstFrameMs !== undefined; },
      get audioConfirmed() { return snapshot.state === "playing" || snapshot.state === "paused"; },
      capabilities: { platform: "html5", engine: "roku-native" },
      subscribe: (next: typeof emit) => { emit = next; return () => { emit = () => {}; }; },
      open: async (request: OpenPlayerRequest) => publish({
        state: request.paused ? "paused" : "ready",
        time: { positionSeconds: request.startAtSeconds || 70, durationSeconds: 600 },
        diagnostics: request.paused ? { engine: "native-html", transport: "hls", firstFrameMs: 50 } : undefined,
      }),
      play: async () => publish({ state: "playing", diagnostics: { engine: "native-html", transport: "hls", firstFrameMs: 50 } }),
      pause: async () => publish({ state: "paused" }),
      stop: async () => publish({ state: "stopped", diagnostics: undefined }),
      dispose: async () => {},
    });
  });
  const fixture = await installRemoteBackend(page, origin, { media: true, mediaDurationSeconds: 600 });
  return fixture;
}

function drawnText(page: Page, text: string) {
  return page.evaluate(wanted => {
    let matches = 0;
    const walk = (node: any) => {
      if (node.isRenderable && node.worldAlpha > 0 && (node.viptvText ?? node.props?.text) === wanted) matches++;
      node.children?.forEach(walk);
    };
    walk((window as any).__viptvRenderer.stage.root);
    return matches;
  }, text);
}

async function openSoundControl(page: Page) {
  const root = page.locator("html");
  await page.goto(remoteTvEntry("web", true));
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-tv-player-state", "playing");
  await expect(root).toHaveAttribute("data-tv-overlay", "");
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-tv-player-state", "paused");
  await expect(root).toHaveAttribute("data-tv-player-tools", /tracks/);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-tv-overlay", "tracks");
  return root;
}

test("Roku Fix missing sound is reachable without tracks and Back cancels a pending audio-only retry", async ({ page, baseURL }, testInfo) => {
  await playWithEmptyTracks(page, baseURL!);
  const requests: { stream_id: string; conversion: string; force_gateway: boolean; position: number }[] = [];
  let firstAttempt!: () => void;
  const held = new Promise<void>(resolve => { firstAttempt = resolve; });
  await page.route("**/api/playback", async route => {
    const body = route.request().postDataJSON();
    if (!body?.conversion) return route.fallback();
    requests.push(body);
    if (requests.length === 1) await held;
    await route.fulfill({ json: {
      id: "fixture-playback-9", status: "ready", renew_after_seconds: 1200,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      actions: { pause: true, tracks: false, change_source: true },
      delivery: { kind: "gateway", url: `${baseURL}/video.mp4`, format: "mp4",
        position: body.position, duration: 600, audio_mode: "encode", video_mode: "copy" },
    } }).catch(() => {});
  });
  const root = await openSoundControl(page);
  await page.screenshot({ path: testInfo.outputPath("fix-missing-sound.png") });
  await page.keyboard.press("Enter");
  await expect.poll(() => requests.length).toBe(1);
  await expect(root).toHaveAttribute("data-tv-source-choice", "1");
  await page.screenshot({ path: testInfo.outputPath("fixing-sound.png") });
  await page.keyboard.press("Escape");
  await expect(root).toHaveAttribute("data-tv-source-choice", "0");
  await expect(root).toHaveAttribute("data-tv-player-state", "paused");
  firstAttempt();
  const applied = page.waitForRequest(request => request.url().endsWith("/fixture-playback-9/first-frame"));
  await page.keyboard.press("Enter");
  await expect.poll(() => requests.length).toBe(2);
  await applied;
  await expect(root).toHaveAttribute("data-tv-source-choice", "0");
  await expect(root).toHaveAttribute("data-tv-player-state", "paused");
  await expect(root).toHaveAttribute("data-tv-player-position", "70");
  expect(requests).toEqual([
    expect.objectContaining({ stream_id: "stream-0", conversion: "audio", force_gateway: true, position: 70 }),
    expect.objectContaining({ stream_id: "stream-0", conversion: "audio", force_gateway: true, position: 70 }),
  ]);
  await expect.poll(() => drawnText(page, "Switched to compatible audio")).toBe(1);
  const visibleAt = Date.now();
  await page.screenshot({ path: testInfo.outputPath("sound-recovery-applied.png") });
  await expect.poll(() => drawnText(page, "Switched to compatible audio"), { timeout: 5500 }).toBe(0);
  expect(Date.now() - visibleAt).toBeGreaterThanOrEqual(3300);
});

test("Roku recovery reports one incompatible audio rung and leaves source selection explicit", async ({ page, baseURL }, testInfo) => {
  const fixture = await playWithEmptyTracks(page, baseURL!);
  const requests: string[] = [];
  await page.route("**/api/playback", async route => {
    const body = route.request().postDataJSON();
    if (!body?.conversion) return route.fallback();
    requests.push(body.conversion);
    if (body.conversion === "audio") {
      return route.fulfill({ json: { id: "fixture-playback-8", status: "starting" } });
    }
    return route.fulfill({ status: 404, json: { error_code: "source_unavailable" } });
  });
  await page.route("**/api/playback/fixture-playback-8", route =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { id: "fixture-playback-8", status: "failed", error_code: "delivery_unsupported" } })
      : route.fallback(),
  );
  const root = await openSoundControl(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => requests).toEqual(["audio", "audio_video"]);
  await expect(root).toHaveAttribute("data-tv-overlay", "choices");
  await expect(root).toHaveAttribute("data-tv-source-choice", "0");
  await expect.poll(() => drawnText(page, "Try again")).toBe(1);
  await expect.poll(() => drawnText(page, "Choose source")).toBe(1);
  await page.screenshot({ path: testInfo.outputPath("sound-recovery-failed.png") });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-tv-overlay", "sources");
  expect(fixture.requests.filter(item => item.path === "/api/playback" && item.method === "POST")).toHaveLength(1);
});
