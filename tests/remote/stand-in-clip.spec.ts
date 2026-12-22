import { expect, test, type Page } from "@playwright/test";
import { remoteTvEntry } from "../preview/platform-entry";
import { installStandInBackend } from "../preview/stand-in-fixture";

const state = (page: Page) => page.locator("html");
const visibleTexts = (page: Page) => page.evaluate(() => {
  const values: string[] = [];
  const visit = (node: any) => {
    if (node.isRenderable && node.viptvText) values.push(String(node.viptvText));
    node.children?.forEach(visit);
  };
  visit((window as any).__viptvRenderer.stage.root);
  return values;
});

async function openHome(page: Page) {
  await page.goto(remoteTvEntry("web", true));
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
}

test("a picked 30-second clip for a 24-minute episode resumed at 7:47 shows the not-ready page and keeps 7:47", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, { savedPositionMillis: 467_000, runtimeMinutes: 24 });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await expect.poll(() => visibleTexts(page)).toContain("This source isn't ready yet");
  const texts = await visibleTexts(page);
  expect(texts.join(" ")).toContain("Supplier A 4K is still preparing this video. Try again in a few minutes, or choose another source to continue from 7:47.");
  expect(texts).toEqual(expect.arrayContaining(["Try again", "Choose another source", "Back"]));
  expect(await state(page).getAttribute("data-tv-source-choice")).toBe("0");
  expect(backend.admissions).toHaveLength(1);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 467, resume: true } });
  expect(backend.calls.some(call => call.path.endsWith("/first-frame"))).toBe(false);
  expect(backend.calls.some(call => call.method === "DELETE" && call.path.endsWith("/standin-playback-1"))).toBe(true);
  expect(backend.writes).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("viptv-device-playback:v1"))).toBeNull();

  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length).toBe(2);
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-0", body: { position: 467, resume: true } });
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  expect(backend.writes).toEqual([]);

  await page.keyboard.press("ArrowRight");
  expect(await state(page).getAttribute("data-tv-source-choice")).toBe("1");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  const pickerTexts = await visibleTexts(page);
  expect(pickerTexts).toContain("Didn't start");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => state(page).getAttribute("data-tv-source-choice")).toBe("1");
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(3);
  expect(backend.admissions[2].streamId).toBe("stream-1");
  expect(backend.admissions[2].body.position).toBe(467);
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-3/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect.poll(async () => Number(await state(page).getAttribute("data-tv-player-position"))).toBeGreaterThanOrEqual(467);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("viptv-device-playback:v1")), { timeout: 10000 }).toContain("Supplier B");
});

test("a picked 30-second clip from the beginning shows the not-ready page without a resume time", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, { savedPositionMillis: 0, runtimeMinutes: 24 });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  await expect.poll(() => visibleTexts(page)).toContain("This source isn't ready yet");
  const texts = await visibleTexts(page);
  const joined = texts.join(" ");
  expect(joined).toContain("Supplier A 4K is still preparing this video. Try again in a few minutes, or choose another source.");
  expect(joined).not.toContain("to continue from");
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 0, resume: false } });
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length).toBe(2);
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-0", body: { position: 0, resume: false } });
  expect(backend.writes).toEqual([]);
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => state(page).getAttribute("data-tv-source-choice")).toBe("1");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(3);
  expect(backend.admissions[2].streamId).toBe("stream-1");
  expect(backend.admissions[2].body.position).toBe(0);
  expect(backend.admissions[2].body.resume).toBe(false);
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-3/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
});

test("Back from the not-ready page closes an open picker first, then leaves the player as usual", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await installStandInBackend(page, baseURL!, { savedPositionMillis: 467_000, runtimeMinutes: 24 });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0");
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
});

test("an automatic start moves past a 30-second clip to the next source at 7:47", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, { auto: true, savedPositionMillis: 467_000, runtimeMinutes: 24 });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(2);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 467 } });
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-1", body: { position: 467 } });
  await expect.poll(() => visibleTexts(page), { timeout: 5000 }).toContain("This source isn't ready yet. Trying the next best source…");
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-2/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
  expect(backend.calls.some(call => call.path.includes("standin-playback-1/first-frame"))).toBe(false);
  expect(backend.calls.some(call => call.path.includes("standin-playback-1/progress"))).toBe(false);
  expect(backend.writes.every(write => write.body?.record?.duration_millis !== 30_000)).toBe(true);
  await expect.poll(async () => Number(await state(page).getAttribute("data-tv-player-position"))).toBeGreaterThanOrEqual(467);
});

test("an automatic start from the beginning moves past a 30-second clip at 0", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, { auto: true, savedPositionMillis: 0, runtimeMinutes: 24 });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(2);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 0 } });
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-1", body: { position: 0 } });
  await expect.poll(() => visibleTexts(page), { timeout: 5000 }).toContain("This source isn't ready yet. Trying the next best source…");
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-2/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
  expect(backend.calls.some(call => call.path.includes("standin-playback-1/first-frame"))).toBe(false);
  expect(backend.calls.some(call => call.path.includes("standin-playback-1/progress"))).toBe(false);
});

test("a real 3-minute episode plays to its end, is saved and offers the next episode", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 178_000, runtimeMinutes: 3,
    clipStreamId: null, realSeconds: 180, realMedia: "episode180",
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(1);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 178 } });
  await expect.poll(() => backend.calls.some(call => call.path.endsWith("/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  expect(await state(page).getAttribute("data-tv-not-ready")).toBe("");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "next", { timeout: 25000 });
  await expect.poll(() => backend.writes.some(write => write.path.endsWith("/progress") && write.body?.ended === true), { timeout: 10000 }).toBe(true);
  await expect.poll(() => backend.writes.some(write => write.path.endsWith("/playback-events") && write.body?.event === "stop" && write.body?.ended === true), { timeout: 10000 }).toBe(true);
  const saved = backend.writes.find(write => write.path.endsWith("/progress") && write.body?.ended === true)!.body;
  expect(saved.record.duration_millis).toBe(180_000);
  expect(saved.record.position_millis).toBeGreaterThanOrEqual(180_000);
  expect(saved.record.position_millis).toBeLessThan(181_000);
  const texts = await visibleTexts(page);
  expect(texts).toContain("Next episode");
  expect(texts.some(text => text === "Play next episode" || /^Next episode in \d$/.test(text))).toBe(true);
});

test("a 30-second clip with no known runtime and no other sign plays normally", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 0, runtimeMinutes: null,
    clipStreamId: "stream-0", clipSeconds: 30, clipMedia: "clip30",
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(1);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 0 } });
  await expect.poll(() => backend.calls.some(call => call.path.endsWith("/first-frame")), { timeout: 20000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await page.waitForTimeout(800);
  expect(await state(page).getAttribute("data-tv-not-ready")).toBe("");
  expect((await visibleTexts(page)).some(text => text.includes("isn't ready yet"))).toBe(false);
});

test("a growing playlist is never judged as a stand-in clip", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 467_000, runtimeMinutes: 24, growing: true,
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(1);
  await expect.poll(() => backend.calls.some(call => call.path.endsWith("/first-frame")), { timeout: 20000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await page.waitForTimeout(500);
  expect(await state(page).getAttribute("data-tv-not-ready")).toBe("");
  expect((await visibleTexts(page)).some(text => text.includes("isn't ready yet"))).toBe(false);
});

test("a 30-second special plays normally", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 0, runtimeMinutes: 24, season: 0,
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(1);
  await expect.poll(() => backend.calls.some(call => call.path.endsWith("/first-frame")), { timeout: 20000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  expect(await state(page).getAttribute("data-tv-not-ready")).toBe("");
});

async function maskLateClipDuration(page: Page) {
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "duration");
    if (!descriptor?.get) return;
    Object.defineProperty(HTMLVideoElement.prototype, "duration", {
      configurable: true,
      get(this: HTMLVideoElement) {
        const value = descriptor.get!.call(this);
        if (String(this.currentSrc || this.src).includes("clip30.mp4")) {
          if (this.currentTime <= 0.05) return NaN;
          (window as any).__lateClipDurationKnown = true;
        }
        return value;
      },
    });
  });
}

test("when every automatic source is a stand-in the picker opens over the originating page and Back closes it there", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 0, runtimeMinutes: 24,
    clipStreamIds: ["stream-0", "stream-1", "stream-2", "stream-3"],
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(3);
  expect(backend.admissions.map(admission => admission.streamId)).toEqual(["stream-0", "stream-1", "stream-2"]);
  await expect(state(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect.poll(() => visibleTexts(page), { timeout: 10000 }).toContain("This source isn't ready yet. Choose another source.");
  const texts = await visibleTexts(page);
  expect(texts.filter(text => text === "Didn't start").length).toBeGreaterThanOrEqual(3);
  expect(backend.calls.some(call => call.path.endsWith("/first-frame"))).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem("viptv-source-health:v2"))).toBeNull();
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
});

test("an automatic late stand-in moves to the next source by itself at the viewer's position", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await maskLateClipDuration(page);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 467_000, runtimeMinutes: 24,
    lateStandIn: true, clipStreamIds: ["stream-0"],
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__lateClipDurationKnown)), { timeout: 15000 }).toBe(true);
  await expect.poll(() => backend.admissions.length, { timeout: 20000 }).toBe(2);
  expect(backend.admissions[0]).toMatchObject({ streamId: "stream-0", body: { position: 467 } });
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-1", body: { position: 467 } });
  await expect.poll(() => visibleTexts(page), { timeout: 5000 }).toContain("This source isn't ready yet. Trying the next best source…");
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-2/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
  expect(backend.writes.every(write => write.body?.record?.duration_millis !== 30_000)).toBe(true);
});

test("an automatic late stand-in counts as one of the session attempts", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await maskLateClipDuration(page);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 467_000, runtimeMinutes: 24,
    lateStandIn: true, clipStreamIds: ["stream-0", "stream-1", "stream-2"],
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 30000 }).toBe(3);
  expect(backend.admissions.map(admission => admission.streamId)).toEqual(["stream-0", "stream-1", "stream-2"]);
  await expect(state(page)).toHaveAttribute("data-tv-screen", "home");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "sources");
  await expect.poll(() => visibleTexts(page), { timeout: 10000 }).toContain("This source isn't ready yet. Choose another source.");
  await page.waitForTimeout(700);
  expect(backend.admissions).toHaveLength(3);
  await page.keyboard.press("Escape");
  await expect(state(page)).toHaveAttribute("data-tv-overlay", "");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "home");
});

test("a manual late stand-in keeps the not-ready page and Try again keeps the viewer's position", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await maskLateClipDuration(page);
  const backend = await installStandInBackend(page, baseURL!, {
    savedPositionMillis: 467_000, runtimeMinutes: 24, lateStandIn: true,
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__lateClipDurationKnown)), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0", { timeout: 10000 });
  await expect.poll(() => visibleTexts(page)).toContain("This source isn't ready yet");
  expect((await visibleTexts(page)).join(" ")).toContain(
    "Supplier A 4K is still preparing this video. Try again in a few minutes, or choose another source to continue from 7:47.",
  );
  expect(await state(page).getAttribute("data-tv-source-choice")).toBe("0");
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(2);
  expect(backend.admissions[1]).toMatchObject({ streamId: "stream-0", body: { position: 467 } });
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "stream-0", { timeout: 15000 });
  expect(backend.writes.every(write => write.body?.record?.duration_millis !== 30_000)).toBe(true);
});

test("Try again after a late automatic stand-in's failed follow-up starts a fresh set of attempts", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await maskLateClipDuration(page);
  const backend = await installStandInBackend(page, baseURL!, {
    auto: true, savedPositionMillis: 467_000, runtimeMinutes: 24,
    lateStandIn: true, clipStreamIds: ["stream-0"],
  });
  let streamRequests = 0;
  await page.route("**/api/streams", async route => {
    if (route.request().method() === "POST") {
      streamRequests++;
      if (streamRequests === 2) return route.fulfill({ status: 503, json: { error: "Fixture source discovery unavailable." } });
    }
    return route.fallback();
  });
  await openHome(page);
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 15000 }).toBe(1);
  await expect.poll(() => visibleTexts(page), { timeout: 15000 }).toContain("Couldn’t continue");
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.admissions.length, { timeout: 30000 }).toBe(3);
  expect(backend.admissions.map(admission => admission.streamId)).toEqual(["stream-0", "stream-0", "stream-1"]);
  expect(backend.admissions.map(admission => admission.body.position)).toEqual([467, 467, 467]);
  await expect.poll(() => backend.calls.some(call => call.path.includes("standin-playback-3/first-frame")), { timeout: 15000 }).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing");
  await expect(state(page)).toHaveAttribute("data-tv-not-ready", "");
});
