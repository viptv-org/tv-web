import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { installRemoteBackend } from '../preview/remote-backend';
import { expectTvReady } from './startup-ready';

const { PNG } = createRequire(import.meta.url)('pngjs');
function solidPng(rgb: number[]) {
  const image = new PNG({ width: 192, height: 108 });
  for (let i = 0; i < image.data.length; i += 4) image.data.set([...rgb, 255], i);
  return PNG.sync.write(image);
}

const state = (page: Page) => page.locator('html');

for (const platform of ['web', 'webos', 'tizen']) {
  test(`${platform} draws the profile's subtitle edge, box opacity, colour and position`, async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      const native = window.setTimeout;
      window.setTimeout = function(this: any, fn: any, delay?: number) {
        return native.call(this, fn, typeof delay === 'number' && delay >= 4500 && delay <= 5100 ? 60000 : delay);
      } as typeof window.setTimeout;
    });
    const fixture = await installRemoteBackend(page, baseURL!, { media: true, captionTracks: true, captionMedia: true });
    await page.route('**/fixture/*', route => route.fulfill({ body: solidPng([20, 30, 50]), contentType: 'image/png' }));
    Object.assign(fixture.bootstrap().preferences!.preferences, {
      subtitle_font_scale: 1,
      subtitle_text_color: '#FFE16B',
      subtitle_background_color: '#BF000000',
      subtitle_edge_style: 'shadow',
      subtitle_lift: 20,
      subtitle_mode: 'always',
      subtitles_enabled: true,
      preferred_subtitle_language: 'en',
    });
    await page.goto(`/tv/?platform=${platform}&focusdebug=1`);
    await expectTvReady(page);
    await page.keyboard.press('Enter');
    await expect(state(page)).toHaveAttribute('data-tv-sources', '8');
    await page.keyboard.press('Enter');
    await expect(state(page)).toHaveAttribute('data-tv-player-state', 'playing');
    await expect.poll(() => page.locator('video').evaluate(video => {
      const track = Array.from((video as HTMLVideoElement).textTracks).find(track => track.mode === 'showing');
      const cue = track ? Array.from(track.activeCues ?? []).find(cue => (cue as VTTCue).text === 'Caption pipeline check') : undefined;
      return cue ? (cue as VTTCue).line : null;
    })).toBe(-6);
    const style = await page.locator('#tv-caption-style').textContent();
    expect(style).toContain('font-size: 2.2vw');
    expect(style).toContain('color: rgba(255, 225, 107, 1)');
    expect(style).toContain('background-color: rgba(0, 0, 0, 0.749)');
    expect(style).toContain('text-shadow: 0.06em 0.06em 0.06em #000');
    // Time and buffer updates must not recreate the entire ::cue stylesheet.
    const stable = await page.evaluate(async () => {
      const video = document.querySelector("video")!;
      const original = document.querySelector("#tv-caption-style")!;
      const rule = original.firstChild;
      for (let i = 0; i < 2; i++) {
        await new Promise(resolve => video.addEventListener("timeupdate", resolve, { once: true }));
      }
      return original === document.querySelector("#tv-caption-style") && original.firstChild === rule;
    });
    expect(stable).toBe(true);
  });
}
