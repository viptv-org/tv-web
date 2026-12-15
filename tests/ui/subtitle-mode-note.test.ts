import { expect, it, vi } from "vitest";
import { createPreferenceControls } from "../../src/tv-solid/remote/preference-controls";
import { createProfilePreferenceRows } from "../../src/tv-solid/remote/settings/profile-preferences";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import type { Preferences } from "../../src/tv-solid/remote/types";

vi.mock("../../src/tv-solid/remote/display", () => ({defaultDisplayPreferences: {}}));

function dialogFor(choices: NonNullable<NonNullable<Preferences["controls"]>[number]["choices"]>) {
  const current: Preferences = {revision: 1, preferences: {subtitle_mode: "foreign"},
    controls: [{id: "subtitle_mode", group: "subtitles", label: "Subtitles", choices}]};
  const open = vi.fn<(value: Overlay) => void>();
  const request = vi.fn();
  const controls = createPreferenceControls({current: () => current, adopt: vi.fn(), request, path: () => "/p",
    reload: async () => {}, dialogs: {open, close: vi.fn()}, calibrate: vi.fn()});
  const rows = createProfilePreferenceRows({current: () => current, adopt: vi.fn(), request, path: () => "/p",
    reload: async () => {}, choose: controls.choice});
  rows(current, 3)[0].run();
  const dialog = open.mock.calls[0][0];
  if (dialog.kind !== "choices") throw new Error(dialog.kind);
  return dialog.items;
}

it("notes signs & songs on dubs under the foreign-audio subtitle choice (PLAY-SUBTITLE-MODE-08)", () => {
  const items = dialogFor([{label: "Always", value: "always"}, {label: "When audio isn’t English", value: "foreign"},
    {label: "Never", value: "never"}]);
  expect(items.map(item => [item.label, item.description])).toEqual([
    ["Always", undefined], ["When audio isn’t English", "Signs & songs on dubs"], ["Never", undefined]]);
  expect(items[1].value).toBe("✓");
});

it("prefers a server-provided choice note", () => {
  const items = dialogFor([{label: "Foreign audio only", value: "foreign", description: "Server note"}]);
  expect(items[0].description).toBe("Server note");
});
