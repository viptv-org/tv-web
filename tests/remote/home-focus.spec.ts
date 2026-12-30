import { expect, test, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { pauseClock } from '../preview/pause-clock';

const state=(page:Page)=>page.locator('html');
async function press(page:Page,...keys:string[]){for(const key of keys)await page.keyboard.press(key);}
async function fixture(page:Page,baseURL:string,extraRows=0,renderer="webgl"){
  if(renderer==='canvas')await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,type:string,...args:any[]){
      return type.includes('webgl')?null:original.apply(this,[type,...args] as any);
    } as typeof original;
  });
  const backend=await installRemoteBackend(page,baseURL,{navigation:['home','movie','library','profiles']});
  const home=backend.bootstrap().home!;
  home.rows=[{...home.rows[0],id:'continue',cards:backend.cards},
    {...home.rows[0],id:'favorites',title:'My List',cards:backend.cards},
    {...home.rows[0],id:'short-row',title:'Short row',cards:backend.cards.slice(0,2)},
    ...Array.from({length:extraRows},(_,i)=>({...home.rows[0],id:`extra-${i}`,cards:backend.cards}))];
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
      if (args[2] === 1920 && (args[3] === 56 || args[3] === 76)) {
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
