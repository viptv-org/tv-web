import { expect, type Page } from "@playwright/test";

type PauseClockOptions = {
  settle?: number;
  include?: string | string[];
  exclude?: string | string[];
};

function patterns(value?: string | string[]) {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

async function pendingTextures(page: Page, include: string[], exclude: string[]) {
  return page.evaluate(({ include, exclude }) => {
    const pending: string[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.renderState === 8) {
        const texture = node.texture;
        const src = texture?.props?.src;
        const selected = typeof src === "string" && src &&
          (include.length === 0 || include.some(value => src.includes(value))) &&
          !exclude.some(value => src.includes(value));
        const ready = texture?.state === "loaded" && node.contentReady !== false;
        if (selected && !ready && texture.state !== "failed") pending.push(src);
      }
      node.children?.forEach(visit);
    };
    const exposed = (window as any).__viptvRenderer;
    if (exposed) visit(exposed.stage.root);
    return pending;
  }, { include, exclude });
}

async function drawnFrame(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => {
    const exposed = (window as any).__viptvRenderer;
    const renderer = exposed?.rawRenderer ?? exposed;
    if (!renderer) {
      requestAnimationFrame(() => resolve());
      return;
    }
    if (typeof renderer.once === "function") renderer.once("frameTick", () => { void Promise.resolve().then(resolve); });
    else requestAnimationFrame(() => resolve());
    const target = typeof exposed?.requestRender === "function" ? exposed : renderer;
    if (typeof target?.requestRender === "function") target.requestRender();
    else renderer.stage?.requestRender?.();
  }));
}

export async function pauseClock(page: Page, options: PauseClockOptions = {}) {
  const include = patterns(options.include), exclude = patterns(options.exclude);
  await expect.poll(() => pendingTextures(page, include, exclude)).toEqual([]);
  await drawnFrame(page);
  for (let attempt = 0; ; attempt++) {
    try {
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
      break;
    } catch (error) {
      if (attempt >= 4 || !/past/.test(String(error))) throw error;
    }
  }
  if (options.settle) await page.clock.runFor(options.settle);
}
