import {describe,it,expect} from 'vitest';
import {SceneryWindow} from '../src/client/sceneryWindow';
describe('full route scenery resource window',()=>{
 it('starts at nonzero chainage, shares assets and unloads old resources without changing source',async()=>{
  const placements=Array.from({length:400},(_,i)=>({id:`p${i}`,assetId:`asset${Math.floor(i/4)}`,positionMeters:i*100}));
  const loaded:string[]=[],placed:string[]=[],removed:string[]=[],unloaded:string[]=[];
  const world=new SceneryWindow(placements,{load:async id=>{loaded.push(id);return id;},place:p=>placed.push(p.id),remove:id=>removed.push(id),unload:id=>unloaded.push(id)});
  expect(await world.ready(10000)).toBe(true);expect(placed).toContain('p100');expect(placed).not.toContain('p0');expect(loaded.length).toBeLessThan(10);
  expect(world.resources().sourcePlacements).toBe(400);expect(world.resources().activePlacements).toBe(21);
  expect(await world.ready(20000)).toBe(true);expect(removed).toContain('p100');expect(unloaded.length).toBeGreaterThan(0);expect(world.resources().activePlacements).toBe(21);
 });
 it('limits load concurrency to four, retains all shared signal variants, and retries failed asset only',async()=>{
  let active=0,max=0,fail=true;const counts=new Map<string,number>(),placed:string[]=[];
  const placements=Array.from({length:8},(_,i)=>({id:`signal-state-${i}`,assetId:`asset${i}`,positionMeters:1000}));
  const world=new SceneryWindow(placements,{load:async id=>{counts.set(id,(counts.get(id)??0)+1);active++;max=Math.max(max,active);await new Promise(resolve=>setTimeout(resolve,1));active--;if(id==='asset2'&&fail)throw new Error('network interrupted');return id;},place:p=>placed.push(p.id),remove:()=>{},unload:()=>{}});
  expect(await world.ready(1000)).toBe(false);expect(max).toBe(4);expect(world.resources().failures.asset2).toContain('network interrupted');
  fail=false;world.retry();expect(await world.ready(1000)).toBe(true);expect(counts.get('asset2')).toBe(2);expect(counts.get('asset1')).toBe(1);expect(placed).toHaveLength(8);
 });
 it('disposes an obsolete asset that completes after a camera jump',async()=>{
  const resolvers=new Map<string,(value:string)=>void>(),unloaded:string[]=[];
  const world=new SceneryWindow<string>([{id:'near',assetId:'near',positionMeters:0},{id:'far',assetId:'far',positionMeters:10000}],{load:id=>new Promise(resolve=>resolvers.set(id,resolve)),place:()=>{},remove:()=>{},unload:id=>unloaded.push(id)});
  world.update(0);world.update(10000);resolvers.get('near')!('near');resolvers.get('far')!('far');await world.ready(10000);expect(unloaded).toContain('near');expect(world.resources().loadedAssets).toBe(1);
 });
 it('retains a saved scene throughout its extent and requires the visible adjacent scene before advancing',async()=>{
  const resolvers=new Map<string,(value:string)=>void>(),removed:string[]=[];
  const placements=[{id:'first',assetId:'first',positionMeters:200,endMeters:350},{id:'next',assetId:'next',positionMeters:350,endMeters:500},{id:'later',assetId:'later',positionMeters:500,endMeters:650}];
  const world=new SceneryWindow<string>(placements,{load:id=>new Promise(resolve=>resolvers.set(id,resolve)),place:()=>{},remove:id=>removed.push(id),unload:()=>{}},1,{behindMeters:30,aheadMeters:220,visibleBehindMeters:3,visibleAheadMeters:105,concurrency:1});
  expect(world.update(345)).toBe(false);resolvers.get('first')!('first');while(!resolvers.has('next'))await new Promise(resolve=>setTimeout(resolve,0));
  expect(world.update(345)).toBe(false);resolvers.get('next')!('next');while(!resolvers.has('later'))await new Promise(resolve=>setTimeout(resolve,0));
  expect(world.update(345)).toBe(true);expect(world.resources().resident).toContain('first');
  world.update(600);expect(removed).toContain('first');
  resolvers.get('later')!('later');await world.ready(600);expect(world.resources().resident).toEqual(['later']);
 });

});
