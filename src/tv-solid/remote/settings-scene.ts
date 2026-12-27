import type { WithSessionAuthority } from "./feature-ports";
import { batch, createSignal, type Accessor, type Setter } from "solid-js";
import type { RemoteTvApi } from "./api";
import { createPreferenceControls } from "./preference-controls";
import type { DialogActions, ScopedRequest, TextPrompt } from "./feature-ports";
import { createProfilePreferenceRows } from "./settings/profile-preferences";
import { createDevicePreferenceRows } from "./settings/device-preferences";
import { accountSettings } from "./settings/account";
import { createAddonSettings } from "./settings/addons";
import { createIntegrationSettings } from "./settings/integrations";
import { createParentSettings } from "./settings/parental";
import { createProfileManagement } from "./profile-management";
import { createSettingsNavigation } from "./navigation/settings";
import { createSubtitleSettings, type SubtitleSettingsPlayback } from "./settings/subtitle-settings";
import { SETTINGS_TABS } from "./settings/groups";
import { offersHouseholdWrite } from "./refusals";
import type { Item } from "./app-types";
import type { Management, Preferences } from "./types";
import type { DevicePlayback } from "./device-playback";
import type { Screen } from "./app-types";
import type { Arrival, LandingScene } from "./landing-scene";

function sameSettingsRows(previous: readonly Item[] | undefined, next: readonly Item[]) {
  if (!previous || previous.length !== next.length) return false;
  for (let index = 0; index < next.length; index++) {
    const a = previous[index], b = next[index];
    if (a.id !== b.id || a.label !== b.label || a.value !== b.value || a.description !== b.description ||
        a.toggle !== b.toggle || a.chevron !== b.chevron || a.disabled !== b.disabled || a.passive !== b.passive ||
        a.heading !== b.heading || a.indent !== b.indent || a.pending !== b.pending || a.error !== b.error ||
        a.section !== b.section) return false;
    if (a.swatches !== b.swatches) {
      if (!a.swatches || !b.swatches || a.swatches.length !== b.swatches.length ||
          a.swatches.some((value, at) => value !== b.swatches![at])) return false;
    }
  }
  return true;
}

/** The Settings screen's state and its boards.
 *
 * The screen is a list of rows that each know how to run themselves, built per
 * tab from the server's own inventory. Keeping it here means the app shell only
 * has to say "settings, tab N" and hand over the dialogs and the session.
 */
export function createSettingsScene(options: {
  api: RemoteTvApi;
  call: ScopedRequest;
  run: (work: () => Promise<void>) => Promise<void>;
  fail: (error: unknown) => void;
  /** The app's "retry the last failure" hook. */
  retry: (work: () => void) => void;
  dialogs: DialogActions;
  prompt: TextPrompt;
  notify: (message: string) => void;
  screen: Accessor<Screen>;
  setScreen: (value: Screen) => void;
  loading: Setter<boolean>;
  preferences: Accessor<Preferences | undefined>;
  adoptPreferences: (value: Preferences | undefined) => void;
  accountEmail: Accessor<string>;
  management: Accessor<Management | undefined>;
  setManagement: Setter<Management | undefined>;
  canManageAccount: Accessor<boolean | undefined>;
  setCanManageAccount: Setter<boolean | undefined>;
  devicePlayback: DevicePlayback;
  deviceScope: () => string;
  scope: Accessor<AbortSignal>;
  stopPlayer: () => Promise<void>;
  resetScope: () => void;
  landing: Pick<LandingScene, "begin">;
  clearProfileView: () => void;
  calibrate: Setter<number>;
  navigation: { zone: Accessor<string>; column: Accessor<number>; setZone: Setter<string>; setColumn: Setter<number> };
  manageProfile: (index: number) => void;
  onChangeServer?: () => Promise<void> | void;
  subtitlePlayback?: Accessor<SubtitleSettingsPlayback | undefined>;
  withSessionAuthority?: WithSessionAuthority;
  subtitleStyleChanged?: (value: Preferences) => void;
}) {
  const tabs = SETTINGS_TABS;
  /** The existing Settings section by name, so a copy change moves no code. */
  const tabIndex = (label: string) => Math.max(0, tabs.indexOf(label));
  const [tab, setTab] = createSignal(0);
  const [items, setItems] = createSignal<Item[]>([]);
  const tabCache = new Map<number, Item[]>();
  let scope: AbortController | undefined;
  let prefetchScope: AbortController | undefined;
  let prefetched = false;
  let arrival: Arrival | undefined;
  const abort = () => { scope?.abort(); prefetchScope?.abort(); };

  const reloadTab = (target = tab()) => load(target, options.scope(), { preserveItems: true });
  const { choice: preferenceChoice, displayItem } = createPreferenceControls({
    current: options.preferences, adopt: options.adoptPreferences, request: options.call,
    path: () => options.api.scoped("/preferences"), reload: () => reloadTab(tab()),
    dialogs: { open: options.dialogs.open, close: options.dialogs.close }, calibrate: options.calibrate,
  });
  /** Household writes (add-ons, source integrations, the parent PIN, kids
   * limits) are refused to a paired device session by the server's owner guard.
   * `/api/bootstrap` does not project that capability, so it is asked for once
   * per session; an unknown answer keeps the control and lets the refusal
   * explain itself. */
  async function mayWriteHousehold() {
    if (options.canManageAccount() === undefined)
      options.setCanManageAccount(await options.api.canManageAccount());
    return offersHouseholdWrite(options.canManageAccount());
  }
  const profilePreferenceRows = createProfilePreferenceRows({
    current: options.preferences, adopt: options.adoptPreferences, request: options.call,
    path: () => options.api.scoped("/preferences"), reload: () => reloadTab(tab()), choose: preferenceChoice,
  });
  const authorizeSubtitleRequest: WithSessionAuthority = options.withSessionAuthority ?? (work => work());
  const subtitleSettings = createSubtitleSettings({
    preferences: options.preferences, adopt: options.adoptPreferences, dialogs: options.dialogs,
    request: (path, method, body) => authorizeSubtitleRequest(() => options.call(path, method, body)),
    path: () => options.api.scoped("/preferences"), scope: options.deviceScope,
    retry: () => reloadTab(tabIndex("Subtitles & audio")), playback: options.subtitlePlayback,
    styleChanged: options.subtitleStyleChanged,
  });
  const devicePreferenceRows = createDevicePreferenceRows({
    device: options.devicePlayback, scope: options.deviceScope,
    reload: () => reloadTab(tabIndex("Playback")),
    dialogs: { open: options.dialogs.open, close: options.dialogs.close },
  });
  const household = {
    request: options.call, path: (path: string) => options.api.scoped(path), mayWrite: mayWriteHousehold,
    dialogs: { open: options.dialogs.open, update: options.dialogs.update, close: options.dialogs.close, dismiss: options.dialogs.dismiss },
    prompt: options.prompt, notify: options.notify,
  };
  const addonSettings = createAddonSettings({ ...household, reload: () => reloadTab(tabIndex("Add-ons")),
    present: (rows, focus) => {
      const target = tabIndex("Add-ons");
      tabCache.set(target, rows);
      if (options.screen() !== "settings" || tab() !== target) return;
      batch(() => {
        setItems(rows);
        options.navigation.setZone("settings-content");
        options.navigation.setColumn(Math.max(0, rows.findIndex(row => row.id === focus)));
      });
    } });
  const integrationSettings = createIntegrationSettings({ ...household, iptvRequest: options.call, reload: () => reloadTab(tabIndex("Source integrations")) });
  const parentSettings = createParentSettings({ ...household, profiles: options.management,
    refreshProfiles: () => refreshProfiles(), reload: () => reloadTab(tabIndex("Parental controls")) });

  async function buildTabItems(target: number, signal: AbortSignal, cachedPrefs?: Preferences): Promise<Item[]> {
    if (target === tabIndex("Account")) {
      return accountSettings({
        email: options.accountEmail,
        serverOrigin: options.api.origin,
        dialogs: { open: options.dialogs.open, close: options.dialogs.close },
        signOut: async () => {
          await options.stopPlayer();
          await options.api.signOut();
          options.resetScope();
          options.clearProfileView();
          options.setScreen("welcome");
          options.loading(false);
        },
        changeServer: options.onChangeServer
          ? async () => {
              await options.stopPlayer();
              try {
                await options.api.signOut();
              } catch {
                await options.api.clearSession();
              }
              options.resetScope();
              options.clearProfileView();
              await options.onChangeServer!();
            }
          : undefined,
      });
    }
    if (target === tabIndex("Profiles")) {
      const value = await options.api.profiles(signal);
      options.setManagement(value);
      return value.profiles.map((profile, index) => ({
        id: profile.id,
        label: profile.name,
        value: profile.id === options.api.profile ? "Watching" : "",
        run: () => options.manageProfile(index),
      }));
    }
    if (target === tabIndex("About")) {
      return [{
        id: "about", label: "VIPTV", value: "TV app",
        description: options.api.origin, run: () => {},
      }];
    }
    if (target === tabIndex("Add-ons")) return await addonSettings(signal);
    if (target === tabIndex("Source integrations")) return await integrationSettings(signal);
    if (target === tabIndex("Parental controls")) return await parentSettings(signal);

    if (target === tabIndex("Subtitles & audio")) {
      try {
        const pref = cachedPrefs ?? await authorizeSubtitleRequest(() => options.api.preferences(signal));
        if (!cachedPrefs && !signal.aborted) options.adoptPreferences(pref);
        return subtitleSettings(pref);
      } catch (error) {
        if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
        return subtitleSettings();
      }
    }
    const preferences = cachedPrefs ?? await options.api.preferences(signal);
    if (!cachedPrefs) options.adoptPreferences(preferences);
    if (target === tabIndex("Playback")) {
      const base = profilePreferenceRows(preferences, target);
      const mergeDevice = await devicePreferenceRows();
      return mergeDevice(base);
    }
    if (target === tabIndex("Display"))
      return (preferences.controls ?? [])
        .filter(control => control.group === "display")
        .map(control => displayItem(control));
    return [];
  }

  function rememberTab(target: number, rows: Item[]): Item[] {
    const previous = tabCache.get(target);
    const stable = previous && sameSettingsRows(previous, rows) ? previous : rows;
    tabCache.set(target, stable);
    return stable;
  }

  function warmTabs() {
    if (prefetched) return;
    prefetched = true;
    prefetchScope?.abort();
    const controller = new AbortController();
    prefetchScope = controller;
    const signal = controller.signal;
    const store = (target: number, rows: Item[]) => {
      if (signal.aborted) return;
      const stable = rememberTab(target, rows);
      if (options.screen() === "settings" && tab() === target && !items().length) {
        setItems(stable);
        options.loading(false);
        arrival?.land();
      }
    };
    // Only pre-build zero-HTTP local tabs (Account/About) and already-loaded preference tabs;
    // heavy server tabs (Profiles, Add-ons, Source integrations, Parental) load lazily on focus!
    void (async () => {
      try {
        const account = await buildTabItems(tabIndex("Account"), signal);
        store(tabIndex("Account"), account);
        const about = await buildTabItems(tabIndex("About"), signal);
        store(tabIndex("About"), about);
        const existingPrefs = options.preferences();
        if (existingPrefs) {
          for (const label of ["Playback", "Subtitles & audio", "Display"]) {
            const idx = tabIndex(label);
            if (!tabCache.has(idx)) {
              const rows = await buildTabItems(idx, signal, existingPrefs).catch(() => undefined);
              if (rows) store(idx, rows);
            }
          }
        }
      } catch { /* ignore */ }
    })();
  }

  async function load(next: number, signal: AbortSignal, opts?: { preserveItems?: boolean }): Promise<void> {
    if (signal.aborted) return;
    const preserveItems = opts?.preserveItems === true;
    options.retry(() => void load(next, options.scope()).catch(options.fail));
    scope?.abort();
    scope = new AbortController();
    signal = scope.signal;
    const cached = tabCache.get(next);
    const hasWarmDisplay = preserveItems || (cached !== undefined && cached.length > 0);
    batch(() => {
      setTab(next);
      if (!preserveItems) {
        if (cached !== undefined) {
          setItems(cached);
          options.loading(false);
        } else {
          setItems([]);
          options.loading(true);
        }
      }
    });
    warmTabs();
    const own = arrival = preserveItems || cached !== undefined ? undefined : options.landing.begin(signal);

    try {
      const nextItems = await buildTabItems(next, signal);
      if (signal.aborted) return;
      const stableItems = rememberTab(next, nextItems);
      if (tab() === next) {
        batch(() => {
          if (!sameSettingsRows(items(), stableItems)) setItems(stableItems);
          options.loading(false);
          own?.land();
        });
      }
      // Refresh sibling preference-backed tabs in cache when preferences changed.
      if (preserveItems && [tabIndex("Playback"), tabIndex("Subtitles & audio"), tabIndex("Display")].includes(next)) {
        const latestPrefs = options.preferences();
        if (latestPrefs) {
          for (const label of ["Playback", "Subtitles & audio", "Display"]) {
            const idx = tabIndex(label);
            if (idx !== next) {
              void buildTabItems(idx, signal, latestPrefs).then(rows => {
                if (!signal.aborted) rememberTab(idx, rows);
              }).catch(() => {});
            }
          }
        }
      }
    } catch (error) {
      if (signal.aborted) return;
      if (hasWarmDisplay) {
        options.loading(false);
        return;
      }
      throw error;
    } finally {
      own?.end();
    }
  }

  async function refreshProfiles(): Promise<void> {
    const value = await options.api.profiles(options.scope());
    options.setManagement(value);
    const profileRows = value.profiles.map((profile, index) => ({
      id: profile.id,
      label: profile.name,
      value: profile.id === options.api.profile ? "Watching" : "",
      run: () => options.manageProfile(index),
    }));
    tabCache.set(tabIndex("Profiles"), profileRows);
    if (options.screen() === "settings" && tab() === tabIndex("Profiles"))
      setItems(profileRows);
  }

  const management = createProfileManagement({
    current: options.management, request: options.call, refresh: () => refreshProfiles(),
    dialogs: { open: options.dialogs.open, close: options.dialogs.close, dismiss: options.dialogs.dismiss },
    prompt: options.prompt, adopt: value => { options.setManagement(value); },
  });
  const navigate = createSettingsNavigation({
    focus: options.navigation, tab, tabCount: tabs.length, items,
    load: value => { void load(value, options.scope()).catch(options.fail); }, fail: options.fail,
  });
  /** A new profile: no tab, no rows, no requests. */
  function reset() {
    abort(); tabCache.clear(); prefetched = false; setTab(0); setItems([]);
  }
  return { reset, tabs, tab, setTab, items, setItems, tabIndex, load, refreshProfiles, manageProfile: management, navigate,
    mayWriteHousehold, abort, preferenceChoice, displayItem };
}
