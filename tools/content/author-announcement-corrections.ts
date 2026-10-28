/** Author explicit, source-hash-guarded corrections to a saved announcement candidate. */
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {localRead,sha256} from './saved-inputs';
import {normalizeBrowserWav,browserAudioDurationSeconds} from '../../src/import/audio';

export function authorAnnouncementCorrections(baseRoot:string,planFile:string,sourceRoot:string,destination:string){
 if(existsSync(destination))throw Error('Use a fresh saved-candidate directory');sourceRoot=realpathSync(sourceRoot);
 const base=localRead(baseRoot,'candidate.json'),pins=JSON.parse(localRead(baseRoot,'pins.json').toString()),planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString());
 assert.equal(sha256(base),pins.candidateSha256,'Changed base candidate');assert.equal(plan.schemaVersion,1,'Unsupported correction plan');assert.equal(plan.baseCandidateSha256,sha256(base),'Correction plan base differs');
 const candidate=JSON.parse(base.toString()),audio=new Map<string,Buffer>(),seen=new Set<string>(),changes:any[]=[];
 for(const resource of Object.values(candidate.resources) as any[]){const bytes=localRead(baseRoot,resource.file);assert.equal(sha256(bytes),resource.sha256,'Changed saved audio');assert.equal(bytes.length,resource.bytes,'Changed saved audio size');audio.set(resource.file,bytes);}
 for(const correction of plan.corrections){
  const variant=candidate.variants.find((v:any)=>v.id===correction.sourceVariantId);assert(variant&&variant.sourceSha256===correction.sourceRouteSha256,'Changed correction source variant');
  const key=[variant.id,correction.role,correction.cueId??correction.stopId].join('|');assert(!seen.has(key),'Duplicate correction');seen.add(key);
  let cue:any;
  if(correction.role==='approach'){cue=variant.announcements.find((a:any)=>a.id===correction.cueId);assert(cue&&cue.positionMeters===correction.positionMeters&&cue.sourceLine===correction.sourceLine,'Changed approach anchor');}
  else{assert(['arrival','departure'].includes(correction.role),'Invalid correction role');const stop=variant.stops.find((s:any)=>s.id===correction.stopId);assert(stop&&stop.positionMeters===correction.positionMeters&&stop.sourceLine===correction.sourceLine,'Changed station anchor');cue=variant.stationSounds.find((s:any)=>s.stopId===correction.stopId)?.[correction.role];}
  assert(cue&&cue.requested===correction.requested,'Changed requested recording');const prior=candidate.resources[cue.resourceId];assert(prior&&prior.sourceSha256===correction.previousSourceSha256,'Changed prior correction recording');
  assert((plan.sourceSetPrefixes??[plan.sourceSetPrefix]).some((prefix:string)=>correction.targetSourcePath.startsWith(prefix)),'Target escapes the reviewed recording set');const source=localRead(sourceRoot,correction.targetSourcePath);assert.equal(sha256(source),correction.targetSourceSha256,'Changed replacement source');
  const normalized=normalizeBrowserWav(source),bytes=Buffer.from(normalized.bytes),hash=sha256(bytes),container=bytes.toString('ascii',0,4),extension=container==='fLaC'?'flac':container==='RIFF'?'wav':'mp3',file=`audio/${hash}.${extension}`,id='audio-f-recovered-'+sha256(correction.targetSourcePath+'|'+sha256(source)).slice(0,24);
  const resource={file,sha256:hash,bytes:bytes.length,duration:browserAudioDurationSeconds(bytes),sourcePath:correction.targetSourcePath,sourceSha256:sha256(source),...(normalized.conversion?{conversion:normalized.conversion}:{})};
  if(candidate.resources[id])assert.deepEqual(candidate.resources[id],resource,'Conflicting saved resource identity');candidate.resources[id]=resource;audio.set(file,bytes);
  const oldId=cue.resourceId;Object.assign(cue,{resourceId:id,resolved:correction.targetSourcePath.split('/Sound/')[1]??correction.targetSourcePath,reason:correction.reason,replacesSourceSha256:correction.previousSourceSha256,correctionPlanSha256:sha256(planBytes)});
  const input=candidate.inputs.find((p:any)=>p.sourcePath===correction.targetSourcePath);if(input)assert.equal(input.sha256,sha256(source),'Changed candidate source pin');else candidate.inputs.push({sourcePath:correction.targetSourcePath,sha256:sha256(source)});
  changes.push({key,previousResourceId:oldId,resourceId:id,sourcePath:correction.targetSourcePath,sourceSha256:sha256(source)});
 }
 candidate.corrections={scope:plan.scope,baseCandidateSha256:sha256(base),planSha256:sha256(planBytes),changes};
 mkdirSync(path.join(destination,'audio'),{recursive:true});for(const[file,bytes]of audio)writeFileSync(path.join(destination,file),bytes);
 const output=Buffer.from(JSON.stringify(candidate,null,2)+'\n');writeFileSync(path.join(destination,'candidate.json'),output);writeFileSync(path.join(destination,'pins.json'),JSON.stringify({candidateSha256:sha256(output)},null,2)+'\n');
 return {destination,candidateSha256:sha256(output),changes:changes.length,variants:[...new Set(plan.corrections.map((c:any)=>c.sourceVariantId))],planSha256:sha256(planBytes)};
}
/** Upload gate: an older saved owner must not silently restore corrected recordings. */
export function assertAppliedAnnouncementCorrections(root:string,planFile:string){
 const plan=JSON.parse(readFileSync(planFile,'utf8'));assert(/^[a-z0-9][a-z0-9-]*$/.test(plan.familyId),'Invalid correction family');
 const url=`content/routes/${plan.familyId}/manifest.json`;if(!existsSync(path.join(root,url)))return;
 const manifest=JSON.parse(localRead(root,url).toString()),services=new Map<string,any>();
 for(const correction of plan.corrections){const variant=Object.values(manifest.variants).find((v:any)=>(v.provenance?.sourceVariantId??v.id)===correction.sourceVariantId)as any;assert(variant,'Corrected source variant missing from upload');
  let service=services.get(variant.id);if(!service){service=JSON.parse(localRead(root,variant.serviceUrl.slice(1)).toString());services.set(variant.id,service);}
  assert.equal(service.report.sourceSha256,correction.sourceRouteSha256,'Correction source changed in upload');
  const record=correction.role==='approach'?service.announcements.find((c:any)=>c.id===correction.cueId):service.serviceStops.find((s:any)=>s.id===correction.stopId),id=correction.role==='approach'?record?.assetId:record?.[correction.role+'AssetId'];
  assert(record&&record.positionMeters===correction.positionMeters&&record.sourceLine===correction.sourceLine,'Correction anchor changed in upload');assert.equal(service.assets[id]?.sourceSha256,correction.targetSourceSha256,'Upload would restore an incorrect announcement; apply the saved correction first');
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[base,plan,source,destination]=process.argv.slice(2);if(!base||!plan||!source||!destination)throw Error('Use <base-candidate> <correction-plan.json> <source-library> <fresh-candidate>');console.log(JSON.stringify(authorAnnouncementCorrections(path.resolve(base),path.resolve(plan),path.resolve(source),path.resolve(destination))));}
