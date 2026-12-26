import { defineConfig } from "@playwright/test";
import base from "./playwright.remote.config";

export default defineConfig({
  ...base,
  testMatch: ["caption-styling.spec.ts", "playback-subtitle-panels.spec.ts", "playback-authority.spec.ts", "startup.spec.ts", "startup-retry.spec.ts", "skip-controls.spec.ts", "playback-clock-frames.spec.ts", "episode-autoplay.spec.ts", "stand-in-clip.spec.ts", "deferred-engine.spec.ts", "suspend-opening.spec.ts", "roku-sound-recovery.spec.ts"],
  timeout: 60000,
  use: { ...base.use, baseURL: "https://127.0.0.1:18562", ignoreHTTPSErrors: true },
});
