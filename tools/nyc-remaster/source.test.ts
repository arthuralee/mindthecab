import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStaticObject } from './source';
import { box, metal, truss } from '../remaster/meshPrimitives';
function outward(mesh:ReturnType<typeof box>){
 const center=mesh.vertices.reduce((a,v)=>a.map((n,i)=>n+v.position[i]/mesh.vertices.length),[0,0,0]);
 for(const face of mesh.faces){const [a,b,c]=face.indices.slice(0,3).map(i=>mesh.vertices[i].position);const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];assert.ok(n.reduce((s,x,i)=>s+x*(a[i]-center[i]),0)>0,'face normal points outwards');}
}
test('CSV cube half-extents, source transform and outward winding',()=>{
 const [m]=parseStaticObject('CreateMeshBuilder,\nCube, 1,2,3,\nTranslate, 4,5,6,\nSetColor, 100,134,178,','fixture.csv');
 assert.deepEqual([0,1,2].map(i=>[Math.min(...m.vertices.map(v=>v.position[i])),Math.max(...m.vertices.map(v=>v.position[i]))]),[[3,5],[3,7],[3,9]]);outward(m);
});
test('CSV mesh boundaries and texture coordinates survive aliases',()=>{
 const [m]=parseStaticObject('CreateMeshBuilder,\nAddVertex,0,0,0,\nAddVertex,1,0,0,\nAddVertex,0,1,0,\nAddFace2,0,1,2,\nLoadTexture,wall.bmp\nSetTextureCoordinates,1,2,3,','fixture.csv');assert.equal(m.faces[0].doubleSided,true);assert.equal(m.faces[0].material.texture,'wall.bmp');assert.deepEqual(m.vertices[1].uv,[2,3]);
});
test('unknown geometry and animation semantics fail explicitly',()=>assert.throws(()=>parseStaticObject('CreateMeshBuilder\nMagicWarp, 1','fixture.csv'),/unsupported/));
test('authored members have outward normals in arbitrary orientation',()=>outward(box(3,2,7,2,5,.2,metal())));
test('truss replacement requires an explicit canonical texture quad',()=>{const m=box(0,0,0,1,1,1,metal());m.vertices.forEach(v=>v.uv=[.2,.2]);assert.throws(()=>truss(m,1),/canonical/);});
