type RokuDeepLinkParams = Record<string, unknown>;

const HANDLER_KEY = "__viptvDeliverDeepLink";
const QUEUE_KEY = "__viptvDeepLinkQueue";

export function deliverRokuDeepLinkParams(params: RokuDeepLinkParams | undefined | null): void {
  if (!params || typeof params !== "object") return;
  if (Object.keys(params).length === 0) return;
  const global = globalThis as Record<string, any>;
  const deliver = global[HANDLER_KEY];
  if (typeof deliver === "function") {
    deliver(params);
    return;
  }
  if (!Array.isArray(global[QUEUE_KEY])) global[QUEUE_KEY] = [];
  (global[QUEUE_KEY] as RokuDeepLinkParams[]).push(params);
}
