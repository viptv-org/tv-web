import { describe, expect, it, vi } from "vitest";
import { tvUpdateHost } from "../../src/tv-solid/platform/update-host";

describe("tv update host", () => {
  it("checks the build id next to a hosted bundle", () => {
    const reload = vi.fn();
    expect(tvUpdateHost({
      platform: "vizio",
      protocol: "https:",
      buildId: "build-1",
      baseUrl: "/tv/",
      href: "https://tv.example/tv/show/123",
      reload,
    })).toEqual({
      platform: "vizio",
      currentBuildId: "build-1",
      buildUrl: "https://tv.example/tv/build.json",
      reload,
    });
  });

  it("makes no request where a new deploy cannot replace the running bundle", () => {
    const reload = vi.fn();
    expect(tvUpdateHost({ platform: "web", protocol: "file:", buildId: "build-1", baseUrl: "./", href: "file:///index.html", reload })).toBeUndefined();
    expect(tvUpdateHost({ platform: "roku", protocol: "https:", buildId: "build-1", baseUrl: "/tv/", href: "https://tv.example/tv/", reload })).toBeUndefined();
    expect(tvUpdateHost({ platform: "web", protocol: "https:", buildId: undefined, baseUrl: "/tv/", href: "https://tv.example/tv/", reload })).toBeUndefined();
    expect(tvUpdateHost({ platform: "web", protocol: "https:", buildId: "build-1", baseUrl: "/tv/", href: "https://tv.example/tv/", reload: undefined })).toBeUndefined();
  });
});
