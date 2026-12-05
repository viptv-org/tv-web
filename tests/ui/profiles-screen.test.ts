import { createRoot, createSignal } from "solid-js";
import { expect, it, vi } from "vitest";

vi.mock("@solidtv/solid", async () => {
  const solid = await import("solid-js");
  return { ...solid, memo: solid.createMemo, effect: solid.createRenderEffect };
});
vi.mock("../../src/tv-solid/runtime", () => ({
  TvView: (props: Record<string, unknown>) => props,
  KeyedFor: (props: Record<string, unknown>) => props,
}));
vi.mock("../../src/tv-solid/remote/visuals", () => ({
  avatar: () => undefined,
  icon: () => "",
  Label: () => null,
  outline: () => "",
  palette: { text: "#F4F2EE", muted: "#B6B4AF" },
}));
vi.mock("../../src/tv-solid/remote/text-measure", () => ({
  sdfTextMetrics: () => ({ measureText: () => ({ width: 10 }) }),
}));

import { profileRailLayout } from "../../src/tv-solid/remote/ProfilesScreen";
import { createProfilesNavigation } from "../../src/tv-solid/remote/navigation/profiles";

it.each(Array.from({ length: 5 }, (_, i) => i + 1))("centers %i tiles in the original row", count => {
  const layout = profileRailLayout(count, 0);
  const x = (i: number) => 960 - (count * 256 - 56) / 2 + i * 256;
  expect(layout.overflow).toBe(false);
  expect(layout.offset).toBe(0);
  expect(layout.maxOffset).toBe(0);
  expect(layout.canScrollLeft).toBe(false);
  expect(layout.canScrollRight).toBe(false);
  expect(layout.stripX).toBe(0);
  expect(layout.tileX(0)).toBe(x(0));
  expect(layout.tileX(count - 1)).toBe(x(count - 1));
  expect((layout.tileX(0) + layout.tileX(count - 1) + 200) / 2).toBe(960);
});

it.each(Array.from({ length: 7 }, (_, i) => i + 6))("peeks the sixth tile at the right on the first item (%i tiles)", count => {
  const layout = profileRailLayout(count, 0);
  expect(layout.overflow).toBe(true);
  expect(layout.offset).toBe(0);
  expect(layout.maxOffset).toBe(Math.max(0, count * 256 - 56 + 80 - 1440));
  expect(layout.canScrollLeft).toBe(false);
  expect(layout.canScrollRight).toBe(true);
  expect(layout.viewportX).toBe(240);
  expect(layout.viewportW).toBe(1440);
  expect(layout.stripX).toBe(0);
  expect(layout.tileX(0)).toBe(40);
  expect(layout.tileX(5)).toBe(1320);
  expect(1440 - layout.tileX(5)).toBe(120);
  expect(layout.tileX(5) + 200).toBeGreaterThan(1440);
});

it("scrolls a middle item with a peek on both edges", () => {
  const layout = profileRailLayout(8, 3);
  expect(layout.offset).toBe(188);
  expect(layout.canScrollLeft).toBe(true);
  expect(layout.canScrollRight).toBe(true);
  const tiles = Array.from({ length: 8 }, (_, i) => layout.stripX + layout.tileX(i));
  expect(tiles[3]).toBe(620);
  expect(tiles.some(x => x < 0 && x + 200 > 0)).toBe(true);
  expect(tiles.some(x => x < 1440 && x + 200 > 1440)).toBe(true);
});

it("stops at the last item with only the left edge peeking", () => {
  const layout = profileRailLayout(12, 11);
  expect(layout.offset).toBe(layout.maxOffset);
  expect(layout.maxOffset).toBe(1656);
  expect(layout.canScrollLeft).toBe(true);
  expect(layout.canScrollRight).toBe(false);
  const last = layout.stripX + layout.tileX(11);
  expect(last).toBe(1200);
  expect(last + 200).toBeLessThanOrEqual(1440);
  const tiles = Array.from({ length: 12 }, (_, i) => layout.stripX + layout.tileX(i));
  expect(tiles.some(x => x < 0 && x + 200 > 0)).toBe(true);
});

it("clamps the selected index for offset calculations", () => {
  expect(profileRailLayout(8, -3).offset).toBe(0);
  expect(profileRailLayout(8, 99).offset).toBe(profileRailLayout(8, 7).offset);
});

it("keeps horizontal navigation out of the Manage button", () => {
  createRoot(dispose => {
    const [zone, setZone] = createSignal("profile-manage");
    const [column, setColumn] = createSignal(2);
    const navigate = createProfilesNavigation({
      focus: { zone, column, setZone, setColumn },
      count: () => 7,
      canCreate: () => true,
      canManage: () => true,
    });
    navigate(1, 0);
    navigate(-1, 0);
    expect(column()).toBe(2);
    setZone("profiles");
    navigate(1, 0);
    expect(column()).toBe(3);
    navigate(-1, 0);
    expect(column()).toBe(2);
    navigate(0, 1);
    expect(zone()).toBe("profile-manage");
    navigate(0, -1);
    expect(zone()).toBe("profiles");
    dispose();
  });
});

it("still clamps the Add tile and the last profile", () => {
  createRoot(dispose => {
    const [zone, setZone] = createSignal("profiles");
    const [column, setColumn] = createSignal(0);
    const navigate = createProfilesNavigation({
      focus: { zone, column, setZone, setColumn },
      count: () => 7,
      canCreate: () => true,
      canManage: () => true,
    });
    for (let i = 0; i < 12; i++) navigate(1, 0);
    expect(column()).toBe(7);
    for (let i = 0; i < 12; i++) navigate(-1, 0);
    expect(column()).toBe(0);
    dispose();
  });
  createRoot(dispose => {
    const [zone, setZone] = createSignal("profiles");
    const [column, setColumn] = createSignal(0);
    const navigate = createProfilesNavigation({
      focus: { zone, column, setZone, setColumn },
      count: () => 7,
      canCreate: () => false,
      canManage: () => false,
    });
    for (let i = 0; i < 12; i++) navigate(1, 0);
    expect(column()).toBe(6);
    dispose();
  });
});
