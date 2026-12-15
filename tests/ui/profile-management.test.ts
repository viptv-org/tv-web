import { expect, it, vi } from "vitest";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import type { Management } from "../../src/tv-solid/remote/types";
import { createProfileManagement } from "../../src/tv-solid/remote/profile-management";
import { activatePicker, movePicker } from "../../src/tv-solid/remote/setup/avatar-picker";

const profileFields = new Set(["name", "avatar_id", "avatar_style", "avatar_choice"]);

function setup() {
  let overlay: Overlay | undefined;
  const writes: {path: string; method: string; body: unknown}[] = [];
  const prompt: {submit?: (text: string) => Promise<void>} = {};
  let management: Management = {
    profiles: [{id: "imported", name: "", avatar_id: null, locked: false, can_delete: false,
      selection_requires_parent: false}],
    avatar_ids: ["initial-pink", "initial-blue"],
    capabilities: {rename: {availability: "Available"}, avatar: {availability: "Available"}},
    parent: {pin_configured: false, unlocked: false, restricted: false},
  };
  const manage = createProfileManagement({
    current: () => management,
    request: async <T>(path: string, method = "GET", body?: unknown): Promise<T> => {
      writes.push({path, method, body});
      return {} as T;
    },
    refresh: async () => {},
    dialogs: {open: value => {overlay = value;}, close: vi.fn(), dismiss: vi.fn()},
    prompt: (_title, submit) => {prompt.submit = submit;},
    adopt: value => {management = value;},
  });
  return {manage, writes, prompt, current: () => management, overlay: () => overlay, item: (id: string) => {
    if (overlay?.kind !== "choices") throw new Error("Expected choices dialog");
    const found = overlay.items.find(entry => entry.id === id);
    if (!found) throw new Error(`Missing ${id}`);
    return found;
  }};
}

it("finishing an incomplete profile patches only name and avatar fields", async () => {
  const fixture = setup();
  fixture.manage(0);
  await fixture.item("rename").run();
  await fixture.prompt.submit?.("Robin");
  fixture.manage(0);
  await fixture.item("avatar").run();
  const picker = fixture.overlay();
  if (picker?.kind !== "avatar") throw new Error("Expected avatar picker overlay");
  const moved = movePicker(picker.state, 1, 0);
  const picked = activatePicker(moved);
  if (picked.kind !== "picked") throw new Error("Expected picked avatar");
  await picker.pick(picked.state);
  expect(fixture.writes).toEqual([
    {path: "/api/profiles/imported", method: "PATCH", body: {name: "Robin"}},
    {path: "/api/profiles/imported", method: "PATCH", body: {avatar_style: "critters", avatar_choice: 2}},
  ]);
  expect(fixture.current().profiles[0]).toMatchObject({avatar_style: "critters", avatar_choice: 2, avatar_id: null});
  for (const {body} of fixture.writes)
    expect(Object.keys(body as object).filter(key => !profileFields.has(key))).toEqual([]);
});
