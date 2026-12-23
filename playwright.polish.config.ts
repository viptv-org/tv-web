import { defineConfig } from "@playwright/test";
import base from "./playwright.remote.config";

export default defineConfig({...base, timeout: 60000, testMatch: ["channel-emblems.spec.ts", "hero-branding.spec.ts", "polish.spec.ts", "title-logos.spec.ts", "update-reload.spec.ts"],
  use: {...base.use, baseURL: "https://127.0.0.1:18562", ignoreHTTPSErrors: true}});
