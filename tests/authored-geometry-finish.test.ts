import {it,expect} from 'vitest';
import {exportScene,quad,material} from '../tools/authored/geometry';
import {finishAuthoredGeometry} from '../tools/authored/finish-geometry';
import {geometryFingerprint} from '../tools/content/gltf-batching';
import {accessor} from '../tools/remaster/railProfiles';
import {terrainSampler,type CityContext} from '../tools/authored/city-context';
it('welds exact static vertices and uses compact indices without changing indexed geometry',()=>{
 const q=quad([[0,0,0],[2,0,0],[2,2,0],[0,2,0]],material(.5,.5,.5));q.vertices.forEach(v=>v.normal=[0,0,1]);const source=exportScene([{name:'wall',meshes:[q]}],'mesh.bin');
 const out=finishAuthoredGeometry(source.json,source.binary);
 expect(out.report.beforeVertices).toBe(6);expect(out.report.afterVertices).toBe(4);expect(out.binary.length).toBeLessThan(source.binary.length);
 expect(geometryFingerprint(out.json,[out.binary])).toEqual(geometryFingerprint(source.json,[source.binary]));
 expect(out.json.accessors[out.json.meshes[0].primitives[0].indices].componentType).toBe(5123);
});
it('saves linear illumination in normalized bytes and preserves every UV/normal seam',()=>{
 const a=quad([[0,0,0],[2,0,0],[2,2,0],[0,2,0]],material(.5,.5,.5));a.vertices.forEach(v=>v.normal=[0,0,1]);const b=structuredClone(a);b.vertices.forEach(v=>v.uv=[v.uv[0]+.5,v.uv[1]]);
 const source=exportScene([{name:'seam',meshes:[a,b]}],'mesh.bin'),out=finishAuthoredGeometry(source.json,source.binary,(p)=>p[0]>1?[1,.8,.6]:[.4,.3,.2]);
 expect(out.report.afterVertices).toBe(8);const primitive=out.json.meshes[0].primitives[0],color=out.json.accessors[primitive.attributes.COLOR_0];
 expect(color).toMatchObject({componentType:5121,normalized:true,type:'VEC4'});expect(accessor(out.json,[out.binary],primitive.attributes.COLOR_0).flat().every(Number.isFinite)).toBe(true);
 const compare=structuredClone(out.json);delete compare.meshes[0].primitives[0].attributes.COLOR_0;
 expect(geometryFingerprint(compare,[out.binary])).toEqual(geometryFingerprint(source.json,[source.binary]));
 expect(()=>finishAuthoredGeometry(source.json,source.binary,()=>[NaN,1,1])).toThrow('illumination');
});
it('uses local metric contours for bounded scenery relief and refuses absent coverage',()=>{
 const c={contours:[{height:10,points:[[0,0],[0,5]]},{height:20,points:[[20,0],[20,5]]}]} as CityContext,at=terrainSampler(c);
 expect(at(0,0)).toBeCloseTo(10,0);expect(at(10,2.5)).toBeCloseTo(15);expect(()=>at(1000,1000)).toThrow('outside');
});
