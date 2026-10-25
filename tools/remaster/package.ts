import { createHash } from 'node:crypto';
import type { RangeOverride } from './overrides';
import type { DeliveryChunk, SavedDeliveryManifest, DeliveryResource } from '../../src/content/delivery';
import type { ContentManifest, ImportedService } from '../../src/content/imported';
export const sha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
/** Repackage saved approved output; filenames and JSON ordering are deterministic. */
export function packageRemaster(saved: Record<string,Uint8Array>, service: ImportedService, source: ContentManifest, sourceHashes: Record<string,string>, ranges?: RangeOverride[]) {
 const files = new Map<string,Uint8Array>(), resources: Record<string,DeliveryResource> = {};
 const text = (s:string)=>new TextEncoder().encode(s);
 const add = (id:string, bytes:Uint8Array, ext:string, kind:DeliveryResource['kind'], dependencies:string[]=[]) => {
  const hash=sha256(bytes), name=`${hash}.${ext}`; files.set(name,bytes);
  resources[id]={id,url:name,sha256:hash,bytes:bytes.length,kind,dependencies}; return id;
 };
 for(const key of Object.keys(saved).sort().filter(k=>!k.endsWith('.gltf'))) {
  const ext=key.split('.').pop()!; add(key,saved[key],ext,ext==='bin'?'buffer':ext==='json'?'metadata':'texture');
 }
 for(const key of Object.keys(saved).sort().filter(k=>k.endsWith('.gltf'))) {
  const json=JSON.parse(new TextDecoder().decode(saved[key])), prefix=key.slice(0,key.lastIndexOf('/')+1), deps:string[]=[];
  for(const item of [...(json.buffers??[]),...(json.images??[])]) {
   if(!item.uri || item.uri.startsWith('data:')) continue;
   const id=prefix+item.uri; if(!resources[id]) throw new Error(`Missing exported dependency ${id}`);
   deps.push(id); item.uri=resources[id].url;
  }
  add(key,text(JSON.stringify(json)), 'gltf','gltf',[...new Set(deps)]);
 }
 const defaultChunks:DeliveryChunk[]=[['station',390,534],['tunnel-near',534,702],['tunnel-later',702,870]].map(([name,start,end])=>({id:`remastered/${name}`,startMeters:Number(start),endMeters:Number(end),resourceId:`${name}/${name}.gltf`,presentation:'remastered'}));
 const chunks:DeliveryChunk[]=ranges ? ranges.map(range=>({id:range.id,startMeters:range.startMeters,endMeters:range.endMeters,resourceId:range.resourceId,presentation:'remastered'})) : defaultChunks;
 for(const chunk of chunks) if(!resources[chunk.resourceId]) throw Error(`Override ${chunk.id} missing replacement ${chunk.resourceId}`);
 const originalChunks:DeliveryChunk[]=[];
 const max=Math.max(...service.placements.map(p=>p.positionMeters),...service.serviceStops.map(s=>s.positionMeters))+250;
 for(let start=0;start<max;start+=250) {
  const placements=service.placements.filter(p=>p.positionMeters>=start&&p.positionMeters<start+250);
  if(!placements.length) continue;
  const id=`original/${start}`, resourceId=`${id}/placements`;
  add(resourceId,text(JSON.stringify(placements.map(p=>p.id))),'json','metadata');
  originalChunks.push({id,startMeters:start,endMeters:start+250,resourceId,placementIds:placements.map(p=>p.id),presentation:'original'});
 }
 const manifest:SavedDeliveryManifest={schemaVersion:3,id:'island-line-a246-remastered',buildId:'',serviceUrl:source.serviceUrl,trainUrl:source.trainUrl,resources,chunks,originalChunks,
  cab:{resourceId:'cab/cab.gltf',bindings:{root:'art cab / camera-local assembly',speedNeedle:'art cab / speed primary needle',brakeNeedle:'art cab / pressure primary needle',reservoirNeedle:'art cab / main reservoir needle',handle:'art cab / combined power brake handle',leftFrame:'art cab / left window jamb',rightFrame:'art cab / right window jamb',doorsMaterial:'art cab / doors proved lens',emergencyMaterial:'art cab / emergency lens'}},
  sampleBounds:{startMeters:390,endMeters:870,platformEndMeters:520},provenance:{sourceBuildId:source.buildId,tool:'Mind The Cab offline study export 1 / Babylon 8.56.2',approvedStudy:'docs/reports/art-study-handoff.md',sourceHashes}};
 const route = saved['route.json'] ? JSON.parse(new TextDecoder().decode(saved['route.json'])) : null;
 if(route) manifest.sampleBounds={startMeters:route.startMeters,endMeters:route.endMeters,platformEndMeters:route.stations[0].endMeters};
 if(saved['world-bindings.json']) manifest.worldBindings=JSON.parse(new TextDecoder().decode(saved['world-bindings.json']));
 if(saved['station/world-bindings.json']) manifest.worldBindings=JSON.parse(new TextDecoder().decode(saved['station/world-bindings.json']));
 manifest.buildId=sha256(JSON.stringify(manifest)).slice(0,24);
 for(const resource of Object.values(resources)) resource.url=`/content/remastered/${manifest.buildId}/${resource.url}`;
 return {manifest,files};
}
