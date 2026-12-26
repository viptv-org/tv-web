import { describe, expect, it, vi } from 'vitest';
import type { SoundRecoveryState } from "../../src/tv-solid/remote/playback";
import { createTrackPicker } from '../../src/tv-solid/remote/player/tracks';
import type { Overlay } from '../../src/tv-solid/remote/app-types';

const candidates = [
  { id: 'release-a', label: 'English web release', language: 'en', provider: 'OpenSubtitles v3' },
  { id: 'release-b', label: 'English Blu-ray release', language: 'eng', provider: 'OpenSubtitles v3' },
];

function fixture(sound?: { available: () => boolean; state: () => SoundRecoveryState; fix: () => void; cancel: () => void }) {
  let modal: Overlay | undefined;
  let column = 0, row = 0;
  const player = {
    tracks: { audio: [], text: [], subtitlesSupported: false }, leaseId: 'lease',
    providerSubtitleSupport: true, providerSubtitles: vi.fn(async () => candidates),
    selectProviderSubtitle: vi.fn(async (candidate: typeof candidates[number]) => { player.providerSubtitleSelected = candidate.id; }),
    providerSubtitleSelected: undefined as string | undefined,
    selectTrack: vi.fn(async () => {}),
    runSubtitleTiming: vi.fn(),
  };
  const open = createTrackPicker({
    player: player as any, roku: true, sound,
    selection: {
      column: (value: any) => column = typeof value === 'function' ? value(column) : value,
      row: (value: any) => row = typeof value === 'function' ? value(row) : value,
    },
    dialogs: { current: () => modal, open: value => { modal = value; }, replace: value => { modal = value; }, close: () => { modal = undefined; } },
    subtitle: { enabled: () => false, current: () => undefined, adopt: vi.fn(), request: vi.fn() as any, path: () => '', override: vi.fn() },
  });
  const panel = () => {
    if (modal?.kind !== 'tracks') throw new Error('Track panel missing');
    return modal;
  };
  const item = (id: string) => panel().columns.flatMap(section => section.items).find(item => item.id === id);
  return { open, player, item, panel, modal: () => modal, focus: () => panel().columns[column]?.items[row]?.id };
}

describe('provider subtitle picker', () => {
  it('groups exact releases under their language with one active mark and row-local rollback', async () => {
    let attach!: () => void;
    const f = fixture();
    f.open();
    expect(f.focus()).toBe('off');
    expect(f.item('off')?.value).toBe('✓');
    expect(f.item('embedded-empty')?.label).toBe('No embedded subtitle tracks');
    await f.item('provider-subtitles')?.run();
    const group = f.item('language-English');
    expect(group?.label).toBe('English');
    expect(f.item('release-b')).toBeUndefined();
    await group?.run();
    expect(f.item('release-a')?.label).toBe('English web release');
    expect(f.item('release-b')?.label).toBe('English Blu-ray release');
    f.player.selectProviderSubtitle.mockImplementationOnce(() => new Promise(done => { attach = done; }));
    const pending = f.item('release-b')?.run();
    expect(f.item('release-b')?.pending).toBe(true);
    expect(f.item('off')?.value).toBe('✓');
    await f.item('release-b')?.run();
    expect(f.player.selectProviderSubtitle).toHaveBeenCalledTimes(1);
    f.player.providerSubtitleSelected = 'release-b';
    attach();
    await pending;
    expect(f.item('release-b')?.value).toBe('✓');
    expect(f.item('off')?.value).toBe('');
    f.player.selectProviderSubtitle.mockRejectedValueOnce(new Error('release expired'));
    await f.item('release-a')?.run();
    expect(f.item('release-a')?.error).toBe("Couldn't select this track. Try again.");
    expect(f.item('release-b')?.value).toBe('✓');
    expect(f.item('release-a')?.value).toBe('');
  });

  it('keeps Fix missing sound primary without reported tracks and cancels back to it', async () => {
    let state: SoundRecoveryState = "idle";
    const cancel = vi.fn(() => { state = "idle"; });
    const fix = vi.fn(() => { state = "fixing"; });
    const f = fixture({ available: () => true, state: () => state, cancel, fix });
    f.open();
    expect(f.focus()).toBe("fix-sound");
    await f.item("fix-sound")?.run();
    f.open(true);
    expect(f.focus()).toBe("cancel-sound");
    f.panel().close();
    expect(cancel).toHaveBeenCalledOnce();
    f.open(true);
    expect(f.focus()).toBe("fix-sound");
    expect(f.item("off")).toBeDefined();
  });

  it('supports discovery error, retry, and empty results without closing the panel', async () => {
    const f = fixture();
    f.player.providerSubtitles.mockRejectedValueOnce(new Error('provider unavailable')).mockResolvedValueOnce([]);
    f.open();
    await f.item('provider-subtitles')?.run();
    expect(f.item('provider-subtitles')?.label).toBe('Try again');
    expect(f.item('provider-subtitles')?.error).toBe("Couldn't find subtitles. Try again.");
    await f.item('provider-subtitles')?.run();
    expect(f.item('provider-empty')?.label).toBe('No provider subtitles found');
    expect(f.item('off')?.value).toBe('✓');
  });
});
