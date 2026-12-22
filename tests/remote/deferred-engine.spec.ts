import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { remoteTvEntry } from "../preview/platform-entry";

const state = (page: Page) => page.locator("html");

async function holdEngine(page: Page) {
  let arrive!: () => void;
  const arrived = new Promise<void>(resolve => { arrive = resolve; });
  let requested = false;
  await page.route("**/assets/hls-engine-*.js", async route => {
    requested = true;
    await arrived;
    await route.continue();
  });
  return { arrive, requested: () => requested };
}

async function playFromLive(page: Page) {
  await page.keyboard.press("ArrowUp");
  const ids = (await state(page).getAttribute("data-tv-navigation"))!.split(",");
  const current = Number((await state(page).getAttribute("data-tv-focus"))!.split(":")[1]);
  for (let index = current; index < ids.indexOf("live"); index++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-screen", "live");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
}

async function playFromHome(page: Page) {
  await page.keyboard.press("Enter");
  await expect(state(page)).toHaveAttribute("data-tv-sources", "8");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
}

for (const { name, live, play, tools } of [
  { name: "live channel", live: "true", play: playFromLive, tools: "tracks,sources" },
  { name: "VOD title", live: "false", play: playFromHome, tools: "tracks,sources,aspect" },
]) test(`a ${name} with tracks starts when the engine arrives late`, async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const engine = await holdEngine(page);
  const fixture = await installRemoteBackend(page, baseURL!, { media: true, best: live === "true", captionTracks: true });
  const sent = (method: string) => fixture.requests.filter(request =>
    request.method === method && /^\/api\/playback(?:\/[^/]+)?$/.test(request.path)).length;
  await page.goto(remoteTvEntry("vizio", true));
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await play(page);

  await expect.poll(() => sent("POST")).toBe(1);
  await expect.poll(engine.requested).toBe(true);
  await expect(state(page)).toHaveAttribute("data-tv-player-tools", tools);
  await expect(state(page)).toHaveAttribute("data-tv-screen", "player");
  await expect(state(page)).toHaveAttribute("data-tv-player-live", live);
  expect(sent("DELETE")).toBe(0);

  engine.arrive();
  await expect(state(page)).toHaveAttribute("data-tv-player-state", "playing", { timeout: 15000 });
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await expect(state(page)).toHaveAttribute("data-tv-player-tools", tools);
  expect(sent("POST")).toBe(1);
  expect(sent("DELETE")).toBe(0);
  expect(errors).toEqual([]);
});
