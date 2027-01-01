import { createRoot, createSignal } from "solid-js";
import { afterEach, expect, it, vi } from "vitest";
import { createPlayerChrome } from "../../src/tv-solid/remote/player-chrome";

const disposals: (() => void)[] = [];
afterEach(() => {
  disposals.splice(0).forEach(dispose => dispose());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  return createRoot(dispose => {
    disposals.push(dispose);
    const [choice, setChoice] = createSignal(0);
    const [seek, setSeek] = createSignal<number>();
    const [skip, setSkip] = createSignal("Skip intro");
    const [mode, setMode] = createSignal<"fit" | "fill">("fit");
    const [tracks, setTracks] = createSignal(true);
    const [pausing, setPausing] = createSignal(true);
    const [blocked, setBlocked] = createSignal(false);
    const [playing, setPlaying] = createSignal(true);
    const [live, setLive] = createSignal(false);
    const [next, setNext] = createSignal(true);
    const visibility = vi.fn();
    const chrome = createPlayerChrome({
      screen: () => "player", overlay: () => undefined, choice, setChoice, seek, setSeek, live,
      setShowControls: visibility, playing, canSeek: () => !live(), canPause: pausing,
      canEpisodes: () => true, canTracks: tracks, canChangeSource: () => true,
      canAspect: () => true, aspectMode: mode, nextAvailable: next, segment: skip,
      skipEnabled: () => true, skipText: skip, seekBusy: blocked, pauseRequested: () => false,
      loading: () => false, error: () => "",
    });
    return {chrome, visibility, choice, setChoice, setPausing, setBlocked, setMode, setNext, setTracks, setPlaying, setLive, setSkip, dispose};
  });
}

it("returns to the exact same tool and hit layouts on reversals including the fixed actions", () => {
  const {chrome, setChoice} = setup();
  const timeline = chrome.buttonBounds();
  chrome.setTimelineFocused(false);
  const states = Array.from({length: 7}, (_, index) => {
    setChoice(index);
    const bounds = chrome.buttonBounds(), tools = chrome.tools();
    expect(bounds.slice(1)).toEqual(tools.map(({x,width}) => ({x,width})));
    expect(bounds[index].width).toBe([162,194,282,168,132,240,228][index]);
    expect(bounds.slice(-2)).toEqual([{ x: 1344, width: 240 }, { x: 1596, width: 228 }]);
    return {bounds,tools};
  });
  for (const index of [5,4,3,2,1,0,1,0,1,2,3,4,5,6]) {
    setChoice(index);
    expect(chrome.tools()).toBe(states[index].tools);
    expect(chrome.buttonBounds()).toBe(states[index].bounds);
  }
  chrome.setTimelineFocused(true);
  expect(chrome.buttonBounds()).toBe(timeline);
});

it("invalidates positions and labels as the lease, aspect setting and skip window change", () => {
  const {chrome, setChoice, setMode, setSkip, setTracks, setNext, setLive, choice} = setup();
  chrome.setTimelineFocused(false);
  setChoice(4);
  expect(chrome.tools()[3].label).toBe("Fit");
  setChoice(6);
  setMode("fill");
  setChoice(4);
  expect(chrome.tools()[3]).toMatchObject({id:"aspect",label:"Fill",icon:"fill"});
  setChoice(6);
  setSkip("Skip recap");
  expect(chrome.tools()[5].label).toBe("Skip recap");
  setSkip("");
  expect(choice()).toBe(5);
  expect(chrome.buttonBounds()[5]).toEqual({ x: 1584, width: 240 });
  setNext(false);
  setTracks(false);
  setChoice(2);
  expect(chrome.tools()[1]).toMatchObject({id:"sources", x:264, width:168});
  setLive(true);
  expect(chrome.tools().map(tool => tool.id)).toEqual(["sources"]);
  expect(chrome.buttonBounds()).toEqual([{x:96,width:168}]);
});

it("holds one deadline for repeated key activity and hides five seconds after the final key", () => {
  vi.useFakeTimers();
  const timeout = vi.fn(globalThis.setTimeout);
  vi.stubGlobal("setTimeout", timeout);
  const {chrome, visibility} = setup();
  const count = timeout.mock.calls.length;
  for (let i=0; i<30; i++) {
    vi.advanceTimersByTime(110);
    chrome.hideControls();
  }
  expect(timeout.mock.calls.length).toBe(count);
  vi.advanceTimersByTime(4999);
  expect(visibility).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(visibility).toHaveBeenCalledExactlyOnceWith(false);
});

it("rearms after buffering and cancels both explicit and disposed deadlines", () => {
  vi.useFakeTimers();
  const {chrome, visibility, setPlaying, dispose} = setup();
  chrome.hideControls();
  vi.advanceTimersByTime(2100);
  setPlaying(false);
  vi.advanceTimersByTime(4000);
  expect(visibility).not.toHaveBeenCalled();
  setPlaying(true);
  vi.advanceTimersByTime(1);
  expect(visibility).toHaveBeenCalledExactlyOnceWith(false);
  chrome.hideControls();
  chrome.cancelHide();
  vi.advanceTimersByTime(6000);
  chrome.hideControls();
  dispose();
  vi.advanceTimersByTime(6000);
  expect(visibility).toHaveBeenCalledTimes(1);
});

it("retains warmed layouts when a capability change leaves every button unchanged", () => {
  const {chrome, setChoice, setPausing} = setup();
  chrome.setTimelineFocused(false);
  setChoice(2);
  const tools = chrome.tools(), bounds = chrome.buttonBounds();
  setChoice(3);
  setPausing(false);
  setChoice(2);
  expect(chrome.tools()).toBe(tools);
  expect(chrome.buttonBounds()).toBe(bounds);
});

for (const jump of [-3600000, 3600000]) it(`keeps playback idle time independent of a ${jump}ms clock correction`, () => {
  vi.useFakeTimers();
  const {chrome, visibility} = setup();
  vi.advanceTimersByTime(4000);
  chrome.hideControls();
  vi.setSystemTime(Date.now() + jump);
  vi.advanceTimersByTime(4999);
  expect(visibility).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(visibility).toHaveBeenCalledExactlyOnceWith(false);
});

it("keeps controls up while seeking and ignores stale activity after disposal", () => {
  vi.useFakeTimers();
  const {chrome, visibility, setBlocked, dispose} = setup();
  vi.advanceTimersByTime(2000);
  setBlocked(true);
  vi.advanceTimersByTime(4000);
  expect(visibility).not.toHaveBeenCalled();
  setBlocked(false);
  vi.advanceTimersByTime(1);
  expect(visibility).toHaveBeenCalledExactlyOnceWith(false);
  dispose();
  chrome.hideControls();
  expect(vi.getTimerCount()).toBe(0);
});
