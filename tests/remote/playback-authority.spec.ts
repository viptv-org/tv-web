import { remoteTvEntry } from "../preview/platform-entry";
import { test, expect, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { focusPlayerTool } from "./navigation-helpers";
import { expectTvReady } from "./startup-ready";
const screen = (page: Page) => page.locator("html");

async function copiedEpisode(page: Page, origin: string, failure?: "playlist" | "poll") {
  const fixture = await installRemoteBackend(page, origin, {
    media: true, copiedHls: true, episodeFlow: true, mediaDurationSeconds: 1440,
    slowRelease: !!failure, failVideoPreparation: failure === "poll",
  });
  await page.route("**/viewing-action", route => route.fulfill({ json: {
    card: { ...fixture.cards[0], parent_identity: fixture.cards[0].identity,
      identity: { kind: "series", id: "episode-1", ids: [], episode: { season: 1, episode: 1, order: "aired" } } },
    label: "Resume", resume: true, source_selection: "best", resume_position_millis: 467000,
  } }));
  const starts = () => fixture.requests.filter(r => r.path === "/api/playback" && r.method === "POST").map(r => r.body);
  return { starts, requests: fixture.requests };
}

for (const mode of ["native HLS", "HLS.js", "HLS.js playlist refresh"]) {
  test(`${mode} refusal converts the same episode before automatic source advance`, async ({ page, baseURL }) => {
    const { starts, requests } = await copiedEpisode(page, baseURL!);
    if (mode === "native HLS") await page.addInitScript(() => {
      const native = HTMLMediaElement.prototype.canPlayType;
      const mse = window.MediaSource;
      Object.defineProperty(window, "MediaSource", { configurable: true, value: undefined });
      HTMLMediaElement.prototype.canPlayType = function(type) {
        return /mpegurl/i.test(type) ? "maybe" : native.call(this, type);
      };
      document.addEventListener("error", event => {
        if (event.target instanceof HTMLVideoElement) {
          Object.defineProperty(window, "MediaSource", { configurable: true, value: mse });
        }
      }, true);
    });
    const attempts: string[] = [];
    const refresh = mode === "HLS.js playlist refresh";
    let played = false;
    await page.route("**/media/fixture-playback/token/index.m3u8", async route => {
      attempts.push(route.request().method());
      if (refresh && !played) {
        const media = "#EXTM3U\n#EXT-X-START:TIME-OFFSET=0,PRECISE=YES\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:1\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:EVENT\n" +
          Array.from({ length: 5 }, (_, i) => `#EXTINF:1.0,\nsegment${i}.ts\n`).join("");
        return route.fulfill({ contentType: "application/vnd.apple.mpegurl", body: media });
      }
      return route.fulfill({ status: 406, json: { error: { code: "compatible_delivery_required" } } });
    });
    await page.goto(remoteTvEntry(mode === "native HLS" ? "web" : "vizio", true));
    await expectTvReady(page);
    await page.keyboard.press("Enter");
    if (refresh) {
      await expect.poll(() => requests.some(r => r.path === "/api/playback/fixture-playback/first-frame")).toBe(true);
      await expect.poll(() => page.locator("video").evaluate(video => (video as HTMLVideoElement).currentTime)).toBeGreaterThan(0.5);
      played = true;
    }
    await expect.poll(() => starts().length, { timeout: 12000 }).toBeGreaterThanOrEqual(2);
    expect(starts()[1]).toMatchObject({ stream_id: starts()[0].stream_id, force_gateway: true, conversion: "video" });
    if (refresh) {
      expect(starts()[1].position).toBeGreaterThan(467);
      expect(attempts.length).toBeGreaterThanOrEqual(2);
      expect(attempts).not.toContain("HEAD");
    } else {
      expect(starts()[1].position).toBe(467);
      expect(attempts).toEqual(mode === "native HLS" ? ["GET", "HEAD"] : ["GET"]);
    }
    expect(requests.filter(r => r.path === "/api/playback/fixture-playback" && r.method === "DELETE")).toHaveLength(1);
    await expect.poll(() => requests.some(r => r.path === "/api/playback/fixture-playback-2/first-frame")).toBe(true);
    await expect(screen(page)).toHaveAttribute("data-tv-player-state", "playing");
    await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
    expect(starts()).toHaveLength(2);
  });
}

for (const failure of ["playlist", "poll"] as const) {
  test(`a rejected conversion allows automatic advance only after both leases are released (${failure})`, async ({ page, baseURL }) => {
    const { starts, requests } = await copiedEpisode(page, baseURL!, failure);
    const leases: string[] = [];
    page.on("request", request => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/playback") leases.push("start");
    });
    page.on("response", response => {
      const path = new URL(response.url()).pathname;
      if (response.request().method() === "DELETE" && path.startsWith("/api/playback/") && response.ok()) leases.push(path);
    });
    await page.route(/\/media\/fixture-playback(-2)?\/token\/index\.m3u8$/, route =>
      route.fulfill({ status: 406, json: { error: { code: "compatible_delivery_required" } } }));
    await page.goto(remoteTvEntry("web", true));
    await expectTvReady(page);
    await page.keyboard.press("Enter");
    await expect.poll(() => requests.some(r => r.path === "/api/playback/fixture-playback-3/first-frame"), { timeout: 12000 }).toBe(true);
    expect(requests.some(r => r.path === "/api/playback/fixture-playback-2" && r.method === "GET")).toBe(failure === "poll");
    expect(starts().map(body => [body.stream_id, body.conversion, body.position])).toEqual([
      ["stream-0", undefined, 467], ["stream-0", "video", 467], ["stream-1", undefined, 467],
    ]);
    expect(leases).toEqual(["start", "/api/playback/fixture-playback", "start", "/api/playback/fixture-playback-2", "start"]);
  });
}

async function navigateToLive(page: Page) {
  await page.keyboard.press("ArrowUp");
  const ids = (await screen(page).getAttribute("data-tv-navigation"))!.split(",");
  const target = ids.indexOf("live");
  expect(target).toBeGreaterThanOrEqual(0);
  const current = Number((await screen(page).getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let i = current; i < target; i++) await page.keyboard.press("ArrowRight");
  for (let i = target; i < current; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "live");
  await expectTvReady(page);
}
test("Live consumes the named best source and an explicit source change still requires selection", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    best: true,
  });
  await page.goto(remoteTvEntry("vizio"));
  await expectTvReady(page);
  await navigateToLive(page);
  expect(fixture.requests.some((r) => r.path === "/api/playback")).toBe(false);
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(1);
  await expectTvReady(page);
  expect(
    fixture.requests.find((r) => r.path === "/api/playback")?.body.stream_id,
  ).toBe("live-stream-1");
  expect(
    fixture.requests.find((r) => r.path.endsWith("/source-ranking"))?.body.ids,
  ).toEqual(["live-stream-0", "live-stream-1"]);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((v) => (v as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(0.2);
  await focusPlayerTool(page, "sources");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "2");
  await page.waitForTimeout(200);
  expect(fixture.requests.filter((r) => r.path === "/api/playback")).toHaveLength(1);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect
    .poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length)
    .toBe(2);
  expect(
    fixture.requests.filter((r) => r.path === "/api/playback")[1].body.stream_id,
  ).toBe("live-stream-0");
});
async function play(page: Page, live = false) {
  await page.goto(remoteTvEntry("vizio", true));
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  if (live) {
    await navigateToLive(page);
  }
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute(
    "data-tv-sources",
    live ? "2" : "8",
  );
  await expectTvReady(page);
  // A live channel starts its best source immediately; a VOD title opens the
  // picker first, so its second Enter is what picks the source.
  if (!live) await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) => (video as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(0.2);
}
async function timelineCount(page: Page) {
  return page.evaluate(() => {
    let count = 0;
    const visit = (node: any) => {
      if (
        node.isRenderable &&
        node.props?.w === 1728 &&
        node.props?.h === 8 &&
        node.absY === 936
      )
        count++;
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return count;
  });
}
test("Live track selection sends an observation for server replacement without requesting a VOD seek", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    captionTracks: true,
  });
  await play(page, true);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(2);
  const request = fixture.requests.filter((r) => r.path === "/api/playback")[1]
    .body;
  expect(request.subtitles_off).toBe(true);
  expect(request.position).toBe(0);
  expect(request.replace_source.playback_id).toBe("fixture-playback");
  expect(request.replace_source.observed_position).toBeGreaterThan(0);
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
});
async function chooseLargerSubtitles(page: Page) {
  for (const key of ["ArrowRight", "ArrowUp", "Enter", "ArrowDown", "Enter"])
    await page.keyboard.press(key);
}

test("a refused inline subtitle size save restores the active style and can be retried", async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, captionTracks: true });
  const captionStyle = page.locator("#tv-caption-style");
  let resolveRefusal!: () => void;
  const refusal = new Promise<void>(resolve => { resolveRefusal = resolve; });
  let refused = false;
  await page.route("**/api/profiles/*/preferences", async route => {
    if (route.request().method() !== "PUT" || refused) return route.fallback();
    refused = true;
    await refusal;
    await route.fulfill({ status: 409, json: { error: "Preferences changed. Try again." } });
  });
  await play(page);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await chooseLargerSubtitles(page);
  await expect.poll(() => captionStyle.textContent()).toContain("font-size: 2.75vw");
  resolveRefusal();
  await expect.poll(() => captionStyle.textContent()).toContain("font-size: 2.2vw");
  await expect.poll(() => page.evaluate(() => {
    const visit = (node: any): boolean => (node.isRenderable && node.viptvText === "Couldn't save this setting. Try again.") ||
      node.children?.some(visit) === true;
    return visit((window as any).__viptvRenderer.stage.root);
  })).toBe(true);
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "player");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  const receipt = page.waitForResponse(response =>
    response.request().method() === "PUT" && new URL(response.url()).pathname.endsWith("/preferences") && response.ok(),
  );
  await page.keyboard.press("Enter");
  expect((await (await receipt).json()).preferences.subtitle_font_scale).toBe(1.25);
  expect(fixture.bootstrap().preferences?.preferences.subtitle_font_scale).toBe(1.25);
  await expect(page.getByRole("status")).toHaveText("Large. Selected");
  await expect.poll(() => captionStyle.textContent()).toContain("font-size: 2.75vw");
});

test("definitive authentication loss during a player mutation stops media and clears the profile view", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    captionTracks: true,
    expireOnPreference: true,
  });
  await play(page);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await chooseLargerSubtitles(page);
  await expect.poll(() => fixture.requests.some(request =>
    request.method === "PUT" && request.path.endsWith("/preferences") &&
      request.body.preferences.subtitle_font_scale === 1.25,
  )).toBe(true);
  await expect.poll(() => fixture.requests.some(request =>
    request.method === "POST" && request.path === "/api/auth/device/refresh",
  )).toBe(true);
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "welcome");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "0");
  expect(
    await page
      .locator("video")
      .evaluate((video) => (video as HTMLVideoElement).paused),
  ).toBe(true);
  expect(
    await page.evaluate(
      (origin) => localStorage.getItem(`viptv-device:${origin}`),
      baseURL!,
    ),
  ).toBeNull();
});

test("queued playback observations cannot run under a newly paired session", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    captionTracks: true,
    expireOnPreference: true,
    pairingApproved: true,
  });
  let release!: () => void;
  let progress = 0;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/profiles/1/progress", async (route) => {
    progress++;
    await held;
    await route.fulfill({ json: { completed: false } }).catch(() => {});
  });
  await play(page);
  await expect.poll(() => progress).toBe(1);
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "MediaPause", bubbles: true }),
    ),
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v) => (v as HTMLVideoElement).paused),
    )
    .toBe(true);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await chooseLargerSubtitles(page);
  await expect.poll(() => fixture.requests.some(request =>
    request.method === "PUT" && request.path.endsWith("/preferences") &&
      request.body.preferences.subtitle_font_scale === 1.25,
  )).toBe(true);
  await expect.poll(() => fixture.requests.some(request =>
    request.method === "POST" && request.path === "/api/auth/device/refresh",
  )).toBe(true);
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "welcome");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expectTvReady(page);
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "signed-in", {
    timeout: 5000,
  });
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "home");
  release();
  await page.waitForTimeout(150);
  expect(progress).toBe(1);
});
test("track focus follows server selection and confirmed subtitle size changes the active decoder style", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    captionTracks: true,
  });
  await play(page);
  await focusPlayerTool(page, "tracks");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "tracks");
  await expect(page.getByRole("status")).toHaveText(/English.*Selected/);
  await chooseLargerSubtitles(page);
  await expect
    .poll(() =>
      fixture.requests.some(
        (r) =>
          r.path.endsWith("/preferences") &&
          r.method === "PUT" &&
          r.body.preferences.subtitle_font_scale === 1.25,
      ),
    )
    .toBe(true);
  await expect
    .poll(() => page.locator("#tv-caption-style").textContent())
    .toContain("font-size: 2.75vw");
});
test("a failed source replacement retains its server-bound intent for a later explicit selection", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    failReplacementOnce: true,
  });
  await play(page);
  await focusPlayerTool(page, "sources");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(2);
  await expectTvReady(page);
  expect(
    await page.locator("video").evaluate((v) => (v as HTMLVideoElement).paused),
  ).toBe(false);
  await expect(screen(page)).toHaveAttribute("data-tv-screen", "player");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "8");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(3);
  const attempts = fixture.requests.filter((r) => r.path === "/api/playback");
  expect(attempts[2].body.stream_id).toBe("stream-2");
  expect(attempts[2].body.replace_source).toEqual(
    attempts[1].body.replace_source,
  );
  await expect
    .poll(() =>
      page.locator("video").evaluate((v) => (v as HTMLVideoElement).paused),
    )
    .toBe(false);
});
test("Live uses advertised actions, never writes VOD progress, and changes sources through the same channel", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true });
  await play(page, true);
  await expect.poll(() => timelineCount(page)).toBe(0);
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "MediaPause",
        keyCode: 19,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  expect(
    await page
      .locator("video")
      .evaluate((video) => (video as HTMLVideoElement).paused),
  ).toBe(false);
  expect(
    fixture.requests.some(
      (r) =>
        r.path.endsWith("/progress") || r.path.endsWith("/playback-events"),
    ),
  ).toBe(false);
  await focusPlayerTool(page, "sources");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "2");
  await expectTvReady(page);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(2);
  const replacement = fixture.requests.filter(
    (r) => r.path === "/api/playback",
  )[1].body;
  expect(replacement.stream_id).toBe("live-stream-1");
  expect(replacement.replace_source.playback_id).toBe("fixture-playback");
  expect(replacement.replace_source.observed_position).toBeGreaterThan(0);
  expect(
    fixture.requests.filter((r) => r.path.endsWith("/live/channel-0/sources")),
  ).toHaveLength(2);
  expect(
    fixture.requests.some(
      (r) => r.path === "/api/streams" || r.path.endsWith("/viewing-action"),
    ),
  ).toBe(false);
});

test("manual replacement reports the admitted clock and executes the server-returned start position", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    replacementPosition: 0.25,
  });
  await page.addInitScript(() => {
    (window as any).__mediaSeekTargets = [];
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "currentTime",
    )!;
    Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
      ...descriptor,
      set(value) {
        (window as any).__mediaSeekTargets.push(value);
        descriptor.set!.call(this, value);
      },
    });
  });
  await play(page);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) => (video as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(1);
  await focusPlayerTool(page, "sources");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-sources", "8");
  await expectTvReady(page);
  const observedBeforeSelection = await page
    .locator("video")
    .evaluate((video) => (video as HTMLVideoElement).currentTime);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(
      () => fixture.requests.filter((r) => r.path === "/api/playback").length,
    )
    .toBe(2);
  const request = fixture.requests.filter((r) => r.path === "/api/playback")[1]
    .body;
  expect(request.replace_source.playback_id).toBe("fixture-playback");
  expect(request.replace_source.observed_position).toBeGreaterThan(0.2);
  expect(
    Math.abs(
      request.replace_source.observed_position - observedBeforeSelection,
    ),
  ).toBeLessThan(0.5);
  expect(request.position).toBe(0);
  await expect
    .poll(() =>
      page.evaluate(() => (window as any).__mediaSeekTargets.includes(0.25)),
    )
    .toBe(true);
});

for (const paused of [false, true]) test(`media seek preserves paused=${paused} and ignores repeats`, async ({ page, baseURL }) => {
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, mediaDurationSeconds: 1440, mediaPlaylistRepeats: 200 });
  await play(page);
  await expect(screen(page)).toHaveAttribute("data-tv-player-state", "playing");
  if (paused) {
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaPause", bubbles: true })));
    await expect.poll(() => page.locator("video").evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true);
  }
  await page.evaluate(() => {
    for (let i = 0; i < 10; i++)
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaFastForward", bubbles: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "MediaFastForward", repeat: true, bubbles: true }));
  });
  await expect.poll(() => fixture.requests.filter((r) => r.path === "/api/playback").length, { timeout: 20000 }).toBe(2);
  await expect(() => expectTvReady(page)).toPass({ timeout: 20000 });
  await expect.poll(() => page.locator("video").evaluate((v) => (v as HTMLVideoElement).paused), { timeout: 20000 }).toBe(paused);
  expect(fixture.requests.filter((r) => r.path === "/api/playback")[1].body.position).toBeGreaterThan(0);
  expect(fixture.requests.filter((r) => r.path === "/api/playback")[1].body.position).toBeLessThan(105);
});

test("a VOD decoder also obeys explicit server refusal of pause and seek", async ({
  page,
  baseURL,
}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {
    media: true,
    playbackActions: {
      pause: false,
      seek: false,
      restart: false,
      change_source: false,
      episodes: false,
      next_episode: false,
      tracks: false,
      subtitle_style: false,
    },
  });
  await play(page);
  await expect.poll(() => timelineCount(page)).toBe(0);
  await expect(screen(page)).toHaveAttribute("data-tv-player-timeline-focus", "false");
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "MediaPause",
        keyCode: 19,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await focusPlayerTool(page, "aspect");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-tv-overlay", "");
  expect(
    await page
      .locator("video")
      .evaluate((video) => (video as HTMLVideoElement).paused),
  ).toBe(false);
  expect(
    fixture.requests.filter((r) => r.path === "/api/playback"),
  ).toHaveLength(1);
});
