import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { installRemoteBackend } from '../preview/remote-backend';

const state=(page:Page)=>page.locator('html');
const texts=(page:Page)=>page.evaluate(()=>{
  const result:string[]=[];
  const visit=(n:any)=>{
    let text='',children:any[]=[];
    try{children=[...(n.children??[])];text=n.worldAlpha>0?n.viptvText:'';}catch{}
    if(text)result.push(text);
    children.forEach(visit);
  };
  visit((window as any).__viptvRenderer.stage.root);return result;
});
const renders=process.env.SETUP_RENDER_DIR;
const render=async(page:Page,name:string)=>{
  if(!renders)return;
  mkdirSync(renders,{recursive:true});
  await page.waitForTimeout(400);
  await page.screenshot({path:`${renders}/${name}-${page.viewportSize()!.width}.png`});
};
const press=async(page:Page,...keys:string[])=>{for(const key of keys){await page.keyboard.press(key);await page.waitForTimeout(40);}};
const typeText=(page:Page,inputType:string,data?:string)=>page.evaluate(({inputType,data})=>{
  window.dispatchEvent(Object.assign(new Event('viptvtextinput',{cancelable:true}),{inputType,data}));
},{inputType,data});
const enter=async(page:Page,text:string,shot?:string)=>{
  await press(page,'Enter');
  await expect.poll(()=>texts(page)).toContain('Done');
  await typeText(page,'insertReplacementText',text);
  if(shot)await render(page,shot);
  await typeText(page,'insertLineBreak');
  await expect.poll(()=>texts(page)).not.toContain('Done');
};
async function open(page:Page,baseURL:string,options:Parameters<typeof installRemoteBackend>[2]){
  const fixture=await installRemoteBackend(page,baseURL,options);
  await page.goto('/tv/?platform=vizio&focusdebug=1');
  await expect(state(page)).toHaveAttribute('data-tv-ready','true');
  return fixture;
}

for (const size of [{width:1920,height:1080},{width:1280,height:720}]) test.describe(`${size.width}x${size.height}`,()=>{
  test.use({viewport:size});

  test('creates an account with the remote and runs the profile steps on zero profiles',async({page,baseURL})=>{
    const fixture=await open(page,baseURL!,{session:false,registration:true});
    await expect.poll(()=>texts(page)).toContain('Create account');
    await render(page,'welcome');
    await press(page,'ArrowDown');
    await render(page,'welcome-create-focused');
    await press(page,'Enter');
    await expect(state(page)).toHaveAttribute('data-tv-screen','setup');
    await expect.poll(()=>texts(page)).toContain('Use the remote');
    await render(page,'create-choice');
    await press(page,'ArrowDown','Enter');
    await expect.poll(()=>texts(page)).toContain('Confirm password');
    await render(page,'account-empty');
    await enter(page,'taken');
    await press(page,'ArrowDown');await enter(page,'Sam');
    await press(page,'ArrowDown');await enter(page,'short','account-password-prompt');
    await press(page,'ArrowDown');await enter(page,'shorter');
    await expect.poll(()=>texts(page)).toContain('Use at least 12 characters.');
    await expect.poll(()=>texts(page)).toContain('Passwords do not match.');
    await render(page,'account-errors');
    await press(page,'ArrowUp');await enter(page,'correct horse battery');
    await press(page,'ArrowDown');await enter(page,'correct horse battery');
    await press(page,'ArrowDown','Enter');
    await expect.poll(()=>texts(page)).toContain('That username is unavailable. Choose another.');
    await render(page,'account-taken');
    await enter(page,'sam.lee');
    for(let i=0;i<4;i++)await press(page,'ArrowDown');
    await press(page,'Enter');
    await expect.poll(()=>texts(page)).toContain('K7QF-2M9D-XP4R-8BNH');
    const registered=fixture.requests.filter(r=>r.path==='/api/auth/device/register').at(-1)!.body;
    expect(registered).toMatchObject({username:'sam.lee',display_name:'Sam',password:'correct horse battery'});
    await render(page,'recovery');
    await press(page,'ArrowDown','Enter');
    await expect.poll(()=>texts(page)).toContain('K7QF-2M9D-XP4R-8BNH');
    await press(page,'ArrowUp','Enter','ArrowDown');
    await render(page,'recovery-saved');
    await press(page,'Enter');
    await expect.poll(()=>texts(page)).toContain("This is the name on your profile in Who's watching?");
    await render(page,'name');
    await press(page,'ArrowDown','Enter');
    await expect.poll(()=>texts(page)).toContain('624 avatars. Pick a world, then pick your character.');
    await render(page,'avatar-setup');
    await press(page,'ArrowRight','Enter');
    await press(page,'ArrowUp');
    await render(page,'avatar-chips');
    await press(page,'ArrowDown','ArrowDown','ArrowDown','ArrowDown');
    await expect.poll(()=>texts(page)).toContain('Creatures · 1 / 3');
    await press(page,'ArrowRight','ArrowRight');
    await render(page,'avatar-pager');
    await press(page,'Enter');
    await expect.poll(()=>fixture.requests.some(r=>r.path==='/api/profiles'&&r.method==='POST')).toBe(true);
    expect(fixture.requests.find(r=>r.path==='/api/profiles'&&r.method==='POST')!.body).toEqual({name:'Sam',avatar_style:'critters',avatar_choice:2});
    await expect(state(page)).toHaveAttribute('data-tv-screen','home');
    await render(page,'signed-in-home');
  });

  test('the phone path shows a code for this TV',async({page,baseURL})=>{
    await open(page,baseURL!,{session:false,registration:true});
    await expect.poll(()=>texts(page)).toContain('Create account');
    await press(page,'ArrowDown','Enter','Enter');
    await expect.poll(()=>texts(page)).toContain('ABCD-EFGH');
    await expect.poll(()=>texts(page)).toContain("Scan this code with your phone to create your account. This TV signs in when you're done.");
    await render(page,'phone');
    await press(page,'Escape');
    await expect.poll(()=>texts(page)).toContain('Use the remote');
  });

  test('a signed-in account with zero profiles goes straight to the profile steps',async({page,baseURL})=>{
    await open(page,baseURL!,{setupRequired:true,noProfiles:true});
    await expect(state(page)).toHaveAttribute('data-tv-screen','setup');
    await expect.poll(()=>texts(page)).toContain("This is the name on your profile in Who's watching?");
    await render(page,'required-name');
    await press(page,'Escape');
    await expect(state(page)).toHaveAttribute('data-tv-screen','setup');
  });

  test('a member who cannot add profiles is told to ask the owner',async({page,baseURL})=>{
    await open(page,baseURL!,{setupRequired:true,noProfiles:true,canCreateProfile:false});
    await expect(state(page)).toHaveAttribute('data-tv-screen','profiles');
    await expect.poll(()=>texts(page)).toContain('Ask the account owner to add profiles.');
    await render(page,'profiles-member-empty');
  });

  test('catalog avatars show on Who’s watching',async({page,baseURL})=>{
    await open(page,baseURL!,{catalogAvatars:true});
    await expect(state(page)).toHaveAttribute('data-tv-screen','profiles');
    const avatars=await page.evaluate(()=>{
      const sources:string[]=[];
      const visit=(n:any)=>{const src=n.props?.src;if(typeof src==='string'&&/avatar-(catalog|characters)\//.test(src))sources.push(src.split('/').pop()!);for(const child of n.children??[])visit(child);};
      visit((window as any).__viptvRenderer.stage.root);return sources;
    });
    expect(avatars).toEqual(expect.arrayContaining(['clay-7.png','disney-3.png']));
    await render(page,'profiles-catalog');
  });
});
