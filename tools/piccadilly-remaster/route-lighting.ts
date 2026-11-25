/** Resumable source-pinned tube-station lighting batch. Saved assets only; never activates. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {prepareTubeStation} from '../remaster/tubeStation';
import {assembleSavedLighting} from '../remaster/savedLighting';
import {encodeEnvironment} from '../remaster/encode-environment';
import {runSavedLightingBake} from '../remaster/run-station-batch';
import {validateScenery} from '../../src/content/scenery';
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
 const dependency=readFileSync(p.dependencyPreflight.file);assert.equal(sha256(dependency),p.dependencyPreflight.sha256);assert(!JSON.parse(dependency.toString()).findings.some((f:any)=>f.reconversionRequired),'Resolve dependency blockers first');
 mkdirSync(work,{recursive:true});writeFileSync(path.join(work,'plan.json'),planBytes);const outputs=new Map<string,any>(),jobs:any[]=[];
 const asset=(bytes:Buffer,ext:string)=>{const url=source.prefix+'assets/'+sha256(bytes)+ext,f=path.join(work,'prepared-public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,sha256:sha256(bytes),bytes:bytes.length});return url;};
 for(const job of p.jobs){
  assert(/^[a-z0-9-]+$/.test(job.id));const a=source.service.assets[job.assetId];assert.equal(a?.kind,'mesh');const bytes=source.read(a.url);assert.equal(sha256(bytes),job.sourceSha256,'Changed station input');
  const g=JSON.parse(bytes.toString()),originalNodes=structuredClone(g.nodes),buffers=g.buffers.map((b:any)=>source.read(b.uri));
  assert.equal(g.materials.length,job.materialCount,'Changed material layout');g.materials.forEach((m:any,i:number)=>m.name=job.name+' / retained surface '+i);
  const prepared=await prepareTubeStation(g,buffers,job,asset);assert.deepEqual(g.nodes.slice(0,originalNodes.length),originalNodes,'Station source pose drift');
  const url=asset(json(g),'.gltf'),dir=path.join(work,'jobs',job.id),input=path.join(dir,'input');mkdirSync(input,{recursive:true});const scenes:any[]=[];
  for(const offset of [-25,0,25]){
   const context=structuredClone(g);context.nodes.forEach((n:any,i:number)=>n.name=`s${offset}-n${i}`);context.materials.forEach((m:any,i:number)=>m.name=`s${offset}-m${i}`);
   if(offset)for(const id of context.scenes[context.scene??0].nodes){const n=context.nodes[id];assert(!n.rotation&&!n.matrix&&!n.scale,'Review transformed source root');n.translation=[...(n.translation??[0,0,0])];n.translation[2]+=offset;}
   for(const r of [...context.buffers,...context.images])if(!r.uri.startsWith('data:'))r.uri=path.relative(input,path.join(outputs.has(r.uri)?path.join(work,'prepared-public'):path.join(base,'public'),r.uri));
   const file=path.join(input,offset+'.gltf'),bytes=json(context);writeFileSync(file,bytes);scenes.push({chunk:offset,assetId:job.assetId,url,input:file,inputSha256:sha256(bytes),bake:offset===0,bakeMaterials:job.bakeMaterials,dynamicNodes:[]});
  }
  const config={schemaVersion:1,scenes,fixtures:prepared.fixtures,camera:{position:[0,2.3,12.5],forward:[0,-.12,1]},interiorReferences:Array.from({length:21},(_,i)=>[0,2.3,-25+i*5]),atlasSize:p.atlasSize,samples:p.samples,radianceScale:4,output:path.join(dir,'baked')};
  writeFileSync(path.join(dir,'bake.json'),json(config));jobs.push({...job,preparedUrl:url,detail:prepared.detail,scenes,configSha256:sha256(json(config))});
 }
 const preparation={base,sourceManifestSha256:p.sourceManifestSha256,planSha256:sha256(planBytes),jobs,outputs:[...outputs.values()]};writeFileSync(path.join(work,'preparation.json'),json(preparation));return{work,jobs:jobs.length,planSha256:preparation.planSha256};
}
export async function bakeRouteLighting(work:string,blender:string,through?:string){
 work=path.resolve(work);const prep=parse(path.join(work,'preparation.json'));assert.equal(sha256(readFileSync(path.join(work,'plan.json'))),prep.planSha256);const done:any[]=[];
 for(const job of prep.jobs){
  const dir=path.join(work,'jobs',job.id),config=path.join(dir,'bake.json'),report=path.join(dir,'baked/bake-report.json');assert.equal(sha256(readFileSync(config)),job.configSha256);for(const scene of job.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256);
  if(!existsSync(report)){assert(!existsSync(path.join(dir,'baked')),'Partial bake retained; select an explicit recovery workspace');console.log(JSON.stringify({station:job.name,phase:'bake',completed:done.length,total:prep.jobs.length}));await runSavedLightingBake(path.resolve(blender),config,path.join(dir,'blender.log'));}
  const r=parse(report);assert.equal(r.sourceConfigSha256,job.configSha256);assert(r.coverage.every((c:any)=>c.fractions.every((v:number)=>v>.95)));done.push({id:job.id,configSha256:job.configSha256,reportSha256:sha256(readFileSync(report))});writeFileSync(path.join(work,'progress.json'),json({planSha256:prep.planSha256,done}));console.log(JSON.stringify({station:job.name,phase:'saved',completed:done.length,total:prep.jobs.length}));if(job.id===through)break;
 }
 return{work,completed:done.length,total:prep.jobs.length};
}
export async function finishRouteLighting(work:string,destination:string){
 work=path.resolve(work);destination=path.resolve(destination);assert(!existsSync(destination));const prep=parse(path.join(work,'preparation.json')),p=parse(path.join(work,'plan.json')),source=saved(prep.base);assert.equal(sha256(readFileSync(path.join(work,'plan.json'))),prep.planSha256);assert.equal(source.record.manifestSha256,prep.sourceManifestSha256);
 cpSync(prep.base,destination,{recursive:true});const outputs=new Map(source.pins),put=(url:string,bytes:Buffer)=>{assert(url.startsWith(source.prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});return url;},asset=(b:Buffer,e:string)=>put(source.prefix+'assets/'+sha256(b)+e,b);
 for(const pin of prep.outputs)put(pin.url,pinnedRead(path.join(work,'prepared-public'),pin.url.slice(1),pin));const read=(url:string)=>{const pin=outputs.get(url);assert(pin);return pinnedRead(path.join(destination,'public'),url.slice(1),pin);};
 const service=structuredClone(source.service),layers:any[]=[],cubes=new Map<string,string>();
 for(const job of prep.jobs){
  const dir=path.join(work,'jobs',job.id),report=parse(path.join(dir,'baked/bake-report.json'));assert.equal(report.sourceConfigSha256,job.configSha256);assert.equal(sha256(readFileSync(path.join(dir,'bake.json'))),job.configSha256);for(const scene of job.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256);
  const mappings=await assembleSavedLighting(job.scenes,path.join(dir,'baked'),service,read,asset);service.assets[job.assetId].materialMode='pbr';layers.push({id:job.id,assetId:job.assetId,sourceSha256:job.sourceSha256,detail:job.detail,report,mappings});
  if(p.stations.some((s:any)=>s.reflectionJob===job.id))cubes.set(job.id,asset(await encodeEnvironment(path.join(dir,'baked')),'.env'));
 }
 const ranges=p.stations.map((s:any)=>[s.startMeters,s.endMeters]);
 const oldZones=service.scenery.lighting.zones.flatMap((z:any)=>{let segments=[z];for(const[start,end]of ranges)segments=segments.flatMap((v:any)=>v.endMeters<=start||v.startMeters>=end?[v]:[{...v,endMeters:start},{...v,startMeters:end}].filter(x=>x.endMeters>x.startMeters));return segments;});
 service.scenery.lighting.zones=[...oldZones,...p.stations.map((s:any)=>({...source.service.scenery.lighting.default,id:s.id,name:s.name,startMeters:s.startMeters,endMeters:s.endMeters,ambient:.16}))].sort((a,b)=>a.startMeters-b.startMeters);
 const accepted=source.service.scenery.rendering.environments;service.scenery.rendering.environments=[...accepted,...p.stations.map((s:any)=>({url:cubes.get(s.reflectionJob),intensity:.65,rotationY:s.rotationY,range:{startMeters:s.startMeters,endMeters:s.endMeters,fadeMeters:18}}))].sort((a,b)=>a.range.startMeters-b.range.startMeters);validateScenery(service.scenery);
 for(const e of accepted)assert(service.scenery.rendering.environments.some((n:any)=>JSON.stringify(n)===JSON.stringify(e)),'Lost accepted probe');
 for(const key of Object.keys(source.service).filter(k=>!['assets','scenery'].includes(k)))assert.deepEqual(service[key],source.service[key]);
 const selected=new Set(prep.jobs.map((j:any)=>j.assetId));for(const[id,a]of Object.entries(source.service.assets))if(!selected.has(id))assert.deepEqual(service.assets[id],a,'Changed accepted asset');
 put(source.serviceUrl,json(service));const evidence=source.prefix+'full-route-lighting/'+prep.planSha256.slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',parentManifestSha256:source.record.manifestSha256,planSha256:prep.planSha256,sourceReview:p.sourceReview,stations:p.stations,layers,acceptedAssetsRetained:true,unchangedOperations:true,toolSha256:sha256(readFileSync(new URL(import.meta.url)))};
 put(evidence+'lighting.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',proofSha256:sha256(json(proof)),sourceReview:p.sourceReview}));const notes=Buffer.concat([source.read(source.prefix+'REMASTER.md'),Buffer.from(`\n## Full-route tube-station lighting\n\nThe accepted Knightsbridge checkpoint is retained exactly. Saved ${p.atlasSize}px lighting extends through ${p.stations.map((s:any)=>s.name).join(', ')}. Explicit mirrored geometry and special end modules retain their source poses, palettes and artwork. One local saved cube per station; no live station lights/captures. Source operations, accepted track/tunnel detail, figures, train/cab and recordings remain. New artwork awaits visual acceptance.\n`)]);put(source.prefix+'REMASTER.md',notes);
 const manifest=structuredClone(source.manifest),v=Object.values(manifest.variants)[0]as any;v.evidence['BEFORE-FULL-LIGHTING-APPROVAL.json']=v.evidence['approval.json'];v.evidence['FULL-ROUTE-LIGHTING.json']=evidence+'lighting.json';v.evidence['approval.json']=evidence+'approval.json';manifest.files=[...outputs.values()].filter(v=>v.url!==source.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(source.prefix+'manifest.json',json(manifest));
 const record={...source.record,parentTargetManifestSha256:source.record.manifestSha256,manifestSha256:sha256(json(manifest)),routeLighting:proof,outputs:[...outputs.values()]};record.sceneryOverrides[0].targetSha256=sha256(json(service.scenery));record.sceneryOverrides[0].reason='User authorized extending the accepted Piccadilly treatment across the complete route on 24 November 2026.';writeFileSync(path.join(destination,'candidate.json'),json(record));return{candidate:destination,manifestSha256:record.manifestSha256,stations:p.stations.length,meshes:layers.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[mode,a,b,c]=process.argv.slice(2);assert(a&&b,'Use prepare <base> <plan> <work>, bake <work> <blender> [through], or finish <work> <candidate>');console.log(JSON.stringify(mode==='prepare'?(assert(c),await prepareRouteLighting(a,b,c)):mode==='bake'?await bakeRouteLighting(a,b,c):mode==='finish'?await finishRouteLighting(a,b):assert.fail('Unknown mode')));}
