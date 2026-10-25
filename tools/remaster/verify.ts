import path from 'node:path';
const publicRoot=path.resolve(process.env.CONTENT_PUBLIC_ROOT??'reference-content/staging/public');
import { readFile } from 'node:fs/promises';
import { sha256 } from '../../src/remaster/package';
import type { RemasteredManifest } from '../../src/content/remastered';
const manifest:RemasteredManifest=JSON.parse(await readFile(path.join(publicRoot,'content/remastered/manifest.json'),'utf8'));
const unique=new Set<string>(), nodeNames=new Set<string>();
const chunkNodes=new Map<string,number>(), chunkImages=new Set<string>();
for(const resource of Object.values(manifest.resources)) {
 const bytes=await readFile(path.join(publicRoot,resource.url));
 if(bytes.length!==resource.bytes||sha256(bytes)!==resource.sha256) throw Error(`Integrity mismatch ${resource.id}`);
 for(const id of resource.dependencies) if(!manifest.resources[id]) throw Error(`Missing dependency ${resource.id} -> ${id}`);
 if(resource.kind==='gltf') {
  const gltf=JSON.parse(bytes.toString('utf8'));
  if(manifest.chunks.some(chunk=>chunk.resourceId===resource.id)) {
   for(const node of gltf.nodes??[])if(node.name?.startsWith('placement-'))chunkNodes.set(node.name,(chunkNodes.get(node.name)??0)+1);
   for(const image of gltf.images??[])chunkImages.add(new URL(image.uri,`http://local${resource.url}`).pathname);
  }
  for(const node of gltf.nodes??[])if(node.name)nodeNames.add(node.name);
  for(const entry of [...gltf.buffers??[],...gltf.images??[]]) {
   if(!entry.uri||entry.uri.startsWith('data:'))continue;
   const url=new URL(entry.uri,`http://local${resource.url}`).pathname;
   if(!Object.values(manifest.resources).some(r=>r.url===url)) throw Error(`Untracked glTF dependency ${url}`);
  }
 }
 unique.add(resource.url);
}
if(manifest.resources['route.json']) {
 const service=JSON.parse(await readFile(path.join(publicRoot,manifest.serviceUrl),'utf8'));
 for(const p of service.placements.filter((p:any)=>p.positionMeters>=manifest.sampleBounds.startMeters&&p.positionMeters<manifest.sampleBounds.endMeters))if(chunkNodes.get(p.id)!==1)throw Error(`Source placement missing or duplicated: ${p.id}`);
 const imageHashes=new Set(await Promise.all([...chunkImages].map(async url=>sha256(await readFile(path.join(publicRoot,url))))));
 const treatmentResource=manifest.resources['softening.json'];
 const treatments=treatmentResource?JSON.parse(await readFile(path.join(publicRoot,treatmentResource.url),'utf8')).images:[];
 for(const treatment of treatments){
  const source=(Object.values(service.assets) as any[]).find(asset=>asset.sourcePath===treatment.sourcePath);
  if(!source||sha256(await readFile(path.join(publicRoot,source.url)))!==treatment.inputSha256||!imageHashes.has(treatment.outputSha256))throw Error(`Unresolved softened source image ${treatment.sourcePath}`);
 }
 for(const asset of Object.values(service.assets) as any[])if(asset.kind==='texture'&&/\/(shw_|cen_|adm_|psd_)/i.test(asset.sourcePath)){
  const treatment=treatments.find((item:any)=>item.sourcePath===asset.sourcePath);
  if(!imageHashes.has(treatment?.outputSha256??sha256(await readFile(path.join(publicRoot,asset.url)))))throw Error(`Station-specific source texture lost: ${asset.sourcePath}`);
 }
}
if(manifest.resources['station/world-bindings.json']&&!manifest.worldBindings)throw Error('Authored PSD geometry requires manifest live bindings');
if(manifest.worldBindings) {
 const seen=new Set<string>();
 if(!manifest.worldBindings.platformDoors.length)throw Error('PSD candidate has no authored bays');
 for(const station of manifest.worldBindings.stations??[])if(!manifest.worldBindings.platformDoors.some(door=>door.stopMeters===station.stopMeters))throw Error(`Station ${station.name} has no platform door bindings`);
 for(const door of manifest.worldBindings.platformDoors){
  for(const name of [door.leftNode,door.rightNode]){if(!nodeNames.has(name)||seen.has(name))throw Error(`Missing or ambiguous PSD leaf binding ${name}`);seen.add(name);}
  if(![door.bayMeters,door.stopMeters,door.travelMeters,...door.slideVector].every(Number.isFinite)||door.slideVector.length!==3||Math.abs(Math.hypot(...door.slideVector)-1)>1e-6||door.travelMeters<=0||door.travelMeters>1.5)throw Error(`Invalid PSD movement ${door.leftNode}`);
 }
}
for(const [pinned,original] of [[manifest.serviceUrl,'/content/island-line/service.json'],[manifest.trainUrl,'/content/island-line/train.json']]) {
 const bytes=await readFile(path.join(publicRoot,pinned),'utf8');
 const restored=bytes.replaceAll(`/content/remastered/${manifest.buildId}/source/`,'/content/island-line/');
 if(restored!==await readFile(path.join(publicRoot,original),'utf8'))throw Error(`Operational source changed: ${original}`);
}
const cab=JSON.parse(await readFile(path.join(publicRoot,manifest.resources[manifest.cab.resourceId].url),'utf8'));
for(const [binding,name] of Object.entries(manifest.cab.bindings)) {
 const source=binding.endsWith('Material')?cab.materials:cab.nodes;
 if(!source.some((item:{name:string})=>item.name===name)) throw Error(`Missing cab binding ${binding}: ${name}`);
}
if(manifest.chunks.length<3||!manifest.chunks.some(chunk=>chunk.startMeters>625)) throw Error('Missing independent later chunk');
console.log(JSON.stringify({buildId:manifest.buildId,logicalResources:Object.keys(manifest.resources).length,uniqueFiles:unique.size,chunks:manifest.chunks.length,originalChunks:manifest.originalChunks.length,cabBindings:Object.keys(manifest.cab.bindings).length}));
