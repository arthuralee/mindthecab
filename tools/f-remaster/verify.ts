/** Integrity/semantic checks are independent of visual acceptance. */
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {accessor} from '../remaster/railProfiles';
import {applySourceTone} from './recovery';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const root=path.resolve(process.argv[2]??'reference-content/remaster/candidates/f-faithful-sample-v1');
const read=(file:string)=>readFileSync(path.join(root,file));
const approval=JSON.parse(read('approval.json').toString()),mappings=JSON.parse(read('mappings.json').toString());
assert.equal(approval.mappingsSha256,sha(read('mappings.json')));
const pins=new Map<string,any>();
for(const f of approval.outputs){assert(!pins.has(f.path),'Duplicate output');const b=read(f.path);assert.equal(sha(b),f.sha256);assert.equal(b.length,f.bytes);pins.set(f.path,f);}
const source=(url:string)=>readFileSync(path.join('public',url));
assert.equal(sha(source('/content/routes/nyc-f/manifest.json')),mappings.sourceManifestSha256);
let newTriangles=0,changedImageBytes=0,sourceImageBytes=0,decodedTextureDelta=0;
for(const image of mappings.images){const b=source(image.sourceUrl),out=read(image.file);assert.equal(sha(b),image.sourceSha256);assert.equal(out.subarray(0,8).toString('hex'),'89504e470d0a1a0a');changedImageBytes+=out.length;sourceImageBytes+=b.length;decodedTextureDelta+=(out.readUInt32BE(16)*out.readUInt32BE(20)-b.readUInt32BE(16)*b.readUInt32BE(20))*4;}
for(const replacement of mappings.meshes){
 const b=source(replacement.sourceUrl);assert.equal(sha(b),replacement.sourceSha256);assert(!/signal|glow|marker|beacon|speed|tripper|optrip/i.test(replacement.sourcePath));
 const before=JSON.parse(b.toString()),g=JSON.parse(read(replacement.file).toString()),directory=path.posix.dirname(replacement.file);
 const buffers=(g.buffers??[]).map((r:any)=>{const file=path.posix.join(directory,r.uri);assert(pins.has(file),`Missing mesh resource ${file}`);return read(file);});
 for(const r of g.images??[])assert(pins.has(path.posix.join(directory,r.uri)),'Missing image closure');
 if(replacement.recipe!=='saved-nyc-departure-source-matched'){
  assert.deepEqual(g.nodes,before.nodes);assert.deepEqual(g.scenes,before.scenes);
  const expected=structuredClone(before),gains=new Map<number,number[]>();
  for(const [i,image] of (before.images??[]).entries()){const replacement=mappings.images.find((r:any)=>r.sourceUrl===image.uri);if(replacement?.linearGain)gains.set(i,replacement.linearGain);}
  applySourceTone(expected,gains);
  assert.deepEqual(g.materials.slice(0,before.materials.length),expected.materials);
  assert.deepEqual(g.accessors.slice(0,before.accessors.length),before.accessors);
  assert.deepEqual(g.bufferViews.slice(0,before.bufferViews.length),before.bufferViews);
  before.buffers.forEach((r:any,i:number)=>assert.equal(sha(buffers[i]),sha(source(path.posix.resolve(path.posix.dirname(replacement.sourceUrl),r.uri)))));
  for(let i=0;i<before.meshes.length;i++)assert.deepEqual(g.meshes[i].primitives.slice(0,before.meshes[i].primitives.length),before.meshes[i].primitives);
  for(const p of g.meshes[0].primitives.slice(before.meshes[0].primitives.length)){
   const vertices=accessor(g,buffers,p.attributes.POSITION),normals=accessor(g,buffers,p.attributes.NORMAL);assert(vertices.flat().every(Number.isFinite));
   for(let i=0;i<vertices.length;i+=3){const a=vertices[i+1].map((v,j)=>v-vertices[i][j]),b=vertices[i+2].map((v,j)=>v-vertices[i][j]),cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];assert(cross.reduce((sum,v,j)=>sum+v*normals[i][j],0)>0,'New winding/normal disagreement');}
  }
 }
 newTriangles+=replacement.addedTriangles??0;
}
for(const v of mappings.recovery?.variants??[]){
 const original=JSON.parse(source(mappings.variants.find((r:any)=>r.id===v.sourceVariantId).serviceUrl).toString()),ids=new Set(original.placements.map((p:any)=>p.id));
 const irBytes=readFileSync(v.irPath);assert.equal(sha(irBytes),v.irSha256);const ir=JSON.parse(irBytes.toString()),byId=new Map(ir.normalized.placements.map((p:any)=>[p.id,p]));
 for(const p of v.placements){assert(!ids.has(p.id));const saved:any=byId.get(p.id);assert(saved);assert.deepEqual({...p,assetId:saved.assetId},saved,'Recovered pose drifted from source IR');}
}
for(const asset of mappings.recovery?.assets??[]){
 assert(pins.has(asset.file));if(asset.kind!=='mesh')continue;
 const g=JSON.parse(read(asset.file).toString()),directory=path.posix.dirname(asset.file),buffers=(g.buffers??[]).map((b:any)=>read(path.posix.join(directory,b.uri)));
 for(const r of [...g.buffers??[],...g.images??[]])assert(pins.has(path.posix.join(directory,r.uri)));
 for(const mesh of g.meshes??[])for(const p of mesh.primitives)assert(accessor(g,buffers,p.attributes.POSITION).flat().every(Number.isFinite));
}
const result={variants:mappings.variants.length,images:mappings.images.length,meshes:mappings.meshes.length,files:pins.size,sourceImageBytes,changedImageBytes,decodedTextureDelta,addedRailTrianglesAcrossUniqueAssets:newTriangles,status:'integrity-and-source-geometry-parity-verified-user-visual-review-pending'};
writeFileSync(path.join(root,'verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
