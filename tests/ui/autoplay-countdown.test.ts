import { expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { AutoplayCountdown, countdownRing } from '../../src/tv-solid/remote/autoplay-countdown';
function setup(){
 let now=0,id=0;const frames=new Map<number,()=>void>();
 const countdown=new AutoplayCountdown(vi.fn(),{now:()=>now,frame:callback=>{frames.set(++id,callback);return id;},cancel:key=>{frames.delete(key);}});
 return {countdown,step:(time:number)=>{now=time;const pending=[...frames.values()];frames.clear();pending.forEach(callback=>callback());}};
}
it('waits three seconds and one final input frame, then hands off exactly once',()=>{
 const {countdown:c,step}=setup(),play=vi.fn();c.start('episode',true,()=>true,play);
 expect(c.state.remaining).toBe(3);
 step(1);expect(c.state.remaining).toBe(3);step(1001);expect(c.state.remaining).toBe(2);step(2001);expect(c.state.remaining).toBe(1);
 step(2999);expect(play).not.toHaveBeenCalled();expect(c.state.remaining).toBe(1);
 step(3000);expect(play).not.toHaveBeenCalled();step(3016);expect(play).toHaveBeenCalledOnce();
 c.start('episode',true,()=>true,play);step(30000);expect(play).toHaveBeenCalledOnce();
});
it('lets Back in the deadline frame win and never rearms for that end',()=>{
 const {countdown:c,step}=setup(),play=vi.fn();c.start('episode',true,()=>true,play);step(3000);c.cancel();step(3016);
 c.start('episode',true,()=>true,play);step(30000);expect(play).not.toHaveBeenCalled();expect(c.state.running).toBe(false);
});
it('cancels if a successor disappears and honors device autoplay off',()=>{
 const {countdown:c,step}=setup(),play=vi.fn();let valid=true;c.start('one',true,()=>valid,play);step(3000);valid=false;step(3016);
 expect(play).not.toHaveBeenCalled();expect(c.state.running).toBe(false);
 c.start('two',false,()=>true,play);step(30000);expect(play).not.toHaveBeenCalled();
});
it('drains the ring across the 101 authored frames over the three seconds',()=>{
 const {countdown:c,step}=setup(),seen=new Set<number>();c.start('episode',true,()=>true,vi.fn());
 for(let time=0;time<=3000;time+=10){step(time);if(c.state.running)seen.add(Math.round(c.state.progress*100));}
 expect(Math.max(...seen)).toBe(100);expect(Math.min(...seen)).toBe(0);expect(seen.size).toBe(101);
});
it('draws the dark ring on the focused light primary action and the light ring otherwise',()=>{
 expect(countdownRing(0.37,true)).toEqual({atlas:'assets/player/countdown/ring-atlas.png',atlasX:-280,atlasY:-120,frame:'assets/player/countdown/ring-037.png'});
 expect(countdownRing(0.37,false)).toEqual({atlas:'assets/player/countdown/ring-light-atlas.png',atlasX:-280,atlasY:-120,frame:'assets/player/countdown/ring-light-037.png'});
 expect(countdownRing(1,false).frame).toBe('assets/player/countdown/ring-light-100.png');
 for(const name of ['ring','ring-light'])for(const file of [`${name}-atlas.png`,`${name}-000.png`,`${name}-100.png`])
  for(const root of ['public','roku/pkg'])expect(existsSync(`${root}/assets/player/countdown/${file}`),`${root} ${file}`).toBe(true);
});
