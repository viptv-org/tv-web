export interface TvUpdateHost {
  platform: string;
  currentBuildId: string;
  buildUrl: string;
  reload: () => void;
}

export function tvUpdateHost(input: {
  platform: string;
  protocol: string;
  buildId?: string;
  baseUrl: string;
  href: string;
  reload?: () => void;
}): TvUpdateHost | undefined {
  if (input.platform === "roku") return undefined;
  if (input.protocol !== "https:" && input.protocol !== "http:") return undefined;
  const buildId = input.buildId?.trim();
  if (!buildId || !input.reload) return undefined;
  const buildUrl = new URL(`${input.baseUrl}build.json`, input.href).href;
  return {
    platform: input.platform,
    currentBuildId: buildId,
    buildUrl,
    reload: input.reload,
  };
}
