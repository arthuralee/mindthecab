import {it,expect} from 'vitest';
import {retileStationUv} from '../tools/piccadilly-remaster/stationUv';
import {accessor} from '../tools/remaster/railProfiles';
function mesh(vertical=false){
 const pos=[[0,0,0],[1.2,0,0],[1.2,vertical?2:0,2.4]],uv=[[.25,0],[.75,0],[.75,1]],values=[...pos.flat(),...uv.flat()],b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeFloatLE(v,i*4));
 const p={attributes:{POSITION:0,TEXCOORD_0:1}},g={bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:24}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC2'}]};return {g,p,b};
}
it('retains edge orientation, stripe positions and all source vertex bytes when changing paving scale',()=>{
 const {g,p,b}=mesh(),positions=Buffer.from(b.subarray(0,36)),oldU=accessor(g,[b],1).map(v=>v[0]);expect(retileStationUv(g,[b],p,{uvMode:'edge',tileMeters:1.2})).toBe(true);
 expect(b.subarray(0,36)).toEqual(positions);expect(accessor(g,[b],1).map(v=>v[0])).toEqual(oldU);expect(accessor(g,[b],1).map(v=>v[1])).toEqual([0,0,2]);
});
it('leaves a vertical face unchanged instead of collapsing its paving UVs',()=>{
 const {g,p,b}=mesh(true),before=Buffer.from(b);expect(retileStationUv(g,[b],p,{uvMode:'ground',tileMeters:1.2})).toBe(false);expect(b).toEqual(before);
});
