import type { Delivery } from "./types";

export function soundOnlyDelivery(delivery?: Pick<Delivery, "video_mode">): boolean {
  return delivery?.video_mode === "none";
}

export function pictureExpected(delivery?: Pick<Delivery, "video_mode">): boolean {
  return !soundOnlyDelivery(delivery);
}

export function soundOnlyClockAdvanced(
  delivery: Pick<Delivery, "video_mode"> | undefined,
  positionSeconds: number,
  startPosition: number,
): boolean {
  return soundOnlyDelivery(delivery) && Number.isFinite(positionSeconds) && positionSeconds > startPosition;
}
