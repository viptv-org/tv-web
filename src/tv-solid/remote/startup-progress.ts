import type { Source } from "./types";
import type { PlayerSnapshot } from "../../../vendor/video/src/types";

/** The opening screen's stages, in the order a start passes through them. */
export type StartupStage = "discovery" | "opening" | "buffering";

/** Every value here is a signal the app already has; nothing is estimated. */
export interface StartupSignals {
  /** The preparation surface owns the screen. */
  active: boolean;
  sourceLoading: boolean;
  sourcesCount: number;
  openingSource?: Source;
  retrying?: boolean;
  leaseId?: string;
  snapshot?: PlayerSnapshot;
  hasPresentedFrame: boolean;
}

export interface StartupProgress {
  stage: StartupStage;
  /** Share of the title art drawn at full strength, measured from its left edge. */
  fill: number;
  status: string;
}

// Discovery and ranking report no share of their own, so the fill holds until
// the source opens. The buffered share then fills the last third.
const DISCOVERY_ONLY = 0.14;
const DISCOVERY_WITH_SOURCES = 0.28;
const OPENING_WITHOUT_LEASE = 0.45;
const OPENING_WITH_LEASE = 0.66;
const BUFFERING_START = 0.66;
const BUFFERING_END = 0.98;
const BUFFER_LEAD_SECONDS = 3;
const STAGE_ORDER: Record<StartupStage, number> = {
  discovery: 0,
  opening: 1,
  buffering: 2,
};

/** How much video the engine already holds ahead of the playhead, 0..1. */
export function bufferedFraction(snapshot?: PlayerSnapshot): number | undefined {
  const buffered = snapshot?.time.bufferedEndSeconds;
  const position = snapshot?.time.positionSeconds;
  if (typeof buffered !== "number" || !Number.isFinite(buffered)) return undefined;
  if (typeof position !== "number" || !Number.isFinite(position)) return undefined;
  return Math.max(0, Math.min(1, (buffered - position) / BUFFER_LEAD_SECONDS));
}

function sourceStatus(source?: Source): string {
  const label = [source?.view?.provider_label?.trim(), source?.view?.quality_label?.trim()]
    .filter((value): value is string => !!value)
    .join(" ");
  return label ? `Opening ${label}…` : "Opening stream…";
}

/**
 * One start's progress, kept strictly rightward while that attempt is alive.
 *
 * The server reports discovery, admission and buffering as separate facts; this
 * tracker only orders them and holds the furthest value reached. A new lease or
 * a different source is a new attempt and starts the fill again. Quantising to a
 * hundredth keeps a jittery buffer measure from republishing on every tick.
 */
export function createStartupProgress() {
  let previous: { key: string; stage: StartupStage; fill: number } | undefined;
  return (signals: StartupSignals): StartupProgress => {
    const key = signals.leaseId
      ? `lease:${signals.leaseId}`
      : signals.retrying
        ? "retrying"
        : signals.openingSource
          ? `source:${signals.openingSource.id}`
          : "discovery";
    if (!signals.active) {
      previous = undefined;
      return {
        stage: "discovery",
        fill: signals.sourcesCount > 0 ? DISCOVERY_WITH_SOURCES : DISCOVERY_ONLY,
        status: signals.sourcesCount > 0 ? "Still checking sources…" : "Finding sources…",
      };
    }
    if (key !== previous?.key) previous = undefined;

    const opening =
      (!!signals.openingSource || !!signals.retrying) &&
      (!signals.leaseId || signals.snapshot?.state === "opening" || signals.snapshot?.state === "idle");
    const buffering = !!signals.leaseId && !opening;
    const current: StartupStage = buffering ? "buffering" : opening ? "opening" : "discovery";
    const stage =
      previous && STAGE_ORDER[previous.stage] > STAGE_ORDER[current]
        ? previous.stage
        : current;

    let measured: number;
    if (stage === "discovery") {
      measured = signals.sourcesCount > 0 ? DISCOVERY_WITH_SOURCES : DISCOVERY_ONLY;
    } else if (stage === "opening") {
      measured = signals.leaseId ? OPENING_WITH_LEASE : OPENING_WITHOUT_LEASE;
    } else if (signals.hasPresentedFrame) {
      measured = 1;
    } else {
      const fraction = bufferedFraction(signals.snapshot);
      measured =
        fraction === undefined
          ? BUFFERING_START
          : Math.min(BUFFERING_END, BUFFERING_START + (BUFFERING_END - BUFFERING_START) * fraction);
    }

    const fill = Math.floor(Math.max(previous?.fill ?? 0, measured) * 100) / 100;
    previous = { key, stage, fill };
    return {
      stage,
      fill,
      status:
        stage === "discovery"
          ? signals.sourcesCount > 0
            ? "Still checking sources…"
            : "Finding sources…"
          : stage === "opening"
            ? signals.retrying && !signals.openingSource
              ? "Switching to compatible stream…"
              : sourceStatus(signals.openingSource)
            : "Buffering…",
    };
  };
}
