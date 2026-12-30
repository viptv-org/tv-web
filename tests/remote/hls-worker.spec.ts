import { test, expect } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { expectTvReady } from "./startup-ready";

for (const blocked of [false, true]) {
  test(`Vizio HLS starts playback with the local worker ${blocked ? "blocked" : "available"}`, async ({ page, baseURL }) => {
    await installRemoteBackend(page, baseURL!, { media: true, episodeFlow: true });
    await page.addInitScript((blocked) => {
      const attempts: string[] = [];
      (window as any).hlsWorkerAttempts = attempts;
      const WorkerClass = window.Worker;
      window.Worker = class extends WorkerClass {
        constructor(url: string | URL, options?: WorkerOptions) {
          if (String(url).includes("hls.worker")) {
            attempts.push(new URL(String(url), location.href).href);
            if (blocked) throw new DOMException("Disabled on this TV", "SecurityError");
          }
          super(url, options);
        }
      };
    }, blocked);
    const attempts = () => page.evaluate(() => (window as any).hlsWorkerAttempts as string[]);
    const workers: string[] = [];
    page.on("worker", worker => {
      if (worker.url().includes("hls.worker")) workers.push(worker.url());
    });
    await page.goto("/tv/?platform=vizio&focusdebug=1");
    await expectTvReady(page);
    expect(await attempts()).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-tv-sources", "8");
    await expectTvReady(page);
    expect(await attempts()).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-tv-player-state", "playing", { timeout: 15000 });
    await expect.poll(() => page.locator("video").evaluate(el => (el as HTMLVideoElement).currentTime)).toBeGreaterThan(.25);
    const requested = await attempts();
    expect(requested.length).toBeGreaterThan(0);
    for (const path of requested) {
      expect(new URL(path).origin).toBe(new URL(baseURL!).origin);
      expect(new URL(path).pathname).toMatch(/^\/tv\/assets\/hls\.worker-[\w-]+\.js$/);
    }
    expect(workers).toEqual(blocked ? [] : [requested[0]]);
  });
}
