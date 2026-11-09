/** Save a source-pinned appearance-settings layer; never changes assets or activates. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {validateScenery,type ScenerySettings} from '../../src/content/scenery';
import {validateBrightnessEvents,type BrightnessEvent} from '../../src/content/brightness';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
interface Plan {sourceManifestSha256:string;variantIds:string[];settings:Partial<ScenerySettings>;cabBrightnessEvents?:BrightnessEvent[];reason:string}
export function authorRouteScenery(base:string,planFile:string,destination:string){
 base=path.resolve(base);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved candidate');
 const planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()) as Plan,record=JSON.parse(readFileSync(path.join(base,'candidate.json'),'utf8'));
 assert.equal(record.manifestSha256,plan.sourceManifestSha256,'Changed source candidate');assert(plan.reason?.trim(),'Missing appearance scope');
 assert(plan.variantIds.length>0&&new Set(plan.variantIds).size===plan.variantIds.length,'Invalid selected variants');
 const allowed=new Set(['clearColor','farClipMeters','fog','textureFiltering','lighting','rendering']);for(const key of Object.keys(plan.settings))assert(allowed.has(key),'Unsupported scenery setting: '+key);
 if(plan.cabBrightnessEvents!==undefined){assert(Array.isArray(plan.cabBrightnessEvents),'Invalid cab brightness curve');validateBrightnessEvents(plan.cabBrightnessEvents);}
 const prefix=`/content/routes/${record.targetFamily}/`,outputs=new Map<string,any>(record.outputs.map((p:any)=>[p.url,p]));
 const read=(url:string)=>{assert(url.startsWith(prefix),'Input outside selected owner');return pinnedRead(path.join(base,'public'),url.slice(1),outputs.get(url));};
 const manifestBytes=read(prefix+'manifest.json');assert.equal(sha256(manifestBytes),plan.sourceManifestSha256,'Changed source owner');const manifest=JSON.parse(manifestBytes.toString()),changes:any[]=[];
 for(const id of plan.variantIds){assert(manifest.variants[id]&&record.coverage.some((c:any)=>c.id===id),'Uncovered appearance variant');const service=JSON.parse(read(manifest.variants[id].serviceUrl).toString());validateScenery({...service.scenery,...plan.settings});}
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix),'Output outside selected owner');const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});};
 for(const pin of record.outputs)put(pin.url,read(pin.url));
 const overrides=structuredClone(record.sceneryOverrides??[]),cabOverrides=structuredClone(record.cabBrightnessOverrides??[]),evidence=prefix+'environment-evidence/'+sha256(planBytes).slice(0,16)+'/';
 for(const id of plan.variantIds){
  const variant=manifest.variants[id],service=JSON.parse(read(variant.serviceUrl).toString()),before=structuredClone(service.scenery),cabBefore=structuredClone(service.brightnessEvents??[]);service.scenery={...service.scenery,...plan.settings};validateScenery(service.scenery);
  if(plan.cabBrightnessEvents!==undefined)service.brightnessEvents=structuredClone(plan.cabBrightnessEvents);
  put(variant.serviceUrl,json(service));
  const coverage=record.coverage.find((c:any)=>c.id===id),old=overrides.find((c:any)=>c.id===id&&c.sourceId===coverage.sourceId),next={sourceId:coverage.sourceId,id,sourceSha256:old?.sourceSha256??sha256(json(before)),targetSha256:sha256(json(service.scenery)),reason:plan.reason};
  if(old)Object.assign(old,next);else overrides.push(next);
  if(plan.cabBrightnessEvents!==undefined){
   const prior=cabOverrides.find((c:any)=>c.id===id&&c.sourceId===coverage.sourceId),cab={sourceId:coverage.sourceId,id,sourceSha256:prior?.sourceSha256??sha256(json(cabBefore)),targetSha256:sha256(json(service.brightnessEvents)),reason:plan.reason};
   if(prior)Object.assign(prior,cab);else cabOverrides.push(cab);
  }
  changes.push({id,before,after:service.scenery,beforeSha256:sha256(json(before)),afterSha256:next.targetSha256,...(plan.cabBrightnessEvents!==undefined?{cabBrightness:{before:cabBefore,after:service.brightnessEvents}}:{})});
  const previous=variant.evidence?.['REMASTER.md'],notes=Buffer.concat([previous?read(previous):Buffer.from('# Saved route appearance\n'),Buffer.from(`\n## Appearance settings correction\n\n${plan.reason}\n\nSelected variant: ${id}. Saved settings: ${JSON.stringify(plan.settings)}.${plan.cabBrightnessEvents!==undefined?' An authored cab-only brightness curve replaces the ambient fallback through the existing route brightness binding; sourceLine 0 denotes authored points.':''} Geometry, images, train, operations and recordings are retained. Awaiting user visual review. See ENVIRONMENT.json.\n`)]);
  put(evidence+id+'-REMASTER.md',notes);variant.evidence={...variant.evidence,'REMASTER.md':evidence+id+'-REMASTER.md','ENVIRONMENT.json':evidence+'settings.json'};
  if(variant.evidence['approval.json'])variant.evidence['ENVIRONMENT-BASE-APPROVAL-'+sha256(planBytes).slice(0,8)+'.json']=variant.evidence['approval.json'];variant.evidence['approval.json']=evidence+'approval.json';
 }
 const proof={schemaVersion:1,status:'awaiting-user-visual-review',sourceManifestSha256:plan.sourceManifestSha256,planSha256:sha256(planBytes),toolSha256:sha256(readFileSync(new URL(import.meta.url))),reason:plan.reason,changes};put(evidence+'settings.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',settingsSha256:sha256(json(proof))}));
 if(plan.variantIds.length===1)put(prefix+'REMASTER.md',readFileSync(path.join(destination,'public',manifest.variants[plan.variantIds[0]].evidence['REMASTER.md'])));
 manifest.files=[...outputs.values()].filter(p=>p.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prefix+'manifest.json',json(manifest));
 const next={...record,toolVersion:'route-scenery-layer-v2',parentTargetManifestSha256:plan.sourceManifestSha256,sceneryOverrides:overrides,...(cabOverrides.length?{cabBrightnessOverrides:cabOverrides}:{}),environment:proof,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(next));return{candidate:destination,manifestSha256:next.manifestSha256,changes:changes.map(c=>({id:c.id,settings:plan.settings,cabBrightness:c.cabBrightness}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use <saved-base-candidate> <pinned-plan.json> <fresh-candidate>');console.log(JSON.stringify(authorRouteScenery(a,b,c)));}
