import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const host = vi.hoisted(() => ({
  props: {} as Record<string, any>,
  remove: vi.fn(),
  set: vi.fn(),
}));

vi.mock('@roku-sdk/solid', () => ({
  createElement: () => ({}),
  insertNode: vi.fn(),
  setProp: (_node: unknown, key: string, value: unknown) => {
    host.props[key] = value;
    host.set(key, value);
  },
  tmTransaction: { removeNode: host.remove },
}));

import { probeRokuCapabilities, watchRokuAudioOutput, type RokuDeviceCapabilities } from '../src/roku/capabilities';

beforeEach(() => {
  host.props = {};
  host.remove.mockClear();
  host.set.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('queries WorkerTask with device-capabilities and resolves hardware & EDID facts', async () => {
  const sample: RokuDeviceCapabilities = {
    videoMode: '2160p60',
    display: { hdr10: true, hlg: true, dolbyVision: false },
    video: {
      h264: { supported: true, max_level: 51, ten_bit: false, disphres: 3840, dispvres: 2160 },
      hevc: { supported: true, max_level: 153, ten_bit: true, dolby_vision: true, disphres: 3840, dispvres: 2160 },
      vp9: { supported: true, ten_bit: true },
      av1: { supported: false, ten_bit: false },
    },
    audio: {
      aac: true, ac3: { decode: false, passthrough: true },
      eac3: { decode_channels: 6, passthrough_channels: 8 }, passthrough_active: true,
    },
  };
  const promise = probeRokuCapabilities({ parent: {}, timeoutMs: 4000 });
  expect(host.props.request).toEqual({ op: 'device-capabilities' });
  host.props.onResponse({ ok: true, result: sample });
  await expect(promise).resolves.toEqual(sample);
});

it('uses verified Roku BrightScript strings in WorkerTask.brs and avoids unsupported fields', () => {
  const brs = readFileSync(
    resolve(import.meta.dirname, '../src/compiled-components/WorkerTask.brs'),
    'utf8',
  );
  expect(brs).toContain('else if op = "device-capabilities" then');
  expect(brs).toContain('CreateObject("roDeviceInfo")');
  expect(brs).toContain('di.GetDisplayProperties()');
  expect(brs).toContain('"Hdr10"');
  expect(brs).toContain('"HLG"');
  expect(brs).toContain('"DolbyVision"');
  expect(brs).toContain('di.GetVideoMode()');
  expect(brs).toContain('normalizeVideoMode(videoMode)');
  expect(brs).toContain('readDecodeDims(res, hevc)');
  expect(brs).toContain('event.GetResponseHeaders()');
  expect(brs).toContain('Codec: "mpeg4 avc", Profile: "high", Level: "5.1"');
  expect(brs).toContain('Codec: "mpeg4 avc", Profile: "high", Level: "4.0"');
  expect(brs).toContain('Codec: "mpeg4 avc", Profile: "main", Level: "3.1"');
  expect(brs).toContain('Codec: "hevc", Profile: "main 10", Level: "5.1"');
  expect(brs).toContain('Codec: "hevc", Profile: "main 10", Level: "5.0"');
  expect(brs).toContain('Codec: "hevc", Profile: "main", Level: "5.0"');
  expect(brs).toContain('Codec: "hevc", Profile: "main 10", Level: "4.1"');
  expect(brs).toContain('Codec: "hevc", Profile: "main", Level: "4.1"');
  expect(brs).toContain('Codec: "hevc", Profile: "main 10", Level: "4.0"');
  expect(brs).toContain('Codec: "hevc", Profile: "dolby vision", Level: "5.1"');
  expect(brs).toContain('hevc.dolby_vision = true');
  expect(brs).toContain('Codec: "hevc", Profile: "main", Level: "4.0"');
  expect(brs).toContain('Codec: "vp9", Profile: "profile 2"');
  expect(brs).toContain('Codec: "vp9", Profile: "profile 0"');
  expect(brs).toContain('Codec: "av1", Profile: "main"');
  expect(brs).toContain('Codec: "aac", ChCnt: 2');
  expect(brs).toContain('Codec: "ac3", ChCnt: 6');
  expect(brs).toContain('Codec: "eac3", ChCnt: 8');
  expect(brs).toContain('Codec: "eac3", ChCnt: 6');
  expect(brs).not.toContain('main10');
  expect(brs).not.toContain('"ddp"');
  expect(brs).not.toContain('ColorSpace');
  expect(brs).not.toContain('GetUIResolution');
  expect(brs).not.toContain('GetDisplaySize');
  expect(brs).toContain("di.EnableCodecCapChangedEvent(true)");
  expect(brs).toContain("info.audioCodecCapabilityChanged");
  expect(brs).toContain("di.IsPassthruCodecActive()");
});

it("observes updated output routes and stops listening when playback ends", () => {
  const received = vi.fn();
  const detach = watchRokuAudioOutput({}, received);
  expect(host.props.request).toEqual({ op: "watch-audio-output" });
  const output = { aac: true, ac3: { decode: false, passthrough: true },
    eac3: { decode_channels: 0, passthrough_channels: 8 }, passthrough_active: true };
  host.props.onResponse({ ok: true, result: output });
  host.props.onResponse({ ok: true, result: { ...output, passthrough_active: false } });
  expect(received).toHaveBeenCalledTimes(2);
  expect(received).toHaveBeenLastCalledWith({ ...output, passthrough_active: false });
  detach();
  expect(host.props.control).toBe("STOP");
  expect(host.remove).toHaveBeenCalledOnce();
  host.props.onResponse({ ok: true, result: output });
  expect(received).toHaveBeenCalledTimes(2);
});
