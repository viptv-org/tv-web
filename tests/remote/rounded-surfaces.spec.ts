import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
const { PNG } = createRequire(import.meta.url)("pngjs");
import { installRemoteBackend } from "../preview/remote-backend";

test("search field and movie artwork paint rounded corners at stage scale", async ({page, baseURL}) => {
  const fixture = await installRemoteBackend(page, baseURL!);
  const image = new PNG({width: 16, height: 24});
  image.data.fill(255);
  const poster = baseURL + "/rounding-poster.png";
  await page.route(poster, route => route.fulfill({contentType: "image/png", body: PNG.sync.write(image)}));
  await page.route("**/api/search?**", route => route.fulfill({json: {complete: true, rows: [{
    id: "movies", title: "Movies", provider_id: "stremio", state: "Ready", cards: [{...fixture.card, poster}],
  }]}}));
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(page.locator("html")).toHaveAttribute("data-tv-ready", "true");
  for (const key of ["ArrowUp", "ArrowLeft", "Enter", "a"]) await page.keyboard.press(key);
  await expect.poll(async () => {
    const shot = PNG.sync.read(await page.screenshot());
    const at = (x: number, y: number) => shot.data[4 * (Math.floor(y * shot.height / 1080) * shot.width + Math.floor(x * shot.width / 1920))];
    return at(705, 198) < 60 && at(805, 200) > 200 &&
      at(97, 141) < at(356, 143) - 8;
  }).toBe(true);
});
