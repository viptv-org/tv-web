import { describe, expect, it, vi } from "vitest";
import { createPreferenceControls } from "../../src/tv-solid/remote/preference-controls";
import { createProfilePreferenceRows } from "../../src/tv-solid/remote/settings/profile-preferences";
import { createTrackPicker } from "../../src/tv-solid/remote/player/tracks";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import type { Preferences } from "../../src/tv-solid/remote/types";

vi.mock("../../src/tv-solid/remote/display", () => ({ defaultDisplayPreferences: {} }));

async function saveProfileChoice(preferences: Preferences["preferences"], field: string, value: string | number | boolean | null) {
  let current: Preferences = {
    revision: 1,
    preferences,
    controls: [{ id: field, group: "subtitles", label: "Subtitle size", choices: [{ label: "Large", value: 1.25 }] }],
  };
  const open = vi.fn<(value: Overlay) => void>();
  const request = vi.fn(async <T,>(_path: string, _method?: string, body?: unknown): Promise<T> => {
    const next = (body as { preferences?: Preferences["preferences"] } | undefined)?.preferences;
    current = { ...current, revision: current.revision + 1, preferences: next ?? current.preferences };
    return current as T;
  });
  const adopt = (value: Preferences) => { current = value; };
  const controls = createPreferenceControls({ current: () => current, adopt, request: request as any, path: () => "/preferences",
    reload: async () => {}, dialogs: { open, close: vi.fn() }, calibrate: vi.fn() });
  const rows = createProfilePreferenceRows({ current: () => current, adopt, request: request as any, path: () => "/preferences",
    reload: async () => {}, choose: controls.choice });
  rows(current, 3)[0].run();
  const dialog = open.mock.calls[0][0];
  if (dialog.kind !== "choices") throw new Error(dialog.kind);
  const choice = dialog.items.find(item => item.id === String(value));
  if (!choice) throw new Error(`missing choice ${String(value)}`);
  await choice.run();
  return request.mock.calls[0][2] as { revision: number; preferences: Preferences["preferences"] };
}

describe("subtitle preference saves", () => {
  it("does not send the two new keys to a server that did not send them", async () => {
    const body = await saveProfileChoice({ subtitle_font_scale: 1, subtitle_text_color: "#FFFFFF", subtitle_mode: "always" }, "subtitle_font_scale", 1.25);
    expect(body.preferences).toEqual({ subtitle_font_scale: 1.25, subtitle_text_color: "#FFFFFF", subtitle_mode: "always" });
    expect(body.preferences).not.toHaveProperty("subtitle_edge_style");
    expect(body.preferences).not.toHaveProperty("subtitle_lift");
  });

  it("sends them back unchanged when the server sent them", async () => {
    const body = await saveProfileChoice({
      subtitle_font_scale: 1,
      subtitle_text_color: "#FFE16B",
      subtitle_background_color: "#BF000000",
      subtitle_edge_style: "shadow",
      subtitle_lift: 20,
    }, "subtitle_font_scale", 1.25);
    expect(body.preferences).toEqual({
      subtitle_font_scale: 1.25,
      subtitle_text_color: "#FFE16B",
      subtitle_background_color: "#BF000000",
      subtitle_edge_style: "shadow",
      subtitle_lift: 20,
    });
  });

  it("keeps the keys and applies the whole look when the player size changes", async () => {
    let current: Preferences = {
      revision: 1,
      controls: [{ id: "subtitle_font_scale", group: "subtitles", label: "Subtitle size", choices: [{ label: "Small", value: 0.8 }, { label: "Large", value: 1.25 }] }],
      preferences: {
        subtitle_font_scale: 1, subtitle_text_color: "#FFFFFF", subtitle_background_color: "#CC000000",
        subtitle_edge_style: "shadow", subtitle_lift: 20,
      },
    };
    let modal: any;
    const override = vi.fn();
    const request = vi.fn(async (_path: string, _method?: string, body?: any) => {
      current = { ...current, revision: current.revision + 1, preferences: body.preferences };
      return current;
    });
    const open = createTrackPicker({
      player: { tracks: { audio: [], text: [], subtitlesSupported: false }, leaseId: "lease" } as any,
      roku: false,
      selection: { column: vi.fn(), row: vi.fn() },
      dialogs: { current: () => modal, open: value => { modal = value; }, replace: value => { modal = value; }, close: vi.fn() },
      subtitle: { enabled: () => true, current: () => current, adopt: value => { current = value!; }, request: request as any, path: () => "/preferences", override },
    });
    open();
    const style = () => modal.columns.find((column: any) => column.title === "Subtitle style");
    expect(style()).toBeDefined();
    await style().items.find((item: any) => item.id === "subtitle_font_scale").run();
    await style().items.find((item: any) => item.id === "subtitle_font_scale:1.25").run();
    expect(request.mock.calls[0][2].preferences).toEqual({
      subtitle_font_scale: 1.25, subtitle_text_color: "#FFFFFF", subtitle_background_color: "#CC000000",
      subtitle_edge_style: "shadow", subtitle_lift: 20,
    });
    expect(override).toHaveBeenCalledWith({
      leaseId: "lease",
      appearance: {
        font_scale: 1.25, text_color: "#FFFFFF", background_color: "#CC000000",
        edge_style: "shadow", lift: 20,
      },
    });
  });

  it("leaves the two new keys out of a player size override when the server did not send them", async () => {
    let current: Preferences = {
      revision: 1,
      controls: [{ id: "subtitle_font_scale", group: "subtitles", label: "Subtitle size", choices: [{ label: "Large", value: 1.25 }] }],
      preferences: { subtitle_font_scale: 1, subtitle_text_color: "#FFFFFF", subtitle_background_color: "#00000000" },
    };
    let modal: any;
    const override = vi.fn();
    const request = vi.fn(async (_path: string, _method?: string, body?: any) => {
      current = { ...current, revision: current.revision + 1, preferences: body.preferences };
      return current;
    });
    const open = createTrackPicker({
      player: { tracks: { audio: [], text: [], subtitlesSupported: false }, leaseId: "lease" } as any,
      roku: false,
      selection: { column: vi.fn(), row: vi.fn() },
      dialogs: { current: () => modal, open: value => { modal = value; }, replace: value => { modal = value; }, close: vi.fn() },
      subtitle: { enabled: () => true, current: () => current, adopt: value => { current = value!; }, request: request as any, path: () => "/preferences", override },
    });
    open();
    const style = () => modal.columns.find((column: any) => column.title === "Subtitle style");
    await style().items.find((item: any) => item.id === "subtitle_font_scale").run();
    await style().items.find((item: any) => item.id === "subtitle_font_scale:1.25").run();
    expect(request.mock.calls[0][2].preferences).toEqual({
      subtitle_font_scale: 1.25, subtitle_text_color: "#FFFFFF", subtitle_background_color: "#00000000",
    });
    expect(override.mock.calls[0][0].appearance).toEqual({
      font_scale: 1.25, text_color: "#FFFFFF", background_color: "#00000000",
    });
  });
});
