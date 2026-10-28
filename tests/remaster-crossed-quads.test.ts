import {describe,it,expect} from 'vitest';
import {repairCrossedQuads} from '../tools/remaster/crossedQuads';
import {accessor} from '../tools/remaster/railProfiles';
function fixture(points:number[][]){
 const uv=points.map(p=>p.slice(0,2)),values=[points,uv],buffers=values.map(a=>{const b=Buffer.alloc(a.flat().length*4);a.flat().forEach((n,i)=>b.writeFloatLE(n,i*4));return b;});
 const g={buffers:buffers.map(b=>({byteLength:b.length})),bufferViews:buffers.map((b,i)=>({buffer:i,byteLength:b.length})),accessors:values.map((a,i)=>({bufferView:i,componentType:5126,count:a.length,type:i?'VEC2':'VEC3'})),meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1}}]}]};return {g,buffers};
}
describe('saved bow-tie quad repair',()=>{
 it('fills the original rectangle and preserves UV-to-corner binding and repeatability',()=>{
  const {g,buffers}=fixture([[0,0,0],[1,0,0],[0,1,0],[0,0,0],[1,1,0],[1,0,0]]);
  expect(repairCrossedQuads(g,buffers)).toBe(1);
  expect(accessor(g,buffers,0)).toEqual([[0,0,0],[1,1,0],[0,1,0],[0,0,0],[1,0,0],[1,1,0]]);
  expect(accessor(g,buffers,1)).toEqual(accessor(g,buffers,0).map(p=>p.slice(0,2)));
  expect(repairCrossedQuads(g,buffers)).toBe(0);
 });
 it('retains valid and noncoplanar source triangles byte for byte',()=>{
  for(const points of [ [[0,0,0],[1,1,0],[0,1,0],[0,0,0],[1,0,0],[1,1,0]],[[0,0,0],[1,0,0],[0,1,0],[0,0,0],[1,1,1],[1,0,0]],[[0,0,0],[.2,.2,0],[1,0,0],[0,0,0],[1,1,0],[.2,.2,0]] ]){
   const {g,buffers}=fixture(points),before=buffers.map(b=>Buffer.from(b));expect(repairCrossedQuads(g,buffers)).toBe(0);expect(buffers).toEqual(before);
  }
 });
});
