import { readFile } from 'node:fs/promises';
import { sha256 } from '../../src/remaster/package';
import type { RemasteredManifest } from '../../src/content/remastered';
const manifest:RemasteredManifest=JSON.parse(await readFile('public/content/remastered/manifest.json','utf8'));
const unique=new Set<string>();
for(const resource of Object.values(manifest.resources)) {
 const bytes=await readFile(`public${resource.url}`);
 if(bytes.length!==resource.bytes||sha256(bytes)!==resource.sha256) throw Error(`Integrity mismatch ${resource.id}`);
 for(const id of resource.dependencies) if(!manifest.resources[id]) throw Error(`Missing dependency ${resource.id} -> ${id}`);
 if(resource.kind==='gltf') {
  const gltf=JSON.parse(bytes.toString('utf8'));
  for(const entry of [...gltf.buffers??[],...gltf.images??[]]) {
   if(!entry.uri||entry.uri.startsWith('data:'))continue;
   const url=new URL(entry.uri,`http://local${resource.url}`).pathname;
   if(!Object.values(manifest.resources).some(r=>r.url===url)) throw Error(`Untracked glTF dependency ${url}`);
  }
 }
 unique.add(resource.url);
}
for(const [pinned,original] of [[manifest.serviceUrl,'/content/island-line/service.json'],[manifest.trainUrl,'/content/island-line/train.json']]) {
 const bytes=await readFile(`public${pinned}`,'utf8');
 const restored=bytes.replaceAll(`/content/remastered/${manifest.buildId}/source/`,'/content/island-line/');
 if(restored!==await readFile(`public${original}`,'utf8'))throw Error(`Operational source changed: ${original}`);
}
const cab=JSON.parse(await readFile(`public${manifest.resources[manifest.cab.resourceId].url}`,'utf8'));
for(const [binding,name] of Object.entries(manifest.cab.bindings)) {
 const source=binding.endsWith('Material')?cab.materials:cab.nodes;
 if(!source.some((item:{name:string})=>item.name===name)) throw Error(`Missing cab binding ${binding}: ${name}`);
}
if(manifest.chunks.length<3||manifest.chunks[2].startMeters<=625) throw Error('Missing independent later chunk');
console.log(JSON.stringify({buildId:manifest.buildId,logicalResources:Object.keys(manifest.resources).length,uniqueFiles:unique.size,chunks:manifest.chunks.length,originalChunks:manifest.originalChunks.length,cabBindings:Object.keys(manifest.cab.bindings).length}));
