import {it,expect} from 'vitest';
import {matchStationInfill} from '../tools/piccadilly-remaster/stationMaterials';
it('updates only the exact opaque cream infill and retains textured, dark and transparent materials',()=>{
 const cream=[.8307698767746546,.8307698767746546,.45641102318040466,1],material=(baseColorFactor:number[],textured=false)=>({pbrMetallicRoughness:{baseColorFactor,...(textured?{baseColorTexture:{index:0}}:{})}}),g={materials:[material([...cream]),material([...cream],true),material([0,0,.12,1]),material([...cream.slice(0,3),.5])]};
 const untouched=structuredClone(g.materials.slice(1)),result=matchStationInfill(g,'#dedbcd');expect(result).toHaveLength(1);expect(g.materials.slice(1)).toEqual(untouched);expect(result[0].sourceFactor).toEqual(cream);expect(g.materials[0].pbrMetallicRoughness.baseColorFactor[0]).not.toBe(cream[0]);expect(matchStationInfill(g,'#dedbcd')).toHaveLength(0);
});
