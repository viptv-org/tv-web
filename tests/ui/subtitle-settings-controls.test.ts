import { expect, it, vi } from "vitest";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import { createSubtitleSettings } from "../../src/tv-solid/remote/settings/subtitle-settings";
import type { Preferences } from "../../src/tv-solid/remote/types";

const preferences: Preferences = {
  revision: 3, preferences: { subtitle_font_scale: 1, subtitle_mode: "always", subtitles_enabled: true },
  controls: [
    { id: "subtitle_mode", group: "subtitles", label: "Show subtitles", choices: [{ value: "always", label: "Always" }, { value: "never", label: "Never" }] },
    { id: "subtitle_font_scale", group: "subtitles", label: "Size", choices: [{ value: 1, label: "Medium" }, { value: 1.5, label: "Extra large" }] },
  ],
};
function fixture() {
  let current = preferences;
  let active: Overlay | undefined;
  const request = vi.fn();
  const live = vi.fn();
  const retry = vi.fn(async () => {});
  const rows = createSubtitleSettings({
    preferences: () => current, adopt: value => { current = value; },
    dialogs: { open: value => { active = value; }, close: () => { active = undefined; } },
    request: request as any, path: () => "/api/profiles/1/preferences", scope: () => "profile", retry, styleChanged: live,
  });
  const choice = (id: string) => active?.kind === "choices" ? active.items.find(item => item.id === id)! : undefined;
  return { choice, rows, current: () => current, request, live, retry };
}

it("preserves server choices, previews a pending size, and rolls back a refused save with inline retry", async () => {
  const f = fixture();
  const rows = f.rows(preferences);
  expect(rows.map(row => row.section).filter(Boolean)).toEqual(["Language", "Appearance", "Synchronization"]);
  expect(rows.some(row => row.id === "subtitle_lift")).toBe(false);
  await rows.find(row => row.id === "subtitle_font_scale")?.run();
  let fail!: (error: Error) => void;
  f.request.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  const save = f.choice("1.5")?.run();
  expect(f.choice("1.5")?.pending).toBe(true);
  expect(f.current().preferences.subtitle_font_scale).toBe(1.5);
  expect(f.live).toHaveBeenLastCalledWith(f.current());
  fail(new Error("refused"));
  await save;
  expect(f.current()).toBe(preferences);
  expect(f.live).toHaveBeenLastCalledWith(preferences);
  expect(f.choice("1.5")?.error).toBe("Couldn't save this setting. Try again.");
  f.request.mockImplementationOnce(async (_path, _method, body) => ({ ...preferences, revision: 4, preferences: body.preferences }));
  await f.choice("1.5")?.run();
  expect(f.current().revision).toBe(4);
  expect(f.current().preferences.subtitle_font_scale).toBe(1.5);
});

it("exposes unread preferences in place, and persists the subtitle mode and compatibility flag together", async () => {
  const f = fixture();
  expect(f.rows(undefined).map(row => row.label)).toContain("Open a video to adjust timing.");
  await f.rows(undefined).find(row => row.id === "subtitle-preferences-retry")?.run();
  expect(f.retry).toHaveBeenCalledTimes(1);
  await f.rows(preferences).find(row => row.id === "subtitle_mode")?.run();
  f.request.mockImplementationOnce(async (_path, _method, body) => ({ ...preferences, revision: 4, preferences: body.preferences }));
  await f.choice("never")?.run();
  expect(f.current().preferences).toMatchObject({ subtitle_mode: "never", subtitles_enabled: false });
});
