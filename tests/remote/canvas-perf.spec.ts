import { expect, test, type Page } from "@playwright/test";
import { installRemoteBackend } from "../preview/remote-backend";
import { expectTvReady } from "./startup-ready";
import { imagePixels } from "../../src/tv-solid/remote/image-source";

async function forceCanvasBackend(page: Page, ps4 = false) {
  await page.addInitScript((usePs4) => {
    if (usePs4) {
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        get: () => "Mozilla/5.0 (PlayStation 4 12.00) AppleWebKit/605.1.15",
      });
    }
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      return type.includes("webgl")
        ? null
        : original.apply(this, [type, ...args] as never);
    } as typeof original;
  }, ps4);
}

async function openCanvasHome(page: Page, origin: string, ps4 = false) {
  await forceCanvasBackend(page, ps4);
  await installRemoteBackend(page, origin);
  await page.goto("/tv/?focusdebug=1");
  await expectTvReady(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-tv-startup", "ready");
  await expect(html).toHaveAttribute("data-renderer-backend", "canvas");
  await page.waitForFunction(() => {
    const { stage } = (window as any).__viptvRenderer;
    return !stage.hasSceneUpdates() && !stage.txManager.hasPendingLoads() &&
      stage.renderList.some((node: any) =>
        node.viptvText === "Play" && node.textureLoaded && node.worldAlpha > 0,
      );
  });
}

test("Canvas2D alpha fades allocate zero offscreen canvases for white-RGB nodes", async ({
  page,
  baseURL,
}) => {
  await openCanvasHome(page, baseURL!);
  await expect(page.locator("#tv-nav-layer,#tv-action-layer")).toHaveCount(2);

  const stats = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const label = renderer.createTextNode({
      parent: renderer.root,
      x: 120,
      y: 120,
      text: "Fade Perf",
      fontFamily: "Onest700",
      fontSize: 42,
      color: 0xffffffff,
      zIndex: 100001,
    });
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    for (let i = 0; i < 40 && !label.textureLoaded; i++) await frame();
    for (let i = 0; i < 8; i++) {
      renderer.requestRender();
      await frame();
    }

    let createdCanvases = 0;
    const origCreate = document.createElement.bind(document);
    document.createElement = function (tag: string, options?: ElementCreationOptions) {
      if (tag.toLowerCase() === "canvas") createdCanvases++;
      return origCreate(tag, options);
    } as typeof document.createElement;

    try {
      for (const alpha of [0.85, 0.6, 0.35, 0.15, 0.7, 1]) {
        label.alpha = alpha;
        await frame();
        await frame();
      }
    } finally {
      document.createElement = origCreate;
      label.destroy();
    }
    return { createdCanvases };
  });

  expect(stats.createdCanvases).toBe(0);
});

test("Canvas2D moves and removes a translucent tile without repainting distant artwork", async ({
  page,
  baseURL,
}) => {
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const paint = () => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    for (let i = 0; i < 6; i++) {
      renderer.requestRender();
      await paint();
    }
    const ground = renderer.createNode({
      parent: renderer.root, x: 100, y: 930, w: 300, h: 100, color: 0x000000ff, zIndex: 100000,
    });
    const tile = renderer.createNode({
      parent: ground, x: 10, y: 10, w: 80, h: 80, color: 0xffffffff, alpha: 0.5,
      shader: renderer.createShader("rounded", { radius: 20 }),
    });
    await paint();
    const red = (x: number) => ctx.getImageData(x, 980, 1, 1).data[0];
    const initial = red(150);
    let distantImages = 0;
    const drawImage = ctx.drawImage;
    ctx.drawImage = function (image: CanvasImageSource, ...coords: number[]) {
      const top = coords.length === 8 ? coords[5] : coords[1];
      const h = coords.length === 2 ? (image as HTMLCanvasElement).height : coords[coords.length - 1];
      if (top + h < 900) distantImages++;
      drawImage.apply(ctx, [image, ...coords] as Parameters<typeof drawImage>);
    } as typeof drawImage;
    try {
      tile.x = 160;
      await paint();
      const moved = [red(150), red(300)];
      tile.destroy();
      await paint();
      const removed = red(300);
      const unrelated = distantImages;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.dispatchEvent(new Event("contextrestored"));
      await paint();
      const restored = ctx.getImageData(150, 980, 1, 1).data[3];
      return { initial, moved, removed, unrelated, restored };
    } finally {
      ctx.drawImage = drawImage;
      ground.destroy();
    }
  });
  expect(result.initial).toBeGreaterThan(120);
  expect(result.initial).toBeLessThan(135);
  expect(result.moved).toEqual([0, result.initial]);
  expect(result.removed).toBe(0);
  expect(result.unrelated).toBe(0);
  expect(result.restored).toBe(255);
});

const clippedShelf = (width: number) => test(`Canvas2D clips shelf motion without repainting artwork above it at ${width}`, async ({page, baseURL}) => {
  await page.setViewportSize({ width, height: width * 9 / 16 });
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    for (const child of renderer.root.children) child.alpha = 0;
    const ctx = document.querySelector<HTMLCanvasElement>("#app canvas")!.getContext("2d")!;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const ground = renderer.createNode({ parent: renderer.root, w: 1920, h: 1080, color: 0x112233ff });
    const pixels = new ImageData(104, 80);
    pixels.data.fill(255);
    renderer.createNode({ parent: ground, x: 116, y: 120, w: 104, h: 80,
      texture: renderer.createTexture("ImageTexture", { src: pixels }) });
    const marker = renderer.createNode({ parent: ground, x: 332, y: 281, w: 8, h: 72, color: 0xf4f2eeff });
    const viewport = renderer.createNode({ parent: ground, x: 96.25, y: 250.5, w: 220, h: 161, color: 0, clipping: true });
    const collapsed = renderer.createNode({ parent: ground, w: 0, h: 0, clipping: true, color: 0 });
    const hidden = renderer.createNode({ parent: collapsed, x: -400, y: -100, w: 660, h: 500, color: 0xe00000ff });
    const card = renderer.createNode({ parent: viewport, x: -12, y: -180, w: 256, h: 260,
      color: 0xeeeebbcc, shader: renderer.createShader("rounded", { radius: 15 }) });
    for (let i = 0; i < 3; i++) {
      renderer.requestRender();
      await frame();
    }
    const draw = ctx.drawImage;
    const ratio = ctx.canvas.width / 1920;
    const w = Math.ceil(360 * ratio);
    const read = () => ctx.getImageData(0, 0, w, Math.ceil(450 * ratio)).data;
    let unrelated = 0;
    const sample = () => ctx.getImageData(Math.floor(130 * ratio), Math.floor(353 * ratio), 1, 1).data[0];
    const before = sample();
    const initial = read();
    const values: number[] = [];
    let mismatch = false;
    try {
      for (const [top, y] of [[250.5, -118], [275.25, 100], [275.25, -420], [250.5, -180]]) {
        ctx.drawImage = function (...args: Parameters<typeof draw>) {
          unrelated++;
          draw.apply(ctx, args);
        } as typeof draw;
        viewport.y = top;
        card.y = y;
        marker.y = y === -420 ? 340 : 281;
        hidden.x = y === -420 ? -420 : -400;
        await frame();
        ctx.drawImage = draw;
        values.push(sample());
        const partial = read();
        renderer.stage.setClearColor(0);
        renderer.requestRender();
        await frame();
        const full = read();
        mismatch ||= partial.some((value, i) => value !== full[i]);
      }
      const last = read();
      const white = Math.floor(150 * ratio) * w + Math.floor(150 * ratio);
      return { before, values, mismatch, unrelated, white: initial[white * 4], restored: last.every((v,i) => v === initial[i]) };
    } finally {
      ctx.drawImage = draw;
      ground.destroy();
    }
  });
  expect(result.white).toBe(255);
  expect(result.values[0]).toBeGreaterThan(result.before);
  expect(result.values.slice(1)).toEqual([result.before, result.before, result.before]);
  expect(result.restored).toBe(true);
  expect(result.mismatch).toBe(false);
  expect(result.unrelated).toBe(0);
});

for (const width of [1280, 1920, 3840]) clippedShelf(width);
test.describe("high-density shelves", () => {
  test.use({ deviceScaleFactor: 4 });
  clippedShelf(960);
});

test("Canvas2D inserts and retires a layer below stationary artwork during a reversal", async ({
  page,
  baseURL,
}) => {
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    for (const child of renderer.root.children) child.alpha = 0;
    const ctx = document.querySelector<HTMLCanvasElement>("#app canvas")!.getContext("2d")!;
    const pixels = new ImageData(240, 120);
    pixels.data.fill(255);
    const ground = renderer.createNode({
      parent: renderer.root, w: 1920, h: 1080, color: 0x112233ff,
    });
    const tile = renderer.createNode({
      parent: ground, x: 48, y: 38, w: 90, h: 80, color: 0x44bbeeff, alpha: 0,
    });
    const badge = renderer.createNode({
      parent: ground, x: 100, y: 38, w: 38, h: 80, color: 0xff0000ff, zIndex: 1,
    });
    renderer.createNode({
      parent: ground, x: 1500, y: 840, w: 240, h: 120,
      texture: renderer.createTexture("ImageTexture", { src: pixels }),
    });
    const frame = () => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await frame();
    const initial = ctx.getImageData(0, 0, 1920, 1080).data;
    const draw = ctx.drawImage;
    let blits = 0;
    ctx.drawImage = function (...args: Parameters<typeof draw>) {
      blits++;
      draw.apply(ctx, args);
    } as typeof draw;
    try {
      tile.alpha = 1;
      await frame();
      const red = () => ctx.getImageData(120, 60, 1, 1).data[0];
      const front = red();
      badge.zIndex = -1;
      await frame();
      const back = red();
      badge.zIndex = 1;
      const samples = [];
      for (const [x, alpha] of [[48, 1], [190, 0.5], [48, 1], [48, 0]]) {
        tile.x = x;
        tile.alpha = alpha;
        await frame();
        samples.push([ctx.getImageData(70, 60, 1, 1).data[0], ctx.getImageData(210, 60, 1, 1).data[0]]);
      }
      const last = ctx.getImageData(0, 0, 1920, 1080).data;
      return { blits, samples, front, back, white: initial[(860 * 1920 + 1600) * 4], mismatch: last.some((v, i) => v !== initial[i]) };
    } finally {
      ctx.drawImage = draw;
      ground.destroy();
    }
  });
  expect(result.white).toBe(255);
  expect(result.front).toBe(255);
  expect(result.back).toBe(68);
  expect(result.samples[0]).toEqual([68, 17]);
  expect(result.samples[1][0]).toBe(17);
  expect(result.samples[1][1]).toBeGreaterThan(17);
  expect(result.samples[2]).toEqual(result.samples[0]);
  expect(result.samples[3]).toEqual([17, 17]);
  expect(result.mismatch).toBe(false);
  expect(result.blits).toBe(0);
});

test("Canvas2D restores rounded edges after a small overlapping label retires", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    delete (CanvasRenderingContext2D.prototype as { roundRect?: unknown }).roundRect;
  });
  await openCanvasHome(page, baseURL!);
  const changed = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const ctx = document.querySelector<HTMLCanvasElement>("#app canvas")!.getContext("2d")!;
    const frame = () => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const ground = renderer.createNode({
      parent: renderer.root, x: 90, y: 650, w: 300, h: 120, color: 0x111113ff, zIndex: 100000,
    });
    renderer.createNode({
      parent: ground, x: 6, y: 12, w: 248, h: 76, color: 0xf4f2eeff,
      shader: renderer.createShader("rounded", { radius: 38 }),
    });
    await frame();
    const pixels = () => ctx.getImageData(90, 650, 300, 120).data;
    const initial = pixels();
    const label = renderer.createNode({
      parent: ground, x: 66, y: 36, w: 210, h: 28, color: 0x000000ff,
    });
    await frame();
    label.destroy();
    await frame();
    const last = pixels();
    ground.destroy();
    return last.some((v, i) => v !== initial[i]);
  });
  expect(changed).toBe(false);
});

test("Canvas2D settles the source checkmark on its first visible paint at fractional scale", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1540, height: 754 });
  await openCanvasHome(page, baseURL!);
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-tv-sources", "8");
  const checkmark = await page.waitForFunction(() => {
    const { stage } = (window as any).__viptvRenderer;
    if (stage.hasSceneUpdates() || stage.txManager.hasPendingLoads()) return;
    return stage.renderList.find((n: any) => n.props.w === 20 && n.props.h === 20 && n.textureLoaded && n.absX > 1700);
  });
  const result = await checkmark.evaluate(async (node: any) => {
    const renderer = (window as any).__viptvRenderer;
    const canvas = document.querySelector<HTMLCanvasElement>("#app canvas")!;
    const ctx = canvas.getContext("2d")!;
    const scale = renderer.stage.pixelRatio;
    const check = () => ctx.getImageData(
      Math.round(node.absX * scale), Math.round(node.absY * scale),
      Math.round(node.props.w * scale), Math.round(node.props.h * scale),
    ).data;
    const first = check();
    for (let i = 0; i < 4; i++) {
      renderer.stage.setClearColor(0);
      renderer.requestRender();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    const last = check();
    return { visible: first.some((v, i) => i % 4 === 0 && v > 200), stable: first.every((v, i) => v === last[i]) };
  });
  expect(result).toEqual({ visible: true, stable: true });
});

test("Canvas2D draws a full row of fractional SVGs identically before and after caching", async ({page, baseURL}) => {
  await page.setViewportSize({ width: 1540, height: 754 });
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const ctx = document.querySelector<HTMLCanvasElement>("#app canvas")!.getContext("2d")!;
    const ratio = renderer.stage.pixelRatio;
    for (const child of renderer.root.children) child.alpha = 0;
    const create = document.createElement;
    const surfaces: HTMLCanvasElement[] = [];
    const frame = () => new Promise<void>(resolve => {
      renderer.once("frameTick", () => { void Promise.resolve().then(resolve); });
      renderer.requestRender();
    });
    const row = renderer.createNode({ parent: renderer.root, x: 160, y: 240, w: 256, h: 64,
      alpha: 0, color: 0x111113ff, zIndex: 100000 });
    try {
      const icons = Array.from({length: 8}, (_, i) => {
        const src = "data:image/svg+xml," + encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" id="mark-${i}"><path d="M2 8L9 16L18 3" fill="none" stroke="#f4f2ee" stroke-width="2"/></svg>`,
        );
        return renderer.createNode({ parent: row, x: 5 + i * 32, y: 20, w: 20, h: 20,
          textureOptions: {preload: true}, texture: renderer.createTexture("ImageTexture", {src, type: "svg", w: 20, h: 20}) });
      });
      for (let i = 0; i < 90 && !icons.every(node => node.textureLoaded); i++) await frame();
      if (!icons.every(node => node.textureLoaded)) throw Error("SVGs did not load");
      const read = () => icons.map(node => ctx.getImageData(Math.round(node.absX * ratio), Math.round(node.absY * ratio),
        Math.round(20 * ratio), Math.round(20 * ratio)).data);
      document.createElement = function (tag: string, options?: ElementCreationOptions) {
        const element = create.call(document, tag, options);
        if (element instanceof HTMLCanvasElement) surfaces.push(element);
        return element;
      } as typeof document.createElement;
      row.alpha = 1;
      await frame();
      const first = read();
      document.createElement = create;
      const size = Math.round(20 * ratio);
      const iconCanvases = surfaces.filter(surface => surface.width === size && surface.height === size).length;
      const samples = first.map(data => ({
        visible: data.some((v, i) => i % 4 === 0 && v > 200),
        stable: true,
      }));
      for (let i = 0; i < 4; i++) {
        renderer.stage.setClearColor(0);
        await frame();
        read().forEach((data, index) => {
          if (data.some((v, i) => v !== first[index][i])) samples[index].stable = false;
        });
      }
      return { samples, iconCanvases };
    } finally {
      document.createElement = create;
      row.destroy();
    }
  });
  expect(result.samples).toEqual(Array(8).fill({ visible: true, stable: true }));
  expect(result.iconCanvases).toBeLessThanOrEqual(3);
});

test("Canvas2D keeps fractional-scale artwork stable across a full repaint", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1540, height: 754 });
  await openCanvasHome(page, baseURL!);
  const changed = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    for (const child of renderer.root.children) child.alpha = 0;
    const src = new ImageData(160, 100);
    for (let i = 0; i < src.data.length; i += 4) {
      src.data[i] = (i & 4) ? 255 : 0;
      src.data[i + 3] = 255;
    }
    const tiles = Array.from({ length: 6 }, (_, i) => renderer.createNode({
      parent: renderer.root, x: 200 + i * 120.5, y: 200.5, w: 98, h: 90, zIndex: 100000,
      shader: renderer.createShader("rounded", { radius: 17 }),
      texture: renderer.createTexture("ImageTexture", { src }),
    }));
    const sample = async (full: boolean) => {
      for (let i = 0; i < 6; i++) {
        if (full) renderer.stage.setClearColor(0);
        renderer.requestRender();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      return ctx.getImageData(140, 139, 490, 65).data;
    };
    const settled = await sample(false);
    const repainted = await sample(true);
    tiles.forEach(tile => tile.destroy());
    return { painted: settled.some(value => value !== 0), mismatch: settled.some((value, i) => value !== repainted[i]) };
  });
  expect(changed.painted).toBe(true);
  expect(changed.mismatch).toBe(false);
});

test("Canvas2D reuses the same Home artwork at shelf and thumbnail sizes", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1540, height: 754 });
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const frame = async (full: boolean) => {
      if (full) renderer.stage.setClearColor(0);
      renderer.requestRender();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    };
    for (let i = 0; i < 10; i++) await frame(true);
    const pixels = () => ctx.getImageData(690, 445, 600, 300).data;
    const first = pixels();
    const create = document.createElement.bind(document);
    let allocated = 0;
    document.createElement = function (tag: string, options?: ElementCreationOptions) {
      if (tag === "canvas") allocated++;
      return create(tag, options);
    } as typeof document.createElement;
    try {
      for (const full of [true, false, true, false]) await frame(full);
      const last = pixels();
      return { allocated, mismatch: first.some((v, i) => v !== last[i]) };
    } finally {
      document.createElement = create;
    }
  });
  expect(result).toEqual({ allocated: 0, mismatch: false });
});

test("Canvas2D reuses backdrop and scrim pixels without changing crossfade colors", async ({
  page,
  baseURL,
}) => {
  await openCanvasHome(page, baseURL!);
  const result = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    for (const child of renderer.root.children) child.alpha = 0;
    const direct = document.createElement("canvas");
    direct.width = 1920;
    direct.height = 738;
    const reference = direct.getContext("2d")!;
    const layers = [192 / 255, 64 / 255, 1].map((alpha, layer) => {
      const src = new ImageData(320, 123);
      for (let i = 0; i < src.data.length; i += 4) {
        src.data[i + layer] = (i / 4) % 256;
        src.data[i + 3] = layer === 2 ? (i % 128) : 255;
      }
      const source = document.createElement("canvas");
      source.width = src.width;
      source.height = src.height;
      source.getContext("2d")!.putImageData(src, 0, 0);
      reference.globalAlpha = alpha;
      reference.drawImage(source, 0, 0, direct.width, direct.height);
      return renderer.createNode({
        parent: renderer.root, w: 1920, h: 738, alpha,
        texture: renderer.createTexture("ImageTexture", { src }),
      });
    });
    const full = async () => {
      renderer.stage.setClearColor(0);
      renderer.requestRender();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    };
    const first = reference.getImageData(0, 0, direct.width, direct.height).data;
    for (let i = 0; i < 6; i++) await full();
    let resampled = 0;
    const drawImage = ctx.drawImage;
    ctx.drawImage = function (image: CanvasImageSource, ...coords: number[]) {
      if ((image as HTMLCanvasElement).width === 320 && coords[coords.length - 2] === 1920)
        resampled++;
      drawImage.apply(ctx, [image, ...coords] as Parameters<typeof drawImage>);
    } as typeof drawImage;
    try {
      await full();
      const last = ctx.getImageData(0, 0, direct.width, direct.height).data;
      const normal = renderer.memoryInfo();
      const cachedResamples = resampled;
      renderer.setOptions({ textureMemory: {
        criticalThreshold: 20 * 1024 * 1024, baselineMemoryAllocation: 0, targetThresholdLevel: 1,
      } });
      await full();
      const limitedResamples = resampled - cachedResamples;
      const limited = ctx.getImageData(0, 0, direct.width, direct.height).data;
      renderer.setOptions({ textureMemory: {
        criticalThreshold: normal.criticalThreshold, baselineMemoryAllocation: normal.baselineMemoryAllocation,
        targetThresholdLevel: normal.targetThreshold / normal.criticalThreshold,
      } });
      await full();
      const bytes = renderer.memoryInfo().memUsed;
      for (const layer of layers) {
        layer.w = 120;
        layer.h = 48;
        layer.shader = renderer.createShader("rounded", { radius: 5 });
      }
      for (let i = 0; i < 5; i++) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      const released = bytes - renderer.memoryInfo().memUsed;
      return {
        cachedResamples, limitedResamples, released,
        mismatch: first.some((v, i) => v !== last[i] || v !== limited[i]),
      };
    } finally {
      ctx.drawImage = drawImage;
      layers.forEach(layer => layer.destroy());
    }
  });
  expect(result.mismatch).toBe(false);
  expect(result.cachedResamples).toBe(1);
  expect(result.limitedResamples).toBe(3);
  expect(result.released).toBeGreaterThan(8 * 1024 * 1024);
});

async function openCanvasShelf(page: Page, origin: string) {
  await openCanvasHome(page, origin);
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction(() => {
    const { stage } = (window as any).__viptvRenderer;
    return !stage.hasSceneUpdates() && !stage.txManager.hasPendingLoads() &&
      stage.renderList.some((node: any) => node.props.w === 1920 && node.props.h === 738);
  });
  return page.evaluateHandle(() => {
    const renderer = (window as any).__viptvRenderer;
    const list = renderer.stage.renderList;
    const original = list.find((n: any) => n.props.w === 1920 && n.props.h === 738);
    const next = list.find((n: any) => n.props.w === 424 && n.props.h === 238 &&
      n.texture?.dimensions?.w < 500 && n.texture !== original.texture);
    const ctx = document.querySelector<HTMLCanvasElement>("#app canvas")!.getContext("2d")!;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const pixels = () => ctx.getImageData(0, 0, 1920, 738).data;
    const fade = () => renderer.createNode({
      parent: original.parent, w: 1920, h: 738, alpha: 0.5,
      texture: next.texture, textureOptions: { resizeMode: { type: "cover" } },
    });
    return { renderer, original, next, ctx, frame, pixels, fade };
  });
}

for (const worker of [true, false]) test(`Canvas2D finishes a backdrop fade ${worker ? "on the image worker" : "without workers"}`, async ({ page, baseURL }) => {
  if (!worker) await page.addInitScript(() => {
    Object.defineProperty(window, "Worker", { configurable: true, value: undefined });
  });
  const shelf = await openCanvasShelf(page, baseURL!);
  const result = await shelf.evaluate(async ({ renderer, original, next, ctx, frame, pixels, fade }, useWorker) => {
    const input = fade();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const transfer = typeof ImageBitmapRenderingContext === "undefined" ? undefined :
      ImageBitmapRenderingContext.prototype.transferFromImageBitmap;
    let prepared: HTMLCanvasElement | OffscreenCanvas | undefined;
    let reused = false;
    if (transfer) {
      ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function (bitmap) {
        transfer.call(this, bitmap);
        if (this.canvas.width === 1920 && this.canvas.height === 738) prepared = this.canvas;
      };
    }
    let mainScales = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D, image: CanvasImageSource, ...coords: number[]
    ) {
      if (this !== ctx && this.canvas.width === 1920 && this.canvas.height === 738 &&
          (image as ImageBitmap).width === next.texture.dimensions.w) mainScales++;
      if (this === ctx && image === prepared) reused = true;
      draw.apply(this, [image, ...coords] as Parameters<typeof draw>);
    } as typeof draw;
    try {
      original.alpha = 0.5;
      await frame();
      await frame();
      for (let i = 0; useWorker && !prepared && i < 60; i++) await frame();
      const blend = pixels();
      original.alpha = 0;
      input.alpha = 1;
      await frame();
      await frame();
      const settled = pixels();
      const scales = mainScales;
      renderer.setOptions({ textureMemory: { criticalThreshold: 20 * 1024 * 1024 } });
      renderer.stage.setClearColor(0);
      renderer.requestRender();
      await frame();
      await frame();
      const direct = pixels();
      return {
        scales, prepared: !!prepared, reused,
        changed: blend.some((v, i) => v !== settled[i]),
        same: direct.every((v, i) => v === settled[i]),
      };
    } finally {
      CanvasRenderingContext2D.prototype.drawImage = draw;
      if (transfer) ImageBitmapRenderingContext.prototype.transferFromImageBitmap = transfer;
      input.destroy();
      original.alpha = 1;
    }
  }, worker);
  expect(result).toEqual({ scales: worker ? 0 : 1, prepared: worker, reused: worker, changed: true, same: true });
});

test("Canvas2D discards a prepared backdrop after focus reverses", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, message: any, transfer: Transferable[]) {
      if (!message?.wideSource) return send.call(this, message, transfer as any);
      (window as any).finishPreparation = () => new Promise<void>(resolve => {
        this.addEventListener("message", function ready(event) {
          if (event.data.id !== message.id) return;
          this.removeEventListener("message", ready);
          resolve();
        });
        send.call(this, message, transfer as any);
      });
    } as typeof send;
  });
  const shelf = await openCanvasShelf(page, baseURL!);
  const result = await shelf.evaluate(async ({ renderer, original, frame, pixels, fade }) => {
    const before = pixels();
    original.alpha = 0.5;
    const input = fade();
    for (let i = 0; i < 40 && !(window as any).finishPreparation; i++) await frame();
    const faded = pixels();
    input.destroy();
    original.alpha = 1;
    await frame();
    await frame();
    const bytes = renderer.memoryInfo().memUsed;
    await (window as any).finishPreparation();
    await frame();
    const last = pixels();
    return {
      changed: faded.some((v, i) => v !== before[i]),
      restored: last.every((v, i) => v === before[i]),
      extraBytes: renderer.memoryInfo().memUsed - bytes,
    };
  });
  expect(result).toEqual({ changed: true, restored: true, extraBytes: 0 });
});

test("native-size Canvas layers do not evict a prepared backdrop", async ({ page, baseURL }) => {
  await openCanvasHome(page, baseURL!);
  const extra = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    for (const child of renderer.root.children) child.alpha = 0;
    renderer.setOptions({ textureMemory: {
      criticalThreshold: 40 * 1024 * 1024, baselineMemoryAllocation: 0, targetThresholdLevel: 1,
    } });
    const add = (src: ImageData) => renderer.createNode({
      parent: renderer.root, w: 1920, h: 738, texture: renderer.createTexture("ImageTexture", { src }),
    });
    const paint = async () => {
      for (let i = 0; i < 3; i++) {
        renderer.stage.setClearColor(0);
        renderer.requestRender();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
      return renderer.memoryInfo().memUsed;
    };
    const backdrop = add(new ImageData(320, 123));
    const before = await paint();
    const native = add(new ImageData(1920, 738));
    const after = await paint();
    native.destroy();
    backdrop.destroy();
    return after - before;
  });
  expect(extra).toBe(1920 * 738 * 4);
});

test("PS4 roundRect fallback without native ctx.roundRect draws rounded corners cleanly", async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => {
    delete (CanvasRenderingContext2D.prototype as { roundRect?: unknown }).roundRect;
    delete (Path2D.prototype as { roundRect?: unknown }).roundRect;
  });
  await openCanvasHome(page, baseURL!, true);

  // PS4 Canvas2D caps the backing canvas to <= 1280x720.
  const canvasDims = await page.locator("#app canvas").evaluate((el) => {
    const rect = (el as HTMLCanvasElement).getBoundingClientRect();
    return {
      w: (el as HTMLCanvasElement).width,
      h: (el as HTMLCanvasElement).height,
      rect: { width: rect.width, height: rect.height },
    };
  });
  expect(canvasDims.w).toBeLessThanOrEqual(1280);
  expect(canvasDims.h).toBeLessThanOrEqual(720);
  // CSS fills the 1080p viewport; only the backing store is downscaled.
  expect(canvasDims.rect.width).toBeGreaterThanOrEqual(1900);
  expect(canvasDims.rect.height).toBeGreaterThanOrEqual(1060);
  expect(await page.evaluate(() => (window as any).__viptvRenderer.stage.options.targetFPS)).toBe(30);

  const corners = await page.evaluate(async () => {
    const renderer = (window as any).__viptvRenderer;
    const backdrop = renderer.createNode({
      parent: renderer.root,
      x: 100,
      y: 100,
      w: 260,
      h: 160,
      color: 0x000000ff,
      zIndex: 100000,
    });
    const card = renderer.createNode({
      parent: renderer.root,
      x: 120,
      y: 120,
      w: 220,
      h: 120,
      color: 0xf4f2eeff,
      shader: renderer.createShader("rounded", { radius: 28 }),
      zIndex: 100001,
    });
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    for (let i = 0; i < 6; i++) await frame();

    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const sx = canvas.width / 1920;
    const sy = canvas.height / 1080;
    const px = (lx: number, ly: number) =>
      ctx.getImageData(Math.round(lx * sx), Math.round(ly * sy), 1, 1).data[0];

    const result = {
      center: px(230, 180),
      outerTopLeftCorner: px(122, 122),
      outerBottomRightCorner: px(338, 238),
      belowCardSpikeCheck: px(338, 250),
    };
    card.destroy();
    backdrop.destroy();
    return result;
  });

  expect(corners.center).toBeGreaterThan(220);
  expect(corners.outerTopLeftCorner).toBeLessThan(30);
  expect(corners.outerBottomRightCorner).toBeLessThan(30);
  expect(corners.belowCardSpikeCheck).toBeLessThan(30);
});

test("Canvas2D home hero bounds redraw rate and wakes cleanly on navigation input", async ({
  page,
  baseURL,
}) => {
  await openCanvasHome(page, baseURL!);
  const drawCalls = await page.evaluate(async () => {
    const canvas = document.querySelector("#app canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    let clears = 0;
    const origClear = ctx.clearRect.bind(ctx);
    ctx.clearRect = function (...args: Parameters<CanvasRenderingContext2D["clearRect"]>) {
      clears++;
      return origClear(...args);
    };
    await new Promise((r) => setTimeout(r, 1000));
    ctx.clearRect = origClear;
    return clears;
  });

  expect(drawCalls).toBeLessThanOrEqual(12);

  await page.keyboard.press("ArrowDown");
  await expect(page.locator("html")).toHaveAttribute("data-tv-focus", /^rows:/);
});

test("renderer loop sleeps during uninterrupted fullscreen playback", async ({ page, baseURL }) => {
  test.setTimeout(60000);
  await forceCanvasBackend(page, true);
  const fixture = await installRemoteBackend(page, baseURL!, { media: true });
  await page.route("**/api/playback/*/segments", route => route.fulfill({ contentType: "application/json", body: '{"segments":[]}' }));
  const html = page.locator("html");
  await page.goto("/tv/?focusdebug=1");
  await expect(html).toHaveAttribute("data-tv-ready", "true");
  await page.keyboard.press("Enter");
  await expect(html).toHaveAttribute("data-tv-sources", "8");
  await page.keyboard.press("Enter");
  await expect(html).toHaveAttribute("data-tv-player-state", "playing", { timeout: 15000 });
  await page.locator("video").evaluate(video => { (video as HTMLVideoElement).loop = true; });
  const paused = () => page.evaluate(() => Boolean((window as any).__viptvRenderer.stage.isLoopPaused));

  await page.keyboard.press("Escape");
  await expect(html).toHaveAttribute("data-tv-player-controls", "false");
  await expect.poll(paused).toBe(true);

  await page.keyboard.press("ArrowUp");
  await expect(html).toHaveAttribute("data-tv-player-controls", "true");
  await expect.poll(paused).toBe(false);

  await page.keyboard.press("Escape");
  await expect(html).toHaveAttribute("data-tv-player-controls", "false");
  await expect.poll(paused).toBe(true);
  await page.keyboard.press("ContextMenu");
  await expect(html).not.toHaveAttribute("data-tv-overlay", "");
  await expect.poll(paused).toBe(false);
  expect(fixture.requests.filter(request => request.path === "/api/playback" && request.method === "POST")).toHaveLength(1);
});

test("imagePixels caps at the Canvas backing resolution", () => {
  const keys = ["window", "document", "navigator"] as const;
  const saved = keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  const setGlobal = (key: string, value: unknown) =>
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  try {
    setGlobal("window", { innerWidth: 3840, innerHeight: 2160 });
    setGlobal("document", { documentElement: { dataset: {} } });
    setGlobal("navigator", { userAgent: "Mozilla/5.0" });
    // The backing canvas never exceeds 1920 wide, so 4K does not double it.
    expect(imagePixels(1920)).toBe(1920);
    setGlobal("document", { documentElement: { dataset: { rendererBackend: "canvas" } } });
    setGlobal("navigator", { userAgent: "Mozilla/5.0 (PlayStation 4 12.00)" });
    expect(imagePixels(1920)).toBe(1280);
    expect(imagePixels(640)).toBe(427);
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete (globalThis as Record<string, unknown>)[key];
    }
  }
  // Node/SSR has no window: request logical pixels unchanged.
  expect(imagePixels(1920)).toBe(1920);
});
