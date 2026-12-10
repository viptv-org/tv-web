import type { DevicePlayback } from "../device-playback";
import type { Item } from "../app-types";
import type { DialogActions } from "../feature-ports";
import type { HdrPassthroughMode } from "../../platform/playback-capabilities";

export const HDR_PASSTHROUGH_CHOICES: readonly { mode: HdrPassthroughMode; label: string }[] = [
    { mode: "auto", label: "Auto" },
    { mode: "on", label: "On (HDR10 / HLG)" },
    { mode: "off", label: "Off (SDR)" },
];

export function hdrPassthroughLabel(mode: HdrPassthroughMode): string {
    return HDR_PASSTHROUGH_CHOICES.find(choice => choice.mode === mode)?.label ?? "Auto";
}

export function createDevicePreferenceRows(options: {
    device: DevicePlayback;
    scope: () => string;
    reload: () => Promise<void>;
    dialogs?: Pick<DialogActions, "open" | "close">;
}) {
    const { device: devicePlayback, scope: deviceScope } = options;
    return async () => {
        await devicePlayback.ready;
        const local = (id: string, label: string, description: string, on: boolean, save: () => Promise<void>): Item => ({
            id, label, description, toggle: on, value: "", run: async () => { await save(); await options.reload(); },
        });
        const hdrDescription = "Auto uses TV display detection (safe SDR on TVs that don’t report HDR). On passes HDR10/HLG to HDR-capable TVs. Off always converts HDR to SDR.";
        const hdrRow: Item = {
            id: "device-hdr-passthrough",
            label: "HDR pass-through",
            description: hdrDescription,
            value: hdrPassthroughLabel(devicePlayback.hdrPassthrough),
            chevron: Boolean(options.dialogs),
            run: async () => {
                if (options.dialogs) {
                    options.dialogs.open({
                        kind: "choices",
                        title: "HDR pass-through",
                        description: hdrDescription,
                        items: HDR_PASSTHROUGH_CHOICES.map(choice => ({
                            id: choice.mode,
                            label: choice.label,
                            value: devicePlayback.hdrPassthrough === choice.mode ? "✓" : "",
                            run: async () => {
                                await devicePlayback.setHdrPassthrough(choice.mode);
                                options.dialogs!.close();
                                await options.reload();
                            },
                        })),
                    });
                    return;
                }
                const currentIndex = HDR_PASSTHROUGH_CHOICES.findIndex(choice => choice.mode === devicePlayback.hdrPassthrough);
                const next = HDR_PASSTHROUGH_CHOICES[(currentIndex + 1 + HDR_PASSTHROUGH_CHOICES.length) % HDR_PASSTHROUGH_CHOICES.length];
                await devicePlayback.setHdrPassthrough(next.mode);
                await options.reload();
            },
        };
        return (items: Item[]) => {
            const index = items.findIndex(item => item.id === "next_episode_button") + 1;
            return [...items.slice(0, index),
                local("device-autoplay", "Autoplay next episode", "Plays the next episode after a 10-second countdown. Applies to this device.", devicePlayback.autoplay, () => devicePlayback.setAutoplay(!devicePlayback.autoplay)),
                ...items.slice(index),
                local("device-source-across", "Use source choice across shows", "Try your last source choice for new shows and movies on this device.", devicePlayback.across(deviceScope()), () => devicePlayback.setAcross(deviceScope(), !devicePlayback.across(deviceScope()))),
                local("device-prefer-direct-play", "Prefer direct play", "Try direct playback before the server gateway on this device. Falls back to the gateway automatically if direct play fails.", devicePlayback.preferDirectPlay, () => devicePlayback.setPreferDirectPlay(!devicePlayback.preferDirectPlay)),
                hdrRow,
            ];
        };
    };
}
