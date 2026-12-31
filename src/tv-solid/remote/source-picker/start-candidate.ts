import { SoundRecoveryError, VideoRecoveryError, type RemotePlayback } from "../playback";
import type { Source, TitleAction } from "../types";

function stopFallback(error: unknown): boolean {
  return error instanceof SoundRecoveryError || error instanceof VideoRecoveryError ||
    (error instanceof DOMException && error.name === "AbortError");
}

export async function startSourceCandidate(options: {
  player: Pick<RemotePlayback, "replaceSource" | "start" | "stop" | "hasPlaybackProgress" | "leaseId"> & { isRetrying?: boolean; requiresInspectedDelivery?: boolean; awaitingSoundConfirmation?: boolean };
  source: Source; action: TitleAction; direct: boolean; manual: boolean; replacing: boolean; preserveIntent?: boolean; position: () => number;
  positionIsAuthoritative?: () => boolean;
  forceGateway?: boolean;
  current: () => boolean; notify: (message: string) => void;
}) {
  const {player, source, action: current, manual, notify} = options;
  const direct = options.direct && !player.requiresInspectedDelivery;
  const forceGateway = options.forceGateway === true;
  const resume = () => options.position() > 0 || (!options.positionIsAuthoritative?.() && current.resume);
  if (options.replacing && direct) {
    try {
      await player.replaceSource(source, false, true);
    } catch (error) {
      if (stopFallback(error)) throw error;
      if (!options.current()) throw new DOMException("Playback cancelled", "AbortError");
      await player.stop().catch(() => {});
      if (!options.current()) throw new DOMException("Playback cancelled", "AbortError");
      notify("Direct play didn't start; trying the gateway.");
      await player.start(
        current.card,
        source,
        resume(),
        options.position(),
        {},
        undefined,
        false,
        false,
        false,
        false,
        true,
        true,
      );
    }
  } else if (options.replacing) await player.replaceSource(source, forceGateway, false);
  else if (direct) {
    try {
      await player.start(
        current.card,
        source,
        resume(),
        options.position(),
        {},
        undefined,
        true,
        false,
        false,
        false,
        false,
        options.preserveIntent === true,
      );
    } catch (error) {
      if (stopFallback(error)) throw error;
      if (!options.current()) throw new DOMException("Playback cancelled", "AbortError");
      await player.stop().catch(() => {});
      if (!options.current()) throw new DOMException("Playback cancelled", "AbortError");
      notify("Direct play didn't start; trying the gateway.");
      await player.start(
        current.card,
        source,
        resume(),
        options.position(),
        {},
        undefined,
        false,
        false,
        false,
        false,
        true,
        true,
      );
    }
  } else if (forceGateway)
    await player.start(
      current.card,
      source,
      resume(),
      options.position(),
      {},
      undefined,
      false,
      false,
      false,
      false,
      true,
      options.preserveIntent === true,
    );
  else
    await player.start(
      current.card,
      source,
      resume(),
      options.position(),
      {},
      undefined,
      false,
      false,
      false,
      false,
      false,
      options.preserveIntent === true,
    );
  const progressWindow = 20_000;
  let progressDeadline = Date.now() + progressWindow;
  // One admission (60 s), decoder open (20 s) and two bounded releases (5 s each).
  const recoveryDeadline = progressDeadline + 90_000;
  const accepted = () => player.hasPlaybackProgress || player.awaitingSoundConfirmation === true;
  while (!manual && !accepted() && (player.leaseId || player.isRetrying) && options.current()) {
    const now = Date.now();
    if (player.isRetrying) progressDeadline = Math.min(recoveryDeadline, now + progressWindow);
    if (now >= progressDeadline) break;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  if (!options.current()) throw new DOMException("Playback cancelled", "AbortError");
  if (!manual && !accepted()) throw new Error("This source didn’t start playback.");
}
