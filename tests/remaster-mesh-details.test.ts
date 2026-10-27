import {describe,it,expect} from 'vitest';
import {railDetail,towerFacade} from '../tools/remaster/sourceMeshDetails';import type {LegacyMesh} from '../src/import/b3d';
import {box,metal,truss} from '../tools/remaster/meshPrimitives';
import {appendSignalHousing} from '../tools/remaster/signalHousing';
import {toGltf} from '../src/import/gltf';
const mesh:LegacyMesh={vertices:[{position:[-.8,0,0],uv:[0,1]},{position:[-.8,0,25],uv:[1,1]},{position:[-.72,0,25],uv:[1,0]},{position:[-.72,0,0],uv:[0,0]}],faces:[{indices:[0,1,2,3],doubleSided:true,material:{color:[1,1,1,1],texture:'rail.bmp'}}]};
describe('source-fitted departure geometry',()=>{
 it('keeps rail running top elevation and its source centerline',()=>{const r=railDetail(mesh);expect(r.length).toBeGreaterThan(100);const heads=r[0].vertices.map(v=>v.position);expect(Math.max(...heads.map(v=>v[1]))).toBeCloseTo(0);expect(Math.min(...heads.map(v=>v[0]))).toBeCloseTo(-.8);expect(Math.max(...heads.map(v=>v[0]))).toBeCloseTo(-.72);expect(Math.min(...heads.map(v=>v[2]))).toBeCloseTo(0);expect(Math.max(...heads.map(v=>v[2]))).toBeCloseTo(25);});
 it('does not reinterpret upright rail side planes as running surfaces',()=>{const m=structuredClone(mesh);m.vertices.forEach((v,i)=>v.position[1]=i<2?0:-.17);expect(railDetail(m)).toEqual([]);});
 it('rejects zero length and non-quad surfaces',()=>{const m=structuredClone(mesh);m.faces[0].indices=[0,1,2];expect(railDetail(m)).toEqual([]);});
 it('fits facade details to source UV rectangles and produces finite solid vertices',()=>{const m=structuredClone(mesh);m.vertices=[{position:[-3,4.3,0],uv:[0,0]},{position:[-3,4.3,15.3],uv:[1,0]},{position:[-3,-.4,15.3],uv:[1,1]},{position:[-3,-.4,0],uv:[0,1]}];const detail=towerFacade(m);expect(detail.length).toBeGreaterThan(25);expect(detail.flatMap(x=>x.vertices.flatMap(v=>v.position)).every(Number.isFinite)).toBe(true);expect(Math.max(...detail.flatMap(x=>x.vertices.map(v=>v.position[0])))).toBeLessThan(-2.8);});
});
it('preserves outward normals for members in arbitrary orientation and rejects unbound trusses',()=>{
 const mesh=box(3,2,7,2,5,.2,metal());
 const center=mesh.vertices.reduce((a,v)=>a.map((n,i)=>n+v.position[i]/mesh.vertices.length),[0,0,0]);
 for(const face of mesh.faces){const [a,b,c]=face.indices.slice(0,3).map(i=>mesh.vertices[i].position),u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]);
  const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  expect(normal.reduce((sum,n,i)=>sum+n*(a[i]-center[i]),0)).toBeGreaterThan(0);
 }
 mesh.vertices.forEach(v=>v.uv=[.2,.2]);expect(()=>truss(mesh,1)).toThrow('canonical');
});
it('appends signal casing without changing source lenses, materials or bindings',()=>{
 const source=toGltf([box(0,0,0,.2,.2,.1,metal())],()=>undefined).json as any,before=structuredClone(source);
 const out=appendSignalHousing(source,'housing.bin');
 expect(source).toEqual(before);
 for(const key of ['meshes','materials','accessors','bufferViews','nodes','buffers'])expect(out.json[key].slice(0,source[key].length)).toEqual(source[key]);
 for(const key of ['images','textures','samplers','extensionsUsed','extensionsRequired'])expect(out.json[key]).toEqual(source[key]);
 expect(out.json.scenes[0].nodes.slice(0,source.scenes[0].nodes.length)).toEqual(source.scenes[0].nodes);
 expect(out.triangles).toBeGreaterThan(0);
});
