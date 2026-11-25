/** Resumable source-pinned tube-station lighting batch. Saved assets only; never activates. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {prepareTubeStation} from '../remaster/tubeStation';
import {assembleSavedLighting} from '../remaster/savedLighting';
import {encodeEnvironment} from '../remaster/encode-environment';
import {runSavedLightingBake,runSavedLightingTool} from '../remaster/run-station-batch';
import {validateScenery} from '../../src/content/scenery';
import {stationSurface} from './stationSurfaces';
import {sharp} from '../f-remaster/surfaces';
import {withAtlasAlpha} from '../remaster/textureAlpha';
import {replaceFixtureMaterials} from '../remaster/sceneDetail';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
function saved(base:string){
 const record=parse(path.join(base,'candidate.json')),prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((p:any)=>[p.url,p]));
 const read=(url:string)=>{assert(url.startsWith(prefix));const pin=pins.get(url);assert(pin,'Unpinned saved input');return pinnedRead(path.join(base,'public'),url.slice(1),pin);};
 const manifest=JSON.parse(read(prefix+'manifest.json').toString());assert.equal(sha256(read(prefix+'manifest.json')),record.manifestSha256);
 const serviceUrl=manifest.variants[record.coverage[0].id].serviceUrl;return{record,prefix,pins,read,manifest,serviceUrl,service:JSON.parse(read(serviceUrl).toString())};
}
export async function prepareRouteLighting(base:string,planFile:string,work:string){
 base=path.resolve(base);work=path.resolve(work);assert(!existsSync(work),'Use a fresh preparation');const source=saved(base),planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString());
 assert.equal(source.record.manifestSha256,p.sourceManifestSha256);assert.equal(p.schemaVersion,1);assert.equal(new Set(p.jobs.map((j:any)=>j.assetId)).size,p.jobs.length,'Repeated station mesh');
 if(p.sourceReview.reference)assert.equal(sha256(readFileSync(p.sourceReview.reference.file)),p.sourceReview.reference.sha256,'Changed photographic reference');
 const dependency=readFileSync(p.dependencyPreflight.file);assert.equal(sha256(dependency),p.dependencyPreflight.sha256);assert(!JSON.parse(dependency.toString()).findings.some((f:any)=>f.reconversionRequired),'Resolve dependency blockers first');
 mkdirSync(work,{recursive:true});writeFileSync(path.join(work,'plan.json'),planBytes);const outputs=new Map<string,any>(),jobs:any[]=[];
 const asset=(bytes:Buffer,ext:string)=>{const url=source.prefix+'assets/'+sha256(bytes)+ext,f=path.join(work,'prepared-public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,sha256:sha256(bytes),bytes:bytes.length});return url;};
 // Optional source-bound relighting starts from the unlit saved station shell,
 // avoiding duplicate fixtures and baked radiance from the preceding showcase.
 let geometryService=source.service,geometryRead=source.read;
 if(p.geometrySource){
  const input=p.geometrySource;assert.equal(input.family,source.record.sourceFamily);const url=`/content/routes/${input.family}/manifest.json`,bytes=readFileSync(path.join(input.publicRoot,url));assert.equal(sha256(bytes),input.manifestSha256);
  const owner=JSON.parse(bytes.toString()),pins=new Map<string,any>(owner.files.map((v:any)=>[v.url,v]));
  geometryRead=(url:string)=>{assert(url.startsWith(`/content/routes/${input.family}/`));const pin=pins.get(url);assert(pin);return pinnedRead(input.publicRoot,url.slice(1),pin);};
  geometryService=JSON.parse(geometryRead(owner.variants[input.variant].serviceUrl).toString());
 }
 const surfaceMappings:any[]=[],surfaceMap=new Map<string,string>();
 for(const t of p.surfaces??[]){
  const old=geometryRead(t.geometryUrl);assert.equal(sha256(old),t.sourceSha256);assert.equal(sha256(source.read(t.sourceUrl)),t.sourceSha256,'Changed current station art');
  const art=await stationSurface(t);let bytes=art.bytes;
  if(['wall','platform-wall'].includes(t.recipe)){
   const raw=await sharp(old).ensureAlpha().raw().toBuffer({resolveWithObject:true}),alpha=Buffer.alloc(raw.info.width*raw.info.height);for(let i=0;i<alpha.length;i++)alpha[i]=raw.data[i*4+3];
   const rgb=await sharp(bytes).removeAlpha().raw().toBuffer();bytes=await sharp(withAtlasAlpha(rgb,art.width,art.height,alpha,raw.info.width,raw.info.height),{raw:{width:art.width,height:art.height,channels:4}}).png().toBuffer();
  }
  const url=asset(bytes,'.png'),svgFile=path.join('vectors',sha256(art.svg)+'.svg');mkdirSync(path.join(work,'vectors'),{recursive:true});writeFileSync(path.join(work,svgFile),art.svg);
  surfaceMap.set(t.geometryUrl,url);surfaceMappings.push({...t,outputUrl:url,outputSha256:sha256(bytes),outputBytes:bytes.length,width:art.width,height:art.height,svgFile,svgSha256:sha256(art.svg),alphaPolicy:'Entire normalized source alpha envelope retained'});
 }
 for(const job of p.jobs){
  assert(/^[a-z0-9-]+$/.test(job.id));const a=source.service.assets[job.assetId],geometry=geometryService.assets[job.assetId];assert.equal(a?.kind,'mesh');if(job.currentSha256)assert.equal(sha256(source.read(a.url)),job.currentSha256,'Changed installed station');
  const bytes=geometryRead(geometry.url);assert.equal(sha256(bytes),job.sourceSha256,'Changed station input');assert.equal(geometry.sourceSha256,a.sourceSha256);assert.equal(geometry.sourcePath,a.sourcePath);
  const g=JSON.parse(bytes.toString()),originalNodes=structuredClone(g.nodes),buffers=g.buffers.map((b:any)=>geometryRead(b.uri));
  if(p.geometrySource){for(const r of [...g.buffers,...g.images])r.uri=surfaceMap.get(r.uri)??asset(geometryRead(r.uri),path.posix.extname(r.uri));}
  for(const change of job.materialFactors??[]){const m=g.materials[change.index];assert.deepEqual(m.pbrMetallicRoughness.baseColorFactor,change.source);m.pbrMetallicRoughness.baseColorFactor=change.output;}
  assert.equal(g.materials.length,job.materialCount,'Changed material layout');g.materials.forEach((m:any,i:number)=>m.name=job.name+' / retained surface '+i);
  const fixtureReplacement=job.replacedFixtureMaterials?replaceFixtureMaterials(g,job.replacedFixtureMaterials):undefined;
  const prepared=await prepareTubeStation(g,buffers,job,asset);for(let i=0;i<originalNodes.length;i++){const{mesh:a,...pose}=originalNodes[i],{mesh:b,...next}=g.nodes[i];assert.deepEqual(next,pose,'Station source pose drift');if(!fixtureReplacement?.some((v:any)=>v.node===i))assert.equal(b,a);}
  const url=asset(json(g),'.gltf'),dir=path.join(work,'jobs',job.id),input=path.join(dir,'input');mkdirSync(input,{recursive:true});const scenes:any[]=[];
  for(const offset of [-25,0,25]){
   const context=structuredClone(g);context.nodes.forEach((n:any,i:number)=>n.name=`s${offset}-n${i}`);context.materials.forEach((m:any,i:number)=>m.name=`s${offset}-m${i}`);
   if(offset)for(const id of context.scenes[context.scene??0].nodes){const n=context.nodes[id];assert(!n.rotation&&!n.matrix&&!n.scale,'Review transformed source root');n.translation=[...(n.translation??[0,0,0])];n.translation[2]+=offset;}
   for(const r of [...context.buffers,...context.images])if(!r.uri.startsWith('data:'))r.uri=path.relative(input,path.join(outputs.has(r.uri)?path.join(work,'prepared-public'):path.join(base,'public'),r.uri));
   const file=path.join(input,offset+'.gltf'),bytes=json(context);writeFileSync(file,bytes);scenes.push({chunk:offset,assetId:job.assetId,url,input:file,inputSha256:sha256(bytes),bake:offset===0,bakeMaterials:job.bakeMaterials,dynamicNodes:[]});
  }
  const config={schemaVersion:1,scenes,fixtures:prepared.fixtures,camera:{position:[0,2.3,12.5],forward:[0,-.12,1]},interiorReferences:Array.from({length:21},(_,i)=>[0,2.3,-25+i*5]),atlasSize:p.atlasSize,samples:p.samples,radianceScale:4,...(p.lightingMode?{lightingMode:p.lightingMode}:{}),output:path.join(dir,'baked')};
  writeFileSync(path.join(dir,'bake.json'),json(config));jobs.push({...job,preparedUrl:url,detail:{...prepared.detail,...(fixtureReplacement?{fixtureReplacement}:{})},scenes,configSha256:sha256(json(config))});
 }
 const preparation={base,sourceManifestSha256:p.sourceManifestSha256,planSha256:sha256(planBytes),jobs,surfaceMappings,outputs:[...outputs.values()]};writeFileSync(path.join(work,'preparation.json'),json(preparation));return{work,jobs:jobs.length,planSha256:preparation.planSha256};
}
export async function bakeRouteLighting(work:string,blender:string,through?:string){
 work=path.resolve(work);const prep=parse(path.join(work,'preparation.json'));assert.equal(sha256(readFileSync(path.join(work,'plan.json'))),prep.planSha256);const done:any[]=[];
 for(const job of prep.jobs){
  const dir=path.join(work,'jobs',job.id),config=path.join(dir,'bake.json'),report=path.join(dir,'baked/bake-report.json');assert.equal(sha256(readFileSync(config)),job.configSha256);for(const scene of job.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256);
  if(!existsSync(report)){assert(!existsSync(path.join(dir,'baked')),'Partial bake retained; select an explicit recovery workspace');console.log(JSON.stringify({station:job.name,phase:'bake',completed:done.length,total:prep.jobs.length}));await runSavedLightingBake(path.resolve(blender),config,path.join(dir,'blender.log'));}
  const r=parse(report);assert.equal(r.sourceConfigSha256,job.configSha256);assert.equal(r.lightingMode??'diffuse',parse(config).lightingMode??'diffuse','Lighting mode differs from prepared configuration');assert(r.coverage.every((c:any)=>c.fractions.every((v:number)=>v>.95)));done.push({id:job.id,configSha256:job.configSha256,reportSha256:sha256(readFileSync(report))});writeFileSync(path.join(work,'progress.json'),json({planSha256:prep.planSha256,done}));console.log(JSON.stringify({station:job.name,phase:'saved',completed:done.length,total:prep.jobs.length}));if(job.id===through)break;
 }
 return{work,completed:done.length,total:prep.jobs.length};
}
export function verifyDenoisedLighting(source:string,directory:string){
 const proof=parse(path.join(directory,'denoising.json')),report=parse(path.join(source,'bake-report.json'));assert.equal(proof.sourceBakeReportSha256,sha256(readFileSync(path.join(source,'bake-report.json'))),'Changed raw lighting report');
 assert.deepEqual(proof.mappings.map((m:any)=>m.chunk),report.chunks,'Incomplete denoising');
 for(const m of proof.mappings){
  const mesh=`mesh-${m.chunk}.json`,raw=`diffuse-${m.chunk}.rgb`,exr=`diffuse-${m.chunk}.exr`;
  assert.equal(sha256(readFileSync(path.join(source,exr))),m.sourceExrSha256,'Changed raw HDR bake');assert.equal(sha256(readFileSync(path.join(source,raw))),m.sourceRgbSha256,'Changed raw diffuse map');
  assert.equal(sha256(readFileSync(path.join(directory,exr))),m.outputExrSha256,'Changed denoised HDR');assert.equal(sha256(readFileSync(path.join(directory,raw))),m.outputRgbSha256,'Changed denoised pixels');
  assert.equal(readFileSync(path.join(directory,raw)).length,m.size*m.size*3);assert.deepEqual(readFileSync(path.join(directory,mesh)),readFileSync(path.join(source,mesh)),'Changed bake UVs/geometry');
 }
 assert.deepEqual(parse(path.join(directory,'bake-report.json')),{...report,denoising:proof});return proof;
}
export async function denoiseRouteLighting(work:string,blender:string,destination:string,follow=false){
 work=path.resolve(work);destination=path.resolve(destination);mkdirSync(destination,{recursive:true});const prep=parse(path.join(work,'preparation.json'));assert.equal(sha256(readFileSync(path.join(work,'plan.json'))),prep.planSha256);
 for(const job of prep.jobs){
  const source=path.join(work,'jobs',job.id,'baked'),out=path.join(destination,job.id),report=path.join(source,'bake-report.json');
  if(follow){
   const deadline=Date.now()+10*60_000,completed=()=>{try{const progress=parse(path.join(work,'progress.json'));return progress.planSha256===prep.planSha256&&progress.done.some((v:any)=>v.id===job.id&&v.reportSha256===sha256(readFileSync(report)));}catch{return false;}};
   // Completion is published only after Blender exits; file existence alone can
   // race the report writer or accept output from a subsequently failed process.
   while(!completed()){assert(Date.now()<deadline,'Timed out waiting for saved bake: '+job.id);await delay(1000);}
  }
  assert.equal(parse(report).sourceConfigSha256,job.configSha256);
  if(!existsSync(path.join(out,'denoising.json'))){assert(!existsSync(out),'Partial denoising retained; use an explicit recovery directory');console.log(JSON.stringify({station:job.name,phase:'denoise'}));await runSavedLightingTool(path.resolve(blender),'tools/remaster/denoise-saved-lighting.py',[source,out],path.join(destination,job.id+'.log'));}
  verifyDenoisedLighting(source,out);console.log(JSON.stringify({station:job.name,phase:'denoised-saved'}));
 }return{directory:destination,jobs:prep.jobs.length};
}
/** Resolve current saved image bindings across prior authoring layers; reject
 * ambiguous shared outputs instead of silently treating archived URLs as live. */
export function savedSurfaceBindings(mappings:any[],history:any[],read:(url:string)=>Buffer){
 const result=new Map<string,any>(mappings.map(v=>[v.sourceUrl,v])),prior=new Map<string,any>();
 for(const layer of history)for(const v of layer?.surfaceMappings??[])prior.set(v.sourceUrl,v);
 for(const v of mappings){const old=prior.get(v.sourceUrl);if(!old)continue;
  assert.equal(old.sourceSha256,v.sourceSha256,'Changed layered surface source');assert.equal(sha256(read(old.outputUrl)),old.outputSha256,'Changed preceding surface output');
  const existing=result.get(old.outputUrl);assert(!existing||existing.outputUrl===v.outputUrl,'Ambiguous shared surface replacement');result.set(old.outputUrl,v);
 }return result;
}
export async function finishRouteLighting(work:string,destination:string,denoised?:string){
 work=path.resolve(work);destination=path.resolve(destination);assert(!existsSync(destination));const prep=parse(path.join(work,'preparation.json')),p=parse(path.join(work,'plan.json')),source=saved(prep.base);assert.equal(sha256(readFileSync(path.join(work,'plan.json'))),prep.planSha256);assert.equal(source.record.manifestSha256,prep.sourceManifestSha256);
 cpSync(prep.base,destination,{recursive:true});const outputs=new Map(source.pins),put=(url:string,bytes:Buffer)=>{assert(url.startsWith(source.prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});return url;},asset=(b:Buffer,e:string)=>put(source.prefix+'assets/'+sha256(b)+e,b);
 for(const pin of prep.outputs)put(pin.url,pinnedRead(path.join(work,'prepared-public'),pin.url.slice(1),pin));const read=(url:string)=>{const pin=outputs.get(url);assert(pin);return pinnedRead(path.join(destination,'public'),url.slice(1),pin);};
 const surfaceMappings=structuredClone(prep.surfaceMappings??[]);
 for(const surface of surfaceMappings){const bytes=readFileSync(path.join(work,surface.svgFile));assert.equal(sha256(bytes),surface.svgSha256,'Changed authored vector');surface.svgFile=path.posix.join('photographic-vectors',surface.svgSha256+'.svg');mkdirSync(path.join(destination,'photographic-vectors'),{recursive:true});writeFileSync(path.join(destination,surface.svgFile),bytes);}
 const service=structuredClone(source.service),layers:any[]=[],cubes=new Map<string,string>(),surfaceMap=savedSurfaceBindings(prep.surfaceMappings??[],[...(source.record.routeLightingAncestors??[]),source.record.routeLighting],source.read);
 // Update each variant's own props/outdoor platforms as well as common shells.
 const surfaceMeshes=new Map<string,any>();
 function updateSurfaces(target:any){for(const a of Object.values(target.assets)as any[]){
  const image=surfaceMap.get(a.url);if(image&&a.kind==='texture'){Object.assign(a,{url:image.outputUrl,bytes:image.outputBytes,sha256:image.outputSha256,width:image.width,height:image.height});continue;}
  if(a.kind!=='mesh')continue;if(surfaceMeshes.has(a.url)){Object.assign(a,surfaceMeshes.get(a.url));continue;}const originalUrl=a.url,g=JSON.parse(source.read(a.url).toString());let changed=false;
  for(const image of g.images??[]){const replacement=surfaceMap.get(image.uri);if(replacement){image.uri=replacement.outputUrl;changed=true;}}
  if(changed){const b=json(g),replacement={url:asset(b,'.gltf'),bytes:b.length,sha256:sha256(b)};surfaceMeshes.set(originalUrl,replacement);Object.assign(a,replacement);}
 }}
 updateSurfaces(service);
 for(const job of prep.jobs){
  const dir=path.join(work,'jobs',job.id),report=parse(path.join(dir,'baked/bake-report.json'));assert.equal(report.sourceConfigSha256,job.configSha256);assert.equal(sha256(readFileSync(path.join(dir,'bake.json'))),job.configSha256);for(const scene of job.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256);
  const denoising=denoised?verifyDenoisedLighting(path.join(dir,'baked'),path.join(denoised,job.id)):undefined;
  // The source's wrapped UVs reuse both halves of its lining atlas. A two-band
  // roughness mask cannot consistently separate ceiling from wall: use a satin
  // material finish for the new smooth panels, avoiding reflected ghost lamps.
  const satin=job.lightingStyle==='continuous',mappings=await assembleSavedLighting(job.scenes,denoised?path.join(denoised,job.id):path.join(dir,'baked'),service,read,asset,satin?(material,index)=>{if(job.radialMaterials.includes(index)){delete material.pbrMetallicRoughness.metallicRoughnessTexture;material.pbrMetallicRoughness.roughnessFactor=.78;}}:undefined);service.assets[job.assetId].materialMode='pbr';layers.push({id:job.id,assetId:job.assetId,sourceSha256:job.sourceSha256,detail:job.detail,report,denoising,mappings,...(satin?{liningRoughness:.78,reflectionIntensity:.4}:{})});
  if(p.stations.some((s:any)=>s.reflectionJob===job.id))cubes.set(job.id,asset(await encodeEnvironment(path.join(dir,'baked')),'.env'));
 }
 const ranges=p.stations.map((s:any)=>[s.startMeters,s.endMeters]);
 const oldZones=service.scenery.lighting.zones.flatMap((z:any)=>{let segments=[z];for(const[start,end]of ranges)segments=segments.flatMap((v:any)=>v.endMeters<=start||v.startMeters>=end?[v]:[{...v,endMeters:start},{...v,startMeters:end}].filter(x=>x.endMeters>x.startMeters));return segments;});
 service.scenery.lighting.zones=[...oldZones,...p.stations.map((s:any)=>({...source.service.scenery.lighting.default,id:s.id,name:s.name,startMeters:s.startMeters,endMeters:s.endMeters,ambient:.16}))].sort((a,b)=>a.startMeters-b.startMeters);
 const prior=source.service.scenery.rendering.environments,accepted=prior.filter((e:any)=>!ranges.some(([start,end]:number[])=>e.range.startMeters<end&&e.range.endMeters>start));
 for(const e of prior.filter((e:any)=>!accepted.includes(e)))assert(ranges.some(([start,end]:number[])=>e.range.startMeters>=start&&e.range.endMeters<=end),'Partial reflection replacement requires review');
 service.scenery.rendering.environments=[...accepted,...p.stations.map((s:any)=>({url:cubes.get(s.reflectionJob),intensity:p.jobs.find((j:any)=>j.id===s.reflectionJob)?.lightingStyle==='continuous'?.4:.65,rotationY:s.rotationY,range:{startMeters:s.startMeters,endMeters:s.endMeters,fadeMeters:18}}))].sort((a,b)=>a.range.startMeters-b.range.startMeters);validateScenery(service.scenery);
 for(const e of accepted)assert(service.scenery.rendering.environments.some((n:any)=>JSON.stringify(n)===JSON.stringify(e)),'Lost accepted probe');
 for(const key of Object.keys(source.service).filter(k=>!['assets','scenery'].includes(k)))assert.deepEqual(service[key],source.service[key]);
 const selected=new Set(prep.jobs.map((j:any)=>j.assetId));for(const[id,a]of Object.entries(source.service.assets)as [string,any][])if(!selected.has(id)&&!surfaceMap.has(a.url)&&!surfaceMeshes.has(a.url))assert.deepEqual(service.assets[id],a,'Changed accepted asset');
 put(source.serviceUrl,json(service));const evidence=source.prefix+'full-route-lighting/'+prep.planSha256.slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',parentManifestSha256:source.record.manifestSha256,planSha256:prep.planSha256,sourceReview:p.sourceReview,stations:p.stations,layers,surfaceMappings,unchangedOperations:true,toolSha256:sha256(readFileSync(new URL(import.meta.url)))};
 const proofBytes=json(p.geometrySource?{schemaVersion:1,provenance:proof}:proof);put(evidence+'lighting.json',proofBytes);put(evidence+'approval.json',json({status:'awaiting-user-visual-review',proofSha256:sha256(proofBytes),sourceReview:p.sourceReview}));const notes=Buffer.concat([source.read(source.prefix+'REMASTER.md'),Buffer.from(`\n## Saved station lighting refinement\n\n${p.sourceReview.scope}\n\nSaved ${p.atlasSize}px lighting covers ${p.stations.map((s:any)=>s.name).join(', ')}. Explicit mirrored geometry and special end modules retain their source poses and station identities. One local saved cube per station; no live station lights/captures. Source operations, accepted track/tunnel detail, figures, train/cab and recordings remain. Earlier lighting assets/evidence are retained as history, not the current appearance for replaced stations. New artwork awaits visual acceptance.\n`)]);put(source.prefix+'REMASTER.md',notes);
 const manifest=structuredClone(source.manifest),variants=p.allVariants?Object.values(manifest.variants):[Object.values(manifest.variants)[0]];
 for(const v of variants as any[]){
  if(v.serviceUrl!==source.serviceUrl){
   const old=JSON.parse(source.read(v.serviceUrl).toString()),next=structuredClone(old);updateSurfaces(next);
   for(const[id,a]of Object.entries(source.service.assets)as [string,any][]){if(JSON.stringify(a)===JSON.stringify(service.assets[id])||!old.assets[id])continue;if(selected.has(id))assert.deepEqual(old.assets[id],a,'Shared station binding differs');if(JSON.stringify(old.assets[id])===JSON.stringify(a))next.assets[id]=structuredClone(service.assets[id]);}
   assert.deepEqual(old.scenery,source.service.scenery,'Shared appearance differs');next.scenery=structuredClone(service.scenery);for(const key of Object.keys(old).filter(k=>!['assets','scenery'].includes(k)))assert.deepEqual(next[key],old[key],'Service-specific field changed');put(v.serviceUrl,json(next));
  }
  const before=JSON.parse(source.read(v.serviceUrl).toString()),after=JSON.parse(read(v.serviceUrl).toString()),changed=new Set<string>(Object.keys(before.assets).filter(id=>JSON.stringify(before.assets[id])!==JSON.stringify(after.assets[id])));
  const coverage={schemaVersion:1,variantId:v.id,sourceServiceSha256:sha256(source.read(v.serviceUrl)),serviceSha256:sha256(read(v.serviceUrl)),unchangedOperatingFields:true,placements:before.placements.length,changedAssets:[...changed],changedPlacements:before.placements.filter((p:any)=>changed.has(p.assetId)).length,stations:before.serviceStops.map((s:any)=>({id:s.id,name:s.name,changedPlacementsWithin150Meters:before.placements.filter((p:any)=>Math.abs(p.positionMeters-s.positionMeters)<=150&&changed.has(p.assetId)).length}))};
  const coverageUrl=evidence+v.id+'.json';put(coverageUrl,json(coverage));if(v.evidence['STATION-REFINEMENT.json'])v.evidence['STATION-REFINEMENT-BASE-'+prep.planSha256.slice(0,8)+'.json']=v.evidence['STATION-REFINEMENT.json'];v.evidence['STATION-REFINEMENT.json']=coverageUrl;
  if(v.evidence['FULL-ROUTE-LIGHTING.json'])v.evidence['FULL-LIGHTING-BASE-'+prep.planSha256.slice(0,8)+'.json']=v.evidence['FULL-ROUTE-LIGHTING.json'];
  v.evidence['BEFORE-LIGHTING-'+prep.planSha256.slice(0,8)+'.json']=v.evidence['approval.json'];v.evidence['FULL-ROUTE-LIGHTING.json']=evidence+'lighting.json';v.evidence['approval.json']=evidence+'approval.json';
 }
 manifest.files=[...outputs.values()].filter(v=>v.url!==source.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(source.prefix+'manifest.json',json(manifest));
 const publicationParent=p.publicationParentManifestSha256??source.record.manifestSha256;if(p.publicationParentManifestSha256)assert([source.record.manifestSha256,source.record.parentTargetManifestSha256].includes(publicationParent),'Publication parent is outside the saved authoring transaction');
 const record={...source.record,parentTargetManifestSha256:publicationParent,manifestSha256:sha256(json(manifest)),routeLighting:proof,routeLightingAncestors:[...(source.record.routeLightingAncestors??[]),...(source.record.routeLighting?[source.record.routeLighting]:[])],outputs:[...outputs.values()]};for(const override of record.sceneryOverrides)if((variants as any[]).some(v=>v.id===override.id)){override.targetSha256=sha256(json(service.scenery));override.reason=p.sourceReview.scope??'Authorized saved station lighting.';}writeFileSync(path.join(destination,'candidate.json'),json(record));return{candidate:destination,manifestSha256:record.manifestSha256,stations:p.stations.length,meshes:layers.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[mode,a,b,c,d]=process.argv.slice(2);assert(a&&b,'Use prepare <base> <plan> <work>, bake <work> <blender> [through], denoise <work> <blender> <output> [--follow], or finish <work> <candidate> [denoised]');if(d)assert(mode==='denoise'&&d==='--follow');console.log(JSON.stringify(mode==='prepare'?(assert(c),await prepareRouteLighting(a,b,c)):mode==='bake'?await bakeRouteLighting(a,b,c):mode==='denoise'?(assert(c),await denoiseRouteLighting(a,b,c,d==='--follow')):mode==='finish'?await finishRouteLighting(a,b,c):assert.fail('Unknown mode')));}
