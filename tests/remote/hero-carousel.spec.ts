import { premiereBackdrop } from './hero-geometry';
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { installRemoteBackend } from '../preview/remote-backend';
import { pauseClock } from '../preview/pause-clock';
import type { Card } from '../../src/tv-solid/remote/types';
import { expectTvReady } from './startup-ready';

const {PNG} = createRequire(import.meta.url)('pngjs');
const colors = [[180,40,50],[50,160,60],[40,70,180],[160,90,20],[130,50,170]];
function png(rgb: number[], width=192, height=108) {
  const value = new PNG({width,height});
  for (let i=0;i<value.data.length;i+=4) value.data.set([...rgb,255],i);
  return PNG.sync.write(value);
}
async function logoBounds(page: Page) {
  const image = PNG.sync.read(await page.locator('#app canvas').screenshot());
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(let y=250;y<550;y++) for(let x=0;x<420;x++) {
    const offset=(y*image.width+x)*4;
    if(image.data[offset]>220&&image.data[offset+1]<80&&image.data[offset+2]>220) {
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
    }
  }
  return Number.isFinite(left)?{left,top,right,bottom}:undefined;
}
async function saverScene(page: Page) {
  return page.evaluate(() => {
    const boxes: {x:number;y:number;w:number;h:number}[] = [];
    const texts: {text:string;font:string;size:number;alpha:number}[] = [];
    function walk(node: any) {
      if (node.props.w === 480 && node.props.h === 220)
        boxes.push({x:node.absX,y:node.absY,w:node.props.w,h:node.props.h});
      const text = node.viptvText ?? node.props?.text;
      if (typeof text === 'string' && text.length && node.worldAlpha > .01)
        texts.push({text,font:String(node.props.fontFamily ?? ''),size:Number(node.props.fontSize ?? 0),alpha:node.worldAlpha});
      node.children?.forEach(walk);
    }
    walk((window as any).__viptvRenderer.stage.root);
    return {boxes,texts};
  });
}
async function blackPixels(page: Page) {
  const image = PNG.sync.read(await page.locator('#app canvas').screenshot());
  let pure = 0;
  for (let offset = 0; offset < image.data.length; offset += 4)
    if (image.data[offset] === 0 && image.data[offset+1] === 0 && image.data[offset+2] === 0) pure++;
  const corner = (x: number, y: number) => {
    const offset = (y * image.width + x) * 4;
    return [...image.data.subarray(offset, offset+3)];
  };
  return {
    ratio: pure / (image.width * image.height),
    corners: [corner(0,0),corner(image.width-1,0),corner(0,image.height-1),corner(image.width-1,image.height-1)],
  };
}
const html = (page: Page) => page.locator('html');
const scene = (page: Page) => page.evaluate(backdrop => {
  const images: {id:number;index:number;x:number;y:number;alpha:number}[] = [], titles: string[] = [], copy: string[] = [];
  const tiles: {index:number;x:number;y:number;w:number;h:number}[] = [];
  const walls: {x:number;y:number;w:number;h:number}[] = [];
  function walk(node: any) {
    const src = node.texture?.props?.src;
    if (typeof src === 'string' && /\/carousel\/\d+\.png/.test(src) && node.props.w===backdrop.w && node.props.h===backdrop.h)
      images.push({id:node.id,index:Number(/\/carousel\/(\d+)\.png/.exec(src)![1]),x:node.absX,y:node.absY,alpha:node.worldAlpha});
    if (typeof src === 'string' && /\/carousel\/\d+\.png/.test(src) && ((node.props.w===164 && node.props.h===92) || (node.props.w===148 && node.props.h===84)))
      tiles.push({index:Number(/\/carousel\/(\d+)\.png/.exec(src)![1]),x:node.absX,y:node.absY,w:node.props.w,h:node.props.h});
    // The saver's welcome wall is the full-frame tv-artwork texture; the home
    // ambient band above is a different height and is not part of the wall.
    if (typeof src === 'string' && src.includes('/tv-artwork/') && node.props.w===1920 && node.props.h===1080 && node.worldAlpha>.5)
      walls.push({x:node.absX,y:node.absY,w:node.props.w,h:node.props.h});
    const text = node.viptvText ?? node.props?.text;
    if (node.worldAlpha>.99 && /^Featured \d$/.test(text??'')) titles.push(text);
    if (node.worldAlpha>.99 && /^Description \d$/.test(text??'')) copy.push(text);
    node.children?.forEach(walk);
  }
  walk((window as any).__viptvRenderer.stage.root);
  return {images,tiles,walls,titles,copy,started:document.documentElement.dataset.tvHeroCycle,now:performance.now(),saver:document.documentElement.dataset.tvSaver};
}, premiereBackdrop);
async function setup(page: Page, origin: string, canvas: boolean, options: {
  saver?: boolean; reduced?: boolean; logos?: boolean; holdIndex?: number;
} = {}) {
  const { saver = false, reduced = false, logos = false, holdIndex } = options;
  await page.emulateMedia({reducedMotion:'no-preference'}); await page.clock.install();
  if (canvas) await page.addInitScript(() => {
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this: HTMLCanvasElement,type:string,...args:any[]){return type.includes('webgl')?null:original.apply(this,[type,...args] as any);} as typeof original;
  });
  const fixture=await installRemoteBackend(page,origin);
  await page.route('**/fixture/*',route=>route.fulfill({body:png([20,30,50]),contentType:'image/png'}));
  const bootstrap={...fixture.bootstrap(),clearlogo_image_supported:logos};
  const cards:Card[]=colors.map((_,index)=>({...fixture.card,identity:{kind:'movie',id:`carousel-${index}`,ids:[]},
    title:`Featured ${index}`,description:logos?`Description ${index}`:fixture.card.description,
    logo:logos?`https://images.metahub.space/logo/medium/tt1330${index}/img`:null,poster:null,
    landscape:`${origin}/carousel/${index}.png`,progress:null,
    view:{saved:false,progress:null},badges:[]}));
  bootstrap.home!.hero=cards[0];bootstrap.home!.featured=cards;bootstrap.home!.rows=[];
  bootstrap.preferences!.display!.screen_saver_minutes=saver?1:0;
  bootstrap.preferences!.display!.reduce_motion=reduced?'on':'follow';
  await page.route('**/api/bootstrap',route=>route.fulfill({json:bootstrap}));
  await page.route('**/api/images/clearlogo/v1/tt1330*.png',route=>{
    return route.fulfill({body:png([255,0,255],192,108),contentType:'image/png'});
  });
  // A preview can request the next slide's URL before the first rotation.
  const waiting = new Set<number>();
  let release!: () => void;
  const gate = new Promise<void>(resolve => release = resolve);
  await page.route('**/carousel/*.png',async route=>{
    const index=Number(/\/carousel\/(\d+)\.png/.exec(route.request().url())![1]);
    if (index === holdIndex) { waiting.add(index); await gate; }
    await route.fulfill({body:png(colors[index]),contentType:'image/png'}).catch(()=>{});
  });
  const actions:{id:string;restart:boolean}[]=[],details:string[]=[],saved:string[]=[];
  await page.route('**/api/profiles/*/viewing-action',route=>{
    const body=route.request().postDataJSON(),card=body.card as Card;actions.push({id:card.identity.id,restart:body.restart});
    return route.fulfill({json:{card,label:'Play',resume:false,source_selection:'ask'}});
  });
  await page.route('**/api/meta/**',route=>{
    const id=decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!);details.push(id);
    return route.fulfill({json:{item:cards.find(card=>card.identity.id===id)??cards[0],episodes:[],seasons:[],recommendations:[]}});
  });
  await page.route('**/api/profiles/*/library',route=>{
    if(route.request().method()==='PUT')saved.push(route.request().postDataJSON().card.identity.id);
    return route.fulfill({json:{saved:true,cards:[],complete:true}});
  });
  await page.route('**/api/streams',route=>route.fulfill({json:{streams:[]}}));
  await page.goto('/tv/?focusdebug=1');
  await expectTvReady(page);
  await expect(html(page)).toHaveAttribute('data-renderer-backend',canvas?'canvas':'webgl');
  if(logos) await expect.poll(async()=>(await logoBounds(page))!==undefined).toBe(true);
  else await expect.poll(async()=>(await scene(page)).titles).toContain('Featured 0');
  await pauseClock(page, { settle: 400, exclude: holdIndex === undefined ? undefined : `/carousel/${holdIndex}.png` });
  return {cards, actions, details, saved, waiting, requests: fixture.requests, release};
}
async function tick(page: Page) {
  await expect.poll(async()=>{await page.clock.runFor(16);return (await scene(page)).started;}).not.toBe('');
  const state=await scene(page);expect(state.started).not.toBe('');
  await page.clock.fastForward(Math.max(1,Math.ceil(9000-(state.now-Number(state.started)))+1));
}
async function title(page: Page,index: number) {
  await expect.poll(async()=>{await page.clock.runFor(16);return (await scene(page)).titles;}).toContain(`Featured ${index}`);
}
for(const canvas of [false,true]) {
  const mode=canvas?'Canvas':'WebGL';
  test(`the fill follows an unchanged active index when more thumbnails arrive (${mode})`, async ({page, baseURL}) => {
    await page.emulateMedia({reducedMotion: 'no-preference'});
    if (canvas) await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: any[]) {
        return type.includes('webgl') ? null : get.apply(this, [type, ...args] as any);
      } as typeof get;
    });
    const fixture = await installRemoteBackend(page, baseURL!);
    const home = fixture.bootstrap().home!;
    const featured = home.featured.slice(0, 3);
    home.featured = featured.slice(0, 2);
    home.complete = false;
    let release!: () => void;
    const refresh = new Promise<void>(resolve => release = resolve);
    await page.route('**/api/profiles/*/home', async route => {
      await refresh;
      await route.fulfill({json: {...home, featured, complete: true, revision: 2}});
    });
    const fill = page.locator('#tv-hero-progress');
    await page.goto('/tv/?focusdebug=1');
    await expectTvReady(page);
    try {
      await expect(fill).toBeVisible();
      expect((await fill.boundingBox())!.x).toBeCloseTo(1505, 0);
    } finally { release(); }
    await expect.poll(async () => (await fill.boundingBox())?.x).toBeCloseTo(1343, 0);
  });

  test(`featured countdown follows the active thumbnail and retires behind menus (${mode})`, async ({page, baseURL}) => {
    await page.setViewportSize({width:1536, height:960});
    const f = await setup(page, baseURL!, canvas);
    const fill = page.locator('#tv-hero-progress');
    try {
      await page.clock.runFor(400);
      for (const index of [0, 1]) {
        if (index) {
          await tick(page);
          await title(page, index);
          await page.clock.runFor(500);
        }
        await expect(fill).toHaveCount(1);
        const rect = await page.locator('#app > canvas').boundingBox();
        const geometry = await fill.evaluate(el => {
          const motion = el.getAnimations()[0];
          motion.pause();
          const duration = Number(motion.effect!.getTiming().duration);
          motion.currentTime = 0;
          const {x, y, width, height} = el.getBoundingClientRect();
          motion.currentTime = duration / 2;
          const half = el.getBoundingClientRect().width;
          motion.currentTime = duration;
          const end = el.getBoundingClientRect().width;
          motion.play();
          return {x, y, width, height, half, end};
        });
        const active = (await scene(page)).tiles.find(tile => tile.w === 164);
        expect(active).toMatchObject({index, x: 1012 + 162 * index, y: 651, h: 92});
        const scale = rect!.width / 1920;
        expect(Math.abs(geometry.x - rect!.x - (1019 + 162 * index) * scale)).toBeLessThan(.1);
        expect(Math.abs(geometry.y - rect!.y - 737 * scale)).toBeLessThan(.1);
        expect(geometry.height).toBeCloseTo(5 * scale, 1);
        expect(geometry.width).toBeGreaterThan(geometry.half);
        expect(geometry.half).toBeCloseTo((geometry.width + geometry.end) / 2, 1);
        expect(geometry.end).toBeCloseTo(6 * scale, 1);
      }
      await page.keyboard.press('ContextMenu');
      await page.clock.runFor(400);
      await expect(html(page)).not.toHaveAttribute('data-tv-overlay','');
      await expect(fill).toHaveCount(0);
    } finally { f.release(); }
  });

  test(`featured wraps without moving hero artwork (${mode})`,async({page,baseURL},info)=>{
    const f=await setup(page,baseURL!,canvas);
    try {
      await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
      const frames:unknown[]=[];
      for(let index=1;index<=5;index++) {
        await tick(page);await title(page,index%5);await page.clock.runFor(60);
        const moving=await scene(page),incoming=moving.images.find(image=>image.index===index%5&&image.alpha>0)!;
        frames.push(moving);writeFileSync(info.outputPath('scroll-frames.json'),JSON.stringify(frames,null,2));
        expect(incoming).toBeTruthy();
        for (const image of moving.images) {
          expect(image.x).toBeCloseTo(premiereBackdrop.x, 0);
          expect(image.y).toBeCloseTo(premiereBackdrop.y, 0);
        }
        expect(moving.images).toHaveLength(2);
        if(index===1){await page.keyboard.press('ArrowRight');await page.clock.runFor(16);expect((await scene(page)).images.find(image=>image.index===1&&image.alpha>.05)?.x).toBeCloseTo(premiereBackdrop.x,0);}
        await page.clock.runFor(450);expect((await scene(page)).images).toHaveLength(1);
        await expect(html(page)).toHaveAttribute('data-tv-focus',/^hero:0:0:2:/);
      }
      await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
      expect((await scene(page)).started).toBe('');await page.clock.fastForward(60000);expect((await scene(page)).titles).toContain('Featured 0');
      await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));});
      await title(page,0);await page.clock.runFor(450);await page.keyboard.press('ContextMenu');
      await expect(html(page)).not.toHaveAttribute('data-tv-overlay','');await page.clock.fastForward(30000);
      expect((await scene(page)).started).toBe('');expect((await scene(page)).titles).toContain('Featured 0');
      expect(f.actions).toEqual([]);writeFileSync(info.outputPath('scroll-frames.json'),JSON.stringify(frames,null,2));
      await page.screenshot({path:info.outputPath('wrapped-hero.png')});
    }finally{f.release();}
  });
  test(`Home clearlogo stays anchored while its featured image changes (${mode})`,async({page,baseURL},info)=>{
    const f=await setup(page, baseURL!, canvas, { logos: true });
    try {
      await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
      const before=await logoBounds(page);expect(before).toBeDefined();
      const initial=(await scene(page)).started;
      await tick(page);
      await expect.poll(async()=>(await scene(page)).started).not.toBe(initial);
      await expect.poll(async()=>{await page.clock.runFor(16);return (await scene(page)).copy;}).toContain('Description 1');
      await page.clock.runFor(200);
      await expect.poll(async()=>await logoBounds(page)).toBeDefined();
      const after=await logoBounds(page);expect(after).toBeDefined();
      writeFileSync(info.outputPath('clearlogo-bounds.json'),JSON.stringify({before,after},null,2));
      for(const key of ['left','top','right','bottom'] as const) expect(Math.abs(after![key]-before![key])).toBeLessThanOrEqual(3);
    }finally{f.release();}
  });
  for(const action of ['play','save','info','hold','menu']) test(`pending incoming title cannot steal ${action} from the shown hero (${mode})`,async({page,baseURL})=>{
    const f = await setup(page, baseURL!, canvas, { holdIndex: 1 });
    try {
      await tick(page);
      await expect.poll(async () => {
        await page.clock.runFor(16);
        const current = await scene(page);
        return f.waiting.has(1) && current.images.some(image => image.index === 1 && image.alpha === 0) &&
          current.images.some(image => image.index === 0 && image.alpha > .99) && current.titles.includes('Featured 0');
      }).toBe(true);
      if(action==='save')await page.keyboard.press('ArrowRight');
      if(action==='info'){await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');}
      if(action==='menu')await page.keyboard.press('ContextMenu');
      else if(action==='hold'){await page.keyboard.down('Enter');await page.clock.runFor(701);await page.keyboard.up('Enter');}
      else await page.keyboard.press('Enter');
      await page.clock.runFor(50);
      if(action==='save')await expect.poll(()=>f.saved).toEqual(['carousel-0']);
      else if(action==='info')await expect.poll(()=>f.details).toContain('carousel-0');
      else if(action==='menu'){await expect(html(page)).not.toHaveAttribute('data-tv-overlay','');expect((await scene(page)).titles).toContain('Featured 0');}
      else await expect.poll(()=>f.actions[0]?.id).toBe('carousel-0');
      f.release();await page.clock.runFor(500);expect(f.actions.some(value=>value.id==='carousel-1')).toBe(false);expect(f.details).not.toContain('carousel-1');expect(f.saved).not.toContain('carousel-1');
    }finally{f.release();}
  });
  for(const reduced of [false,true]) test(`OLED saver stays pure black, moves its showcase and consumes wake input, reduced=${reduced} (${mode})`,async({page,baseURL},info)=>{
    const f=await setup(page, baseURL!, canvas, { saver: true, reduced });
    try {
      if (reduced) await expect(page.locator('#tv-hero-progress')).toHaveCount(0);
      await page.clock.fastForward(60000);await expect(html(page)).toHaveAttribute('data-tv-saver','true');
      await expect(page.locator('#tv-hero-progress')).toHaveCount(0);
      await page.clock.runFor(500);
      const pixels=await blackPixels(page);
      expect(pixels.ratio).toBeGreaterThan(.85);
      for(const corner of pixels.corners) expect(corner).toEqual([0,0,0]);
      const before=await saverScene(page);
      expect(before.boxes).toHaveLength(1);
      expect(before.texts.some(value=>/^\d{1,2}:\d{2} (AM|PM)$/.test(value.text))).toBe(true);
      expect(before.texts.some(value=>value.text.includes('VIPTV'))).toBe(true);
      writeFileSync(info.outputPath('idle-saver.json'),JSON.stringify(before,null,2));
      if(reduced) {
        await page.clock.runFor(3000);
        const still=await saverScene(page);
        expect({x:still.boxes[0].x,y:still.boxes[0].y}).toEqual({x:before.boxes[0].x,y:before.boxes[0].y});
        await page.clock.runFor(8000);
        const moved=await saverScene(page);
        expect({x:moved.boxes[0].x,y:moved.boxes[0].y}).not.toEqual({x:before.boxes[0].x,y:before.boxes[0].y});
        const titles=(state:typeof before)=>state.texts.map(value=>value.text).filter(value=>/^Featured \d$/.test(value));
        expect(titles(moved)).not.toEqual(titles(before));
        await page.screenshot({path:info.outputPath('idle-oled.png')});
        // A hardware text event is a wake key, not input for the page behind.
        expect(await page.evaluate(()=>{
          const event=Object.assign(new Event('viptvtextinput',{cancelable:true}),{inputType:'insertText',data:'q'});
          window.dispatchEvent(event);return event.defaultPrevented;
        })).toBe(true);
      } else {
        await page.clock.runFor(2000);
        const moved=await saverScene(page);
        expect(Math.max(Math.abs(moved.boxes[0].x-before.boxes[0].x),Math.abs(moved.boxes[0].y-before.boxes[0].y))).toBeGreaterThan(10);
        await page.screenshot({path:info.outputPath('idle-oled.png')});
        await page.keyboard.press('Enter');
      }
      await expect(html(page)).toHaveAttribute('data-tv-saver','false');await page.clock.runFor(100);
      expect(f.actions).toEqual([]);expect(f.details).toEqual([]);
    }finally{f.release();}
  });
  test(`Welcome Enter wakes the OLED saver without opening pairing (${mode})`,async({page,baseURL})=>{
    await page.emulateMedia({reducedMotion:'no-preference'});await page.clock.install();
    if(canvas) await page.addInitScript(() => {
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(this: HTMLCanvasElement,type:string,...args:any[]){return type.includes('webgl')?null:original.apply(this,[type,...args] as any);} as typeof original;
    });
    const f=await installRemoteBackend(page,baseURL!,{session:false});
    await page.goto('/tv/?focusdebug=1');
    await expectTvReady(page);
    await expect(html(page)).toHaveAttribute('data-tv-screen','welcome');
    await pauseClock(page, { settle: 400 });
    await page.clock.fastForward(5*60*1000+20000);
    await expect(html(page)).toHaveAttribute('data-tv-saver','true');
    await page.clock.runFor(500);
    const before=await saverScene(page);
    expect(before.boxes).toHaveLength(1);
    expect(before.texts.some(value=>value.text.includes('VIPTV'))).toBe(true);
    await page.keyboard.press('Enter');
    await expect(html(page)).toHaveAttribute('data-tv-saver','false');
    await expect(html(page)).toHaveAttribute('data-tv-screen','welcome');
    await page.clock.runFor(200);
    await expect(html(page)).toHaveAttribute('data-tv-screen','welcome');
    expect(f.requests.some(request=>request.path.includes('pairing'))).toBe(false);
  });
}
