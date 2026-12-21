type WebOsWindow = Window & {
  webOS?: {
    deviceInfo?: unknown;
    platformBack?: () => void;
  };
};

type WebOsSdkLoader = () => Promise<unknown>;

const loadWebOsSdk: WebOsSdkLoader = () => import("webostvjs/webOSTV");

export async function prepareWebosHost(
  platform: string,
  load: WebOsSdkLoader = loadWebOsSdk,
): Promise<void> {
  if (platform !== "webos") return;
  if (typeof (window as WebOsWindow).webOS?.deviceInfo === "function") return;
  try {
    await load();
  } catch {
    return;
  }
}
