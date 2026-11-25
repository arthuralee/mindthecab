/** Resume source-pinned station layers in order; never activates or regenerates a saved bake. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync,openSync,closeSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {prepareStationLighting,finishStationLighting} from './author-station-lighting';
import {verifyStationLayer} from './verify-station-layer';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
function saved(directory:string){
 const record=parse(path.join(directory,'candidate.json')),prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>{assert(url.startsWith(prefix),'Batch input escaped owner');return pinnedRead(path.join(directory,'public'),url.slice(1),pins.get(url));};
 for(const p of record.outputs)read(p.url);assert.equal(sha256(read(prefix+'manifest.json')),record.manifestSha256);
 return{record,prefix,pins,read,manifest:JSON.parse(read(prefix+'manifest.json').toString())};
}
/** A preceding layer may change the manifest, but selected station inputs must stay exact. */
export function bindStationPlan(template:any,record:any,service:any,read:(url:string)=>Buffer){
 for(const selected of template.meshes){const a=service.assets[selected.id];assert.equal(a?.kind,'mesh','Missing batch station mesh');assert.equal(sha256(read(a.url)),selected.sha256,'Earlier layer changed a selected station input');}
 return{...template,sourceManifestSha256:record.manifestSha256};
}
export async function runSavedLightingBake(blender:string,config:string,log:string){
 return runSavedLightingTool(blender,'tools/remaster/bake-scene-lighting.py',[config],log);
}
export async function runSavedLightingTool(blender:string,script:string,args:string[],log:string){
 const fd=openSync(log,'wx');
 try{await new Promise<void>((resolve,reject)=>{const child=spawn(blender,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',script,'--',...args],{stdio:['ignore',fd,fd]});child.once('error',reject);child.once('exit',(code,signal)=>code===0?resolve():reject(new Error(`Offline lighting tool failed (${code??signal}); retain ${log}`)));});}
 finally{closeSync(fd);}
}
export function finalizeStationBatch(base:string,last:string,layers:any[],batch:any,batchSha256:string,destination:string){
 assert(!existsSync(destination),'Use a fresh final batch candidate');const a=saved(base),b=saved(last);
 assert.equal(a.record.manifestSha256,batch.sourceManifestSha256);assert.equal(layers.length,batch.jobs.length);assert.equal(layers.at(-1).manifestSha256,b.record.manifestSha256);
 const selected=new Set<string>();for(const layer of layers)for(const id of layer.assetIds){assert(!selected.has(id),'Overlapping station layer selections');selected.add(id);}
 const sourceUrl=a.manifest.variants[batch.variantId].serviceUrl,targetUrl=b.manifest.variants[batch.variantId].serviceUrl;assert.equal(targetUrl,sourceUrl);
 const before=JSON.parse(a.read(sourceUrl).toString()),after=JSON.parse(b.read(targetUrl).toString());
 for(const key of new Set([...Object.keys(before),...Object.keys(after)].filter(k=>!['assets','scenery'].includes(k))))assert.deepEqual(after[key],before[key],'Batch changed operations '+key);
 for(const[id,asset]of Object.entries(before.assets))if(!selected.has(id))assert.deepEqual(after.assets[id],asset,'Batch changed unselected asset '+id);
 const previous=before.scenery.rendering.environments,added=layers.map(l=>l.lighting.environmentUrl);assert.deepEqual(after.scenery.rendering.environments.slice(0,previous.length),previous);assert.deepEqual(after.scenery.rendering.environments.slice(previous.length).map((v:any)=>v.url),added);
 const scenery=structuredClone(after.scenery);scenery.rendering.environments=previous;
 scenery.lighting.zones=before.scenery.lighting.zones;
 assert.deepEqual(scenery,before.scenery,'Batch changed unrelated scenery');
 assert.deepEqual(after.scenery.lighting.zones,before.scenery.lighting.zones.map((z:any)=>{const layer=layers.find(l=>l.lighting.station.id===z.id);return layer?{...z,ambient:layer.lighting.station.ambient,pointIntensity:0}:z;}));
 for(const pin of a.record.outputs)if(![a.prefix+'manifest.json',a.prefix+'REMASTER.md',sourceUrl].includes(pin.url))assert.deepEqual(b.pins.get(pin.url),pin,'Batch lost accepted historical file');
 cpSync(last,destination,{recursive:true});const outputs=new Map(b.pins);
 const put=(url:string,bytes:Buffer)=>{assert(url.startsWith(b.prefix));const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);outputs.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});};
 const evidence=b.prefix+'station-batch/'+batchSha256.slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',sourceManifestSha256:a.record.manifestSha256,batchPlanSha256:batchSha256,authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),sourceReview:batch.sourceReview,layers,allOtherServiceFieldsExact:true,acceptedReflectionSectionsExact:true,unchangedMeshAssets:Object.keys(before.assets).filter(id=>before.assets[id].kind==='mesh'&&!selected.has(id)).length};
 put(evidence+'batch.json',json(proof));put(evidence+'source-review.json',json(batch.sourceReview));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',batchSha256:sha256(json(proof))}));
 const notes=Buffer.concat([b.read(b.prefix+'REMASTER.md'),Buffer.from(`\n## Complete station showcase extension\n\nThe accepted Central/Sheung Wan checkpoint is retained. This saved batch extends the same authored finishes, fully lit platforms/ceilings, steady fittings, local reflection sections and posed static commuters through ${layers.map(l=>l.lighting.station.wall.latin).join(', ')}. Source station sides, envelopes, signs outside the authored selection, geometry storage/poses, operating data, A246 and recordings remain. Partial station-end atlases use explicit smaller sizes; all runtime maps remain at most 3072px. Saved station cubes are selected by the existing section capability. Approximate hardware, repeated saved posters and static people remain visual limitations. All new station art awaits user visual acceptance. No production upload or runtime changes. See STATION-BATCH.json for exact inputs, per-layer audits and saved outputs.\n`)]);
 put(b.prefix+'REMASTER.md',notes);put(evidence+'REMASTER.md',notes);
 const manifest=structuredClone(b.manifest),v=manifest.variants[batch.variantId];v.evidence={...v.evidence,'REMASTER.md':evidence+'REMASTER.md','STATION-BATCH.json':evidence+'batch.json','SOURCE-REVIEW.json':evidence+'source-review.json',['BATCH-BASE-APPROVAL-'+batchSha256.slice(0,8)+'.json']:v.evidence['approval.json'],'approval.json':evidence+'approval.json'};
 manifest.files=[...outputs.values()].filter(v=>v.url!==b.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(b.prefix+'manifest.json',json(manifest));
 const record={...b.record,parentTargetManifestSha256:a.record.manifestSha256,manifestSha256:sha256(json(manifest)),stationBatch:proof,outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(record));saved(destination);return{candidate:destination,manifestSha256:record.manifestSha256,layers:layers.length};
}
export async function runStationBatch(planFile:string,work:string,blender:string,through?:string){
 const bytes=readFileSync(planFile),batch=JSON.parse(bytes.toString()),batchSha256=sha256(bytes);work=path.resolve(work);mkdirSync(work,{recursive:true});
 assert(batch.schemaVersion===1&&batch.jobs.length&&new Set(batch.jobs.map((v:any)=>v.id)).size===batch.jobs.length,'Invalid station batch');assert(batch.jobs.every((v:any)=>/^[a-z0-9-]+$/.test(v.id)),'Unsafe station job id');assert(!through||batch.jobs.some((v:any)=>v.id===through),'Unknown station boundary');
 const snapshot=path.join(work,'batch-plan.json');if(existsSync(snapshot))assert.equal(sha256(readFileSync(snapshot)),batchSha256,'Changed resumed batch');else writeFileSync(snapshot,bytes);
 let current=path.resolve(batch.base);assert.equal(saved(current).record.manifestSha256,batch.sourceManifestSha256);const layers:any[]=[];
 for(const job of batch.jobs){
  const source=saved(current),planBytes=readFileSync(job.file);assert.equal(sha256(planBytes),job.sha256,'Changed station recipe');const template=JSON.parse(planBytes.toString());assert.equal(template.sourceManifestSha256,batch.sourceManifestSha256);assert.equal(template.variantId,batch.variantId);
  const service=JSON.parse(source.read(source.manifest.variants[batch.variantId].serviceUrl).toString()),plan=bindStationPlan(template,source.record,service,source.read),jobRoot=path.join(work,'jobs',job.id);mkdirSync(jobRoot,{recursive:true});
  const bound=path.join(jobRoot,'bound-plan.json'),boundBytes=json(plan);if(existsSync(bound))assert.equal(sha256(readFileSync(bound)),sha256(boundBytes),'Changed bound station recipe');else writeFileSync(bound,boundBytes);
  const directory=job.work?path.resolve(work,job.work):path.join(jobRoot,'work');assert(directory.startsWith(work+path.sep),'Station workspace escaped batch');
  if(!existsSync(directory)){console.log(JSON.stringify({station:job.id,phase:'prepare'}));await prepareStationLighting(current,bound,directory);}
  const preparation=parse(path.join(directory,'preparation.json'));assert.equal(preparation.planSha256,sha256(boundBytes));assert.equal(preparation.record.manifestSha256,source.record.manifestSha256);
  const config=path.join(directory,'bake.json'),report=path.join(directory,'baked/bake-report.json');for(const scene of preparation.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256,'Changed prepared station geometry');
  if(!existsSync(report)){assert(!existsSync(path.join(directory,'baked')),'Partial bake retained: use an explicitly reviewed recovery workspace');console.log(JSON.stringify({station:job.id,phase:'bake'}));await runSavedLightingBake(path.resolve(blender),config,path.join(directory,'blender.log'));}
  assert.equal(parse(report).sourceConfigSha256,sha256(readFileSync(config)),'Changed saved station bake');
  const candidate=path.join(jobRoot,'candidate');if(!existsSync(candidate)){console.log(JSON.stringify({station:job.id,phase:'assemble'}));await finishStationLighting(directory,candidate);}
  const next=saved(candidate);assert.equal(next.record.stationLighting.planSha256,sha256(boundBytes));assert.equal(next.record.stationLighting.report.sourceConfigSha256,sha256(readFileSync(config)));
  const audit=verifyStationLayer(current,candidate);writeFileSync(path.join(jobRoot,'preservation.json'),json(audit));layers.push({id:job.id,sourcePlanSha256:job.sha256,boundPlanSha256:sha256(boundBytes),sourceManifestSha256:source.record.manifestSha256,manifestSha256:next.record.manifestSha256,candidate,assetIds:plan.meshes.filter((v:any)=>v.bake).map((v:any)=>v.id),lighting:next.record.stationLighting,figures:next.record.staticPassengers,audit});current=candidate;
  writeFileSync(path.join(work,'progress.json'),json({batchSha256,layers,lastCandidate:current}));console.log(JSON.stringify({station:job.id,phase:'verified',manifestSha256:next.record.manifestSha256}));if(job.id===through)return{lastCandidate:current,layers:layers.length};
 }
 const destination=path.join(work,'saved-candidate');if(existsSync(destination)){const ready=saved(destination);assert.equal(ready.record.stationBatch.batchPlanSha256,batchSha256);assert.equal(ready.record.stationBatch.layers.at(-1).manifestSha256,layers.at(-1).manifestSha256);return{candidate:destination,manifestSha256:ready.record.manifestSha256,layers:layers.length};}
 return finalizeStationBatch(batch.base,current,layers,batch,batchSha256,destination);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[plan,work,blender,flag,through]=process.argv.slice(2);assert(plan&&work&&blender&&(!flag||flag==='--through'),'Use <batch-plan.json> <batch-work> <blender-executable> [--through station-id]');console.log(JSON.stringify(await runStationBatch(plan,work,blender,through)));}
