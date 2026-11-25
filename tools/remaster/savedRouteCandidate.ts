/** Clone a pinned, current route variant for further offline authoring. No activation. */
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sha256, pinnedRead} from '../content/saved-inputs';
import {archiveInheritedEvidence} from './inheritedEvidence';

export const candidateJson=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
export interface SavedRouteSelection {
 sourceFamily:string; sourceManifestSha256:string; sourceVariant:string;
 targetFamily:string; targetVariant:string; title:string; description:string;
 catalog:Record<string,unknown>;
}

export function cloneSavedRoute(root:string,destination:string,plan:SavedRouteSelection) {
 root=path.resolve(root);destination=path.resolve(destination);
 assert(!existsSync(destination),'Use a fresh saved candidate');
 for(const id of [plan.sourceFamily,plan.sourceVariant,plan.targetFamily,plan.targetVariant])assert(/^[a-z0-9][a-z0-9_-]*$/.test(id),'Invalid content identity');
 assert.notEqual(plan.sourceFamily,plan.targetFamily);
 const sourcePrefix=`/content/routes/${plan.sourceFamily}/`,prefix=`/content/routes/${plan.targetFamily}/`;
 const sourceBytes=readFileSync(path.join(root,sourcePrefix,'manifest.json'));
 assert.equal(sha256(sourceBytes),plan.sourceManifestSha256,'Current source owner changed');
 const source=JSON.parse(sourceBytes.toString()),variant=source.variants[plan.sourceVariant];
 assert(variant,'Missing selected source variant');
 const pins=new Map<string,any>(source.files.map((pin:any)=>[pin.url,pin]));
 const sourceRead=(url:string)=>{
  assert(url.startsWith(sourcePrefix),'Dependency escaped source owner');
  const pin=pins.get(url);assert(pin,'Unpinned source dependency: '+url);
  return pinnedRead(path.join(root,sourcePrefix),url.slice(sourcePrefix.length),pin);
 };
 const outputs=new Map<string,any>(),copied=new Map<string,string>();
 const put=(url:string,bytes:Buffer)=>{
  assert(url.startsWith(prefix),'Output escaped candidate owner');
  const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);
  outputs.set(url,{url,sha256:sha256(bytes),bytes:bytes.length});return url;
 };
 const asset=(bytes:Buffer,extension:string)=>put(prefix+'assets/'+sha256(bytes)+extension,bytes);
 function rewrite(value:any):any {
  if(typeof value==='string')return value.startsWith(sourcePrefix)?copy(value):value;
  if(Array.isArray(value))return value.map(rewrite);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,['sources','provenance'].includes(key)?v:rewrite(v)]));
  return value;
 }
 function copy(url:string):string {
  if(copied.has(url))return copied.get(url)!;
  let bytes=sourceRead(url);
  if(url.endsWith('.gltf')){
   const g=JSON.parse(bytes.toString());
   for(const dependency of [...(g.buffers??[]),...(g.images??[])])if(dependency.uri&&!dependency.uri.startsWith('data:'))dependency.uri=copy(path.posix.resolve(path.posix.dirname(url),dependency.uri));
   bytes=candidateJson(g);
  } else if(url.endsWith('.json')&&!url.endsWith('IMPORT-REPORT.json'))bytes=candidateJson(rewrite(JSON.parse(bytes.toString())));
  const result=asset(bytes,path.extname(url));copied.set(url,result);return result;
 }
 const original=JSON.parse(sourceRead(variant.serviceUrl).toString()),service=rewrite(original);
 service.id=plan.targetVariant;service.title=plan.title;service.route.id=plan.targetVariant;
 service.scenario.id=plan.targetVariant;service.scenario.routeId=plan.targetVariant;
 for(const item of Object.values(service.assets) as any[]){const pin=outputs.get(item.url);assert(pin,'Missing copied asset');item.sha256=pin.sha256;item.bytes=pin.bytes;}
 const local=prefix+`variants/${plan.targetVariant}/`,evidence:Record<string,string>={};
 for(const [name,url]of Object.entries(variant.evidence??{})as [string,string][]){
  const saved=sourceRead(url);evidence[name]=put(local+'inherited/'+name,name.endsWith('.json')&&!name.endsWith('IMPORT-REPORT.json')?archiveInheritedEvidence(saved,prefix):saved);
 }
 const notes=Buffer.from(`# ${plan.title}\n\n${plan.description}\n\nSaved source ${plan.sourceFamily}/${plan.sourceVariant}, manifest ${plan.sourceManifestSha256}. Full service, source poses, operations, train and audio retained. Source evidence is retained separately. New appearance awaits user review.\n`);
 put(prefix+'REMASTER.md',notes);if(evidence['REMASTER.md'])evidence['PREVIOUS-REMASTER.md']=evidence['REMASTER.md'];evidence['REMASTER.md']=prefix+'REMASTER.md';
 const coverage=[{sourceId:plan.sourceVariant,id:plan.targetVariant,sourceServiceSha256:sha256(sourceRead(variant.serviceUrl)),placements:original.placements.length,stops:original.serviceStops.length}];
 const manifest:any={...source,id:plan.targetFamily,title:plan.title,baseFamilyId:source.baseFamilyId??source.id,edition:'remastered',variants:{[plan.targetVariant]:{...variant,id:plan.targetVariant,title:plan.title,serviceUrl:put(local+'service.json',candidateJson(service)),evidence}},files:[],buildId:''};
 const record:any={schemaVersion:1,sourceFamily:plan.sourceFamily,targetFamily:plan.targetFamily,sourceManifestSha256:plan.sourceManifestSha256,sourcePublicRoot:root,toolVersion:'saved-route-clone-v1',catalog:plan.catalog,coverage};
 function save(){
  manifest.files=[...outputs.values()].filter(pin=>pin.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));
  manifest.buildId=sha256(candidateJson({variants:manifest.variants,files:manifest.files})).slice(0,24);
  put(prefix+'manifest.json',candidateJson(manifest));record.manifestSha256=sha256(candidateJson(manifest));record.outputs=[...outputs.values()];
  writeFileSync(path.join(destination,'candidate.json'),candidateJson(record));
  assert.equal(sha256(readFileSync(path.join(root,sourcePrefix,'manifest.json'))),plan.sourceManifestSha256,'Source changed during authoring');
 }
 save();
 const read=(url:string)=>{const pin=outputs.get(url);assert(pin,'Unpinned candidate input');return pinnedRead(path.join(destination,'public'),url.slice(1),pin);};
 return {root,destination,prefix,source,original,service,serviceUrl:local+'service.json',manifest,record,outputs,put,asset,read,save};
}
