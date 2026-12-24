import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCoherentHero } from "../../src/tv-solid/remote/CoherentHero";
import type { HeroMode } from "../../src/tv-solid/remote/hero-layout";
import type { Card } from "../../src/tv-solid/remote/types";

vi.mock("@solidtv/solid", () => ({}));
vi.mock("../../src/tv-solid/runtime", () => ({ KeyedFor: () => null, TvView: () => null }));
vi.mock("../../src/tv-solid/remote/visuals", () => ({ palette: {} }));
vi.mock("../../src/tv-solid/remote/HeroBranding", () => ({ HeroBranding: () => null }));

let dispose = () => {};
afterEach(() => { dispose(); });

const card = (id: string, fields: object = {}) =>
  ({ identity: { kind: "movie", id, ids: [] }, provider_id: "addon:1", title: id, badges: [], ...fields }) as unknown as Card;
const bare = card("film"), named = card("film", { logo: "https://art.example/until-drawn.png" });

function page(kind: HeroMode, first: Card) {
  return createRoot(stop => {
    dispose = stop;
    const [source, show] = createSignal(first), [scope, open] = createSignal("page");
    const hero = createCoherentHero(source, scope, () => kind, () => ({ x: 96, y: 250, width: 640, height: 190 }), () => 0, () => true);
    const incoming = () => hero.frames().find(frame => frame.staged);
    return {
      show, open, incoming, logo: () => hero.card()?.logo ?? null, title: () => hero.card()?.title,
      current: () => hero.frames().find(frame => frame.id === hero.current()),
      settle: (resource: string, failed = false) => hero.settled(incoming()!.id, resource, failed),
    };
  });
}

for (const kind of ["detail", "hero", "portrait"] as HeroMode[]) describe(`the title of a card without a logo (${kind})`, () => {
  it("stays until the logo that came later is drawn, and makes room in the same step", () => {
    const view = page(kind, bare);
    view.show(named);
    expect([view.logo(), view.incoming()?.replacesTitle]).toEqual([null, true]);
    view.settle("logo");
    expect([view.logo(), view.incoming(), view.current()?.replacesTitle]).toEqual([named.logo, undefined, true]);
  });

  it("stays while the page still waits for its first picture", () => {
    const picture = { landscape: "https://art.example/picture.jpg" };
    const view = page(kind, { ...bare, ...picture });
    expect(view.current()).toBeUndefined();
    view.show({ ...named, ...picture });
    expect([view.logo(), view.incoming()?.replacesTitle]).toEqual([null, true]);
    view.settle("logo");
    expect(view.logo()).toBeNull();
    view.settle("background");
    expect([view.logo(), view.current()?.replacesTitle]).toEqual([named.logo, true]);
  });

  it("stays for good when that logo fails", () => {
    const view = page(kind, bare);
    view.show({ ...named, logo: `https://art.example/fails-${kind}.png` });
    view.settle("logo", true);
    expect([view.logo(), view.incoming(), view.title()]).toEqual([null, undefined, "film"]);
  });

  it("isn't shown first when the card names its logo", () => {
    const view = page(kind, named);
    expect([view.logo(), view.incoming()?.replacesTitle]).toEqual([named.logo, false]);
  });

  it("doesn't hold back the logo of the next page", () => {
    const view = page(kind, bare);
    view.open("next page");
    view.show(named);
    view.settle("logo");
    view.open("another page");
    expect([view.logo(), view.incoming()?.replacesTitle]).toEqual([named.logo, false]);
  });
});

it("a title whose answer names another origin is still the title of its Details page", () => {
  const view = page("detail", bare);
  view.show({ ...named, metadata_origin: { provider_id: "addon:1", connection_id: 7 } });
  expect([view.logo(), view.incoming()?.replacesTitle]).toEqual([null, true]);
});

it("another title on Home fades in as before", () => {
  const view = page("hero", bare);
  view.show({ ...named, identity: { ...named.identity, id: "other" }, title: "other" });
  expect([view.title(), view.incoming()?.replacesTitle]).toEqual(["film", false]);
  view.settle("logo");
  expect([view.title(), view.logo(), view.current()?.replacesTitle]).toEqual(["other", named.logo, false]);
});
