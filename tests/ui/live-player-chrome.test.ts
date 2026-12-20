import { createRoot, createSignal } from "solid-js";
import { expect, it } from "vitest";
import { createPlayerChrome } from "../../src/tv-solid/remote/player-chrome";

function chrome(canTracks: boolean, canChangeSource = true) {
  const [choice, setChoice] = createSignal(0);
  const [seek, setSeek] = createSignal<number | undefined>(undefined);
  return createPlayerChrome({
    screen: () => "player", overlay: () => undefined, choice, setChoice, seek, setSeek, setShowControls: () => {},
    live: () => true,
    canPause: () => false, canSeek: () => false, canEpisodes: () => false,
    canTracks: () => canTracks, canChangeSource: () => canChangeSource,
    nextAvailable: () => false, segment: () => undefined, skipEnabled: () => false,
    skipText: () => "", seekBusy: () => false, pauseRequested: () => false,
    loading: () => false, error: () => "", playing: () => true,
  });
}

it("omits empty Audio & subtitles on live and keeps Source first", () => {
  createRoot((dispose) => {
    const tools = chrome(false).tools();
    expect(tools.map((tool) => tool.id)).toEqual(["sources"]);
    expect(tools[0].x).toBe(96);
    dispose();
  });
});

it("orders live controls as Audio & subtitles then Source when tracks exist", () => {
  createRoot((dispose) => {
    expect(chrome(true).tools().map((tool) => tool.id)).toEqual(["tracks", "sources"]);
    dispose();
  });
});
