import {describe,it,expect} from 'vitest';
import {platformScreenModule,missingScreenDoorPlacements} from '../tools/remaster/platformScreen';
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
 it('finds missing stairway and end sections even when the station already has doors',()=>{
  const placements=[225,250,275,300,325,350,375,400,425,450].map(positionMeters=>({id:`shw-${positionMeters}`,positionMeters}));
  const bindings=placements.filter(p=>![225,325,350,450].includes(p.positionMeters)).flatMap(p=>Array.from({length:5},(_,i)=>({leftNode:`island/psd/${p.id}/${i}/left`})));
  expect(missingScreenDoorPlacements(placements,bindings).map(p=>p.positionMeters)).toEqual([225,325,350,450]);
  expect(()=>missingScreenDoorPlacements(placements,[...bindings,{leftNode:'island/psd/shw-325/0/left'}])).toThrow('partial door coverage');
  expect(platformScreenModule(-1,5).leaves).toHaveLength(2);expect(platformScreenModule(-1,5).endMeters).toBe(5);
 });
 it('rejects an unspecified side instead of putting screens on an arbitrary platform',()=>{expect(()=>platformScreenModule(0)).toThrow('explicit platform side');});
});
