// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const liveSurfaces = [
  "src/tv-solid/remote/live/LiveGuideGrid.tsx",
  "src/tv-solid/remote/live/LivePreview.tsx",
  "src/tv-solid/remote/SearchChannels.tsx",
];
const emblem = "src/tv-solid/remote/ChannelEmblem.tsx";

it("every live surface that draws a channel emblem goes through ChannelEmblem", () => {
  for (const path of liveSurfaces) {
    const source = readFileSync(path, "utf8");
    expect(source, `${path} draws the shared emblem`).toContain("ChannelEmblem");
    expect(source, `${path} does not read channel artwork itself`).not.toMatch(/\.card\.(?:logo|landscape|poster)/);
    expect(source, `${path} does not request channel artwork itself`).not.toContain("imageSource(");
  }
});

it("ChannelEmblem is the only module that maps a channel's emblem artwork", () => {
  const source = readFileSync(emblem, "utf8");
  expect(source).toContain("card?.logo");
  expect(source).toContain("card?.landscape");
  expect(source).toContain("card?.poster");
  expect(source).toContain("imageFailureRemembered");
  expect(source).toContain("rememberImageFailure");
  expect(source).toContain('fit="contain"');
});
