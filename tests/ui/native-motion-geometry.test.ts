import { expect, it, vi } from 'vitest';
import { motionGroupGeometry, visitMotionLayers } from '../../src/tv-solid/platform/native-motion-geometry';

it('measures shared layer geometry once per update and refreshes after an ancestor moves', () => {
  const outer = { absX: 20, absY: 30 };
  const viewport = { x: 100, get absX() { return this.x; }, absY: 100, clipping: true, w: 600, h: 200, parentNode: outer };
  const root = { absX: 140, absY: 200, parentNode: viewport, alpha: 0.8 };
  const layers = ['poster', 'label', 'chrome'].map(key => ({ key, root, parent: { root: outer } }));
  const readX = vi.spyOn(viewport, 'absX', 'get');
  const commits: unknown[] = [];
  visitMotionLayers(layers, (layer, box) => commits.push([layer.key, box.x, box.clipX, box.y, box.alpha]));
  expect(commits).toEqual([
    ['poster', 40, 80, 100, 0.8], ['label', 40, 80, 100, 0.8], ['chrome', 40, 80, 100, 0.8],
  ]);
  expect(readX).toHaveBeenCalledOnce();
  viewport.x = 90;
  const next = new Map(layers.map(layer => [layer.key, layer]));
  visitMotionLayers(next, (_, box) => expect([box.x, box.clipX]).toEqual([50, 70]));
  expect(readX).toHaveBeenCalledTimes(2);
  readX.mockRestore();
});

it('keeps distinct parent-relative origins when layers have different motion ancestors', () => {
  const outer = { absX: 40 }, inner = { absX: 60, parentNode: outer }, root = { absX: 180, parentNode: inner };
  const positions: number[] = [];
  visitMotionLayers([{ root, parent: { root: outer } }, { root, parent: { root: inner } }, { root }],
    (_, box) => positions.push(box.x));
  expect(positions).toEqual([140, 120, 180]);
});

it('keeps nested motion relative to its moving parent and applies ancestor opacity once',()=>{
  const outer={absX:100,absY:200,alpha:0.5};
  const viewport={absX:120,absY:250,w:500,h:400,clipping:true,alpha:0.8,parentNode:outer};
  const inner={absX:130,absY:260,alpha:0.4,parentNode:viewport};
  const before=motionGroupGeometry(inner,outer);
  expect(before).toMatchObject({x:10,y:10,clipX:20,clipY:50,viewport:[0,0,500,400],localClip:false});
  expect(before.alpha).toBeCloseTo(0.4);expect(before.inheritedAlpha).toBeCloseTo(0.8);
  expect(before.alpha*before.inheritedAlpha).toBeCloseTo(0.32);
  outer.absX+=100;outer.absY+=100;viewport.absX+=100;viewport.absY+=100;inner.absX+=100;inner.absY+=100;
  expect(motionGroupGeometry(inner,outer)).toEqual(before);
  const top=motionGroupGeometry(inner);expect(top.alpha*top.inheritedAlpha).toBeCloseTo(0.16);
});
it('leaves an unclipped nested group unconstrained by an invented screen viewport',()=>{
  const parent={absX:0,absY:-2000,alpha:1};
  const child={absX:20,absY:0,alpha:0.5,parentNode:parent};
  expect(motionGroupGeometry(child,parent)).toMatchObject({x:20,y:2000,clipX:0,clipY:0,viewport:false,alpha:0.5});
});

it('hides an animating group through a separate, immediate ancestor opacity',()=>{
  const page={absX:0,absY:0,alpha:0};
  const animated={absX:0,absY:0,alpha:1,parentNode:page};
  const hidden=motionGroupGeometry(animated);
  expect(hidden.alpha).toBe(1);expect(hidden.inheritedAlpha).toBe(0);
  page.alpha=1;expect(motionGroupGeometry(animated).inheritedAlpha).toBe(1);
});
