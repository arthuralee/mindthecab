import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import { validateRemasterOverrides } from '../../src/remaster/overrides';
const root=process.cwd(),saved=path.join(root,'reference-content/remaster/candidates/nyc-source-v1');
const read=(file:string)=>readFileSync(path.join(saved,file));
const manifest=JSON.parse(read('manifest.json').toString()),provenance=JSON.parse(read('provenance.json').toString());
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const listed=new Map<string,any>(manifest.files.map((f:any)=>[f.file,f]));
assert.equal(listed.size,manifest.files.length,'No duplicate resources');
for(const r of manifest.files){assert.ok(!path.isAbsolute(r.file)&&!r.file.split('/').includes('..'));const b=read(r.file);assert.equal(b.length,r.bytes);assert.equal(sha(b),r.sha256);}
for(const d of provenance.dependencies)assert.equal(sha(readFileSync(path.join(root,'reference-content/library',d.sourcePath))),d.sha256,`Source changed: ${d.sourcePath}`);
const assets:any={};const overrides:any[]=[];
for(const entry of manifest.entries){
 assets[entry.targetId]={id:entry.targetId,sourceSha256:entry.sourceSha256};overrides.push({id:entry.id,targetId:entry.targetId,expectedSourceSha256:entry.sourceSha256,replacementResourceId:entry.id,reason:'Source-linked NYC visual candidate'});
 for(const variant of ['original','remastered']){
  const gltf=JSON.parse(read(entry[variant].url).toString());
  for(const r of [...gltf.buffers,...(gltf.images??[])])assert.ok(listed.has(r.uri),`${entry.id}: missing ${r.uri}`);
  const binary=read(gltf.buffers[0].uri);assert.equal(binary.length,gltf.buffers[0].byteLength);
  for(const view of gltf.bufferViews)assert.ok(view.byteOffset>=0&&view.byteOffset+view.byteLength<=binary.length,'View bounds');
  for(const p of gltf.meshes[0].primitives){
   const pos=gltf.accessors[p.attributes.POSITION],normal=gltf.accessors[p.attributes.NORMAL],uv=gltf.accessors[p.attributes.TEXCOORD_0],indices=gltf.accessors[p.indices];
   assert.equal(pos.count,normal.count);assert.equal(pos.count,uv.count);assert.equal(indices.count%3,0);
   const iv=gltf.bufferViews[indices.bufferView];for(let n=0;n<indices.count;n++)assert.ok(binary.readUInt32LE(iv.byteOffset+n*4)<pos.count);
   for(const a of [pos,normal,uv]){const v=gltf.bufferViews[a.bufferView];for(let n=0;n<v.byteLength;n+=4)assert.ok(Number.isFinite(binary.readFloatLE(v.byteOffset+n)));}
  }
 }
 if(entry.id.startsWith('r46'))assert.equal(entry.original.triangles,entry.remastered.triangles,'Train geometry retained');
}
assert.deepEqual(validateRemasterOverrides(assets,JSON.parse(read('overrides.json').toString())),[]);
assert.deepEqual(validateRemasterOverrides(assets,overrides),[]);
assert.ok(validateRemasterOverrides(assets,[{...overrides[0],expectedSourceSha256:'stale'}]).length);
assert.ok(validateRemasterOverrides({},[overrides[0]]).length);
assert.ok(validateRemasterOverrides(assets,[overrides[0],overrides[0]]).length);
const bindings=JSON.parse(read('bindings.json').toString());assert.equal(bindings.doors.length,16);assert.equal(new Set(bindings.doors.map((d:any)=>d.id)).size,16);
for(const d of bindings.doors){assert.equal(Math.abs(d.travelMeters),.8);assert.equal(d.position.length,3);assert.ok(manifest.entries.some((e:any)=>e.id===d.assetId));}
const preview=path.join(root,'public/content/nyc-source-preview');
if(existsSync(path.join(preview,'delivery.json')))for(const f of JSON.parse(readFileSync(path.join(preview,'delivery.json'),'utf8'))){assert.equal(sha(readFileSync(path.join(preview,f.file))),f.sha256);assert.equal(sha(readFileSync(path.join(root,'dist/content/nyc-source-preview',f.file))),f.sha256);}
console.log(`PASS: ${manifest.entries.length} source targets, ${provenance.dependencies.length} locked source dependencies, ${manifest.files.length} saved files; glTF closure/index bounds, source overrides/stale rejection and 16 door bindings.`);
