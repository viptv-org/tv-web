import { describe, expect, it } from "vitest";
import type { Rollup } from "vite";
import { BUILD_ID_FILE, BUILD_ID_META, bundleBuildId, injectBuildId } from "../../scripts/remote-boundary";

function bundle(entries: Record<string, Rollup.OutputChunk | Rollup.OutputAsset>): Rollup.OutputBundle {
  return Object.fromEntries(Object.entries(entries).map(([name, entry]) => [name, { ...entry, fileName: name }])) as Rollup.OutputBundle;
}

const chunk = (code: string): Rollup.OutputChunk =>
  ({ type: "chunk", code, imports: [], dynamicImports: [], modules: {}, fileName: "" }) as unknown as Rollup.OutputChunk;

const asset = (source: string): Rollup.OutputAsset =>
  ({ type: "asset", source, fileName: "" }) as unknown as Rollup.OutputAsset;

describe("deployed build id", () => {
  it("is stable for the same bundle and changes with its contents", () => {
    const first = bundle({ "assets/main-1.js": chunk("one"), "assets/style-1.css": asset("a{}") });
    const same = bundle({ "assets/style-1.css": asset("a{}"), "assets/main-1.js": chunk("one") });
    const changed = bundle({ "assets/main-1.js": chunk("two"), "assets/style-1.css": asset("a{}") });
    expect(bundleBuildId(first)).toBe(bundleBuildId(same));
    expect(bundleBuildId(first)).not.toBe(bundleBuildId(changed));
    expect(bundleBuildId(first)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("ignores the HTML shell and the build file itself", () => {
    const base = bundle({ "assets/main-1.js": chunk("one"), "index.html": asset("<html></html>") });
    const withHtml = bundle({
      "assets/main-1.js": chunk("one"),
      "index.html": asset("<html><head></head></html>"),
      [BUILD_ID_FILE]: asset('{"id":"anything"}'),
    });
    expect(bundleBuildId(withHtml)).toBe(bundleBuildId(base));
  });

  it("writes the build id into the shell once", () => {
    const shell = "<!doctype html><html><head><title>VIPTV</title></head><body></body></html>";
    const injected = injectBuildId(shell, "abc123");
    expect(injected).toContain(`<meta name="${BUILD_ID_META}" content="abc123">`);
    expect(injectBuildId(injected, "def456")).toBe(
      '<!doctype html><html><head><title>VIPTV</title><meta name="viptv-build-id" content="def456"></head><body></body></html>',
    );
    expect(injectBuildId(injected, "def456").match(/viptv-build-id/g)).toHaveLength(1);
  });
});
