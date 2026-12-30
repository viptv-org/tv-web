import { afterEach, describe, expect, test, vi } from "vitest";
import { Renderer as SourceRenderer } from "../../node_modules/@solidtv/renderer/src/Renderer";
import { Renderer as ShippedRenderer } from "../../node_modules/@solidtv/renderer/dist/src/Renderer";

afterEach(() => vi.useRealTimers());

for (const [copy, Renderer] of [["source", SourceRenderer], ["shipped", ShippedRenderer]] as const) {
  describe(`${copy} WebGL idle checks`, () => {
    function ready() {
      vi.useFakeTimers();
      const canvas = document.createElement("canvas");
      const getError = vi.fn(() => 0);
      const gl = new Proxy({
        drawingBufferWidth: 1920,
        drawingBufferHeight: 1080,
        getParameter: () => 4096,
        getProgramParameter: () => true,
        getExtension: () => null,
        getUniformLocation: () => null,
        isContextLost: () => false,
        getError,
      }, {
        get: (target, key) => Reflect.get(target, key) ?? (() => ({})),
      });
      Object.defineProperty(canvas, "getContext", { value: () => gl });
      const renderer = new Renderer({ canvas, numImageWorkers: 0, targetFPS: 60 });
      vi.advanceTimersByTime(600);
      expect(getError).toHaveBeenCalled();
      getError.mockClear();
      const draw = (ms: number) => {
        renderer.requestRender();
        vi.advanceTimersByTime(ms);
      };
      return { renderer, getError, draw, canvas };
    }

    test("repeated single-frame wakes share checks and still drain on the last idle", () => {
      const { renderer, getError, draw } = ready();
      const idle = vi.fn();
      renderer.on("idle", idle);
      for (let i = 0; i < 4; i++) draw(90);
      expect(idle).toHaveBeenCalledTimes(4);
      expect(getError).not.toHaveBeenCalled();
      vi.advanceTimersByTime(200);
      expect(getError).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(getError).toHaveBeenCalledTimes(1);
      renderer.destroy();
    });

    test("a continuous run of wakes cannot starve OOM reporting or cleanup", () => {
      const { renderer, getError, draw } = ready();
      const outOfMemory = vi.fn(), cleanup = vi.fn();
      renderer.on("outOfMemory", outOfMemory);
      renderer.on("criticalCleanup", cleanup);
      getError.mockReturnValueOnce(0x0505);
      for (let i = 0; i < 6; i++) draw(90);
      expect(outOfMemory).toHaveBeenCalledTimes(1);
      expect(cleanup).toHaveBeenCalledTimes(1);
      renderer.destroy();
    });

    test("an upload drains immediately and retires the preceding idle check", () => {
      const { renderer, getError, draw } = ready();
      draw(30);
      const texture = renderer.createTexture("ColorTexture", { color: 0xff00ffff });
      const node = renderer.createNode({ w: 32, h: 32 });
      node.texture = texture;
      node.parent = renderer.root;
      const outOfMemory = vi.fn();
      renderer.on("outOfMemory", outOfMemory);
      getError.mockReturnValueOnce(0x0505);
      vi.advanceTimersByTime(80);
      expect(texture.state).toBe("loaded");
      expect(outOfMemory).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(500);
      expect(getError).toHaveBeenCalledTimes(2);
      renderer.destroy();
    });

    test("critical memory pressure bypasses the quiet period", () => {
      const { renderer, getError, draw } = ready();
      renderer.setOptions({ textureMemory: { criticalThreshold: 1, baselineMemoryAllocation: 100 } });
      draw(60);
      expect(getError).toHaveBeenCalledTimes(1);
      renderer.destroy();
    });

    test("a wake into sustained animation defers the pending drain until idle", () => {
      const { renderer, getError, draw } = ready();
      const node = renderer.createNode({ w: 32, h: 32 });
      node.parent = renderer.root;
      draw(50);
      node.animate({ x: 400 }, { duration: 350 }).start();
      vi.advanceTimersByTime(240);
      expect(node.x).toBeGreaterThan(0);
      expect(node.x).toBeLessThan(400);
      expect(getError).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400);
      expect(node.x).toBe(400);
      expect(getError).toHaveBeenCalledTimes(1);
      renderer.destroy();
    });

    test("a paused animation still drains the preceding idle work", () => {
      const { renderer, getError, draw } = ready();
      const node = renderer.createNode({ w: 32, h: 32 });
      node.parent = renderer.root;
      draw(50);
      node.animate({ x: 400 }, { duration: 500 }).start();
      vi.advanceTimersByTime(250);
      renderer.pause({ immediate: true });
      vi.advanceTimersByTime(450);
      expect(renderer.isPaused).toBe(true);
      expect(getError).toHaveBeenCalledTimes(1);
      renderer.destroy();
    });

    test.each(["destroy", "loss"])("no delayed GL access after %s", action => {
      const { renderer, getError, draw, canvas } = ready();
      draw(60);
      if (action === "destroy") renderer.destroy();
      else canvas.dispatchEvent(new Event("webglcontextlost"));
      vi.advanceTimersByTime(1000);
      expect(getError).not.toHaveBeenCalled();
      renderer.destroy();
    });
  });
}
