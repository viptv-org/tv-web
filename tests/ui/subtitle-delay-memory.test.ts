import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SubtitleDelayMemory } from "../../src/tv-solid/remote/player/subtitle-delay-memory";

beforeEach(() => localStorage.removeItem("viptv.subtitle-delay.v1"));
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it("restores only the exact scope across instances and stores no raw source or audio metadata", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const scope = 'https://profile.test:1|episode-2|https://release.example/file?token=secret|audio-4|caption-a';
  const memory = new SubtitleDelayMemory();
  await memory.set(scope, -0.4);
  const raw = localStorage.getItem("viptv.subtitle-delay.v1");
  expect(raw).toMatch(/^\[\["[a-f0-9]{64}",-0\.4\]\]$/);
  expect(raw).not.toContain("token");
  const restarted = new SubtitleDelayMemory();
  expect(await restarted.get(scope)).toBe(-0.4);
  expect(await restarted.get(scope.replace("episode-2", "episode-3"))).toBeUndefined();
  expect(await restarted.get(scope.replace("audio-4", "audio-5"))).toBeUndefined();
  expect(await restarted.get(scope.replace("caption-a", "caption-b"))).toBeUndefined();
  expect(await restarted.get(scope.replace("profile.test:1", "profile.test:2"))).toBeUndefined();
});

it("keeps overrides session-local without a verified scope or a digest capability", async () => {
  vi.stubGlobal("crypto", {});
  const memory = new SubtitleDelayMemory();
  await memory.set("current-lease", 0.1, false);
  expect(await memory.get("current-lease", false)).toBe(0.1);
  await memory.set("proof", 0.2);
  expect(await memory.get("proof")).toBe(0.2);
  expect(await new SubtitleDelayMemory().get("proof")).toBeUndefined();
  expect(localStorage.length).toBe(0);
});
