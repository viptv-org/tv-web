import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { pauseClock } from '../preview/pause-clock';

const state=(page:Page)=>page.locator('html');
async function press(page:Page,...keys:string[]){for(const key of keys)await page.keyboard.press(key);}
async function useRenderer(page: Page, renderer: string) {
  if (renderer === "canvas") await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
      return type.includes("webgl") ? null : original.apply(this, [type, ...args] as any);
    } as typeof original;
  });
}
async function fixture(page:Page,baseURL:string,extraRows=0,renderer="webgl"){
  await useRenderer(page, renderer);
  const backend=await installRemoteBackend(page,baseURL,{navigation:['home','movie','library','profiles']});
  const home=backend.bootstrap().home!;
  home.rows=[{...home.rows[0],id:'continue',cards:backend.cards},
    {...home.rows[0],id:'favorites',title:'My List',cards:backend.cards},
    {...home.rows[0],id:'short-row',title:'Short row',cards:backend.cards.slice(0,2)},
    ...Array.from({length:extraRows},(_,i)=>({...home.rows[0],id:`extra-${i}`,title:`extra-${i}`,cards:backend.cards}))];
  await page.goto('/tv/?focusdebug=1');await expect(state(page)).toHaveAttribute('data-tv-ready','true');
  await press(page,'ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:0:0:/);
}

test('vertical Home navigation restores each row and returning from the hero keeps its selection',async({page,baseURL})=>{
  await fixture(page,baseURL!);
  await press(page,...Array(5).fill('ArrowRight'));await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:5:0:/);
  await press(page,'ArrowDown',...Array(3).fill('ArrowRight'));await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:3:1:/);
  await press(page,'ArrowUp');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:5:0:/);
  await press(page,'ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:3:1:/);
  await press(page,'ArrowDown','ArrowRight');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:1:2:/);
  await press(page,'ArrowUp');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:3:1:/);
  await press(page,'ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:1:2:/);
  await press(page,'ArrowUp','ArrowUp','ArrowUp');await expect(state(page)).toHaveAttribute('data-tv-focus',/^hero:/);
  await press(page,'ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:5:0:/);
});

test('top navigation does not move Continue Watching or overwrite its selection',async({page,baseURL})=>{
  await fixture(page,baseURL!);
  await press(page,...Array(5).fill('ArrowRight'));
  const offset=()=>page.evaluate(()=>{
    let x:number|undefined;
    function walk(n:any){if(n.props.w===424&&n.props.h===238&&n.texture?.props?.src?.includes('a5729872fdf6d97950dabed6371ef4d6.jpg'))x=n.absX;n.children?.forEach(walk);}
    walk((window as any).__viptvRenderer.stage.root);return x;
  });
  const before=await offset();expect(before).toBeDefined();expect(before!).toBeLessThan(0);
  await press(page,'Escape');await expect(state(page)).toHaveAttribute('data-tv-focus',/^nav:/);
  for(const key of ['ArrowRight','ArrowRight','ArrowRight','ArrowLeft','ArrowLeft','ArrowLeft']){
    await press(page,key);expect(await offset()).toBeCloseTo(before!,2);
  }
  await press(page,'ArrowDown','ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:5:0:/);
  expect(await offset()).toBeCloseTo(before!,2);
});


for(const renderer of ['webgl','canvas']) test(`${renderer}: a recycled shelf restores its horizontal position before it scrolls back into view`,async({page,baseURL})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});await page.clock.install();
  await fixture(page,baseURL!,2,renderer);await page.clock.runFor(500);
  if(renderer==='canvas')await expect(state(page)).toHaveAttribute('data-renderer-backend','canvas');
  await pauseClock(page);
  await press(page,...Array(5).fill('ArrowRight'));await page.clock.runFor(250);
  const position=()=>page.evaluate(()=>{
    let x:number|undefined;function walk(n:any){if(n.props.w===424&&n.props.h===238&&n.texture?.props?.src?.includes('a5729872fdf6d97950dabed6371ef4d6.jpg'))x=n.absX;n.children?.forEach(walk);}
    walk((window as any).__viptvRenderer.stage.root);return x;
  });
  const before=await position();expect(before).toBeDefined();
  for(const key of ['ArrowDown','ArrowDown','ArrowDown','ArrowUp','ArrowUp','ArrowUp']){await press(page,key);await page.clock.runFor(80);}
  await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:5:0:/);
  expect(await position()).toBeCloseTo(before!,2);
});

test('a page that partly repeats a Home row leaves the focus, the scroll and the loaded cards alone',async({page,baseURL})=>{
  const backend=await installRemoteBackend(page,baseURL!,{navigation:['home','movie','library','profiles']});
  const list=Array.from({length:30},(_,i)=>{const art=backend.cards[i%backend.cards.length];return {...art,identity:{...art.identity,id:`listed-${i}`},title:`Listed ${i}`,logo:null};});
  const home=backend.bootstrap().home!;
  home.rows=[{...home.rows[0],id:'popular',title:'Popular',cards:list.slice(0,12),next_cursor:'12',browse:{target:'Discover',query:[{id:'type',values:['movie']},{id:'catalog',values:['popular']}]}}];
  const asked:string[]=[];let answer!:()=>void;const held=new Promise<void>(done=>{answer=done;});
  await page.route('**/api/discover?**',async route=>{
    const skip=Number(new URL(route.request().url()).searchParams.get('skip')),start=Math.floor(skip/20)*20;asked.push(String(skip));
    await held;await route.fulfill({json:{cards:list.slice(start,start+20),next_cursor:start+20<list.length?String(start+20):null,complete:start+20>=list.length}});
  });
  await page.goto('/tv/?focusdebug=1');await expect(state(page)).toHaveAttribute('data-tv-ready','true');
  await press(page,'ArrowDown');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:0:0:/);
  await press(page,...Array(9).fill('ArrowRight'));await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:9:0:/);
  await expect.poll(()=>asked).toEqual(['12']);
  const tiles=()=>page.evaluate(()=>{
    const found:number[]=[];
    (function walk(n:any){if(n.isRenderable&&n.texture?.props?.src&&n.props.w===256&&n.props.h===383)found.push(Math.round(n.absX));n.children?.forEach(walk);})((window as any).__viptvRenderer.stage.root);
    return [...new Set(found)].sort((a,b)=>a-b);
  });
  const onScreen=async()=>(await tiles()).filter(x=>x>-256&&x<1824);
  await expect.poll(async()=>(await onScreen()).length).toBe(7);
  const before=await onScreen();
  await page.screenshot({path:test.info().outputPath('waiting.png')});
  answer();
  await expect.poll(async()=>Math.max(...await tiles())).toBeGreaterThan(before[6]);
  await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:9:0:/);
  expect(await onScreen()).toEqual(before);
  await page.screenshot({path:test.info().outputPath('landed.png')});
  for(let column=9;column<29;column++){
    await press(page,'ArrowRight');await expect(state(page)).toHaveAttribute('data-tv-focus',new RegExp(`^rows:${column+1}:0:`));
  }
  await press(page,'ArrowRight');await expect(state(page)).toHaveAttribute('data-tv-focus',/^rows:29:0:/);
  expect(asked).toEqual(['12','20']);
});

for (const renderer of ['webgl','canvas']) test(`${renderer}: Home navigation never waits for idle card preparation`, async ({page, baseURL}) => {
  await page.addInitScript(() => { window.requestIdleCallback = () => 1; });
  await fixture(page, baseURL!, 3, renderer);
  await expect(state(page)).toHaveAttribute('data-renderer-backend', renderer);
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', ...Array(5).fill('ArrowRight'));
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^rows:5:3:/);
  const visible = () => page.evaluate(() => {
    const posters: number[] = [];
    function walk(n: any) {
      if (n.worldAlpha > .9 && n.props.w === 256 && n.props.h === 383 &&
          n.texture?.props?.src && n.absX >= 95 && n.absX < 1824) posters.push(n.absX);
      n.children?.forEach(walk);
    }
    walk((window as any).__viptvRenderer.stage.root);
    return new Set(posters).size;
  });
  await expect.poll(visible).toBeGreaterThanOrEqual(5);
  await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp');
  await expect(state(page)).toHaveAttribute('data-tv-focus', /^rows:0:0:/);
});

test("reuses rendered button states through a burst and hides them while a menu is open", async ({page, baseURL}) => {
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const draw = proto.drawElements;
    (window as any).sceneDraws = 0;
    proto.drawElements = function(...args) {
      (window as any).sceneDraws++;
      return draw.apply(this, args);
    };
  });
  await installRemoteBackend(page, baseURL!, {navigation: ["search","home","movie","series","live","profiles"]});
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-startup", "ready");
  const nav = page.locator("#tv-nav-layer");
  const hero = page.locator("#tv-action-layer");
  const selected = (layer: typeof nav) => layer.evaluate(el =>
    [...el.children].flatMap((child, index) => getComputedStyle(child).opacity === "1" ? [index] : []));
  await expect(nav).toHaveCount(1);
  await expect(hero).toHaveCount(1);
  await expect.poll(() => selected(hero)).toEqual([0]);
  await expect(page.locator("#app canvas")).toHaveCount(1);
  await page.locator("#app").evaluate(el => el.style.transform = "scale(.96)");
  await expect.poll(() => selected(hero)).toEqual([]);
  await page.locator("#app").evaluate(el => el.style.transform = "");
  await expect.poll(() => selected(hero)).toEqual([0]);
  await press(page, "ArrowUp");
  await expect.poll(() => selected(nav)).toEqual([1]);
  expect(await selected(hero)).toEqual([]);
  const frames = () => page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await frames();
  const before = await page.evaluate(() => (window as any).sceneDraws);
  for (const index of [2, 3, 2, 1, 0, 1]) {
    const current = (await selected(nav))[0];
    await page.keyboard.press(index > current ? "ArrowRight" : "ArrowLeft");
    await frames();
    expect(await selected(nav)).toEqual([index]);
  }
  await press(page, "ArrowDown", "ArrowRight", "ArrowRight");
  await frames();
  expect(await selected(hero)).toEqual([2]);
  expect(await selected(nav)).toEqual([]);
  expect(await page.evaluate(() => (window as any).sceneDraws)).toBe(before);
  await press(page, "ContextMenu");
  await expect(state(page)).not.toHaveAttribute("data-tv-overlay", "");
  expect(await selected(nav)).toEqual([]);
  expect(await selected(hero)).toEqual([]);
  await press(page, "Escape");
  await expect.poll(() => selected(hero)).toEqual([2]);
  await press(page, "ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:/);
  await expect.poll(() => page.locator('#tv-action-layer canvas[style*="opacity: 1"]').count()).toBe(0);
});

test("unavailable focus textures leave the original WebGL controls usable", async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const read = proto.readPixels;
    (window as any).failedReads = 0;
    proto.readPixels = function(...args: Parameters<typeof read>) {
      if (args[2] > 500 && (args[3] === 56 || args[3] === 76)) {
        (window as any).failedReads++;
        throw new Error("Readback unavailable");
      }
      return read.apply(this, args);
    };
  });
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect.poll(() => page.evaluate(() => (window as any).failedReads)).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#tv-nav-layer, #tv-action-layer")).toHaveCount(0);
  await press(page, "ArrowUp", "ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^nav:2:/);
  await expect.poll(() => page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>("#app > canvas")!.getContext("webgl")!;
    return [gl.getParameter(gl.FRAMEBUFFER_BINDING), ...gl.getParameter(gl.VIEWPORT)];
  })).toEqual([null, 0, 0, 1920, 1080]);
  await press(page, "ArrowDown", "ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^hero:0:0:1:/);
});

test("fractional letterboxing keeps focus on the original drawing surface", async ({page, baseURL}) => {
  await page.setViewportSize({width:1540,height:754});
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-startup", "ready");
  const menu = page.locator("#tv-nav-layer, #tv-action-layer");
  await expect.poll(() => page.evaluate(() => performance.now())).toBeGreaterThan(1200);
  await press(page, "ArrowUp", "ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^nav:2:/);
  await expect(menu).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    let count = 0;
    const visit = (n:any) => {
      if (n.absY === 38 && n.props.h === 56 && n.isRenderable && n.worldAlpha > 0 &&
          n.texture?.props?.src?.includes("data-radius")) count++;
      n.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return count;
  })).toBe(1);
});

test("the prepared focus layer stays behind a pending best-source launch", async ({page, baseURL}) => {
  const fixture = await installRemoteBackend(page, baseURL!, {media: true});
  await page.route("**/api/profiles/*/viewing-action", route => route.fulfill({
    json: {card: fixture.card, label:"Play", resume:false, source_selection:"best"},
  }));
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/streams", async route => {
    await held;
    await route.fallback().catch(() => {});
  });
  await page.goto("/tv/?focusdebug=1");
  const projected = page.locator('#tv-action-layer canvas[style*="opacity: 1"]');
  await expect(projected).toHaveCount(1);
  try {
    const request = page.waitForRequest("**/api/streams");
    await page.keyboard.press("Enter");
    await request;
    await expect(state(page)).toHaveAttribute("data-tv-source-preparing", "true");
    await expect(projected).toHaveCount(0);
    await page.keyboard.press("Escape");
  } finally { release(); }
  await expect(projected).toHaveCount(1);
});

test("a quick Down and Up keeps focus attached to the moving hero row", async ({page, baseURL}) => {
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.clock.install();
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?focusdebug=1");
  const projected = page.locator('#tv-action-layer canvas[style*="opacity: 1"]');
  await expect(projected).toHaveCount(1);
  await pauseClock(page);
  await press(page, "ArrowDown");
  await page.clock.runFor(90);
  await press(page, "ArrowUp");
  const values: { y: number; projected: boolean }[] = [];
  for (let step=0;step<24;step++) {
    await page.clock.runFor(16);
    values.push(await page.evaluate(() => {
      let y: number | undefined;
      function walk(n: any) {
        if (n.props.w === 1920 && n.props.h === 824) y = n.absY;
        n.children?.forEach(walk);
      }
      walk((window as any).__viptvRenderer.stage.root);
      if (y === undefined) throw Error("Hero row missing");
      return {y, projected: !!document.querySelector('#tv-action-layer canvas[style*="opacity: 1"]')};
    }));
  }
  expect(values.some(sample => sample.y < -1)).toBe(true);
  expect(values.filter(sample => sample.y < 0 && sample.projected)).toEqual([]);
  expect(values[values.length-1]).toEqual({y:0, projected:true});
});

for (const renderer of ["webgl", "canvas"]) test(`${renderer}: crossing the wide rail reuses only three shelves`, async ({page, baseURL}) => {
  await fixture(page, baseURL!, 4, renderer);
  const labels = () => page.evaluate(() => {
    const rows: { title: string; y: number }[] = [];
    function walk(n: any) {
      if (["Continue Watching", "My List", "Short row"].includes(n.viptvText) || /^extra-/.test(n.viptvText || "")) {
        if (n.props.fontSize === 30) rows.push({title:n.viptvText, y:n.absY});
      }
      n.children?.forEach(walk);
    }
    walk((window as any).__viptvRenderer.stage.root);
    return rows.sort((a,b) => a.y - b.y).map(row => row.title);
  });
  const wide = ["Continue Watching", "My List", "Short row"];
  await expect.poll(labels).toEqual(wide);
  for (let i = 0; i < 2; i++) {
    await press(page, "ArrowDown", "ArrowDown", "ArrowDown");
    await expect.poll(labels).toEqual(["Short row", "extra-0", "extra-1"]);
    await press(page, "ArrowUp", "ArrowUp", "ArrowUp");
    await expect.poll(labels).toEqual(wide);
  }
});

for (const renderer of ["webgl", "canvas"]) test(`${renderer}: poster title and subtitle follow focus across repeated row changes`, async ({page, baseURL}) => {
  await useRenderer(page, renderer);
  const backend = await installRemoteBackend(page, baseURL!);
  const home = backend.bootstrap().home!;
  home.rows = Array.from({length: 6}, (_, row) => ({
    ...home.rows[0], id: row ? `row-${row}` : "continue", title: `Shelf ${row}`,
    cards: backend.cards.slice(0, 10).map((card, i) => ({
      ...card, title: `Name ${row}.${i}`, subtitle: `Subtitle ${row}.${i}`,
    })),
  }));
  await page.goto("/tv/?focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  const visible = () => page.evaluate(() => {
    const labels: {text: string; x: number; y: number}[] = [];
    const visit = (n: any) => {
      if (n.worldAlpha > .99 && n.isRenderable && n.absY > 980 && n.absY < 1060 &&
          /^(Name|Subtitle) /.test(n.viptvText ?? "")) {
        labels.push({text: n.viptvText, x: Math.round(n.absX), y: Math.round(n.absY)});
      }
      n.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return labels.sort((a,b) => a.y - b.y);
  });
  const check = async (row: number, col: number) => {
    await expect.poll(visible).toEqual([
      {text: `Name ${row}.${col}`, x: 96, y: 994},
      {text: `Subtitle ${row}.${col}`, x: 96, y: 1027},
    ]);
  };
  await press(page, "ArrowDown", "ArrowDown", "ArrowRight", "ArrowRight");
  await check(1, 2);
  await press(page, "ArrowLeft");
  await check(1, 1);
  await press(page, "ArrowDown", "ArrowDown", "ArrowDown");
  await check(4, 0);
  await press(page, "ArrowUp", "ArrowUp", "ArrowUp");
  await check(1, 1);
});

test("Canvas retries a failed caption upload without retaining the previous poster's pixels", async ({page, baseURL}) => {
  await page.setViewportSize({width: 1920, height: 1080});
  await page.emulateMedia({reducedMotion: "reduce"});
  await useRenderer(page, "canvas");
  const backend = await installRemoteBackend(page, baseURL!);
  const home = backend.bootstrap().home!;
  home.rows = [{
    ...home.rows[0], id: "posts", cards: backend.cards.slice(0, 10).map((card, i) => ({
      ...card, title: i === 0 ? "First title" : "Other " + i, subtitle: "Metadata",
    })),
  }];
  await page.goto("/tv/?focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await press(page, "ArrowDown");
  const titlePixels = (title: string) => page.evaluate(title => {
    const { renderList } = (window as any).__viptvRenderer.stage;
    if (!renderList.some((node: any) => node.viptvText === title && node.textureLoaded &&
      Math.round(node.absX) === 96 && Math.round(node.absY) === 994)) return 0;
    const context = document.querySelector<HTMLCanvasElement>("#app > canvas")!.getContext("2d")!;
    const rgba = context.getImageData(96, 991, 248, 34).data;
    let hash = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      // Transparent pixels expose the unblended glyph edges until the shelf background arrives.
      if (rgba[i + 3] !== 255) return 0;
      hash = (hash + (i % 97 + 1) * Math.max(0, rgba[i] - 80)) >>> 0;
    }
    return hash;
  }, title);
  const original = () => titlePixels("First title");
  const other = () => titlePixels("Other 1");
  await expect.poll(original).toBeGreaterThan(0);
  const first = await original();
  await page.evaluate(() => {
    const manager = (window as any).__viptvRenderer.stage.txManager;
    const upload = manager.uploadTexture;
    manager.uploadTexture = function (texture: any) {
      const src = texture.props?.src;
      if (src?.__physPx && src.height === 29) {
        manager.uploadTexture = upload;
        (window as any).missedCaption = true;
        texture.setState("failed", new Error("Caption allocation failed"));
        return false;
      }
      return upload.apply(this, arguments);
    };
  });
  await press(page, "ArrowRight");
  await expect.poll(() => page.evaluate(() => (window as any).missedCaption)).toBe(true);
  await expect.poll(async () => {
    const value = await other();
    return value > 0 && value !== first;
  }).toBe(true);
  const recovered = await other();
  await press(page, "ArrowLeft");
  await expect.poll(original).toBe(first);
  await press(page, "ArrowRight");
  await expect.poll(other).toBe(recovered);
});

test("a focus strip with solid fills but no glyphs leaves the live controls in place", async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const read = proto.readPixels;
    (window as any).blankStrips = 0;
    proto.readPixels = function(...args: Parameters<typeof read>) {
      read.apply(this, args);
      if (args[2] <= 500 || !(args[3] === 56 || args[3] === 76)) return;
      (window as any).blankStrips++;
      const pixels = args[6] as Uint8Array;
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = pixels[i + 1] = pixels[i + 2] = args[3] === 56 ? 33 : 244;
        pixels[i + 3] = 255;
      }
    };
  });
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect.poll(() => page.evaluate(() => (window as any).blankStrips)).toBeGreaterThanOrEqual(2);
  await expect(page.locator("#tv-nav-layer,#tv-action-layer")).toHaveCount(0);
  await press(page, "ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^hero:0:0:1:/);
});

for (const renderer of ["webgl", "canvas"]) test(`${renderer}: late texture pressure cancels a prepared focus strip`, async ({page, baseURL}) => {
  await page.addInitScript(() => {
    const pending: (() => void)[] = [];
    (window as any).idleWork = pending;
    window.requestIdleCallback = cb => pending.push(() => cb({didTimeout:false, timeRemaining:() => 50}));
  });
  await useRenderer(page, renderer);
  await installRemoteBackend(page, baseURL!);
  await page.goto("/tv/?platform=vizio&focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-startup", "ready");
  await page.evaluate(() => {
    const r = (window as any).__viptvRenderer;
    const raw = r.rawRenderer ?? r;
    const create = raw.createNode;
    const info = raw.memoryInfo;
    const probe = (window as any).probe = {prepared: 0, checked: 0};
    raw.createNode = function(props: any) {
      if (!props.parent && props.w === 1920 && props.h === 1080 && props.color === 0) probe.prepared++;
      return create.apply(this, arguments);
    };
    raw.memoryInfo = function() {
      const stats = info.apply(this, arguments);
      if (!probe.prepared) return stats;
      probe.checked++;
      return {...stats, memUsed: stats.targetThreshold - 1};
    };
  });
  const spin = () => page.evaluate(() => {
    (window as any).idleWork.splice(0).forEach((job: any) => job());
    return (window as any).probe;
  });
  await expect.poll(async () => (await spin()).prepared).toBeGreaterThan(0);
  // Run the queued draws too. A second preparation can see pressure before the first draw starts.
  await page.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      (window as any).idleWork.splice(0).forEach((job: any) => job());
    }
  });
  expect((await spin()).checked).toBeGreaterThan(0);
  await expect(page.locator("#tv-nav-layer,#tv-action-layer")).toHaveCount(0);
  await press(page, "ArrowUp","ArrowRight");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^nav:2:/);
});

for (const renderer of ["webgl", "canvas"]) for (const length of [2, 12])
  test(`${renderer}: the first idle pass restores the visible end after a ${length}-card row`, async ({page, baseURL}) => {
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.clock.install();
  await useRenderer(page, renderer);
  const backend = await installRemoteBackend(page, baseURL!);
  const home = backend.bootstrap().home!;
  home.rows = Array.from({length: 7}, (_, row) => ({
    ...home.rows[0], id: `group${row}`, title: `Group ${row}`,
    cards: Array.from({length: row === 4 ? length : 12}, (_, i) => {
      const card = backend.cards[i % backend.cards.length];
      return {...card, title: `Name ${row}.${i}`, poster: (card.poster ?? card.landscape) + `?shelf=${row}-${i}`};
    }),
  }));
  await page.goto("/tv/?focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await pauseClock(page);
  await press(page, "ArrowDown", "ArrowDown", ...Array(11).fill("ArrowRight"));
  await page.clock.runFor(500);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:11:1:/);
  await press(page, "ArrowDown", "ArrowDown");
  await page.clock.runFor(550);
  await page.evaluate(() => {
    const idle: (() => void)[] = [];
    (window as any).held = idle;
    window.requestIdleCallback = cb => idle.push(() => cb({ didTimeout: false, timeRemaining: () => 12 }));
  });
  await press(page, "ArrowUp");
  await page.clock.runFor(40);
  const prepared = await page.evaluate(() => {
    const held = (window as any).held.splice(0);
    held.forEach((run: () => void) => run());
    const columns = new Set<number>();
    const visit = (node: any) => {
      const src = node.texture?.props?.src;
      const match = typeof src === "string" && /shelf=1-(\d+)/.exec(src);
      if (match && node.props.w === 256) columns.add(Number(match[1]));
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return {turns: held.length, columns: [...columns]};
  });
  expect(prepared.turns).toBeGreaterThan(0);
  const expected = renderer === "webgl" ? [5,6,7,8,9,10,11] : Array.from({length: 12}, (_, i) => i);
  expect(prepared.columns.sort((a,b) => a - b)).toEqual(expected);
  await press(page, "ArrowUp", "ArrowLeft");
  await page.clock.runFor(250);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:10:1:/);
  const labels = await page.evaluate(() => {
    const names: string[] = [];
    const visit = (node: any) => {
      if (node.isRenderable && node.worldAlpha > .99 && node.absY > 980 && node.viptvText?.startsWith("Name "))
        names.push(node.viptvText);
      node.children?.forEach(visit);
    };
    visit((window as any).__viptvRenderer.stage.root);
    return names;
  });
  expect(labels).toEqual(["Name 1.10"]);
});

test("Canvas binds the restored viewport and preloads on a vertical press that beats idle preparation", async ({page, baseURL}) => {
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.clock.install();
  await useRenderer(page, "canvas");
  const backend = await installRemoteBackend(page, baseURL!);
  const home = backend.bootstrap().home!;
  home.rows = Array.from({length: 4}, (_, row) => ({
    ...home.rows[0], id: row ? "posters-" + row : "continue", title: "Shelf " + row,
    cards: Array.from({length: row === 3 ? 36 : 12}, (_, i) => {
      const card = backend.cards[i % backend.cards.length];
      const art = (card.poster ?? card.landscape) + `?shelf=${row}-${i}`;
      return { ...card, title: `Name ${row}.${i}`, poster: art, landscape: art,
        identity: { ...card.identity, id: `slot-${row}-${i}` } };
    }),
  }));
  const slots = () => page.evaluate(() => {
    const cards: { id: number; row: number; column: number; visible: boolean }[] = [];
    function walk(node: any) {
      const src = node.texture?.props?.src;
      const match = typeof src === "string" && /shelf=(\d+)-(\d+)/.exec(src);
      if (match && node.props.w === (match[1] === "0" ? 424 : 256))
        cards.push({ id: node.id, row: Number(match[1]), column: Number(match[2]), visible: node.isRenderable && node.worldAlpha > 0 });
      node.children?.forEach(walk);
    }
    walk((window as any).__viptvRenderer.stage.root);
    return cards;
  });
  const bound = async (row: number) => (await slots()).filter(card => card.row === row)
    .map(card => card.column).sort((a,b) => a - b);
  const ids = async () => (await slots()).map(card => card.id).sort((a,b) => a - b);
  const all = Array.from({length: 12}, (_, i) => i);
  await page.goto("/tv/?focusdebug=1");
  await expect(state(page)).toHaveAttribute("data-tv-ready", "true");
  await expect.poll(ids).toHaveLength(36);
  const initial = await ids();
  await pauseClock(page);
  await press(page, "ArrowDown", ...Array(11).fill("ArrowRight"));
  await page.clock.runFor(420);
  await page.evaluate(() => { window.requestIdleCallback = () => 1; });
  const move = async (key: string) => {
    for (let i = 0; i < 3; i++) {
      await press(page, key);
      await page.clock.runFor(64);
    }
  };
  await move("ArrowDown");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:0:3:/);
  expect(await bound(3)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(await ids()).toEqual(initial);
  expect((await slots()).some(card => card.row === 0 && card.visible)).toBe(false);
  await press(page, ...Array(11).fill("ArrowRight"));
  await page.clock.runFor(320);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:11:3:/);
  expect(await bound(3)).toEqual(all.map(i => i + 9));
  await press(page, "ArrowUp", "ArrowDown", "ArrowRight");
  await page.clock.runFor(64);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:12:3:/);
  expect(await bound(3)).toEqual(all.map(i => i + 10));
  expect(await ids()).toEqual(initial);
  await move("ArrowUp");
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:11:0:/);
  expect(await bound(0)).toEqual([7, 8, 9, 10, 11]);
  expect(await ids()).toEqual(initial);
  expect((await slots()).some(card => card.row === 3 && card.visible)).toBe(false);
  await press(page, "ArrowLeft");
  await page.clock.runFor(320);
  await expect(state(page)).toHaveAttribute("data-tv-focus", /^rows:10:0:/);
  expect(await bound(0)).toEqual(all);
  expect(await ids()).toEqual(initial);
  await expect.poll(async () => {
    await page.clock.runFor(64);
    return page.evaluate(() => {
      const { stage } = (window as any).__viptvRenderer;
      return !stage.hasSceneUpdates() && !stage.txManager.hasPendingLoads();
    });
  }).toBe(true);
  const idle = await page.evaluateHandle(() => {
    const ctx = document.querySelector<HTMLCanvasElement>("#app > canvas")!.getContext("2d")!;
    const clear = ctx.clearRect;
    let paints = 0;
    ctx.clearRect = (...args) => { paints++; clear.apply(ctx, args); };
    return () => { ctx.clearRect = clear; return paints; };
  });
  await page.clock.runFor(750);
  expect(await idle.evaluate(stop => stop())).toBe(0);
  await press(page, "Enter");
  await expect.poll(() => backend.requests.find(request => request.path.startsWith("/api/meta/"))?.path)
    .toBe("/api/meta/movie/slot-0-10");
});
