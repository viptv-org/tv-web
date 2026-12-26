import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderSubtitles } from '../../src/tv-solid/remote/player/provider-subtitles';

class Cue {
  constructor(public startTime: number, public endTime: number, public text: string) {}
}

const hash = 'a'.repeat(64);
const candidate = { id: 'subtitle', label: 'English', language: 'en' };
const asset = {
  canonical_vtt: 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nFirst line\n\n00:00:06.000 --> 00:00:07.000\nNext line\n',
  subtitle_hash: hash,
};
const accepted = {
  version: 1, playback_generation: 'generation', subtitle_hash: hash, media_identity: 'session', audio_identity: 'audio',
  algorithm_version: 'activity-offset-affine-v1', revision: 2, state: 'accepted', manual: false,
  correction: { anchorUs: 0, offsetUs: 2e6, scale: 1 },
};
const attachment = '/api/playback/lease/subtitles';
const timing = '/api/playback/lease/subtitle-sync';
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function fixture() {
  vi.stubGlobal('VTTCue', Cue);
  const activeCues = new Set<Cue>();
  const track = {
    mode: 'disabled',
    addCue: vi.fn((cue: Cue) => { activeCues.add(cue); }),
    removeCue: vi.fn((cue: Cue) => { activeCues.delete(cue); }),
  };
  const video = { currentTime: 0.5, addTextTrack: vi.fn(() => track), load: vi.fn(), play: vi.fn(), pause: vi.fn() };
  const request = vi.fn(async (path: string, method?: string, _body?: unknown) => path === attachment ? asset
    : method === 'PUT' ? { ...accepted, manual: true, revision: 3 } : accepted);
  const captions = new ProviderSubtitles(video as unknown as HTMLVideoElement, request as any, '/api/playback/lease', candidate);
  function tick(seconds: number, origin = 0) {
    video.currentTime = seconds - origin;
    captions.tick(seconds);
  }
  return { captions, video, request, track, activeCues, tick };
}

describe('provider subtitle playback adapter', () => {
  it('keeps original cue timing until experimental Auto is requested and its mapping is projected', async () => {
    const { captions, request, tick, activeCues } = fixture();
    await captions.attach();
    tick(0.5);
    expect(request.mock.calls.map(([path]) => path)).toEqual([attachment]);
    expect([...activeCues][0]?.text).toBe('First line');
    await captions.auto();
    expect(captions.uiState?.label).toBe('Applying timing…');
    expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
    expect([...activeCues][0]?.text).toBe('First line');
    tick(4.1, 3);
    expect(captions.uiState?.label).toBe('Synced +2.0 s');
    expect([...activeCues][0]?.text).toBe('First line');
    tick(8.1, 3);
    expect([...activeCues][0]?.startTime).toBeCloseTo(5.1);
    expect([...activeCues][0]?.text).toBe('Next line');
    captions.dispose();
    await Promise.resolve();
    expect(request.mock.calls.some(([path, method]) => path === timing && method === 'DELETE')).toBe(true);
  });
  it('distinguishes proven zero, ambiguity, and an unsupported algorithm', async () => {
    for (const [record, label] of [
      [{ ...accepted, state: 'ambiguous', correction: null }, 'Couldn’t find a reliable match'],
      [{ ...accepted, correction: { ...accepted.correction, offsetUs: 0 } }, 'Already in sync'],
      [{ ...accepted, algorithm_version: 'unsupported-algorithm' }, 'Automatic timing unavailable'],
    ] as const) {
      const { captions, request, tick } = fixture();
      request.mockImplementationOnce(async () => asset).mockImplementationOnce(async () => record as any);
      await captions.attach();
      expect(captions.uiState?.label).toBe('Original timing');
      await captions.auto();
      tick(4.1);
      expect(captions.uiState?.label).toBe(label);
      expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
      captions.dispose();
    }
  });

  it('retains acknowledged visual timing after a projection failure and retries the same correction', async () => {
    const { captions, track, tick, activeCues } = fixture();
    await captions.attach();
    await captions.auto();
    track.addCue.mockImplementationOnce(() => { throw new Error('renderer rejected cue'); });
    tick(4.2);
    expect(captions.uiState?.label).toBe("Couldn't apply timing. Try again.");
    expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
    expect([...activeCues][0]?.text).toBe('First line');
    await captions.act('retry');
    expect(captions.uiState?.label).toBe('Synced +2.0 s');
    tick(8.1);
    expect([...activeCues][0]?.text).toBe('Next line');
    captions.dispose();
  });

  it('fences a delayed POST on a manual gesture and coalesces repeat ticks into one Undo', async () => {
    const { captions, request, tick } = fixture();
    let resolvePost!: (record: typeof accepted) => void;
    request.mockImplementationOnce(async () => asset).mockImplementationOnce(() =>
      new Promise(resolve => { resolvePost = resolve; }));
    await captions.attach();
    const automatic = captions.auto();
    await Promise.resolve();
    await captions.act('begin');
    const earlier = captions.act('earlier');
    const repeat = captions.act('earlier', 0.5);
    await captions.act('end');
    expect(captions.uiState?.label).toBe('Manual −0.6 s');
    resolvePost(accepted);
    await Promise.all([automatic, earlier, repeat]);
    tick(4.5);
    expect(captions.uiState?.label).toBe('Manual −0.6 s');
    expect(request.mock.calls).toContainEqual([timing, 'DELETE', { playback_generation: 'generation' }]);
    request.mockImplementationOnce(async () => ({ ...accepted, playback_generation: 'after-undo', state: 'observing', correction: null } as any));
    await captions.act('undo');
    expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
    expect(captions.uiState?.canUndo).toBe(false);
    captions.dispose();
  });

  it('keeps accepted timing through a manual adjustment then removes only the automatic part on Off', async () => {
    const { captions, tick, video } = fixture();
    await captions.attach();
    await captions.auto();
    tick(4.2);
    await captions.act('earlier');
    expect(captions.uiState?.label).toBe('Manual +1.9 s');
    captions.disableAuto();
    expect(captions.uiState?.label).toBe('Manual −0.1 s');
    expect(video.load).not.toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
    expect(video.pause).not.toHaveBeenCalled();
    captions.dispose();
  });

  it('keeps a prior rendered track during a replacement attach or projection failure', async () => {
    const { captions, video, track, request, activeCues } = fixture();
    await captions.attach();
    expect([...activeCues][0]?.text).toBe('First line');
    const incoming = new ProviderSubtitles(video as unknown as HTMLVideoElement, request as any,
      '/api/playback/lease', { ...candidate, id: 'new-release' });
    request.mockRejectedValueOnce(new Error('release expired'));
    await expect(incoming.prepare()).rejects.toThrow('release expired');
    expect([...activeCues][0]?.text).toBe('First line');
    await incoming.prepare();
    track.addCue.mockImplementationOnce(() => { throw new Error('renderer rejected cue'); });
    expect(() => incoming.activate(0.5)).toThrow("Couldn't display");
    incoming.dispose();
    expect(track.mode).toBe('showing');
    expect([...activeCues][0]?.text).toBe('First line');
    expect(video.addTextTrack).toHaveBeenCalledTimes(1);
    captions.dispose();
  });

});

it('requires a native overlay acknowledgement when a mapping selects the same text', async () => {
  let phase = 'presenting';
  const onCue = vi.fn((_text: string) => phase === 'presenting');
  const request = vi.fn(async (path: string) => path === attachment ? asset : accepted);
  const provider = new ProviderSubtitles({} as HTMLVideoElement, request as any, '/api/playback/lease', candidate, undefined, onCue);
  await provider.attach();
  provider.tick(0.5);
  await provider.auto();
  phase = 'disconnected';
  provider.tick(4.1);
  expect(onCue).toHaveBeenLastCalledWith('First line');
  expect(provider.uiState?.label).toBe("Couldn't apply timing. Try again.");
  expect(provider.uiState?.effectiveDelaySeconds).toBe(0);
  phase = 'presenting';
  await provider.act('retry');
  expect(provider.uiState?.label).toBe('Synced +2.0 s');
  provider.dispose();
});

it('gives up on an observing server at the bounded deadline without moving the cue', async () => {
  vi.useFakeTimers();
  const { captions, request, tick, activeCues } = fixture();
  request.mockImplementation(async path => path === attachment ? asset : { ...accepted, state: 'observing', correction: null } as any);
  await captions.attach();
  await captions.auto();
  expect(captions.uiState?.status).toBe('observing');
  await vi.advanceTimersByTimeAsync(60_000);
  tick(1);
  expect(captions.uiState?.label).toBe('Couldn’t find a reliable match');
  expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
  expect([...activeCues][0]?.text).toBe('First line');
  expect(request.mock.calls.some(([path, method]) => path === timing && method === 'DELETE')).toBe(true);
  captions.dispose();
});

it('does not qualify automatic drift, unidentified audio, incompatible packages, or known language mismatches', async () => {
  const { providerAutoUnavailable } = await import('../../src/tv-solid/remote/player/provider-subtitles');
  const transport = {
    kind: 'gateway' as const, url: 'https://media.example/video.m3u8', format: 'hls', duration: 120,
    mode: 'remux' as const, audio_mode: 'copy' as const,
    audio_tracks: [{ input_index: 0, selected: true, language: 'eng', output_audio_ordinal: 0 }],
  };
  expect(providerAutoUnavailable(candidate, transport)).toBeUndefined();
  expect(providerAutoUnavailable({ ...candidate, forced: true }, transport)).toBeTruthy();
  expect(providerAutoUnavailable({ ...candidate, label: 'English Signs & Songs' }, transport)).toBeTruthy();
  expect(providerAutoUnavailable({ ...candidate, language: 'ja' }, transport)).toBeUndefined();
  expect(providerAutoUnavailable({ ...candidate, label: 'Japanese dub version' }, transport)).toBeTruthy();
  expect(providerAutoUnavailable({ ...candidate, dub_language: 'ja' }, transport)).toBeTruthy();
  for (const route of [
    { ...transport, audio_tracks: [] },
    { ...transport, audio_tracks: [{ ...transport.audio_tracks[0], output_audio_ordinal: 1 }] },
    { ...transport, selected_audio: { ...transport.audio_tracks[0], input_index: 9 } },
    { ...transport, mode: 'direct' as const },
    { ...transport, audio_tracks: [...transport.audio_tracks, ...transport.audio_tracks] },
    { ...transport, duration: 40 },
    { ...transport, container: 'fmp4' },
    { ...transport, timeline_offset_seconds: 4 },
    { ...transport, live: true },
  ]) expect(providerAutoUnavailable(candidate, route)).toBeTruthy();
  const { captions, request, tick } = fixture();
  await captions.attach();
  request.mockImplementationOnce(async () => ({ ...accepted, correction: { ...accepted.correction, scale: 1.001 } }));
  await captions.auto();
  tick(4.1);
  expect(captions.uiState?.effectiveDelaySeconds).toBe(0);
  expect(captions.uiState?.status).toBe('unavailable');
  captions.dispose();
});

it('keeps manual timing for a file whose cues are all sound labels or lyrics', async () => {
  const { captions, request } = fixture();
  request.mockImplementationOnce(async () => ({
    ...asset, canonical_vtt: "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\n[Door opens]\n\n00:00:05.000 --> 00:00:06.000\n♪ Opening theme ♪\n",
  }));
  await captions.attach();
  await captions.auto();
  expect(request.mock.calls.map(([path]) => path)).toEqual([attachment]);
  expect(captions.uiState?.autoAvailable).toBe(false);
  await captions.act('later');
  expect(captions.uiState?.label).toBe('Manual +0.1 s');
  captions.dispose();
});
