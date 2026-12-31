import { sessionMediaRequest } from "../../../vendor/video/src/session-media-fetch";
import type { PlayerFailure } from "../../../vendor/video/src/types";
import { inScope } from "./operation-scope";

export function isPlaylistRefusal(failure?: PlayerFailure | null): boolean {
  return failure?.code === "unsupported-format" && failure.reason === "container";
}

export function mediaCancelled(failure?: PlayerFailure | null): boolean {
  const cause = failure?.cause;
  return cause instanceof DOMException ? cause.name === "AbortError"
    : !!cause && typeof cause === "object" && "code" in cause && cause.code === 1;
}

export function hiddenPlaylistStatus(failure?: PlayerFailure | null): boolean {
  return !!failure && !failure.reason && !mediaCancelled(failure) &&
    ["unsupported-format", "connection-failed", "prepare-failed"].includes(failure.code);
}

const connectionFailure: PlayerFailure = {
  code: "connection-failed", reason: "network", message: "The stream connection failed.",
};
export const VIDEO_PLAYBACK_FAILED = "This video could not play. Try again or choose another source.";
const unknownFailure: PlayerFailure = { code: "prepare-failed", message: VIDEO_PLAYBACK_FAILED };

export async function checkPlaylistRefusal(url: string, signal: AbortSignal): Promise<PlayerFailure> {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal.aborted) return unknownFailure;
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 2000);
  try {
    const playlist = new URL(url);
    if (!/\/media\/[\w-]+\/[\w-]+\/(?:master|index)\.m3u8$/.test(playlist.pathname)) return unknownFailure;
    // Gateway masters point at index.m3u8. Only the media playlist reports the copy refusal.
    playlist.pathname = playlist.pathname.replace(/master\.m3u8$/, "index.m3u8");
    const head = sessionMediaRequest(url, playlist, { method: "HEAD" });
    const response = await inScope(fetch(head, { signal: request.signal }), request.signal);
    if (response.status === 406)
      return { code: "unsupported-format", reason: "container", message: "This video needs compatible delivery." };
    if (response.status === 401 || response.status === 403)
      return { code: "authorization-failed", reason: "authorization", message: "Media authorization was refused." };
    if (response.status === 410)
      return { code: "expired-source", reason: "authorization", message: "Playback authorization expired." };
    if (response.status === 404)
      return { code: "connection-failed", reason: "network", message: "This stream is unavailable." };
    return response.ok ? unknownFailure : connectionFailure;
  } catch {
    return connectionFailure;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
