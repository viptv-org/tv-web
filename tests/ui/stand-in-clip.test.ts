import { expect, it } from "vitest";
import { standInClip, type ExpectedTitle } from "../../src/tv-solid/remote/stand-in-clip";

const minute = 60_000;
const statusClips = [8_000, 20_000, 30_000];
const longStatusClip = 120_000;
const savedAt = 467_000;

const refused = (duration: number | null, title: ExpectedTitle, why: string) =>
  expect(standInClip(duration, title), `${why} at ${duration} ms`).toBe(true);
const plays = (duration: number | null, title: ExpectedTitle, why: string) =>
  expect(standInClip(duration, title), `${why} at ${duration} ms`).toBe(false);

it("every short status clip is refused on any one sign of a longer title", () => {
  for (const clip of statusClips) {
    refused(clip, { savedMillis: savedAt }, "a saved position far past the end");
    refused(clip, { runtimeMillis: 24 * minute }, "a listed runtime");
    refused(clip, { seasonMillis: 24 * minute }, "the rest of the season");
    refused(clip, { notCached: true }, "a source marked not cached");
    refused(clip, { declaredBytes: 1_400_000_000 }, "a file size no such clip could have");
  }
});

it("a longer status clip needs a saved position or the not cached mark", () => {
  refused(longStatusClip, { savedMillis: 500_000 }, "a saved position far past the end");
  refused(longStatusClip, { runtimeMillis: 24 * minute, notCached: true }, "a source marked not cached");
  plays(longStatusClip, { runtimeMillis: 24 * minute }, "a listed runtime alone");
  plays(longStatusClip, { seasonMillis: 24 * minute }, "the rest of the season alone");
});

it("a real short title always plays", () => {
  plays(3 * minute, { savedMillis: 20 * minute, seasonMillis: 24 * minute, notCached: true, declaredBytes: 40_000_000_000 },
    "a three-minute episode whatever else is said about it");
  plays(minute, { runtimeMillis: minute, seasonMillis: 24 * minute, notCached: true }, "a one-minute short listed as one minute");
  plays(30_000, { runtimeMillis: minute, seasonMillis: 24 * minute, notCached: true }, "a half-minute short listed as one minute");
  plays(minute, { seasonMillis: 24 * minute }, "one short episode in a long season");
  plays(30_000, { seasonMillis: 24 * minute, special: true }, "a short special");
  plays(90_000, { notCached: true, declaredBytes: 100_000_000 }, "an uncached short whose file size fits its length");
});

it("nothing known about the title or the length means play", () => {
  for (const clip of [...statusClips, longStatusClip]) plays(clip, {}, "no evidence");
  const everything: ExpectedTitle = {
    savedMillis: savedAt, runtimeMillis: 24 * minute, seasonMillis: 24 * minute, notCached: true,
  };
  for (const unknown of [null, 0, -1]) plays(unknown, everything, "an unknown length");
  plays(30_000, { savedMillis: 0, runtimeMillis: 0, seasonMillis: 0, declaredBytes: 0 }, "empty facts");
});

it("the length limits are exact", () => {
  const saved = { savedMillis: 10 * minute };
  refused(150_000, saved, "the longest clip judged");
  plays(150_001, saved, "one millisecond past it");
  const listed = { runtimeMillis: 24 * minute };
  refused(35_000, listed, "the longest clip judged on the runtime alone");
  plays(35_001, listed, "one millisecond past it");
  refused(30_000, { runtimeMillis: 2 * minute }, "a title four times as long");
  plays(30_001, { runtimeMillis: 2 * minute }, "a title less than four times as long");
});
