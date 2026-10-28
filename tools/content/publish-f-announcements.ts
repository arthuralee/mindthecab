/** Scoped saved-candidate publication with non-audio preservation and exact correction guards. */
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {sha256} from './saved-inputs';
import {stageFPackagePruning,activateFPackagePruning} from './prune-retired-f';
import {repairSavedFAnnouncements,savedFAnnouncements} from './repair-f-announcements';
import {pruneRetiredFOwner} from './fServiceSelection';
import {verifyCanonicalContent} from './verify';
const owner='/content/routes/nyc-f-remastered/';
const read=(root:string,url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'));
function stripAudio(value:any){const copy=structuredClone(value);delete copy.report;for(const cue of copy.announcements)delete cue.assetId;for(const stop of copy.serviceStops)for(const key of ['arrivalAssetId','departureAssetId','departureSoundDurationSeconds'])delete stop[key];delete copy.assets;return copy;}
export function stageFAnnouncements(publicRoot:string,workRoot:string,candidateRoot=path.resolve(savedFAnnouncements)){
 const record=stageFPackagePruning(publicRoot,workRoot),beforeManifest=read(record.archive,owner+'manifest.json'),beforeCatalog=read(record.archive,'content/catalog.json');
 const candidate=read(candidateRoot,'candidate.json');assert(candidate.corrections?.changes?.length,'A reviewed explicit correction candidate is required');
 const repairs=repairSavedFAnnouncements(record.stage,candidateRoot),afterManifest=read(record.stage,owner+'manifest.json'),expected=new Set(candidate.corrections.changes.map((c:any)=>c.key)),actual=new Set<string>(),changes:any[]=[];
 for(const[id,variant]of Object.entries(beforeManifest.variants)as[string,any][]){
  const previousBytes=readFileSync(path.join(record.archive,variant.serviceUrl)),nextBytes=readFileSync(path.join(record.stage,variant.serviceUrl)),previous=JSON.parse(previousBytes.toString()),next=JSON.parse(nextBytes.toString()),sourceId=variant.provenance?.sourceVariantId??id;
  assert.deepEqual(stripAudio(next),stripAudio(previous),'Non-audio route changed '+id);
  for(const[key,asset]of Object.entries(previous.assets))assert.deepEqual(next.assets[key],asset,'Existing asset changed '+key);
  const check=(role:string,key:string,oldId:string|undefined,newId:string|undefined)=>{if(oldId===newId)return;const identity=[sourceId,role,key].join('|');assert(expected.has(identity),'Unplanned cue replacement '+identity);const correction=candidate.corrections.changes.find((c:any)=>c.key===identity);assert.equal(newId,correction.resourceId,'Wrong corrected resource');assert.equal(next.assets[newId!].sourceSha256,correction.sourceSha256,'Wrong corrected source');actual.add(identity);changes.push({routeId:id,role,key,previousAssetId:oldId,assetId:newId});};
  for(const cue of previous.announcements){const replacement=next.announcements.find((c:any)=>c.id===cue.id);assert(replacement,'Removed announcement');check('approach',cue.id,cue.assetId,replacement.assetId);}
  for(const stop of previous.serviceStops){const replacement=next.serviceStops.find((s:any)=>s.id===stop.id);for(const role of ['arrival','departure'])check(role,stop.id,stop[role+'AssetId'],replacement[role+'AssetId']);}
  if(!changes.some(c=>c.routeId===id))assert(previousBytes.equals(nextBytes),'Unchanged variant bytes differ '+id);
 }
 const satisfied=new Set(actual);
 for(const correction of candidate.corrections.changes){if(satisfied.has(correction.key))continue;const[sourceId,role,key]=correction.key.split('|'),variant=Object.values(afterManifest.variants).find((v:any)=>(v.provenance?.sourceVariantId??v.id)===sourceId)as any;assert(variant,'Missing reviewed source variant');const service=read(record.stage,variant.serviceUrl),cue=role==='approach'?service.announcements.find((c:any)=>c.id===key):service.serviceStops.find((s:any)=>s.id===key),id=role==='approach'?cue?.assetId:cue?.[role+'AssetId'];assert.equal(service.assets[id]?.sourceSha256,correction.sourceSha256,'Missing reviewed correction');satisfied.add(correction.key);}
 assert.deepEqual([...satisfied].sort(),[...expected].sort(),'Missing reviewed corrections');
 const nextCatalog=read(record.stage,'content/catalog.json');const stripCatalog=(catalog:any)=>{const copy=structuredClone(catalog);for(const launch of copy.launches)for(const stop of launch.scenarioOverride?.serviceStops??[])for(const key of ['arrivalAssetId','departureAssetId','departureSoundDurationSeconds'])delete stop[key];return copy;};assert.deepEqual(stripCatalog(nextCatalog),stripCatalog(beforeCatalog),'Catalog changed beyond station audio');
 const affected=new Set(changes.map(c=>c.routeId));for(const launch of nextCatalog.launches)if(!affected.has(launch.routeId))assert.deepEqual(launch,beforeCatalog.launches.find((l:any)=>l.id===launch.id),'Unrelated launch changed');
 for(const launch of nextCatalog.launches){if(!afterManifest.variants[launch.routeId])continue;const service=read(record.stage,afterManifest.variants[launch.routeId].serviceUrl);for(const stop of launch.scenarioOverride?.serviceStops??[]){const target=service.serviceStops.find((s:any)=>s.id===stop.id&&s.positionMeters===stop.positionMeters);assert(target,'Changed launch stop');for(const key of ['arrivalAssetId','departureAssetId','departureSoundDurationSeconds'])assert.deepEqual(stop[key],target[key],'Launch audio differs from package');}}
 const onceManifest=readFileSync(path.join(record.stage,owner,'manifest.json')),onceCatalog=readFileSync(path.join(record.stage,'content/catalog.json'));repairSavedFAnnouncements(record.stage,candidateRoot);assert(onceManifest.equals(readFileSync(path.join(record.stage,owner,'manifest.json'))),'Repair is not idempotent');assert(onceCatalog.equals(readFileSync(path.join(record.stage,'content/catalog.json'))),'Catalog repair is not idempotent');
 const pruning=pruneRetiredFOwner(record.stage,nextCatalog),verification=verifyCanonicalContent(record.stage),nextCatalogSha256=sha256(readFileSync(path.join(record.stage,'content/catalog.json'))),result={...record,pruning,verification,nextCatalogSha256,repairs,corrections:changes,candidateRoot,candidateSha256:sha256(readFileSync(path.join(candidateRoot,'candidate.json')))};
 writeFileSync(path.join(workRoot,'staging.json'),JSON.stringify(result,null,2)+'\n');return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[command,first,second,third]=process.argv.slice(2);if(command==='stage'&&first&&second){const r=stageFAnnouncements(path.resolve(first),path.resolve(second),third?path.resolve(third):undefined);console.log(JSON.stringify({stage:r.stage,changes:r.corrections.length,verification:r.verification}));}else if(command==='activate'&&first)console.log(JSON.stringify(activateFPackagePruning(path.resolve(first)).verification));else throw Error('Use stage <public-root> <fresh-work-root> [saved-candidate] or activate <work-root>');}
