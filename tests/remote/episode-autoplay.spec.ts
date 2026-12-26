import { test, expect, type Page } from '@playwright/test';
import { installRemoteBackend } from '../preview/remote-backend';
import { focusPlayerTool as focusTool, focusSettingsRow } from './navigation-helpers';
import { expectTvReady } from './startup-ready';

const visibleTexts=(page:Page)=>page.evaluate(()=>{
 const values:string[]=[];
 function walk(node:any){if(node.isRenderable&&node.viptvText)values.push(node.viptvText);node.children?.forEach(walk);}
 walk((window as any).__viptvRenderer.stage.root);return values;
});

const renderedBoxes=(page:Page)=>page.evaluate(()=>{
 const boxes:{x:number;y:number;w:number;h:number}[]=[];
 function walk(node:any){if(node.isRenderable)boxes.push({x:node.absX,y:node.absY,w:node.props.w,h:node.props.h});node.children?.forEach(walk);}
 walk((window as any).__viptvRenderer.stage.root);return boxes;
});

async function preferDirectPlay(page: Page) {
 await page.addInitScript(() => {
  const key = 'viptv-device-playback:v1';
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, preferDirectPlay: true }));
 });
}

async function playFirst(page:Page) {
 await page.goto('/tv/?focusdebug=1');
 await expectTvReady(page);
 await page.keyboard.press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','sources');
 await expect(page.locator('html')).toHaveAttribute('data-tv-sources','8');
 await expectTvReady(page);
 await page.keyboard.press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','playing');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
 await expect.poll(()=>page.locator('video').evaluate(v=>(v as HTMLVideoElement).videoWidth)).toBe(160);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toContain('Supplier A');
}

test('prepares the next episode without admission, Next bypasses Ask and never overwrites the manual choice',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await preferDirectPlay(page);
 await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-next-prepared','true');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
 const remembered=await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'));
 expect(remembered).toContain('Supplier A');expect(remembered).not.toContain('stream-0');
 await focusTool(page,'next');
 await page.keyboard.press('Enter');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')[1].body).toMatchObject({
  force_gateway:true,client:{can_play_direct:false},
 });
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
 expect(await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toBe(remembered);
 const nextDiscovery=fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2);
 expect(nextDiscovery).toHaveLength(1);
});

const FOOTNOTES=['Starts automatically. Press any button to cancel.','Nothing plays on its own.'];
const playbackStarts=(fixture:{requests:{path:string;method:string}[]})=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length;
const pressMedia=(page:Page,key:string,keyCode:number)=>page.evaluate(([key,keyCode])=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:key as string,keyCode:keyCode as number,bubbles:true}));},[key,keyCode]);

test('shows the three-second end countdown without a footnote; focus moves keep it and Back dismisses without autoplay',async({page,baseURL},testInfo)=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next',{timeout:15000});
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown',/^[123]$/);
 const texts=await visibleTexts(page);
 expect(texts.some(text=>/^Next episode in [123]$/.test(text))).toBe(true);
 expect(texts).toContain('Keep watching credits');
 for(const footnote of FOOTNOTES)expect(texts).not.toContain(footnote);
 await page.screenshot({path:testInfo.outputPath('next-countdown.png')});
 await page.keyboard.press('ArrowRight');
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown',/^[12]$/);
 await page.keyboard.press('Escape');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown','');
 await page.waitForTimeout(4000);
 expect(playbackStarts(fixture)).toBe(1);
});

test('play/pause cancels the countdown and leaves a manual panel with no footnote',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next',{timeout:15000});
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown',/^[123]$/);
 await pressMedia(page,'MediaPlayPause',179);
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown','');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next');
 await expect.poll(()=>visibleTexts(page)).toContain('Play next episode');
 for(const footnote of FOOTNOTES)expect(await visibleTexts(page)).not.toContain(footnote);
 await page.waitForTimeout(4000);
 expect(playbackStarts(fixture)).toBe(1);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next');
});

test('autoplays the prepared successor after the countdown, through D-pad moves, without a second picker or source discovery',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next',{timeout:15000});
 await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowUp');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length,{timeout:15000}).toBe(2);
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(1);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
});

test('relaunch uses persisted series choice with fresh discovery and a hold explicitly opens the picker',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await playFirst(page);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toContain('Supplier A');
 await page.reload();await expectTvReady(page);
 await page.keyboard.press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-screen','player');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','playing');
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===1).length).toBeGreaterThanOrEqual(2);
 await expectTvReady(page);
 await page.keyboard.down('Enter');await page.waitForTimeout(800);await page.keyboard.up('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','sources');
});

test('a remembered choice with no same-language candidate opens the picker',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,reuseMatch:false});
 await playFirst(page);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toContain('Supplier A');
 await page.reload();await expectTvReady(page);await page.keyboard.press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','sources');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
});

test('standalone Skip intro remains available with hidden controls and preserves paused intent',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await playFirst(page);
 await page.locator('video').evaluate(v=>{(v as HTMLVideoElement).loop=true;});
 await page.waitForTimeout(5300);
 await page.evaluate(()=>{for(const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{key:'MediaPause',keyCode:19,bubbles:true}));});
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','paused');
 await page.locator('video').evaluate(v=>{(v as HTMLVideoElement).currentTime=0.25;});
 await expect.poll(()=>page.locator('video').evaluate(v=>(v as HTMLVideoElement).seeking)).toBe(false);
 await page.locator('video').evaluate(v=>v.dispatchEvent(new Event('timeupdate')));
 await page.keyboard.press('Escape');
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-controls','false');
 await page.keyboard.press('Enter');
 await expect.poll(()=>page.locator('video').evaluate(v=>(v as HTMLVideoElement).currentTime)).toBeGreaterThan(1.9);
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','paused');
});

test('autoplay off persists across reloads and keeps the ended panel manual',async({page,baseURL},testInfo)=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});
 await page.addInitScript(()=>localStorage.setItem('viptv-device-playback:v1',JSON.stringify({version:1,autoplay:false,across:[],entries:[]})));
 await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','next',{timeout:15000});
 await expect(page.locator('html')).toHaveAttribute('data-tv-autoplay-countdown','');
 const texts=await visibleTexts(page);
 for(const label of ['Play next episode','Keep watching credits',fixture.card.description!])expect(texts).toContain(label);
 for(const footnote of FOOTNOTES)expect(texts).not.toContain(footnote);
 expect(texts.some(text=>text.endsWith(' · Credits'))).toBe(false);
 const boxes=await renderedBoxes(page);
 const panel=boxes.find(box=>box.w===1728&&box.h===310&&box.y>=700);
 expect(panel).toBeTruthy();
 const still=boxes.find(box=>box.w===436&&box.h===246&&Math.abs(box.w/box.h-16/9)<0.02);
 expect(still).toBeTruthy();
 expect(still!.y).toBeGreaterThanOrEqual(panel!.y);
 expect(still!.x).toBeGreaterThanOrEqual(panel!.x);
 await page.screenshot({path:testInfo.outputPath('next-manual.png')});
 await page.waitForTimeout(4000);
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
 await page.keyboard.press('Enter');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
});

test('configuration changes discard prepared source grants before the handoff',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-next-prepared','true');
 fixture.setConfigurationRevision(1);
 await focusTool(page,'next');await page.keyboard.press('Enter');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(2);
});

test('automatic startup tries each supplier once and keeps the successful manual preference intact',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toContain('Supplier A');
 const memory=await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'));fixture.failNextAdmissions(3);
 await page.reload();await expectTvReady(page);await page.keyboard.press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','sources',{timeout:15000});
 const attempts=fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').slice(1);
 expect(attempts.map(r=>r.body.stream_id)).toEqual(['stream-0','stream-1']);
 expect(await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'))).toBe(memory);
});

test('holding Next opens the next episode picker without starting it',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 await expectTvReady(page);
 await page.evaluate(()=>{for(const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{key:'MediaPause',keyCode:19,bubbles:true}));});
 await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','paused');
 await focusTool(page,'next');
 await page.keyboard.down('Enter');await page.waitForTimeout(800);await page.keyboard.up('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','sources');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
 expect(fixture.requests.filter(r=>r.path.endsWith('/viewing-action')).slice(-1)[0]?.body.card.identity.episode.episode).toBe(2);
});

test('Playback switches persist locally without adding fields to profile preference requests',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{episodeFlow:true});
 await page.goto('/tv/?focusdebug=1');const state=page.locator('html');await expectTvReady(page);
 await page.keyboard.press('ArrowUp');const ids=(await state.getAttribute('data-tv-navigation'))!.split(',');
 const index=Number((await state.getAttribute('data-tv-focus'))!.split(':')[1]);
 for(let i=index;i<ids.indexOf('profiles');i++)await page.keyboard.press('ArrowRight');
 await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await expect(state).toHaveAttribute('data-tv-screen','settings');await expectTvReady(page);
 const playbackControls=fixture.bootstrap().preferences!.controls!.filter(control=>control.group==='playback');
 const autoplayRow=playbackControls.findIndex(control=>control.id==='next_episode_button')+1;
 const acrossRow=playbackControls.length+1;
 await page.keyboard.press('ArrowRight');
 await focusSettingsRow(page,acrossRow);
 await page.keyboard.press('Enter');await expectTvReady(page);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('viptv-device-playback:v1')||'{}').across?.length)).toBe(1);
 await focusSettingsRow(page,autoplayRow);
 await page.keyboard.press('Enter');await expectTvReady(page);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('viptv-device-playback:v1')||'{}').autoplay)).toBe(false);
 expect(fixture.requests.filter(r=>r.path.endsWith('/preferences')&&r.method==='PUT')).toHaveLength(0);
 await page.reload();await expectTvReady(page);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('viptv-device-playback:v1')||'{}').autoplay)).toBe(false);
});

test('pending continuation metadata recovers before the end without guessing an episode',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,pendingContinuation:true});await playFirst(page);
 await expect(page.locator('html')).toHaveAttribute('data-tv-next-status','loading');
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(0);
 fixture.completeContinuation();
 await expect(page.locator('html')).toHaveAttribute('data-tv-next-prepared','true',{timeout:10000});
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(1);
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
});

test('Back during next-episode admission restores the outgoing episode and its paused decoder',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 await page.evaluate(()=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'MediaPause',keyCode:19,bubbles:true}));});
 const state=page.locator('html');await expect(state).toHaveAttribute('data-tv-player-state','paused');
 await expect(state).toHaveAttribute('data-tv-next-prepared','true');
 const release=fixture.holdNextAdmission();
 await focusTool(page,'next');await page.keyboard.press('Enter');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
 await expect(state).toHaveAttribute('data-tv-player-episode','2');
 await page.keyboard.press('Escape');await expect(state).toHaveAttribute('data-tv-player-episode','1');
 await expect(state).toHaveAttribute('data-tv-player-state','paused');
 expect(await page.locator('video').evaluate(v=>(v as HTMLVideoElement).paused)).toBe(true);
 expect(fixture.requests.filter(r=>r.path==='/api/playback/fixture-playback'&&r.method==='DELETE')).toHaveLength(0);
 release();
});

test('prepares the preferred source before a slow provider finishes without opening a second lease',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,finding:true});
 try {
  await playFirst(page);
  await expect(page.locator('html')).toHaveAttribute('data-tv-next-prepared','true',{timeout:3000});
  expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
  expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(1);
  await page.evaluate(()=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'MediaPause',keyCode:19,bubbles:true}));});
  await expect(page.locator('html')).toHaveAttribute('data-tv-player-state','paused');
  await focusTool(page,'next');await page.keyboard.press('Enter');
  await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
  await expect(page.locator('html')).toHaveAttribute('data-tv-overlay','');
  expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===2)).toHaveLength(1);
 } finally { fixture.completeDiscovery(); }
});

test('remembers the selected delivery language instead of every language in a bilingual source',async({page,baseURL})=>{
 await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,sourceAudioLanguages:['en','hi'],selectedAudioLanguage:'eng'});
 await playFirst(page);
 const entries=await page.evaluate(()=>JSON.parse(localStorage.getItem('viptv-device-playback:v1')||'{}').entries);
 expect(entries.length).toBeGreaterThan(0);
 for(const [,source] of entries)expect(source.audio_languages).toEqual(['eng']);
});

test('Back hides ended-player controls and the next Select only reveals them',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 const state=page.locator('html');await expect(state).toHaveAttribute('data-tv-overlay','next',{timeout:15000});
 const texts=()=>page.evaluate(()=>{const values:string[]=[];const visit=(node:any)=>{if(node.isRenderable&&node.viptvText)values.push(node.viptvText);node.children?.forEach(visit);};visit((window as any).__viptvRenderer.stage.root);return values;});
 await page.keyboard.press('Escape');await expect(state).toHaveAttribute('data-tv-overlay','');
 await expect.poll(texts).not.toContain('Play');
 await page.keyboard.press('Enter');await expect.poll(texts).toContain('Play');
 await expect(state).toHaveAttribute('data-tv-player-state','ended');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
});

test('Media Play after dismissing Up Next reveals controls then restarts through fresh source discovery',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true});await playFirst(page);
 const state=page.locator('html');await expect(state).toHaveAttribute('data-tv-overlay','next',{timeout:15000});await page.keyboard.press('Escape');
 const play=()=>page.evaluate(()=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'MediaPlay',keyCode:415,bubbles:true}));});
 await play();await expect(state).toHaveAttribute('data-tv-player-state','ended');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);
 await play();await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length).toBe(2);
 expect(fixture.requests.filter(r=>r.path==='/api/streams'&&r.body.episode===1)).toHaveLength(2);
 expect(fixture.requests.filter(r=>r.path.endsWith('/viewing-action')).slice(-1)[0].body.restart).toBe(true);
});

for(const cancel of [false,true])test(`remembered Continue Watching reports preparation and bounds supplier wait (cancel=${cancel})`,async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,finding:true,reusePreferred:false});await playFirst(page);
 await page.reload();const state=page.locator('html');await expectTvReady(page);const started=Date.now();await page.keyboard.press('Enter');
 await expect(state).toHaveAttribute('data-tv-source-preparing','true',{timeout:1500});await expect(state).toHaveAttribute('data-tv-overlay','');
 if(cancel){await page.keyboard.press('Escape');await expect(state).toHaveAttribute('data-tv-source-preparing','false');await expect(state).toHaveAttribute('data-tv-screen','home');await page.waitForTimeout(3500);expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(1);}
 else{await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length,{timeout:6000}).toBe(2);expect(Date.now()-started).toBeGreaterThanOrEqual(2800);await expect(state).toHaveAttribute('data-tv-player-state','playing');await expect(state).toHaveAttribute('data-tv-overlay','');}
});

for(const failed of [false,true])test(`provider-first reuse sends the stable preference and handles startup fallback (failed=${failed})`,async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,pendingContinuation:true,finding:true,preferredDiscovery:true,preferredLowQuality:true});await playFirst(page);
 const remembered=await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'));expect(remembered).toContain('supplier-a');if(failed)fixture.failNextAdmissions(1);
 await page.reload();const state=page.locator('html');await expectTvReady(page);await page.keyboard.press('Enter');
 await expect.poll(()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').length,{timeout:12000}).toBe(failed?3:2);
 await expect(state).toHaveAttribute('data-tv-overlay','');await expect(state).toHaveAttribute('data-tv-player-state','playing');
 const discoveries=fixture.requests.filter(r=>r.path==='/api/streams'&&r.method==='POST');expect(discoveries[1].body.remembered_source.source_id).toBe('supplier-a');
 if(failed){expect(discoveries[2].body.exclude_preferred_source).toBe(true);expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').at(-1)?.body.stream_id).toBe('stream-1');}
 else expect(discoveries).toHaveLength(2);
 const admitted=fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST').at(-1)!.body;
 expect(admitted.audio_language,'the remembered delivery language only steers a gateway admission').toBe(admitted.force_gateway?'en':undefined);
 const stored=await page.evaluate(()=>localStorage.getItem('viptv-device-playback:v1'));
 if(!failed){expect(stored).toBe(remembered);return;}
 const suppliers=(value:string|null)=>Object.fromEntries(JSON.parse(value!).entries.map(([key,source]:[string,{source_id:string}])=>[key.startsWith('last:')?'device':'title',source.source_id]));
 expect(suppliers(remembered)).toEqual({device:'supplier-a',title:'supplier-a'});
 expect(suppliers(stored),'a fallback that starts becomes this title\'s choice only').toEqual({device:'supplier-a',title:'supplier-b'});
});

test('a stored direct preference keeps ordinary and remembered starts inspected and preserves spoken language',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,episodeFlow:true,pendingContinuation:true,finding:true,preferredDiscovery:true,bilingualAudio:true});
 await preferDirectPlay(page);
 const audio:string[]=[];page.on('request',request=>{const name=new URL(request.url()).pathname.split('/').pop()!;if(name.startsWith('audio-'))audio.push(name);});
 await playFirst(page);const state=page.locator('html');
 const admissions=()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST');
 expect(admissions()[0].body).toMatchObject({force_gateway:true,client:{can_play_direct:false,audio_codecs:['aac']}});
 expect(audio).toContain('audio-spa.m3u8');expect(audio).not.toContain('audio-eng.m3u8');
 audio.length=0;await page.reload();await expectTvReady(page);await page.keyboard.press('Enter');
 await expect.poll(()=>admissions().length,{timeout:12000}).toBe(2);
 expect(admissions()[1].body).toMatchObject({force_gateway:true,audio_language:'en'});
 expect(admissions()[1].body.audio_track).toBeUndefined();
 await expect(state).toHaveAttribute('data-tv-player-state','playing');
 await expect.poll(()=>audio).toContain('audio-eng.m3u8');expect(audio).not.toContain('audio-spa.m3u8');
});

for (const preferred of [false, true]) test(`the held source menu offers an explicit delivery choice (prefer direct=${preferred})`, async ({page,baseURL}) => {
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,bilingualAudio:true});
 if (preferred) await preferDirectPlay(page);
 await page.goto('/tv/?focusdebug=1');
 await expectTvReady(page);
 await page.keyboard.press('Enter');
 const state=page.locator('html');
 await expect(state).toHaveAttribute('data-tv-sources','8');
 await page.keyboard.press('ArrowDown');
 await expect(state).toHaveAttribute('data-tv-source-choice','1');

 const admissions=()=>fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST');
 const hold = async () => {
  await page.keyboard.down('Enter');await page.waitForTimeout(800);await page.keyboard.up('Enter');
  await expect.poll(()=>visibleTexts(page)).toEqual(expect.arrayContaining([
   'Direct play', 'Try the original stream if this device can play it.',
   'Play with gateway', 'The gateway may convert incompatible audio or video.',
  ]));
  expect(admissions()).toHaveLength(0);
 };
 const expectSourceFocus = async () => {
  await expect.poll(()=>visibleTexts(page)).not.toContain('Play with gateway');
  await expect(state).toHaveAttribute('data-tv-overlay','sources');
  await expect(state).toHaveAttribute('data-tv-source-choice','1');
  expect(admissions()).toHaveLength(0);
 };

 await hold();
 await page.keyboard.press('Escape');
 await expectSourceFocus();
 await hold();
 await page.keyboard.press('ArrowDown');
 if (preferred) await page.keyboard.press('ArrowDown');
 await page.keyboard.press('Enter');
 await expectSourceFocus();
 await hold();
 await page.keyboard.press('Enter');
 await expect.poll(()=>admissions().length).toBe(1);
 expect(admissions()[0].body).toMatchObject({
  stream_id:'stream-1',force_gateway:!preferred,client:{can_play_direct:preferred},
 });
 await expect(state).toHaveAttribute('data-tv-player-state','playing');
});

test('Back cancels a best-source start while ranking is pending and a hold still opens the picker',async({page,baseURL})=>{
 const fixture=await installRemoteBackend(page,baseURL!,{media:true,finding:true});let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/viewing-action',route=>route.fulfill({json:{card:fixture.card,label:'Play',resume:false,source_selection:'best'}}));await page.route('**/source-ranking',async route=>{await gate;await route.fallback();});
 const state=page.locator('html');await page.goto('/tv/?focusdebug=1');await expectTvReady(page);await page.keyboard.press('Enter');
 await expect(state).toHaveAttribute('data-tv-source-preparing','true');await expect(state).toHaveAttribute('data-tv-overlay','');
 await page.keyboard.press('Escape');await expect(state).toHaveAttribute('data-tv-source-preparing','false');await expect(state).toHaveAttribute('data-tv-screen','home');
 release();await page.waitForTimeout(500);
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(0);
 await expectTvReady(page);
 await page.keyboard.down('Enter');await page.waitForTimeout(800);await page.keyboard.up('Enter');
 await expect(state).toHaveAttribute('data-tv-overlay','sources');await expect(state).toHaveAttribute('data-tv-sources','8');
 expect(fixture.requests.filter(r=>r.path==='/api/playback'&&r.method==='POST')).toHaveLength(0);
});
