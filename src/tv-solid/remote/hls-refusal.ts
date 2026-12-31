import { sessionMediaRequest } from "../../../vendor/video/src/session-media-fetch";
import type { PlayerFailure } from "../../../vendor/video/src/types";
import { inScope } from "./operation-scope";

export function isPlaylistRefusal(failure?: PlayerFailure | null): boolean {
  return failure?.code === "unsupported-format" && failure.reason === "container";
}

export async function checkPlaylistRefusal(url: string, signal: AbortSignal): Promise<boolean> {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal.aborted) return false;
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 2000);
  try {
    const playlist = new URL(url);
    if (!/\/media\/.+\/(?:master|index)\.m3u8$/.test(playlist.pathname)) return false;
    // Gateway masters point at index.m3u8. Only the media playlist reports the copy refusal.
    playlist.pathname = playlist.pathname.replace(/master\.m3u8$/, "index.m3u8");
    const head = sessionMediaRequest(url, playlist, { method: "HEAD", signal: request.signal });
    const response = await inScope(fetch(head), request.signal);
    return response.status === 406;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
