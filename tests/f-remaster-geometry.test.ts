import {describe,it,expect} from 'vitest';
import {appendRailProfiles,accessor} from '../tools/remaster/railProfiles';
function source(){
 const values=[[-.06,0,0],[.06,0,0],[.06,0,25],[-.06,0,0],[.06,0,25],[-.06,0,25]].flat(),buffer=Buffer.alloc(values.length*4);values.forEach((n,i)=>buffer.writeFloatLE(n,i*4));
 return {buffer,g:{buffers:[{uri:'source.bin',byteLength:buffer.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:buffer.length}],accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:6}],images:[{uri:'rail.png'}],textures:[{source:0}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}]}};
}
describe('offline F rail profiles',()=>{
 it('retains source arrays and adds finite outward-facing profiles below the source top',()=>{
  const {buffer,g}=source(),before=structuredClone(g),result=appendRailProfiles(g,[buffer],new Set(['rail.png']));
  expect(result.quads).toBe(1);expect(result.triangles).toBe(36);
  expect(g.meshes[0].primitives.slice(0,1)).toEqual(before.meshes[0].primitives);expect(g.accessors.slice(0,1)).toEqual(before.accessors);expect(g.materials.slice(0,1)).toEqual(before.materials);expect(g.buffers[0]).toEqual(before.buffers[0]);
  for(const primitive of g.meshes[0].primitives.slice(1) as any[]){
   const p=accessor(g,[buffer,result.binary],primitive.attributes.POSITION),n=accessor(g,[buffer,result.binary],primitive.attributes.NORMAL);
   expect(p.flat().every(Number.isFinite)).toBe(true);expect(Math.max(...p.map(v=>v[1]))).toBeLessThan(0);expect(Math.min(...p.map(v=>v[2]))).toBeCloseTo(0);expect(Math.max(...p.map(v=>v[2]))).toBeCloseTo(25);
   for(let i=0;i<p.length;i+=3){const a=p[i+1].map((v,j)=>v-p[i][j]),b=p[i+2].map((v,j)=>v-p[i][j]),cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];expect(cross.reduce((s,v,j)=>s+v*n[i][j],0)).toBeGreaterThan(0);const center=p.slice(i,i+3).reduce((sum,v)=>sum.map((n,j)=>n+v[j]/3),[0,0,0]);const material=(g as any).materials[primitive.material].name;const drop=material.endsWith('head')?.026:material.endsWith('web')?.097:.154;expect(center.reduce((s,v,j)=>s+(v-[0,-drop,12.5][j])*n[i][j],0)).toBeGreaterThan(0);}
  }
 });
 it('does not infer a rail from another material or a wide surface',()=>{
  const s=source();expect(appendRailProfiles(s.g,[s.buffer],new Set(['other.png'])).quads).toBe(0);
  for(let i=0;i<6;i++)s.buffer.writeFloatLE(i===0||i===3||i===5?-1:1,i*12);
  expect(appendRailProfiles(s.g,[s.buffer],new Set(['rail.png'])).quads).toBe(0);
 });
});
