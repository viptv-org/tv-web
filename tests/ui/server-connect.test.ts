import { describe, expect, it, vi } from 'vitest';
import { createRoot, createSignal } from 'solid-js';

vi.mock('../../src/tv-solid/runtime', () => ({
  setTextScale: () => {},
  textScale: () => 1,
}));
vi.mock('../../src/tv-solid/remote/visuals', () => ({
  applyAccentColor: () => {},
  palette: { bg: '#0B0B0C', text: '#F4F2EE', muted: '#B6B4AF', surface: '#161618', accent: '#F5C542' },
}));

import { createServerConnectScene } from '../../src/tv-solid/remote/server-connect/server-connect-scene';
import { accountSettings } from '../../src/tv-solid/remote/settings/account';
import { createSettingsScene } from '../../src/tv-solid/remote/settings-scene';
import { RemoteTvApi, type SessionStore } from '../../src/tv-solid/remote/api';
import type { Overlay, Screen } from '../../src/tv-solid/remote/app-types';
import type { Tokens } from '../../src/tv-solid/remote/types';
import { landingFixture } from "./landing-fixture";

describe('server connect scene', () => {
  it('supports D-pad keyboard typing, verification, and connection handoff', async () => {
    const connected = vi.fn();
    const verify = vi.fn(async (raw: string) => {
      expect(raw).toBe('ab');
      return 'https://ab.example.test';
    });

    await createRoot(async (dispose) => {
      const scene = createServerConnectScene({ verify, onConnected: connected });
      expect(scene.zone()).toBe('keyboard');
      expect(scene.key()).toBe(0);
      await scene.activate();
      scene.move(1, 0);
      await scene.activate();
      expect(scene.text()).toBe('ab');

      // Move to the rightmost column, then right into the Connect action.
      for (let i = 0; i < 4; i++) scene.move(1, 0);
      scene.move(1, 0);
      expect(scene.zone()).toBe('actions');
      expect(scene.action()).toBe(0);

      await scene.activate();
      expect(verify).toHaveBeenCalledTimes(1);
      expect(connected).toHaveBeenCalledWith('https://ab.example.test');
      expect(scene.error()).toBe('');
      dispose();
    });
  });

  it('shows inline error on failed health check and clears it on edit', async () => {
    const connected = vi.fn();
    const verify = vi.fn(async () => {
      throw new Error('Could not connect to this server.');
    });

    await createRoot(async (dispose) => {
      const scene = createServerConnectScene({
        initialOrigin: 'https://bad.example.test',
        verify,
        onConnected: connected,
      });
      expect(await scene.submit()).toBe(false);
      expect(scene.error()).toBe('Could not connect to this server.');
      expect(connected).not.toHaveBeenCalled();

      scene.backspace();
      expect(scene.error()).toBe('');
      expect(scene.text()).toBe('https://bad.example.tes');

      scene.clear();
      expect(scene.text()).toBe('');
      dispose();
    });
  });

  it('cancels an in-flight health check on Back', async () => {
    const connected = vi.fn();
    let aborted = false;
    const verify = vi.fn(
      (_input: string, signal?: AbortSignal) =>
        new Promise<string>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Cancelled', 'AbortError'));
          });
        }),
    );

    await createRoot(async (dispose) => {
      const scene = createServerConnectScene({
        initialOrigin: 'https://slow.example.test',
        verify,
        onConnected: connected,
      });
      const pending = scene.submit();
      expect(scene.checking()).toBe(true);
      scene.back();
      expect(aborted).toBe(true);
      expect(await pending).toBe(false);
      expect(scene.checking()).toBe(false);
      expect(connected).not.toHaveBeenCalled();
      dispose();
    });
  });
});

describe('change server flow', () => {
  it('exposes Change server in Account settings only when configurable', async () => {
    const open = vi.fn();
    const close = vi.fn();
    const fixedItems = accountSettings({
      email: () => 'viewer@example.test',
      dialogs: { open, close },
      signOut: async () => {},
    });
    expect(fixedItems.map((item) => item.id)).toEqual(['email', 'logout']);

    const changeServer = vi.fn(async () => {});
    const configurableItems = accountSettings({
      email: () => 'viewer@example.test',
      serverOrigin: 'https://media.example.test',
      dialogs: { open, close },
      signOut: async () => {},
      changeServer,
    });
    expect(configurableItems.map((item) => item.id)).toEqual(['email', 'logout', 'change-server']);
    expect(configurableItems[2]?.value).toBe('media.example.test');
    configurableItems[2]?.run();
    expect(open).toHaveBeenCalledTimes(1);
    const dialog = open.mock.calls[0]?.[0] as Extract<Overlay, { kind: 'choices' | 'confirm' }>;
    expect(dialog.title).toBe('Change server?');
    await dialog.items[1]?.run();
    expect(changeServer).toHaveBeenCalledTimes(1);
  });

  it('clears stored tokens even when the old server cannot be reached during Change server', async () => {
    let stored: Tokens | null = {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresAt: Date.now() + 60_000,
      accountId: 'acc-1',
      sessionId: 'sess-1',
    };
    const store: SessionStore = {
      load: async () => stored,
      save: async (tokens) => { stored = tokens; },
      clear: async () => { stored = null; },
    };
    const offlineFetch = vi.fn(async () => { throw new TypeError('offline'); });
    const api = new RemoteTvApi('https://old.example.test', store, offlineFetch as unknown as typeof fetch, 'webos');
    api.profile = 'profile-1';
    expect(await api.restore()).toBe(true);

    const onChangeServer = vi.fn();
    const opened: Overlay[] = [];

    await createRoot(async (dispose) => {
      const [screen, setScreen] = createSignal<Screen>('settings');
      const [, setLoading] = createSignal(false);
      const [preferences, setPreferences] = createSignal(undefined);
      const [management, setManagement] = createSignal(undefined);
      const [canManageAccount, setCanManageAccount] = createSignal<boolean | undefined>(undefined);
      const [zone, setZone] = createSignal('settings-content');
      const [column, setColumn] = createSignal(0);
      const [, setCalibration] = createSignal(0);

      const settings = createSettingsScene({
        landing: landingFixture,
        api,
        call: vi.fn() as never,
        run: (work) => work(),
        fail: vi.fn(),
        retry: vi.fn(),
        dialogs: {
          open: (value) => { opened.push(value); },
          update: vi.fn(),
          close: vi.fn(),
          dismiss: vi.fn(),
        },
        prompt: vi.fn(),
        notify: vi.fn(),
        screen,
        setScreen,
        loading: setLoading,
        preferences,
        adoptPreferences: setPreferences as never,
        accountEmail: () => 'viewer@example.test',
        management,
        setManagement: setManagement as never,
        canManageAccount,
        setCanManageAccount,
        devicePlayback: {} as never,
        deviceScope: () => 'scope',
        scope: () => new AbortController().signal,
        stopPlayer: async () => {},
        resetScope: vi.fn(),
        clearProfileView: vi.fn(),
        calibrate: setCalibration,
        navigation: { zone, column, setZone, setColumn },
        manageProfile: vi.fn(),
        onChangeServer,
      });

      await settings.load(settings.tabIndex('Account'), new AbortController().signal);
      const row = settings.items().find((item) => item.id === 'change-server');
      expect(row).toBeDefined();
      await row!.run();
      const confirm = opened[0] as Extract<Overlay, { kind: 'choices' | 'confirm' }>;
      await confirm.items[1]?.run();

      expect(stored).toBeNull();
      expect(onChangeServer).toHaveBeenCalledTimes(1);
      settings.abort();
      dispose();
    });
  });
});
