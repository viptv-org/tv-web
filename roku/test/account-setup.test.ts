import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot } from "solid-js";

const nativeState = vi.hoisted(() => ({
  nodes: [] as { type: string; fields: Record<string, any> }[],
  removed: [] as unknown[],
  tasks: [] as any[],
}));

vi.mock("@roku-sdk/solid", () => ({
  createElement: (type: string) => {
    const node = { type, fields: {} };
    nativeState.nodes.push(node);
    return node;
  },
  setProp: (node: { fields: Record<string, any> }, key: string, value: unknown) => {
    node.fields[key] = value;
  },
  insertNode: vi.fn(),
  tmTransaction: {
    removeNode: (_parent: unknown, node: unknown) => {
      nativeState.removed.push(node);
    },
  },
}));

vi.mock("../src/roku/worker-task", () => ({
  postRokuTask: (request: any) => {
    nativeState.tasks.push(request);
    return {
      cancel: vi.fn(),
      result: Promise.resolve({ status: 200, body: "{}", headers: {} }),
    };
  },
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: async (text: string) =>
      "data:image/x-viptv-qr," + encodeURIComponent(String(text ?? "")),
  },
}));

import { dispatchNativeKey, installBrowserServices, RokURL } from "../src/roku/browser-services";
import { createNativeTextEntry } from "../src/roku/native-text-entry";
import { createRokuSessionStore } from "../src/roku/session-store";
import { RemoteTvApi } from "../../src/tv-solid/remote/api";
import { imageSource, reloadImages } from "../../src/tv-solid/remote/image-source";
import { createProfileManagement } from "../../src/tv-solid/remote/profile-management";
import { createTextEntry } from "../../src/tv-solid/remote/text-entry";
import {
  avatarCount,
  avatarWorlds,
  DEFAULT_AVATAR,
  profileAvatar,
} from "../../src/tv-solid/remote/setup/avatar-catalog";
import {
  activatePicker,
  cellChoice,
  movePicker,
  openPicker,
  pagerLabel,
  pickerHeader,
  type PickerState,
} from "../../src/tv-solid/remote/setup/avatar-picker";
import {
  accountErrors,
  accountReady,
  createAccountLink,
  nameError,
  USERNAME_TAKEN,
} from "../../src/tv-solid/remote/setup/setup-rules";
import { createSetupScene, setupPlan } from "../../src/tv-solid/remote/setup/setup-scene";
import type { Overlay } from "../../src/tv-solid/remote/app-types";
import type { Bootstrap, Management, Profile, Tokens } from "../../src/tv-solid/remote/types";

const repo = join(__dirname, "../..");
const setupActions = ["previous", "next", "skip", "done"] as const;
const worldIndex = (style: string) => avatarWorlds.findIndex((entry) => entry.style === style);
const walk = (state: PickerState, ...keys: Array<"left" | "right" | "up" | "down">) =>
  keys.reduce(
    (current, key) =>
      movePicker(
        current,
        key === "left" ? -1 : key === "right" ? 1 : 0,
        key === "up" ? -1 : key === "down" ? 1 : 0,
      ),
    state,
  );

function makeResponse(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    body: undefined,
    text: async () => text,
    json: async () => body,
  } as unknown as Response;
}

function makeStore(initial: Tokens | null = null) {
  let saved = initial;
  const backing = {
    load: vi.fn(async () => saved),
    save: vi.fn(async (value: Tokens) => {
      saved = value;
    }),
    clear: vi.fn(async () => {
      saved = null;
    }),
  };
  return { store: createRokuSessionStore(backing), backing, current: () => saved };
}

function makeBootstrap(profiles: Profile[], profileId = ""): Bootstrap {
  return {
    contract_version: 3,
    identity: {
      profile_id: profileId,
      account: { name: "Sam Lee", username: "sam.lee" },
    },
    profile_management: {
      profiles,
      avatar_ids: [],
      capabilities: {
        create: { availability: "Available" },
        rename: { availability: "Available" },
        avatar: { availability: "Available" },
        delete: { availability: "Available" },
      },
      parent: { pin_configured: false, unlocked: false, restricted: false },
    },
    navigation: { items: [] },
    revisions: {},
  } as unknown as Bootstrap;
}

beforeEach(() => {
  nativeState.nodes.length = 0;
  nativeState.removed.length = 0;
  nativeState.tasks.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as any).__viptvNativeTextEntry;
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("Roku package avatar bundling and host shims", () => {
  it("bundles all 624 catalog avatars and chip fade artwork in roku/pkg", () => {
    const images = avatarWorlds.flatMap((world) => world.images);
    expect(avatarCount).toBe(624);
    expect(images).toHaveLength(624);
    for (const image of images) {
      const rokuPath = join(repo, "roku/pkg", image);
      const webPath = join(repo, "public", image);
      expect(existsSync(rokuPath)).toBe(true);
      expect(readFileSync(rokuPath).equals(readFileSync(webPath))).toBe(true);
    }
    expect(existsSync(join(repo, "roku/pkg/assets/gradient-alpha-h.png"))).toBe(true);
    const config = readFileSync(join(repo, "roku/roku-config.ts"), "utf8");
    expect(config).toContain(`'import.meta.env.BASE_URL': '"pkg:/"'`);
    expect(config).toContain("data:image/x-viptv-qr,");
  });

  it("keeps pkg:/ avatar URIs stable across Roku idle wakes", () => {
    const uri = "pkg:/assets/avatar-catalog/critters-1.png";
    expect(imageSource(uri)).toBe(uri);
    reloadImages();
    expect(imageSource(uri, 56, 56)).toBe(uri);
  });

  it("resolves catalog avatars without letter fallback and defaults unset profiles to Creatures #1", () => {
    expect(profileAvatar({ avatar_style: "clay", avatar_choice: 5, avatar_id: "initial-pink" })).toContain(
      "assets/avatar-catalog/clay-5.png",
    );
    expect(profileAvatar({})).toContain("assets/avatar-catalog/critters-1.png");
    expect(profileAvatar({ avatar_id: "initial-blue" })).toBeUndefined();
  });

  it("builds the Create account phone link using RokURL", () => {
    const savedUrl = globalThis.URL;
    globalThis.URL = RokURL as unknown as typeof URL;
    try {
      const fromBare = createAccountLink({
        user_code: "ABCD-1234",
        verification_uri: "https://beta-viptv.syek.tech/device",
      } as never);
      expect(fromBare).toBe("https://beta-viptv.syek.tech/device?code=ABCD-1234&create=1");

      const fromComplete = createAccountLink({
        user_code: "ABCD-1234",
        verification_uri: "https://beta-viptv.syek.tech/device",
        verification_uri_complete: "https://beta-viptv.syek.tech/device?code=ABCD-1234",
      } as never);
      expect(fromComplete).toBe("https://beta-viptv.syek.tech/device?code=ABCD-1234&create=1");
    } finally {
      globalThis.URL = savedUrl;
    }
  });

  it("runs capture-phase key listeners before bubble listeners and honors stopPropagation", () => {
    vi.stubGlobal("navigator", undefined);
    installBrowserServices();
    const order: string[] = [];
    const bubble = () => order.push("bubble");
    const capture = (event: any) => {
      order.push("capture");
      event.preventDefault();
      event.stopPropagation();
    };
    (globalThis as any).document.addEventListener("keydown", bubble);
    (globalThis as any).window.addEventListener("keydown", capture, true);
    try {
      const handled = dispatchNativeKey("select", true);
      dispatchNativeKey("select", false);
      expect(handled).toBe(true);
      expect(order).toEqual(["capture"]);
    } finally {
      (globalThis as any).document.removeEventListener("keydown", bubble);
      (globalThis as any).window.removeEventListener("keydown", capture, true);
    }
  });
});

describe("Roku account setup flows (SETUP-001)", () => {
  it("runs Create account via Use your phone with Roku QR URI, automatic sign-in, and profile steps", async () => {
    const savedUrl = globalThis.URL;
    globalThis.URL = RokURL as unknown as typeof URL;
    const { store, current } = makeStore();
    const requests: Array<{ path: string; method: string; body: any }> = [];
    let claims = 0;
    const fetcher = vi.fn(async (input: any, init?: any) => {
      const url = new RokURL(String(input));
      const method = String(init?.method ?? "GET");
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ path: url.pathname, method, body });
      if (url.pathname === "/api/auth/status") return makeResponse(200, { registration_enabled: true });
      if (url.pathname === "/api/auth/device/code") {
        return makeResponse(200, {
          device_code: "dev-code-1",
          user_code: "WXYZ-5678",
          verification_uri: "https://beta-viptv.syek.tech/device",
          verification_uri_complete: "https://beta-viptv.syek.tech/device?code=WXYZ-5678",
          interval: 0.01,
          expires_in: 300,
        });
      }
      if (url.pathname === "/api/auth/device/token") {
        claims++;
        if (claims === 1) return makeResponse(400, { error_code: "authorization_pending" });
        return makeResponse(200, {
          access_token: "roku-access",
          refresh_token: "roku-refresh",
          expires_in: 3600,
          account_id: "acct-1",
          session_id: "sess-1",
        });
      }
      if (url.pathname === "/api/bootstrap") return makeResponse(200, makeBootstrap([]));
      if (url.pathname === "/api/auth/me") {
        return makeResponse(200, {
          role: "member",
          profile_setup_required: true,
          can_create_profile: true,
        });
      }
      if (url.pathname === "/api/profiles" && method === "GET") {
        return makeResponse(200, makeBootstrap([]).profile_management);
      }
      if (url.pathname === "/api/profiles" && method === "POST") {
        return makeResponse(201, { id: "prof-phone" });
      }
      if (url.pathname === "/api/auth/profile" && method === "POST") {
        return makeResponse(200, { ok: true });
      }
      return makeResponse(404, { error_code: "not_found" });
    });

    const api = new RemoteTvApi("https://beta-viptv.syek.tech", store, fetcher as never, "roku");
    const signedIn = vi.fn();
    let dispose!: () => void;
    try {
      const setup = createRoot((d) => {
        dispose = d;
        return createSetupScene({
          api,
          call: (path, method, body) => api.call(path, method, body),
          prompt: () => {},
          closePrompt: () => {},
          run: (work) => work(),
          fail: (error) => {
            throw error;
          },
          setRetry: () => {},
          enter: () => new AbortController().signal,
          leave: vi.fn(),
          signedIn,
          refreshProfiles: async () => api.profiles(),
        });
      });

      await setup.refreshRegistration();
      expect(setup.registration()).toBe(true);

      setup.beginCreate();
      expect(setup.step()).toBe("create");

      await setup.activate();
      expect(setup.qr()).toBe(
        "data:image/x-viptv-qr," +
          encodeURIComponent("https://beta-viptv.syek.tech/device?code=WXYZ-5678&create=1"),
      );
      await vi.waitFor(() => expect(setup.step()).toBe("name"));

      expect(current()?.accessToken).toBe("roku-access");
      expect(setup.name()).toBe("Sam Lee");

      setup.move(0, 1);
      await setup.activate();
      expect(setup.step()).toBe("avatar");
      expect(setup.picker().marked).toEqual(DEFAULT_AVATAR);

      setup.move(1, 0);
      await setup.activate();
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(1, 0);
      setup.move(1, 0);
      await setup.activate();

      expect(requests).toContainEqual({
        path: "/api/profiles",
        method: "POST",
        body: { name: "Sam Lee", avatar_style: "critters", avatar_choice: 2 },
      });
      expect(requests).toContainEqual({
        path: "/api/auth/profile",
        method: "POST",
        body: { profile_id: "prof-phone" },
      });
      expect(signedIn).toHaveBeenCalledOnce();
    } finally {
      dispose();
      globalThis.URL = savedUrl;
    }
  });

  it("runs Create account via Use the remote with Roku native text dialogs, 409 username_taken, and recovery code", async () => {
    const { store, current } = makeStore();
    const nativeText = createNativeTextEntry({});
    (globalThis as any).__viptvNativeTextEntry = nativeText;

    let registerAttempts = 0;
    const requests: Array<{ path: string; method: string; body: any }> = [];
    const fetcher = vi.fn(async (input: any, init?: any) => {
      const url = new URL(String(input));
      const method = String(init?.method ?? "GET");
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ path: url.pathname, method, body });
      if (url.pathname === "/api/auth/device/register") {
        registerAttempts++;
        if (registerAttempts === 1) return makeResponse(409, { error_code: "username_taken" });
        return makeResponse(201, {
          access_token: "remote-access",
          refresh_token: "remote-refresh",
          expires_in: 3600,
          account_id: "acct-2",
          session_id: "sess-2",
          recovery_code: "ROKU-RECV-9999",
        });
      }
      if (url.pathname === "/api/profiles" && method === "GET") {
        return makeResponse(200, makeBootstrap([]).profile_management);
      }
      if (url.pathname === "/api/profiles" && method === "POST") {
        return makeResponse(201, { id: "prof-remote" });
      }
      if (url.pathname === "/api/auth/profile" && method === "POST") {
        return makeResponse(200, { ok: true });
      }
      if (url.pathname === "/api/bootstrap") {
        return makeResponse(
          200,
          makeBootstrap(
            [{ id: "prof-remote", name: "Sam", avatar_style: "critters", avatar_choice: 1 } as Profile],
            "prof-remote",
          ),
        );
      }
      return makeResponse(404, { error_code: "not_found" });
    });

    const api = new RemoteTvApi("https://beta-viptv.syek.tech", store, fetcher as never, "roku");
    const signedIn = vi.fn();
    let overlay: Overlay | undefined;
    let promptText = "";
    let dispose!: () => void;

    const { setup, entry } = createRoot((d) => {
      dispose = d;
      const entry = createTextEntry({
        api,
        screen: () => "setup",
        overlay: () => overlay,
        overlayClosing: () => false,
        screenSaver: () => false,
        zone: () => "setup",
        text: () => promptText,
        setText: ((next: string | ((value: string) => string)) => {
          promptText = typeof next === "function" ? next(promptText) : next;
          return promptText;
        }) as never,
        search: () => "",
        updateSearch: () => {},
        complete: (isOverlay) => {
          if (isOverlay && overlay?.kind === "text") void overlay.submit(promptText);
        },
        dismissOverlay: () => {
          overlay = undefined;
        },
        handleIdleInput: () => false,
        notify: () => {},
      });
      const setup = createSetupScene({
        api,
        call: (path, method, body) => api.call(path, method, body),
        prompt: (title, submit, initial = "", secret = false) => {
          promptText = initial;
          overlay = { kind: "text", title, initial, secret, numeric: false, submit };
          entry.editing?.sync(entry.nativeTarget());
        },
        closePrompt: () => {
          overlay = undefined;
          entry.editing?.sync(undefined);
        },
        run: (work) => work(),
        fail: (error) => {
          throw error;
        },
        setRetry: () => {},
        enter: () => new AbortController().signal,
        leave: vi.fn(),
        signedIn,
        refreshProfiles: async () => api.profiles(),
      });
      return { setup, entry };
    });

    try {
      setup.beginCreate();
      setup.move(0, 1);
      await setup.activate();
      expect(setup.step()).toBe("account");

      const submitNative = async (value: string) => {
        const dialog = nativeState.nodes.at(-1)!;
        dialog.fields.onResult({ action: "done", text: value });
        await Promise.resolve();
      };

      await setup.activate();
      expect(nativeState.nodes.at(-1)!.fields.request).toMatchObject({ title: "Username", secret: false });
      await submitNative("taken.user");
      setup.move(0, 1);

      await setup.activate();
      expect(nativeState.nodes.at(-1)!.fields.request).toMatchObject({ title: "Display name", secret: false });
      await submitNative("Sam");
      setup.move(0, 1);

      await setup.activate();
      expect(nativeState.nodes.at(-1)!.fields.request).toMatchObject({ title: "Password", secret: true, numeric: false });
      await submitNative("correct horse battery");
      setup.move(0, 1);

      await setup.activate();
      expect(nativeState.nodes.at(-1)!.fields.request).toMatchObject({
        title: "Confirm password",
        secret: true,
        numeric: false,
      });
      await submitNative("correct horse battery");
      setup.move(0, 1);

      expect(setup.ready()).toBe(true);
      await setup.activate();

      expect(setup.step()).toBe("account");
      expect(setup.focus()).toBe(0);
      expect(setup.errors().username).toBe(USERNAME_TAKEN);
      expect(setup.form().display_name).toBe("Sam");
      expect(setup.form().password).toBe("correct horse battery");

      await setup.activate();
      await submitNative("fresh.user");
      expect(setup.errors().username).toBeUndefined();
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      await setup.activate();

      expect(current()?.accessToken).toBe("remote-access");
      expect(setup.step()).toBe("recovery");
      expect(setup.recovery()).toBe("ROKU-RECV-9999");
      expect(setup.recoveryRows()).toEqual(["saved", "continue"]);
      expect(setup.back()).toBe(true);
      expect(setup.step()).toBe("recovery");

      setup.move(0, 1);
      await setup.activate();
      expect(setup.step()).toBe("recovery");

      setup.move(0, -1);
      await setup.activate();
      expect(setup.saved()).toBe(true);
      setup.move(0, 1);
      await setup.activate();

      expect(setup.step()).toBe("name");
      expect(setup.name()).toBe("Sam");

      setup.move(0, 1);
      await setup.activate();
      expect(setup.step()).toBe("avatar");
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(1, 0);
      await setup.activate();

      expect(requests).toContainEqual({
        path: "/api/profiles",
        method: "POST",
        body: { name: "Sam", avatar_style: "critters", avatar_choice: 1 },
      });
      expect(signedIn).toHaveBeenCalledOnce();
    } finally {
      entry.editing?.dispose();
      dispose();
    }
  });

  it("handles profile_setup_required, Add profile, and Edit profile avatar change on Roku", async () => {
    const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const leave = vi.fn();
    const signedIn = vi.fn();
    const incomplete = {
      id: "p-inc",
      name: "Kid",
      setup_complete: false,
      avatar_style: "clay",
      avatar_choice: 4,
    } as Profile;

    expect(setupPlan({ profileSetupRequired: true }, { profiles: [] } as unknown as Management, "")).toEqual({
      profile: undefined,
    });
    expect(
      setupPlan({ profileSetupRequired: true, canCreateProfile: false }, { profiles: [] } as unknown as Management, ""),
    ).toBeUndefined();
    expect(setupPlan({ profileSetupRequired: true }, { profiles: [incomplete] } as unknown as Management, "")).toEqual({
      profile: incomplete,
    });

    let dispose!: () => void;
    const setup = createRoot((d) => {
      dispose = d;
      return createSetupScene({
        api: {
          register: vi.fn(),
          pair: vi.fn(),
          claim: vi.fn(),
          bootstrap: vi.fn(),
          selectProfile: vi.fn(async () => makeBootstrap([incomplete], "p-inc")),
          freshIdentity: vi.fn(async () => ({})),
          registrationEnabled: async () => false,
        } as never,
        call: (async (path: string, method?: string, body?: unknown) => {
          calls.push({ path, method, body });
          return method === "POST" ? { id: "p-new" } : {};
        }) as never,
        prompt: () => {},
        closePrompt: () => {},
        run: (work) => work(),
        fail: (error) => {
          throw error;
        },
        setRetry: () => {},
        enter: () => new AbortController().signal,
        leave,
        signedIn,
        refreshProfiles: async () => makeBootstrap([incomplete]).profile_management,
      });
    });

    try {
      await setup.refreshRegistration();
      expect(setup.registration()).toBe(false);

      setup.beginProfile("required", incomplete);
      expect(setup.back()).toBe(false);
      setup.move(0, 1);
      await setup.activate();
      expect(setup.picker().world).toBe(worldIndex("clay"));
      expect(setup.picker().cell).toBe(3);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(1, 0);
      await setup.activate();
      expect(calls).toContainEqual({
        path: "/api/profiles/p-inc",
        method: "PATCH",
        body: { name: "Kid", avatar_style: "clay", avatar_choice: 4 },
      });
      expect(signedIn).toHaveBeenCalledOnce();

      setup.beginProfile("add", undefined, "Guest");
      setup.move(0, 1);
      await setup.activate();
      expect(setup.step()).toBe("avatar");
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(0, 1);
      setup.move(1, 0);
      setup.move(1, 0);
      await setup.activate();
      expect(calls).toContainEqual({
        path: "/api/profiles",
        method: "POST",
        body: { name: "Guest", avatar_style: "critters", avatar_choice: 1 },
      });
      expect(leave).toHaveBeenCalledWith("profiles");
    } finally {
      dispose();
    }

    let overlay: Overlay | undefined;
    let management = makeBootstrap([incomplete]).profile_management;
    const patchCalls: Array<{ path: string; method?: string; body?: unknown }> = [];
    const dismiss = vi.fn();
    const manage = createProfileManagement({
      current: () => management,
      request: async <T>(path: string, method?: string, body?: unknown): Promise<T> => {
        patchCalls.push({ path, method, body });
        return {} as T;
      },
      refresh: async () => {},
      dialogs: {
        open: (value) => {
          overlay = value;
        },
        close: vi.fn(),
        dismiss,
      },
      prompt: () => {},
      adopt: (next) => {
        management = next;
      },
    });

    manage(0);
    expect(overlay?.kind).toBe("choices");
    if (overlay?.kind !== "choices") return;
    await overlay.items.find((item) => item.id === "avatar")!.run();
    expect(overlay?.kind).toBe("avatar");
    if (overlay?.kind !== "avatar") return;
    expect(overlay.state.actions).toEqual(["previous", "next"]);
    expect(overlay.state.world).toBe(worldIndex("clay"));
    const moved = walk(overlay.state, "up", "left", "down", "right");
    const picked = activatePicker(moved);
    expect(picked.kind).toBe("picked");
    if (picked.kind !== "picked") return;
    await overlay.pick(picked.state);
    expect(dismiss).toHaveBeenCalledOnce();
    expect(patchCalls).toEqual([
      { path: "/api/profiles/p-inc", method: "PATCH", body: { avatar_style: picked.avatar.style, avatar_choice: picked.avatar.choice } },
    ]);
    expect(management.profiles[0]).toMatchObject({
      avatar_style: picked.avatar.style,
      avatar_choice: picked.avatar.choice,
      avatar_id: null,
    });
  });

  it("enforces full SETUP-001 avatar picker D-pad rules and form validation", () => {
    let state = openPicker(undefined, setupActions);
    expect(pickerHeader()).toBe("624 avatars. Pick a world, then pick your character.");
    expect(state.world).toBe(worldIndex("critters"));
    expect(state.marked).toEqual(DEFAULT_AVATAR);

    state = walk(state, "up");
    expect(state.region).toBe("chips");
    const critters = state.world;
    state = walk(state, "right");
    expect(state.world).toBe(critters + 1);
    expect(state.page).toBe(0);

    state = walk(state, "down");
    expect([state.region, state.cell]).toEqual(["grid", 0]);
    state = walk(state, "down", "down", "down");
    expect(state.region).toBe("pager");
    expect(setupActions[state.pager]).toBe("next");
    const nextPage = activatePicker(state);
    expect(nextPage.state.page).toBe(1);
    expect(pagerLabel(nextPage.state)).toContain("· 2 /");

    let disney = openPicker({ style: "disney", choice: 1 }, setupActions);
    disney = walk(disney, "down", "down", "right");
    expect(disney.cell).toBe(13);
    expect(cellChoice(disney)).toEqual({ style: "disney", choice: 14 });
    expect(walk(disney, "right").cell).toBe(12);
    expect(walk(disney, "down").region).toBe("pager");

    expect(accountReady({ username: "ok.user", display_name: "Ok", password: "correct horse", confirm: "correct horse" })).toBe(true);
    expect(accountErrors({ username: "bad name", display_name: "", password: "short", confirm: "nope" })).toEqual({
      username: "Use letters, numbers, or . _ - @ only.",
      password: "Use at least 12 characters.",
      confirm: "Passwords do not match.",
    });
    expect(nameError("")).toBe("Enter a name.");
  });
});
