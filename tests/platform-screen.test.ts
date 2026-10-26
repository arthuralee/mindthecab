import {describe,it,expect} from 'vitest';
import {platformScreenModule} from '../tools/remaster/platformScreen';
describe('saved platform screen-door modules',()=>{
 it('mirrors the screen and its normals onto the existing platform side without changing its height or bay rhythm',()=>{
  for(const side of [-1,1]){
   const module=platformScreenModule(side);expect(module.leaves).toHaveLength(10);expect(module.travelMeters).toBeCloseTo(1.175);
   expect(module.leaves.filter(l=>l.side==='left').map(l=>l.bay)).toEqual([22.5,17.5,12.5,7.5,2.5]);
   for(const {geometry}of module.leaves){expect(new Set(geometry.positions.filter((_,i)=>i%3===0))).toEqual(new Set([-side*2]));expect(new Set(geometry.normals.filter((_,i)=>i%3===0))).toEqual(new Set([-side]));expect(Math.min(...geometry.positions.filter((_,i)=>i%3===1))).toBe(1);expect(Math.max(...geometry.positions.filter((_,i)=>i%3===1))).toBe(3.25);}
   expect(module.leaves.every(leaf=>leaf.geometry.positions.filter((_,i)=>i%3===2).every(z=>z>=0&&z<=25))).toBe(true);
   for(const bay of [2.5,7.5,12.5,17.5,22.5])expect(module.leaves.filter(l=>l.bay===bay).map(l=>l.side).sort()).toEqual(['left','right']);
  }
 });
 it('rejects an unspecified side instead of putting screens on an arbitrary platform',()=>{expect(()=>platformScreenModule(0)).toThrow('explicit platform side');});
});
