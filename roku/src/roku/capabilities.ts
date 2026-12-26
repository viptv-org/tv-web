import { createElement, insertNode, setProp, tmTransaction } from "@roku-sdk/solid";
import { postRokuTask, type RokuTaskOptions } from './worker-task';

export interface RokuVideoCodecProbe {
  supported: boolean;
  max_level?: number;
  ten_bit?: boolean;
  dolby_vision?: boolean;
  disphres?: number;
  dispvres?: number;
}

export interface RokuDeviceCapabilities {
  videoMode: string;
  display: {
    hdr10: boolean;
    hlg: boolean;
    dolbyVision: boolean;
  };
  video: {
    h264: RokuVideoCodecProbe;
    hevc: RokuVideoCodecProbe;
    vp9: RokuVideoCodecProbe;
    av1: RokuVideoCodecProbe;
  };
  audio: RokuAudioOutput;
}

export interface RokuAudioOutput {
  aac: boolean;
  ac3: { decode: boolean; passthrough: boolean };
  eac3: { decode_channels: 0 | 6 | 8; passthrough_channels: 0 | 6 | 8 };
  passthrough_active: boolean;
}

export function probeRokuAudioOutput(parent: unknown) {
  return postRokuTask<RokuAudioOutput>({ op: "audio-output" }, { timeoutMs: 2000, parent });
}

export function watchRokuAudioOutput(parent: Parameters<typeof insertNode>[0], onOutput: (output: RokuAudioOutput) => void): () => void {
  if (!parent) return () => {};
  const task = createElement("WorkerTask");
  let active = true;
  setProp(task, "request", { op: "watch-audio-output" });
  setProp(task, "onResponse", (response: { ok: boolean; result?: RokuAudioOutput }) => {
    if (active && response?.ok && response.result) onOutput(response.result);
  });
  insertNode(parent, task);
  setProp(task, "control", "RUN");
  return () => {
    active = false;
    setProp(task, "control", "STOP");
    tmTransaction.removeNode(parent, task);
  };
}

/** Query live HDMI EDID display properties and hardware decoder support via WorkerTask. */
export function probeRokuCapabilities(
  options: Pick<RokuTaskOptions, 'timeoutMs' | 'parent'> = {},
): Promise<RokuDeviceCapabilities> {
  return postRokuTask<RokuDeviceCapabilities>(
    { op: 'device-capabilities' },
    { timeoutMs: options.timeoutMs ?? 5000, parent: options.parent },
  ).result;
}
