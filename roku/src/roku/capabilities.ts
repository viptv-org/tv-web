import { postRokuTask, type RokuTaskOptions } from './worker-task';

export interface RokuVideoCodecProbe {
  supported: boolean;
  max_level?: number;
  ten_bit?: boolean;
  disphres?: number;
  dispvres?: number;
}

export interface RokuDeviceCapabilities {
  videoMode: string;
  display: {
    hdr10: boolean;
    hlg: boolean;
    dolbyVision: boolean;
    width?: number;
    height?: number;
    refreshRate?: number;
  };
  video: {
    h264: RokuVideoCodecProbe;
    hevc: RokuVideoCodecProbe;
    vp9: RokuVideoCodecProbe;
    av1: RokuVideoCodecProbe;
  };
  audio: {
    aac: boolean;
    ac3: boolean;
    eac3: boolean;
    eac3_channels?: number;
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
