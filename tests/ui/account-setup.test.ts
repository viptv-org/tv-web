import { describe, expect, it, vi } from "vitest";
import { createRoot } from "solid-js";
import { RemoteError } from "../../src/tv-solid/remote/api";
import { avatarCount, avatarWorlds, DEFAULT_AVATAR, profileAvatar } from "../../src/tv-solid/remote/setup/avatar-catalog";
import {
  activatePicker,
  movePicker,
  openPicker,
  pagerLabel,
  pickerHeader,
  type PickerState,
} from "../../src/tv-solid/remote/setup/avatar-picker";
import { accountErrors, accountReady, createAccountLink, nameError, USERNAME_TAKEN } from "../../src/tv-solid/remote/setup/setup-rules";
import { createSetupScene, setupPlan } from "../../src/tv-solid/remote/setup/setup-scene";
import type { Bootstrap, Management, Profile } from "../../src/tv-solid/remote/types";

const actions = ["previous", "next", "skip", "done"] as const;
const world = (style: string) => avatarWorlds.findIndex((entry) => entry.style === style);
const walk = (state: PickerState, ...keys: Array<"left" | "right" | "up" | "down">) =>
  keys.reduce((current, key) => movePicker(current, key === "left" ? -1 : key === "right" ? 1 : 0, key === "up" ? -1 : key === "down" ? 1 : 0), state);

describe("avatar picker D-pad", () => {
  it("opens on the default with it marked and describes the catalog", () => {
    const state = openPicker(undefined, actions);
    expect(state.marked).toEqual(DEFAULT_AVATAR);
    expect(state.selected).toBeUndefined();
    expect(state.world).toBe(world("critters"));
    expect([state.region, state.page, state.cell]).toEqual(["grid", 0, 0]);
    expect(avatarCount).toBe(624);
    expect(pickerHeader()).toBe("624 avatars. Pick a world, then pick your character.");
    expect(pagerLabel(state)).toBe(`${avatarWorlds[state.world]!.name} · 1 / 3`);
  });

  it("opens on the chosen avatar's world and page", () => {
    const state = openPicker({ style: "clay", choice: 20 }, actions);
    expect(state.world).toBe(world("clay"));
    expect([state.page, state.cell]).toEqual([1, 1]);
    expect(state.selected).toEqual({ style: "clay", choice: 20 });
  });

  it("walks grid, chips, pages and the pager like the spec", () => {
    let state = openPicker(undefined, actions);
    state = walk(state, "up");
    expect(state.region).toBe("chips");
    const critters = state.world;
    state = walk(state, "right");
    expect(state.world).toBe(critters + 1);
    expect(state.page).toBe(0);
    state = walk(state, "left", "down");
    expect([state.region, state.world, state.cell]).toEqual(["grid", critters, 0]);

    state = walk(state, "down", "right", "right", "right", "right", "right");
    expect([state.page, state.cell]).toEqual([0, 11]);
    state = walk(state, "right");
    expect([state.page, state.cell]).toEqual([1, 6]);
    state = walk(state, "left");
    expect([state.page, state.cell]).toEqual([0, 11]);
    state = walk(state, "left", "left", "left", "left", "left");
    expect([state.page, state.cell]).toEqual([0, 6]);
    state = walk(state, "left");
    expect([state.page, state.cell]).toEqual([2, 11]);

    state = walk(state, "down", "down");
    expect(state.region).toBe("pager");
    expect(actions[state.pager]).toBe("next");
    state = walk(state, "up");
    expect([state.region, state.cell]).toEqual(["grid", 6]);
  });

  it("lands on the last tile of a partial page", () => {
    let state = openPicker({ style: "disney", choice: 1 }, actions);
    expect(avatarWorlds[state.world]!.images).toHaveLength(14);
    state = walk(state, "down", "right", "right", "right", "right", "right");
    expect(state.cell).toBe(11);
    state = walk(state, "right");
    expect([state.page, state.cell]).toEqual([0, 6]);
    state = walk(state, "down", "right", "down");
    expect(state.cell).toBe(13);
    expect(walk(state, "down").region).toBe("pager");
  });

  it("picks with OK, turns pages from the pager and returns skip and done", () => {
    let state = walk(openPicker(undefined, actions), "right", "right");
    const picked = activatePicker(state);
    expect(picked.kind).toBe("picked");
    if (picked.kind !== "picked") return;
    expect(picked.avatar).toEqual({ style: "critters", choice: 3 });
    expect(picked.state.marked).toEqual(picked.avatar);

    state = walk(picked.state, "down", "down", "down");
    const next = activatePicker(state);
    expect(next.state.page).toBe(1);
    const previous = activatePicker({ ...next.state, pager: 0 });
    expect(previous.state.page).toBe(0);
    expect(activatePicker({ ...state, pager: 2 }).kind).toBe("skip");
    expect(activatePicker({ ...state, pager: 3 }).kind).toBe("done");
    expect(activatePicker(walk(state, "up", "up", "up", "up")).state.region).toBe("grid");
  });
});

describe("account setup rules", () => {
  const form = { username: "sam.lee", display_name: "Sam", password: "correct horse battery", confirm: "correct horse battery" };

  it("validates the create-account form with the spec copy", () => {
    expect(accountReady(form)).toBe(true);
    expect(accountErrors({ ...form, username: "sam lee" }).username).toBe("Use letters, numbers, or . _ - @ only.");
    expect(accountErrors({ ...form, username: "a".repeat(81) }).username).toBe("Use at most 80 characters.");
    expect(accountErrors({ ...form, password: "short", confirm: "short" }).password).toBe("Use at least 12 characters.");
    expect(accountErrors({ ...form, confirm: "different words" }).confirm).toBe("Passwords do not match.");
    expect(accountErrors(form, true).username).toBe(USERNAME_TAKEN);
    expect(nameError(" ")).toBe("Enter a name.");
    expect(nameError("a".repeat(81))).toBe("Use at most 80 characters.");
  });

  it("links the phone to the register page carrying this TV's code", () => {
    const url = new URL(createAccountLink({ user_code: "ABCD-1234", verification_uri: "https://tv.example/device" } as never));
    expect(url.searchParams.get("code")).toBe("ABCD-1234");
    expect(url.searchParams.get("create")).toBe("1");
  });

  it("never draws a letter for a catalog choice", () => {
    expect(profileAvatar({ avatar_style: "clay", avatar_choice: 3 })).toContain("assets/avatar-catalog/");
    expect(profileAvatar({ avatar_id: "initial-pink" })).toBeUndefined();
    expect(profileAvatar({})).toContain("critters-1");
  });
});

describe("profile steps", () => {
  const profile = (id: string, setup_complete: boolean) => ({ id, name: id, setup_complete }) as Profile;
  const management = (...profiles: Profile[]) => ({ profiles }) as Management;

  it("runs on zero profiles, prefers the selected incomplete profile and skips complete accounts", () => {
    expect(setupPlan({ profileSetupRequired: true }, management(), "")).toEqual({ profile: undefined });
    expect(setupPlan({ profileSetupRequired: true, canCreateProfile: false }, management(), "")).toBeUndefined();
    const a = profile("a", false);
    const b = profile("b", false);
    expect(setupPlan({ profileSetupRequired: true }, management(a, b), "b")).toEqual({ profile: b });
    expect(setupPlan({ profileSetupRequired: true }, management(profile("c", true), a), "c")).toEqual({ profile: a });
    expect(setupPlan({ profileSetupRequired: false }, management(), "")).toBeUndefined();
  });

  function scene(overrides: { register?: () => Promise<string> } = {}) {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const signedIn = vi.fn();
    const leave = vi.fn();
    let submit: ((value: string) => Promise<void>) | undefined;
    const selected = { identity: { profile_id: "p1" } } as unknown as Bootstrap;
    const value = createRoot(() => createSetupScene({
      api: {
        register: overrides.register ?? (async () => "RCVR-CODE-1234"),
        pair: vi.fn(),
        claim: vi.fn(),
        bootstrap: vi.fn(),
        selectProfile: vi.fn(async () => selected),
        freshIdentity: vi.fn(async () => ({})),
        registrationEnabled: async () => true,
      } as never,
      call: (async (path: string, method?: string, body?: unknown) => {
        calls.push({ path, method, body });
        return method === "POST" ? { id: "p1" } : { profiles: [] };
      }) as never,
      prompt: (_title, next) => { submit = next; },
      closePrompt: () => {},
      run: (work) => work(),
      fail: (error) => { throw error; },
      setRetry: () => {},
      enter: () => new AbortController().signal,
      leave,
      signedIn,
      refreshProfiles: async () => management(),
    }));
    const type = async (text: string) => { await submit!(text); };
    return { value, calls, signedIn, leave, selected, type };
  }

  it("creates the account with the remote, then names and pictures the first profile", async () => {
    const { value, calls, signedIn, selected, type } = scene();
    value.beginCreate();
    value.move(0, 1);
    await value.activate();
    expect(value.step()).toBe("account");
    for (const text of ["sam.lee", "Sam", "correct horse battery", "correct horse battery"]) {
      await value.activate();
      await type(text);
      value.move(0, 1);
    }
    await value.activate();
    expect(value.step()).toBe("recovery");
    expect(value.recovery()).toBe("RCVR-CODE-1234");
    expect(value.back()).toBe(true);
    expect(value.step()).toBe("recovery");
    value.move(0, 1);
    await value.activate();
    expect(value.step()).toBe("recovery");
    value.move(0, -1);
    await value.activate();
    value.move(0, 1);
    await value.activate();
    expect(value.step()).toBe("name");
    expect(value.name()).toBe("Sam");
    value.move(0, 1);
    await value.activate();
    expect(value.step()).toBe("avatar");
    expect(value.picker().marked).toEqual(DEFAULT_AVATAR);
    value.move(1, 0);
    await value.activate();
    value.move(0, 1);
    value.move(0, 1);
    value.move(0, 1);
    value.move(1, 0);
    value.move(1, 0);
    await value.activate();
    expect(calls).toContainEqual({ path: "/api/profiles", method: "POST", body: { name: "Sam", avatar_style: "critters", avatar_choice: 2 } });
    expect(signedIn).toHaveBeenCalledWith(selected);
  });

  it("keeps the form and points at Username when the name is taken", async () => {
    const { value, type } = scene({ register: async () => { throw new RemoteError(409, "username_taken", "taken"); } });
    value.beginCreate();
    value.move(0, 1);
    await value.activate();
    for (const text of ["sam.lee", "Sam", "correct horse battery", "correct horse battery"]) {
      await value.activate();
      await type(text);
      value.move(0, 1);
    }
    await value.activate();
    expect(value.step()).toBe("account");
    expect(value.focus()).toBe(0);
    expect(value.errors().username).toBe(USERNAME_TAKEN);
    expect(value.form().password).toBe("correct horse battery");
  });

  it("skips to the profile's current avatar or the default", async () => {
    const { value, calls } = scene();
    value.beginProfile("required", { id: "p9", name: "Kid", setup_complete: false, avatar_style: "clay", avatar_choice: 4 } as Profile);
    value.move(0, 1);
    await value.activate();
    expect(value.picker().world).toBe(world("clay"));
    value.move(0, 1);
    value.move(0, 1);
    value.move(0, 1);
    value.move(1, 0);
    await value.activate();
    expect(calls).toContainEqual({ path: "/api/profiles/p9", method: "PATCH", body: { name: "Kid", avatar_style: "clay", avatar_choice: 4 } });
  });

  it("returns Add profile to Who's watching", async () => {
    const { value, leave, signedIn } = scene();
    value.beginProfile("add", undefined, "");
    expect(value.back()).toBe(true);
    expect(leave).toHaveBeenCalledWith("profiles");
    value.beginProfile("required", undefined, "");
    expect(value.back()).toBe(false);
    expect(signedIn).not.toHaveBeenCalled();
  });
});
