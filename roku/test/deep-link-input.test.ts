import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { deliverRokuDeepLinkParams } from "../src/roku/deep-link-input";

const root = join(__dirname, "..");

afterEach(() => {
  delete (globalThis as any).__viptvDeliverDeepLink;
  delete (globalThis as any).__viptvDeepLinkQueue;
});

describe("Roku deep-link input bridge", () => {
  it("queues launch or roInput parameters until the shared app installs its receiver", () => {
    deliverRokuDeepLinkParams({ contentid: "1234", mediatype: "movie" });
    deliverRokuDeepLinkParams({});
    deliverRokuDeepLinkParams(undefined);
    expect((globalThis as any).__viptvDeepLinkQueue).toEqual([
      { contentid: "1234", mediatype: "movie" },
    ]);
  });

  it("delivers live roInput updates to the installed receiver", () => {
    const received: unknown[] = [];
    (globalThis as any).__viptvDeliverDeepLink = (params: unknown) => received.push(params);
    const params = { contentid: "myShow|Season=1|Episode=1", mediatype: "series" };
    deliverRokuDeepLinkParams(params);
    expect(received).toEqual([params]);
    expect((globalThis as any).__viptvDeepLinkQueue).toBeUndefined();
  });

  it("wires launch and roInput hooks into the Roku host and enables input launch", () => {
    const host = readFileSync(join(root, "src/components/my-first-app.tsx"), "utf8");
    expect(host).toContain("useInput");
    expect(host).toContain("deliverRokuDeepLinkParams");
    expect(host).not.toContain("__solidtvSetRoute");
    const config = readFileSync(join(root, "roku-config.ts"), "utf8");
    expect(config).toContain("supports_input_launch: 1");
  });
});
