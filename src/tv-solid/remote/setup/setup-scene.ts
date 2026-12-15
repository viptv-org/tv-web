import { batch, createSignal } from "solid-js";
import { RemoteError, segment, type AccountIdentity, type NewAccount, type RemoteTvApi } from "../api";
import { createPairingFlow } from "../session/pairing";
import type { Bootstrap, Management, Pairing, Profile } from "../types";
import { DEFAULT_AVATAR, profileAvatarChoice, type AvatarChoice } from "./avatar-catalog";
import { activatePicker, movePicker, openPicker, type PickerState } from "./avatar-picker";
import { accountErrors, accountReady, createAccountLink, nameError, type AccountField, type AccountForm } from "./setup-rules";

export type SetupStep = "create" | "phone" | "account" | "recovery" | "name" | "avatar";
export type SetupMode = "register" | "phone" | "required" | "add";

export const CREATE_CHOICES = ["phone", "remote"] as const;
export const ACCOUNT_ROWS = ["username", "display_name", "password", "confirm", "submit"] as const;

const FIELD_TITLES: Record<AccountField, string> = {
  username: "Username",
  display_name: "Display name",
  password: "Password",
  confirm: "Confirm password",
};

export function setupPlan(identity: AccountIdentity, management: Management | undefined, selected: string) {
  if (!identity.profileSetupRequired) return undefined;
  const profiles = management?.profiles ?? [];
  const incomplete = profiles.filter((profile) => profile.setup_complete === false);
  const target = incomplete.find((profile) => profile.id === selected) ?? incomplete[0];
  if (target) return { profile: target };
  if (profiles.length || identity.canCreateProfile === false) return undefined;
  return { profile: undefined };
}

export function createSetupScene(options: {
  api: Pick<RemoteTvApi, "register" | "pair" | "claim" | "bootstrap" | "selectProfile" | "freshIdentity" | "registrationEnabled">;
  call: <T>(path: string, method?: string, body?: unknown) => Promise<T>;
  prompt: (title: string, submit: (value: string) => Promise<void>, initial?: string, secret?: boolean) => void;
  closePrompt: () => void;
  run: (work: () => Promise<void>) => Promise<void>;
  fail: (error: unknown) => void;
  setRetry: (work: () => Promise<void>) => void;
  enter: () => AbortSignal;
  leave: (to: "welcome" | "profiles") => void;
  signedIn: (value: Bootstrap) => void;
  refreshProfiles: () => Promise<Management | undefined>;
  copy?: (value: string) => Promise<void>;
}) {
  const [step, setStep] = createSignal<SetupStep>("create");
  const [mode, setMode] = createSignal<SetupMode>("register");
  const [focus, setFocus] = createSignal(0);
  const [form, setForm] = createSignal<AccountForm>({ username: "", display_name: "", password: "", confirm: "" });
  const [taken, setTaken] = createSignal(false);
  const [recovery, setRecovery] = createSignal("");
  const [saved, setSaved] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const [name, setName] = createSignal("");
  const [nameShown, setNameShown] = createSignal(false);
  const [picker, setPicker] = createSignal<PickerState>(openPicker(undefined, ["previous", "next", "skip", "done"]));
  const [pairing, setPairing] = createSignal<Pairing>();
  const [deadline, setDeadline] = createSignal(0);
  const [qr, setQr] = createSignal("");
  const [registration, setRegistration] = createSignal(false);
  let target: Profile | undefined;
  let signal: AbortSignal | undefined;

  const errors = () => accountErrors(form(), taken());
  const recoveryRows = () => [...(options.copy ? ["copy"] : []), "saved", "continue"] as const;

  function show(next: SetupStep, at = 0) {
    batch(() => {
      setStep(next);
      setFocus(at);
    });
  }

  async function refreshRegistration() {
    try {
      setRegistration(await options.api.registrationEnabled());
    } catch {
      setRegistration(false);
    }
  }

  function beginCreate() {
    signal = options.enter();
    target = undefined;
    batch(() => {
      setMode("register");
      setForm({ username: "", display_name: "", password: "", confirm: "" });
      setTaken(false);
      setRecovery("");
      setSaved(false);
      setCopied(false);
      show("create");
    });
  }

  function beginProfile(kind: "required" | "add" | "phone", profile?: Profile, suggested = "") {
    if (kind !== "phone") signal = options.enter();
    target = profile;
    batch(() => {
      setMode(kind);
      setName(profile?.name ?? suggested);
      setNameShown(false);
      setPicker(openPicker(profileAvatarChoice(profile), ["previous", "next", "skip", "done"]));
      show("name");
    });
  }

  const phoneFlow = createPairingFlow({
    api: options.api,
    link: createAccountLink,
    begin: () => {
      signal = options.enter();
      batch(() => {
        setMode("phone");
        setPairing(undefined);
        setQr("");
        show("phone");
      });
      return signal;
    },
    retry: options.setRetry,
    issued: setPairing,
    deadline: setDeadline,
    qr: setQr,
    ready: () => {},
    complete: (value) => {
      void continueSignedIn(value).catch(options.fail);
    },
    fail: options.fail,
  });

  async function continueSignedIn(value: Bootstrap) {
    const identity = await options.api.freshIdentity();
    const plan = setupPlan(identity, value.profile_management, String(value.identity.profile_id ?? ""));
    if (!plan) {
      options.signedIn(value);
      return;
    }
    beginProfile("phone", plan.profile, value.identity.account?.name || value.identity.account?.username || "");
  }

  async function submitAccount() {
    if (!accountReady(form(), taken())) return;
    const account: NewAccount = {
      username: form().username.trim(),
      display_name: form().display_name.trim() || form().username.trim(),
      password: form().password,
    };
    await options.run(async () => {
      try {
        const code = await options.api.register(account, signal);
        batch(() => {
          setRecovery(code);
          setSaved(false);
          setName(account.display_name);
          show("recovery", recoveryRows().indexOf("saved"));
        });
      } catch (error) {
        if (error instanceof RemoteError && error.code === "username_taken") {
          batch(() => {
            setTaken(true);
            show("account", 0);
          });
          return;
        }
        throw error;
      }
    });
  }

  function editField(field: AccountField) {
    options.prompt(
      FIELD_TITLES[field],
      async (value) => {
        options.closePrompt();
        batch(() => {
          setForm((current) => ({ ...current, [field]: value }));
          if (field === "username") setTaken(false);
        });
      },
      form()[field],
      field === "password" || field === "confirm",
    );
  }

  function editName() {
    options.prompt("Name", async (value) => {
      options.closePrompt();
      batch(() => {
        setName(value);
        setNameShown(true);
      });
    }, name());
  }

  async function confirmName() {
    setNameShown(true);
    if (nameError(name())) return;
    const choice = profileAvatarChoice(target);
    batch(() => {
      setPicker(openPicker(choice, ["previous", "next", "skip", "done"]));
      show("avatar");
    });
  }

  async function save(avatar: AvatarChoice) {
    await options.run(async () => {
      const body = { name: name().trim(), avatar_style: avatar.style, avatar_choice: avatar.choice };
      let id = target?.id;
      if (id) await options.call(`/api/profiles/${segment(id)}`, "PATCH", body);
      else {
        const known = new Set((await options.refreshProfiles())?.profiles.map((profile) => profile.id) ?? []);
        const created = await options.call<{ id?: unknown; profile?: { id?: unknown } }>("/api/profiles", "POST", body);
        id = typeof created?.id === "string" ? created.id : typeof created?.profile?.id === "string" ? created.profile.id : undefined;
        if (!id) id = (await options.refreshProfiles())?.profiles.find((profile) => !known.has(profile.id))?.id;
      }
      if (mode() === "add") {
        await options.refreshProfiles();
        options.leave("profiles");
        return;
      }
      if (!id) throw new Error("The new profile could not be opened. Try again.");
      options.signedIn(await options.api.selectProfile(id, signal));
    });
  }

  function move(dx: number, dy: number) {
    const current = step();
    if (current === "avatar") {
      setPicker((state) => movePicker(state, dx, dy));
      return;
    }
    const delta = dy || dx;
    const count = current === "create" ? CREATE_CHOICES.length
      : current === "account" ? ACCOUNT_ROWS.length
        : current === "recovery" ? recoveryRows().length
          : current === "name" ? 2
            : 1;
    setFocus((index) => Math.max(0, Math.min(count - 1, index + delta)));
  }

  async function activate() {
    const current = step();
    if (current === "create") {
      if (CREATE_CHOICES[focus()] === "phone") await phoneFlow();
      else show("account");
      return;
    }
    if (current === "phone") {
      await phoneFlow();
      return;
    }
    if (current === "account") {
      const row = ACCOUNT_ROWS[focus()];
      if (row === "submit") await submitAccount();
      else if (row) editField(row);
      return;
    }
    if (current === "recovery") {
      const row = recoveryRows()[focus()];
      if (row === "copy") {
        await options.copy?.(recovery()).then(() => setCopied(true), () => {});
      } else if (row === "saved") setSaved((value) => !value);
      else if (row === "continue" && saved()) show("name");
      return;
    }
    if (current === "name") {
      if (focus() === 0) editName();
      else await confirmName();
      return;
    }
    const result = activatePicker(picker());
    setPicker(result.state);
    if (result.kind === "done") await save(result.state.selected ?? result.state.marked);
    else if (result.kind === "skip") await save(profileAvatarChoice(target) ?? DEFAULT_AVATAR);
  }

  function back(): boolean {
    const current = step();
    if (current === "avatar") { show("name", 1); return true; }
    if (current === "recovery") return true;
    if (current === "name") {
      if (mode() === "register") { show("recovery", recoveryRows().indexOf("continue")); return true; }
      if (mode() === "add") { options.leave("profiles"); return true; }
      return false;
    }
    if (current === "account" || current === "phone") {
      if (current === "phone") signal = options.enter();
      show("create", current === "phone" ? 0 : 1);
      return true;
    }
    options.leave("welcome");
    return true;
  }

  return {
    step, mode, focus, form, errors, ready: () => accountReady(form(), taken()), recovery, saved, copied,
    recoveryRows, name, nameError: () => (nameShown() ? nameError(name()) : ""), picker, pairing, deadline, qr,
    registration, refreshRegistration, beginCreate, beginProfile, move, activate, back,
  };
}

export type SetupScene = ReturnType<typeof createSetupScene>;
