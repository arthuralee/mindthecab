/** Saved ground layer: offline material/UV changes only, retained by later F publication. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {accessor} from '../remaster/railProfiles';
export const groundPrefix='/content/routes/nyc-f-remastered/';
export const groundHash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
export const groundJson=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export function groundMesh(g:any,sourceUrl:string,read:(url:string)=>Buffer,images:Map<string,{url:string;gain:number[]}>,save:(extension:string,b:Buffer)=>string){
 const before=structuredClone(g),materials=new Set<number>();
 for(const m of g.materials??[]){const p=m.pbrMetallicRoughness,t=p?.baseColorTexture?.index;if(t===undefined)continue;const image=g.images[g.textures[t].source],r=images.get(path.posix.resolve(path.posix.dirname(sourceUrl),image.uri));if(!r)continue;materials.add(g.materials.indexOf(m));const base=p.baseColorFactor??[1,1,1,1];p.baseColorFactor=base.map((v:number,c:number)=>c<3?v*r.gain[c]:v);}
 if(!materials.size)return undefined;
 const buffers=(g.buffers??[]).map((b:any)=>read(path.posix.resolve(path.posix.dirname(sourceUrl),b.uri))),chunks:Buffer[]=[];let offset=0;
 for(const mesh of g.meshes??[])for(const p of mesh.primitives)if(materials.has(p.material)){
  const vertices=accessor(g,buffers,p.attributes.POSITION),normals=p.attributes.NORMAL===undefined?undefined:accessor(g,buffers,p.attributes.NORMAL),uv=Buffer.alloc(vertices.length*8);vertices.forEach((v,i)=>{const n=normals?.[i]??[0,1,0],axis=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))),u=axis===0?v[2]:v[0],w=axis===1?v[2]:v[1];uv.writeFloatLE(u/1.5,i*8);uv.writeFloatLE(w/1.5,i*8+4);});
  const view=g.bufferViews.length;g.bufferViews.push({buffer:g.buffers.length,byteOffset:offset,byteLength:uv.length,target:34962});offset+=uv.length;chunks.push(uv);p.attributes.TEXCOORD_0=g.accessors.length;g.accessors.push({bufferView:view,componentType:5126,count:vertices.length,type:'VEC2'});
 }
 for(const image of g.images??[]){const r=images.get(path.posix.resolve(path.posix.dirname(sourceUrl),image.uri));if(r)image.uri=r.url;}
 const bin=Buffer.concat(chunks);g.buffers.push({uri:save('.bin',bin),byteLength:bin.length});
 // Keep all original shape, topology, transforms and non-ground shading exactly.
 assert.deepEqual(g.nodes,before.nodes);assert.deepEqual(g.scenes,before.scenes);assert.equal(g.materials.length,before.materials.length);assert.equal(g.meshes.length,before.meshes.length);
 for(let m=0;m<g.meshes.length;m++){assert.equal(g.meshes[m].primitives.length,before.meshes[m].primitives.length);for(let i=0;i<g.meshes[m].primitives.length;i++){const a=g.meshes[m].primitives[i],b=before.meshes[m].primitives[i];const restored={...a,attributes:{...a.attributes}};if('TEXCOORD_0'in b.attributes)restored.attributes.TEXCOORD_0=b.attributes.TEXCOORD_0;else delete restored.attributes.TEXCOORD_0;assert.deepEqual(restored,b);}}
 before.materials.forEach((m:any,i:number)=>{if(!materials.has(i))assert.deepEqual(g.materials[i],m);else{assert.equal(g.materials[i].pbrMetallicRoughness.baseColorFactor[3],(m.pbrMetallicRoughness.baseColorFactor??[1,1,1,1])[3]);assert.deepEqual({...g.materials[i],pbrMetallicRoughness:{...g.materials[i].pbrMetallicRoughness,baseColorFactor:m.pbrMetallicRoughness.baseColorFactor}},m);}});
 assert.deepEqual(g.accessors.slice(0,before.accessors.length),before.accessors);assert.deepEqual(g.bufferViews.slice(0,before.bufferViews.length),before.bufferViews);assert.deepEqual(g.buffers.slice(0,before.buffers.length),before.buffers);
 return {bytes:groundJson(g),uvBytes:bin.length};
}
export function applySavedGround(publicRoot:string,candidate:string,retainedVariantIds?:string[]){
 const record=JSON.parse(readFileSync(path.join(candidate,'approval.json'),'utf8')),manifestFile=path.join(publicRoot,groundPrefix,'manifest.json'),manifest=JSON.parse(readFileSync(manifestFile,'utf8')),pins=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p]));
 const read=(url:string)=>{const b=readFileSync(path.join(publicRoot,url)),p=pins.get(url);assert(p&&p.sha256===groundHash(b)&&p.bytes===b.length,'Changed ground source '+url);return b;};
 const put=(url:string,b:Buffer)=>{mkdirSync(path.dirname(path.join(publicRoot,url)),{recursive:true});writeFileSync(path.join(publicRoot,url),b);pins.set(url,{url,bytes:b.length,sha256:groundHash(b)});};
 for(const r of record.replacements)assert.equal(groundHash(read(r.sourceUrl)),r.sourceSha256,'Ground source changed; review saved mappings');
 for(const p of record.outputs){const b=readFileSync(path.join(candidate,p.file));assert.equal(b.length,p.bytes);assert.equal(groundHash(b),p.sha256);put(p.url,b);}
 const replacements=new Map<string,any>(record.replacements.map((r:any)=>[r.sourceUrl,r])),targets=new Map<string,any>(record.replacements.map((r:any)=>[r.url,r])),counts:any[]=[];
 for(const [id,v]of Object.entries(manifest.variants)as [string,any][]){const parent=JSON.parse(read(v.serviceUrl).toString()),service=structuredClone(parent);let meshes=0;
  for(const a of Object.values(service.assets)as any[]){const r=replacements.get(a.url);if(r){a.url=r.url;a.bytes=pins.get(r.url).bytes;a.sha256=pins.get(r.url).sha256;if(r.kind==='texture'){a.width=256;a.height=256;}else meshes++;}else if(targets.get(a.url)?.kind==='mesh')meshes++;}
  if(!meshes)continue;
  for(const key of Object.keys(parent).filter(k=>k!=='assets'))assert.deepEqual(service[key],parent[key],'Ground pass changed '+key);put(v.serviceUrl,groundJson(service));
  const evidenceUrl=groundPrefix+'variants/'+id+'/GROUND.json';put(evidenceUrl,groundJson({status:'sample-selected-family-rollout-awaiting-user-review',source:record.savedCandidate,approvalSha256:groundHash(readFileSync(path.join(candidate,'approval.json'))),changedMeshBindings:meshes,geometryChanged:false,scope:'Saved ballast texture/UV pass; bright incompatible ballast and other ground families retained.'}));v.evidence={...v.evidence,'GROUND.json':evidenceUrl};
  if(v.evidence['REMASTER.md']){const url=v.evidence['REMASTER.md'],text=read(url).toString();if(!text.includes('## Saved ground pass'))put(url,Buffer.from(text+'\n## Saved ground pass\n\nReviewed fine-ballast tile and 1.5 m texture scale applied to matching ground materials. Original per-material shade factors retained; no geometry, draw primitives, placements, train/cab or operations changed. Bright incompatible ballast and other ground artwork retained. Exact saved mappings and pending broader review: GROUND.json and ground-evidence/approval.json.\n'));}
  counts.push({id,meshes});
 }
 if(retainedVariantIds){assert.deepEqual(counts.map(v=>v.id).sort(),retainedVariantIds.slice().sort(),'Ground coverage changed for the retained variants');assert(record.variantCount>=counts.length,'Saved ground coverage is smaller than the retained selection');}
 else assert.equal(counts.length,record.variantCount,'Ground coverage changed; inspect variants before publishing');
 put(groundPrefix+'ground-evidence/approval.json',readFileSync(path.join(candidate,'approval.json')));if(existsSync(path.join(candidate,'generation.json')))put(groundPrefix+'ground-evidence/generation.json',readFileSync(path.join(candidate,'generation.json')));manifest.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=groundHash(groundJson({variants:manifest.variants,files:manifest.files})).slice(0,24);writeFileSync(manifestFile,groundJson(manifest));return {buildId:manifest.buildId,variants:counts.length,bindings:counts.reduce((n,v)=>n+v.meshes,0)};
}
export function retainSavedGround(stage:string,parentManifest:any,publicRoot:string,retainedVariantIds?:string[]){
 const url=groundPrefix+'ground-evidence/approval.json',pin=parentManifest.files.find((p:any)=>p.url===url);let candidate:string,approvalSha256:string;
 if(pin){const b=readFileSync(path.join(publicRoot,url));assert.equal(groundHash(b),pin.sha256,'Changed saved ground evidence');assert.equal(b.length,pin.bytes,'Changed ground evidence size');candidate=path.resolve(JSON.parse(b.toString()).savedCandidate);approvalSha256=pin.sha256;}
 else{
  // Pruned packages retain each variant's exact, pinned GROUND.json. Its source/hash
  // identifies the current saved candidate, including later ground revisions.
  const references=[];
  for(const id of retainedVariantIds??Object.keys(parentManifest.variants)){
   const evidence=parentManifest.variants[id]?.evidence?.['GROUND.json'];if(!evidence)throw Error('Retained ground reference missing '+id);
   const p=parentManifest.files.find((p:any)=>p.url===evidence),b=readFileSync(path.join(publicRoot,evidence));assert(p&&p.bytes===b.length&&p.sha256===groundHash(b),'Changed retained ground reference');
   const record=JSON.parse(b.toString());assert(typeof record.source==='string'&&typeof record.approvalSha256==='string','Invalid retained ground reference');references.push({candidate:path.resolve(record.source),approvalSha256:record.approvalSha256});
  }
  assert(references.length,'Retained ground references missing');for(const reference of references)assert.deepEqual(reference,references[0],'Conflicting retained ground candidates');({candidate,approvalSha256}=references[0]);
 }
 assert.equal(groundHash(readFileSync(path.join(candidate,'approval.json'))),approvalSha256,'Saved ground candidate missing or changed; restore it before publication');return applySavedGround(stage,candidate,retainedVariantIds);
}
