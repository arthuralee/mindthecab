import {describe,it,expect} from 'vitest';
import {railDetail,towerFacade} from './geometry';import type {LegacyMesh} from '../../src/import/b3d';
const mesh:LegacyMesh={vertices:[{position:[-.8,0,0],uv:[0,1]},{position:[-.8,0,25],uv:[1,1]},{position:[-.72,0,25],uv:[1,0]},{position:[-.72,0,0],uv:[0,0]}],faces:[{indices:[0,1,2,3],doubleSided:true,material:{color:[1,1,1,1],texture:'rail.bmp'}}]};
describe('source-fitted departure geometry',()=>{
 it('keeps rail running top elevation and its source centerline',()=>{const r=railDetail(mesh);expect(r.length).toBeGreaterThan(100);const heads=r[0].vertices.map(v=>v.position);expect(Math.max(...heads.map(v=>v[1]))).toBeCloseTo(0);expect(Math.min(...heads.map(v=>v[0]))).toBeCloseTo(-.8);expect(Math.max(...heads.map(v=>v[0]))).toBeCloseTo(-.72);expect(Math.min(...heads.map(v=>v[2]))).toBeCloseTo(0);expect(Math.max(...heads.map(v=>v[2]))).toBeCloseTo(25);});
 it('does not reinterpret upright rail side planes as running surfaces',()=>{const m=structuredClone(mesh);m.vertices.forEach((v,i)=>v.position[1]=i<2?0:-.17);expect(railDetail(m)).toEqual([]);});
 it('rejects zero length and non-quad surfaces',()=>{const m=structuredClone(mesh);m.faces[0].indices=[0,1,2];expect(railDetail(m)).toEqual([]);});
 it('fits facade details to source UV rectangles and produces finite solid vertices',()=>{const m=structuredClone(mesh);m.vertices=[{position:[-3,4.3,0],uv:[0,0]},{position:[-3,4.3,15.3],uv:[1,0]},{position:[-3,-.4,15.3],uv:[1,1]},{position:[-3,-.4,0],uv:[0,1]}];const detail=towerFacade(m);expect(detail.length).toBeGreaterThan(25);expect(detail.flatMap(x=>x.vertices.flatMap(v=>v.position)).every(Number.isFinite)).toBe(true);expect(Math.max(...detail.flatMap(x=>x.vertices.map(v=>v.position[0])))).toBeLessThan(-2.8);});
});
