import { expect, it } from "vitest";
import { homeCardSize } from "../../src/tv-solid/remote/focus-frame";
import { surfaceRadius } from "../../src/tv-solid/surface-shape";

it("preserves rail geometry and limits corners on narrow controls", () => {
  expect(homeCardSize(false)).toMatchObject({width:424,height:238});
  expect(homeCardSize(true)).toMatchObject({width:256,height:383});
  expect(surfaceRadius("dense", 12, 72)).toBe(6);
  expect(surfaceRadius("avatar", 200, 200)).toBe(40);
  expect(surfaceRadius("drawerRight", 820, 1080)).toEqual([24, 0, 0, 24]);
});
