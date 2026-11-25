/** Carry saved appearance to explicit sibling services only when source asset bytes match. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {cloneSavedRoute,candidateJson as json} from './savedRouteCandidate';
import {preparePbrRailProfiles} from './railProfiles';
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
export function extendSavedRouteVariants(publicRoot:string,base:string,planFile:string,destination:string){
 publicRoot=path.resolve(publicRoot);base=path.resolve(base);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved family');
 const bytes=readFileSync(planFile),p=JSON.parse(bytes.toString()),record=parse(path.join(base,'candidate.json')),prefix=`/content/routes/${record.targetFamily}/`;
 assert.equal(record.manifestSha256,p.candidateManifestSha256,'Changed appearance candidate');assert.equal(record.sourceFamily,p.sourceFamily);assert.equal(record.sourceManifestSha256,p.sourceManifestSha256);
 assert(/^[a-z0-9][a-z0-9_-]*$/.test(p.sourceFamily));assert(/^[a-f0-9]{64}$/.test(p.publicationParentManifestSha256));assert(Number.isFinite(p.cabBrightnessFloor)&&p.cabBrightnessFloor>=0&&p.cabBrightnessFloor<=1);
 const liveTarget=path.join(publicRoot,prefix,'manifest.json');if(existsSync(liveTarget))assert.equal(sha256(readFileSync(liveTarget)),p.publicationParentManifestSha256,'Installed checkpoint changed');
 const sourceFile=path.join(publicRoot,'content/routes',p.sourceFamily,'manifest.json');assert.equal(sha256(readFileSync(sourceFile)),p.sourceManifestSha256,'Changed original owner');const source=parse(sourceFile),sourcePins=new Map<string,any>(source.files.map((v:any)=>[v.url,v])),sourceHashes=new Map<string,string>();
 const sourceRead=(url:string)=>{assert(url.startsWith(`/content/routes/${p.sourceFamily}/`));const pin=sourcePins.get(url);assert(pin);return pinnedRead(publicRoot,url.slice(1),pin);};
 const sourceHash=(url:string)=>{if(!sourceHashes.has(url))sourceHashes.set(url,sha256(sourceRead(url)));return sourceHashes.get(url);};
 const original=JSON.parse(sourceRead(source.variants[p.basisSourceVariant].serviceUrl).toString());
 const pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v])),read=(url:string)=>{assert(url.startsWith(prefix));const pin=pins.get(url);assert(pin);return pinnedRead(path.join(base,'public'),url.slice(1),pin);};
 const manifest=JSON.parse(read(prefix+'manifest.json').toString());assert.equal(sha256(read(prefix+'manifest.json')),p.candidateManifestSha256);const basis=record.coverage.find((v:any)=>v.sourceId===p.basisSourceVariant);assert(basis);const appearance=JSON.parse(read(manifest.variants[basis.id].serviceUrl).toString());
 assert.equal(p.variants.filter((v:any)=>v.sourceId===p.basisSourceVariant).length,1);assert.equal(new Set(p.variants.map((v:any)=>v.id)).size,p.variants.length);
 cpSync(base,destination,{recursive:true});const outputs=new Map(pins),put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;};
 const coverages:any[]=[],scenery:any[]=[],brightness:any[]=[],reports:any[]=[];
 for(const variant of p.variants){
  const sourceVariant=source.variants[variant.sourceId];assert(sourceVariant,'Missing original variant');const sourceService=JSON.parse(sourceRead(sourceVariant.serviceUrl).toString());let service:any,serviceUrl:string,evidence:any;
  if(variant.sourceId===p.basisSourceVariant){assert.equal(variant.id,basis.id);service=structuredClone(appearance);serviceUrl=manifest.variants[basis.id].serviceUrl;evidence=structuredClone(manifest.variants[basis.id].evidence);}
  else{
   const clone=cloneSavedRoute(publicRoot,path.join(destination,'variant-inputs',variant.id),{sourceFamily:p.sourceFamily,sourceManifestSha256:p.sourceManifestSha256,sourceVariant:variant.sourceId,targetFamily:record.targetFamily,targetVariant:variant.id,title:variant.title,description:p.description,catalog:{}});
   for(const pin of clone.record.outputs){if([prefix+'manifest.json',prefix+'REMASTER.md'].includes(pin.url))continue;if(outputs.has(pin.url))assert.deepEqual(outputs.get(pin.url),pin,'Conflicting saved resource');else put(pin.url,clone.read(pin.url));}
   service=clone.service;serviceUrl=clone.serviceUrl;evidence=structuredClone(clone.manifest.variants[variant.id].evidence);
  }
  let shared=0;
  for(const[id,a]of Object.entries(sourceService.assets)as [string,any][]){
   if(!['mesh','texture'].includes(a.kind))continue;const prototype=original.assets[id];if(!prototype)continue;
   const same=prototype.kind===a.kind&&sourceHash(prototype.url)===sourceHash(a.url)&&prototype.sourceSha256===a.sourceSha256&&prototype.sourcePath===a.sourcePath;
   if(p.requiredSharedAssetIds.includes(id))assert(same,'Required station input differs between services: '+id);
   if(same){const next=appearance.assets[id];assert(next);service.assets[id]=structuredClone(next);shared++;}
  }
  const extraRails:any[]=[];
  for(const selected of variant.extraRailMeshes??[]){
   const sourceAsset=sourceService.assets[selected.id];assert(sourceAsset?.kind==='mesh');assert.equal(sourceHash(sourceAsset.url),selected.sha256,'Changed additional rail mesh');
   const a=service.assets[selected.id],outputRead=(url:string)=>{const pin=outputs.get(url);assert(pin);return pinnedRead(path.join(destination,'public'),url.slice(1),pin);},g=JSON.parse(outputRead(a.url).toString()),buffers=g.buffers.map((b:any)=>outputRead(b.uri));
   const asset=(b:Buffer,e:string)=>put(prefix+'assets/'+sha256(b)+e,b),detail=preparePbrRailProfiles(g,buffers,asset),bytes=json(g);Object.assign(a,{url:asset(bytes,'.gltf'),bytes:bytes.length,sha256:sha256(bytes),...(detail.quads?{materialMode:'pbr'}:{})});extraRails.push({...selected,...detail,outputUrl:a.url});
  }
  service.title=variant.title;service.scenery=structuredClone(appearance.scenery);service.brightnessEvents=sourceService.brightnessEvents.map((e:any)=>({...e,value:Math.max(p.cabBrightnessFloor,e.value)}));
  put(serviceUrl,json(service));
  for(const key of Object.keys(sourceService).filter(k=>!['id','title','route','scenario','assets','scenery','brightnessEvents'].includes(k)))assert.deepEqual(service[key],sourceService[key],'Changed service-specific field '+key);
  assert.deepEqual({...service.route,id:sourceService.route.id},sourceService.route);assert.deepEqual({...service.scenario,id:sourceService.scenario.id,routeId:sourceService.scenario.routeId},sourceService.scenario);
  for(const[id,a]of Object.entries(sourceService.assets)as [string,any][]){for(const k of ['id','kind','sourcePath','sourceSha256'])assert.deepEqual(service.assets[id][k],a[k]);if(!['mesh','texture'].includes(a.kind))assert.deepEqual(readFileSync(path.join(destination,'public',service.assets[id].url)),readFileSync(path.join(publicRoot,a.url)),'Changed variant recording');}
  const proofUrl=prefix+'variant-extension/'+sha256(bytes).slice(0,16)+'/'+variant.id+'.json';
  const proof={sourceVariant:variant.sourceId,id:variant.id,sourceServiceSha256:sha256(readFileSync(path.join(publicRoot,sourceVariant.serviceUrl))),sharedAppearanceAssets:shared,extraRails,originalOperationsAndAudioExact:true,appearanceManifestSha256:p.candidateManifestSha256,sourceReview:p.sourceReview};put(proofUrl,json(proof));
  evidence['BEFORE-VARIANT-EXTENSION-APPROVAL.json']=evidence['approval.json'];evidence['VARIANT-EXTENSION.json']=proofUrl;evidence['REMASTER.md']=prefix+'REMASTER.md';
  manifest.variants[variant.id]={...sourceVariant,...(manifest.variants[variant.id]??{}),id:variant.id,title:variant.title,serviceUrl,evidence};coverages.push({sourceId:variant.sourceId,id:variant.id,sourceServiceSha256:proof.sourceServiceSha256,placements:sourceService.placements.length,stops:sourceService.serviceStops.length});reports.push(proof);
  scenery.push({sourceId:variant.sourceId,id:variant.id,sourceSha256:sha256(json(sourceService.scenery)),targetSha256:sha256(json(service.scenery)),reason:p.description});brightness.push({sourceId:variant.sourceId,id:variant.id,sourceSha256:sha256(json(sourceService.brightnessEvents)),targetSha256:sha256(json(service.brightnessEvents)),reason:p.description});
 }
 const evidence=prefix+'variant-extension/'+sha256(bytes).slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',sourceManifestSha256:p.sourceManifestSha256,appearanceManifestSha256:p.candidateManifestSha256,publicationParentManifestSha256:p.publicationParentManifestSha256,sourceReview:p.sourceReview,variants:reports,toolSha256:sha256(readFileSync(new URL(import.meta.url)))};
 put(evidence+'family.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',proofSha256:sha256(json(proof))}));for(const v of Object.values(manifest.variants)as any[]){v.evidence['FAMILY-FIDELITY.json']=evidence+'family.json';v.evidence['approval.json']=evidence+'approval.json';}
 put(prefix+'REMASTER.md',Buffer.concat([read(prefix+'REMASTER.md'),Buffer.from(`\n## Full retained family\n\n${p.description}\n\n${reports.length} source-pinned services retain their own operations, stops, announcement sequences and train pairing. Saved appearance is shared only when the original source asset ID, bytes and identity match. This does not authorize production publication. New route-wide art awaits user review.\n`)]));
 manifest.title=p.title;manifest.files=[...outputs.values()].filter(v=>v.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prefix+'manifest.json',json(manifest));
 const result={...record,parentTargetManifestSha256:p.publicationParentManifestSha256,manifestSha256:sha256(json(manifest)),coverage:coverages,sceneryOverrides:scenery,cabBrightnessOverrides:brightness,catalog:p.catalog,variantExtension:proof,outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(result));return{candidate:destination,manifestSha256:result.manifestSha256,variants:reports.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[root,base,plan,out]=process.argv.slice(2);assert(root&&base&&plan&&out,'Use <source-public-root> <saved-appearance-candidate> <pinned-plan.json> <fresh-candidate>');console.log(JSON.stringify(extendSavedRouteVariants(root,base,plan,out)));}
