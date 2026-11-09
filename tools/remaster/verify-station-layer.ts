/** Audit a saved station layer against its exact predecessor; never activates. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {validateScenery} from '../../src/content/scenery';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function saved(directory:string){
 const record=JSON.parse(readFileSync(path.join(directory,'candidate.json'),'utf8')),prefix=`/content/routes/${record.targetFamily}/`;
 assert(/^[a-z0-9][a-z0-9_-]*$/.test(record.targetFamily));const pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>{assert(url.startsWith(prefix));return pinnedRead(path.join(directory,'public'),url.slice(1),pins.get(url));};
 for(const pin of record.outputs)read(pin.url);
 const bytes=read(prefix+'manifest.json');assert.equal(sha256(bytes),record.manifestSha256);return{record,prefix,pins,read,manifest:JSON.parse(bytes.toString())};
}
export function verifyStationLayer(base:string,candidate:string){
 const a=saved(path.resolve(base)),b=saved(path.resolve(candidate)),proof=b.record.stationLighting;assert(proof,'Missing station scope');
 assert.equal(a.record.targetFamily,b.record.targetFamily);assert.equal(a.record.manifestSha256,proof.sourceManifestSha256);assert.equal(b.record.parentTargetManifestSha256,a.record.manifestSha256);
 assert.equal(a.record.sourceManifestSha256,b.record.sourceManifestSha256);assert.deepEqual(a.record.catalog,b.record.catalog);
 const id=proof.variantId,sourceUrl=a.manifest.variants[id].serviceUrl,targetUrl=b.manifest.variants[id].serviceUrl;assert.equal(sourceUrl,targetUrl);
 const before=JSON.parse(a.read(sourceUrl).toString()),after=JSON.parse(b.read(targetUrl).toString());
 const serviceFields=new Set([...Object.keys(before),...Object.keys(after)].filter(k=>!['scenery','assets'].includes(k)));for(const key of serviceFields)assert.deepEqual(after[key],before[key],'Changed service field '+key);
 const permitted=new Set([a.prefix+'manifest.json',a.prefix+'REMASTER.md',sourceUrl]);let retainedFiles=0;
 for(const pin of a.record.outputs)if(!permitted.has(pin.url)){const next=b.pins.get(pin.url);assert(next&&next.sha256===pin.sha256&&next.bytes===pin.bytes,'Changed historical file '+pin.url);retainedFiles++;}
 const originalEnvironments=before.scenery.rendering?.environments??(before.scenery.rendering?.environment?[before.scenery.rendering.environment]:[]),newEnvironments=after.scenery.rendering.environments;
 if(proof.operation==='relight'){
  assert.equal(newEnvironments.length,originalEnvironments.length);assert.equal(originalEnvironments.filter((v:any)=>v.url===a.record.stationLighting.environmentUrl).length,1);
  assert.deepEqual(newEnvironments,originalEnvironments.map((v:any)=>v.url===a.record.stationLighting.environmentUrl?{...v,url:proof.environmentUrl}:v));assert.deepEqual(b.record.staticPassengers,a.record.staticPassengers,'Relighting changed saved figures');
 }else{assert.equal(newEnvironments.length,originalEnvironments.length+1);assert.deepEqual(newEnvironments.slice(0,originalEnvironments.length),originalEnvironments);assert.equal(newEnvironments.at(-1).url,proof.environmentUrl);}
 const scenery=structuredClone(after.scenery);delete scenery.rendering.environments;
 if(before.scenery.rendering?.environment)scenery.rendering.environment=before.scenery.rendering.environment;else if(before.scenery.rendering?.environments)scenery.rendering.environments=before.scenery.rendering.environments;else if(!before.scenery.rendering)delete scenery.rendering;
 const expected=before.scenery.lighting.zones.map((z:any)=>z.id===proof.station.id?{...z,ambient:proof.station.ambient,pointIntensity:0}:z);assert.deepEqual(after.scenery.lighting.zones,expected);scenery.lighting.zones=before.scenery.lighting.zones;assert.deepEqual(scenery,before.scenery);validateScenery(after.scenery);
 const selected=new Set<string>(proof.mappings.map((m:any)=>after.placements.find((v:any)=>v.positionMeters===m.chunk)?.assetId)),changedMeshes:any[]=[];assert(!selected.has(undefined as any),'Missing lighting placement');assert.deepEqual(Object.keys(after.assets).sort(),Object.keys(before.assets).sort());let unchangedMeshes=0;
 for(const[assetId,source]of Object.entries(before.assets) as [string,any][]){
  const next=after.assets[assetId];if(!selected.has(assetId)){assert.deepEqual(next,source,'Changed unselected asset '+assetId);if(source.kind==='mesh')unchangedMeshes++;continue;}
  assert.equal(source.kind,'mesh');const{url:u,bytes:n,sha256:h,...sourceIdentity}=source,{url:v,bytes:m,sha256:j,...nextIdentity}=next;assert.deepEqual(nextIdentity,sourceIdentity);
  const old=JSON.parse(a.read(source.url).toString()),g=JSON.parse(b.read(next.url).toString());
  for(const key of['buffers','bufferViews','accessors'])assert.deepEqual(g[key].slice(0,old[key].length),old[key],'Changed original geometry storage');
  const placement=after.placements.find((p:any)=>p.assetId===assetId),lighting=proof.mappings.find((m:any)=>m.chunk===placement.positionMeters),figures=b.record.staticPassengers.mappings.find((m:any)=>m.assetId===assetId);
  assert(lighting&&figures);const remapped=new Set([...lighting.bakedNodeIds,...(proof.operation==='relight'?[]:figures.groups.map((g:any)=>g.node))]);let movingLeaves=0;
  if(proof.operation==='relight')for(const group of figures.groups)assert.equal(g.nodes[group.node].mesh,old.nodes[group.node].mesh,'Relighting remapped a saved passenger');
  for(let i=0;i<old.nodes.length;i++){const{mesh:x,...pose}=old.nodes[i],{mesh:y,...newPose}=g.nodes[i];assert.deepEqual(newPose,pose,'Changed source node pose/hierarchy');if(!remapped.has(i))assert.equal(y,x,'Unselected node remapped');if(/\/(left|right)$/.test(pose.name??'')){assert.equal(y,x);movingLeaves++;}}
  for(let i=0;i<old.meshes.length;i++)for(let p=0;p<old.meshes[i].primitives.length;p++){const source=old.meshes[i].primitives[p],next=g.meshes[i].primitives[p],{COLOR_0:color,...attrs}=source.attributes,{COLOR_0:color2,...newAttrs}=next.attributes;assert.deepEqual(newAttrs,attrs,'Changed source mesh coordinates');assert.deepEqual(next.indices,source.indices);assert.equal(next.material,source.material);}
  changedMeshes.push({assetId,originalNodes:old.nodes.length,sourcePoseHierarchyExact:true,originalGeometryStorageExact:true,movingLeaves,passengers:figures.passengers});
 }
 assert.equal(changedMeshes.length,selected.size);return{schemaVersion:1,sourceManifestSha256:a.record.manifestSha256,targetManifestSha256:b.record.manifestSha256,retainedHistoricalFiles:retainedFiles,allOtherServiceFieldsExact:true,oldReflectionSectionsExact:true,allOtherSceneryExact:true,unchangedMeshes,changedMeshes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use <saved-base> <saved-station-candidate> <new-report.json>');assert(!existsSync(c),'Use a fresh audit report');const report=verifyStationLayer(a,b);writeFileSync(c,json(report));console.log(JSON.stringify(report));}
