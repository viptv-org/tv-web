import { isUncachedDebridSource } from "./source-health";
import { clockTime } from "./time";
import type { Card, Delivery, Detail, Source } from "./types";

export const STAND_IN_MAX_MILLIS = 150_000;
export const STAND_IN_WEAK_MAX_MILLIS = 35_000;
export const STAND_IN_TIMES_SHORTER = 4;
export const STAND_IN_FITTING_BITRATE = 20_000_000;
export const STAND_IN_IMPOSSIBLE_BITRATE = 200_000_000;

export const NOT_READY_HEADLINE = "This source isn't ready yet";
export const NOT_READY_FALLBACK_NOTICE = "This source isn't ready yet. Trying the next best source…";
export const NOT_READY_FAILURE = "This source isn't ready yet. Choose another source.";

export interface ExpectedTitle {
  savedMillis?: number | null;
  runtimeMillis?: number | null;
  seasonMillis?: number | null;
  special?: boolean;
  notCached?: boolean;
  declaredBytes?: number | null;
}

export interface StandInRefusal {
  card: Card;
  source: Source;
  positionMillis: number;
}

export interface NotReadyPlayback extends StandInRefusal {
  action?: import("./types").TitleAction;
}

export function possibleStandIn(durationMillis: number | null | undefined): boolean {
  return durationMillis != null && Number.isFinite(durationMillis) &&
    durationMillis >= 1 && durationMillis <= STAND_IN_MAX_MILLIS;
}

export function standInClip(durationMillis: number | null | undefined, title: ExpectedTitle): boolean {
  if (durationMillis == null || !possibleStandIn(durationMillis)) return false;
  const farLonger = (expected?: number | null) =>
    expected != null && expected >= durationMillis * STAND_IN_TIMES_SHORTER;
  const runtime = title.runtimeMillis != null && title.runtimeMillis > 0 ? title.runtimeMillis : undefined;
  if (runtime != null && !farLonger(runtime)) return false;
  if (farLonger(title.savedMillis)) return true;
  const declared = title.declaredBytes != null && title.declaredBytes > 0 ? title.declaredBytes : undefined;
  const bitrate = declared != null ? (declared * 8000) / durationMillis : undefined;
  if (title.notCached && (runtime != null || bitrate == null || bitrate >= STAND_IN_FITTING_BITRATE)) return true;
  if (title.special || durationMillis > STAND_IN_WEAK_MAX_MILLIS) return false;
  return farLonger(runtime) || farLonger(title.seasonMillis) || (bitrate ?? 0) >= STAND_IN_IMPOSSIBLE_BITRATE;
}

export function runtimeMillis(card: Card | undefined | null): number | undefined {
  const minutes = card?.metadata?.runtime_minutes;
  return minutes != null && minutes > 0 ? minutes * 60_000 : undefined;
}

export function declaredBytes(source: Source | undefined | null): number | undefined {
  const value = source?.size_bytes ?? source?.presentation?.size_bytes;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function usualRuntimeMillis(episodes: readonly Card[]): number | undefined {
  const values = episodes
    .map(runtimeMillis)
    .filter((value): value is number => value != null)
    .sort((left, right) => left - right);
  return values[Math.floor(values.length / 2)];
}

function sameIdentity(left: Card["identity"], right: Card["identity"]): boolean {
  return left.kind === right.kind && left.id === right.id;
}

export function expectedTitleFor(
  card: Card,
  detail: Detail | undefined,
  source: Source,
  savedMillis: number,
): ExpectedTitle {
  const episode = card.identity.episode;
  const parent = card.parent_identity;
  const season = episode ? (episode.season ?? 1) : undefined;
  const listed = detail?.episodes.find(item => sameIdentity(item.identity, card.identity)) ??
    (detail && sameIdentity(detail.item.identity, card.identity) ? detail.item : undefined);
  const siblings = detail && episode && parent
    ? detail.episodes.filter(item => {
        const other = item.identity.episode;
        if (!other || item.identity.id === card.identity.id || (other.season ?? 1) !== season) return false;
        const itemParent = item.parent_identity ?? detail.item.identity;
        return itemParent.kind === parent.kind && itemParent.id === parent.id;
      })
    : [];
  return {
    savedMillis,
    runtimeMillis: runtimeMillis(card) ?? runtimeMillis(listed),
    seasonMillis: usualRuntimeMillis(siblings),
    special: episode?.season === 0,
    notCached: isUncachedDebridSource(source),
    declaredBytes: declaredBytes(source),
  };
}

export function notReadyDescription(source: string | undefined, positionMillis: number): string {
  const next = positionMillis > 0 ? ` to continue from ${clockTime(positionMillis / 1000)}` : "";
  return `${source || "This source"} is still preparing this video. Try again in a few minutes, or choose another source${next}.`;
}

export function isLiveDelivery(delivery: Delivery | undefined, card?: Card, source?: Source): boolean {
  if (delivery?.live === true || source?.live === true) return true;
  const kind = card?.identity.kind;
  return kind === "live" || kind === "channel" || kind === "tv";
}

export function isHlsDelivery(delivery: Delivery | undefined): boolean {
  if (!delivery) return false;
  const format = (delivery.format ?? "").toLowerCase();
  if (format === "hls" || format.includes("mpegurl")) return true;
  if ((delivery.container ?? "").toLowerCase() === "hls") return true;
  try {
    return new URL(delivery.url, "https://fixture.invalid").pathname.toLowerCase().endsWith(".m3u8");
  } catch {
    return false;
  }
}

export function knownDeliveryDurationMilliseconds(delivery: Delivery | undefined): number | null {
  const seconds = delivery?.duration;
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? Math.round(seconds * 1000)
    : null;
}

export function growingDelivery(delivery: Delivery | undefined): boolean {
  return knownDeliveryDurationMilliseconds(delivery) === null &&
    (delivery?.kind === "gateway" || isHlsDelivery(delivery));
}
