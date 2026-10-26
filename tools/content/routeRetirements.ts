import type {ContentLibrary} from '../../src/content/library';
import {readFileSync,writeFileSync,existsSync,readdirSync,rmSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const ISLAND_ROUTE_RETIREMENT={
 replacementId:'island-line-full-remastered',replacementLaunchId:'island-line-full-remastered-a246-remastered',
 sourceIds:['island-line','island-line-remastered','route-1d9108616e2c03da'],retiredFamilyId:'island-line',familyId:'island-line-remastered',
 archivePublicRoot:'reference-content/route-retirements/island-line/original-public',
 acceptedCandidateSha256:'0f527104bdda06b00cdfa414a819712782270c158038406c88d9dc075e8d437b',
 userEvidence:'so remastered-island line is looking perfect and is the full line. so we can delete all the other variants of island line right?',
};
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export function islandRetirementActive(catalog:ContentLibrary){return catalog.routes.some(r=>r.id===ISLAND_ROUTE_RETIREMENT.replacementId&&r.availability!=='unsupported')&&catalog.launches.some(l=>l.id===ISLAND_ROUTE_RETIREMENT.replacementLaunchId);}
/** Source-only imports are untouched until the saved, playable replacement is present. */
export function applyApprovedRouteRetirements(input:ContentLibrary):ContentLibrary{
 if(!islandRetirementActive(input))return input;
 const policy=ISLAND_ROUTE_RETIREMENT,retired=new Set(policy.sourceIds),oldPreview=input.routes.find(r=>r.id==='island-line-remastered')?.presentation?.previewImage;
 return {...input,defaultLaunchId:input.launches.some(l=>l.id===input.defaultLaunchId&&retired.has(l.routeId))?policy.replacementLaunchId:input.defaultLaunchId,
  routes:input.routes.filter(r=>!retired.has(r.id)).map(r=>r.id===policy.replacementId&&!r.presentation?.previewImage&&oldPreview?{...r,presentation:{...r.presentation,previewImage:oldPreview}}:r),
  launches:input.launches.filter(l=>!retired.has(l.routeId))};
}
/** Drop retired variants and unreachable files from this owner, retaining exact live asset bytes. */
export function pruneRetiredIslandOwner(root:string,catalog:ContentLibrary){
 if(!islandRetirementActive(catalog))return;
 const policy=ISLAND_ROUTE_RETIREMENT,prefix=`/content/routes/${policy.familyId}/`,file=path.join(root,prefix,'manifest.json');
 if(!existsSync(file))throw Error('Accepted full Island owner is missing');
 const manifest=JSON.parse(readFileSync(file,'utf8')),variant=manifest.variants?.[policy.replacementId];if(!variant)throw Error('Accepted full Island variant is missing');
 const previousPins=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p]));
 const read=(url:string)=>{const pin=previousPins.get(url),bytes=readFileSync(path.join(root,url));if(!pin||sha(bytes)!==pin.sha256||bytes.length!==pin.bytes)throw Error(`Changed Island retirement input ${url}`);return bytes;};
 const changed=new Map<string,Buffer>();
 const metadataPrefix=prefix+`variants/${policy.replacementId}/`;
 const accepted=variant.provenance?.candidateApprovalSha256===policy.acceptedCandidateSha256;
 if(accepted){
  const approvalUrl=metadataPrefix+'approval.json',approval=JSON.parse(read(approvalUrl).toString());approval.exportedCandidate.status='approved';approval.userAcceptance={date:'2026-10-25',by:'Arthur',evidence:policy.userEvidence,sourceCandidateApprovalSha256:policy.acceptedCandidateSha256};changed.set(approvalUrl,json(approval));
  const noteUrl=variant.evidence?.['REMASTER.md'];if(noteUrl){const note=read(noteUrl).toString();if(!note.includes('## Accepted replacement and route retirement'))changed.set(noteUrl,Buffer.from(note+'\n## Accepted replacement and route retirement\n\nArthur accepted this full supplied route and requested retirement of the other Island variants on 25 October 2026. The full remaster is now the sole Island player offering; earlier pending-review statements above describe preceding checkpoints. Source imports and retired packages remain in a private recovery archive. This acceptance covers the saved v2 candidate, not future artwork changes.\n'));}
 }
 const summary={schemaVersion:1,familyId:policy.familyId,baseFamilyId:'island-line',edition:'remastered',variants:[{id:variant.id,title:variant.title,evidence:variant.evidence}],notes:'Sole Island player offering after explicit retirement of the original and shortened variants. Source import reports and variant remaster evidence remain authoritative.'};
 changed.set(prefix+'IMPORT-REPORT.json',json(summary));changed.set(prefix+'IMPORT-REPORT.md',Buffer.from('# Island Line family\n\nSole playable variant: '+variant.id+'. Retired originals and shortened checkpoints are privately archived. Per-variant import/remaster reports retain source limitations and review evidence.\n'));
 changed.set(prefix+'REMASTER.md',Buffer.from('# Island Line — Remastered\n\nOnly the full supplied 0–7900 m route is offered. Arthur accepted saved candidate v2 and retired the other Island variants on 25 October 2026. Later content changes require their own review. See variants/'+variant.id+'/REMASTER.md and approval.json.\n'));
 const kept=new Set<string>();
 const visit=(url:string)=>{
  if(kept.has(url))return;if(!url.startsWith(prefix)||path.posix.normalize(url)!==url)throw Error(`Cross-owner retirement dependency ${url}`);kept.add(url);
  const bytes=changed.get(url)??read(url);
  if(/\.(json|gltf)$/.test(url)&&!url.endsWith('IMPORT-REPORT.json'))walk(JSON.parse(bytes.toString()),url);
 };
 const walk=(value:any,base:string,key?:string):void=>{
  if(typeof value==='string'){if(value.startsWith('/content/'))visit(value);else if(key==='uri'&&!value.startsWith('data:'))visit(path.posix.resolve(path.posix.dirname(base),value));}
  else if(Array.isArray(value))value.forEach(v=>walk(v,base));else if(value&&typeof value==='object')for(const[k,v]of Object.entries(value))if(!['provenance','sources'].includes(k))walk(v,base,k);
 };
 walk(variant,file);for(const p of manifest.files)if(p.url.startsWith(metadataPrefix))visit(p.url);
 const item=catalog.routes.find(r=>r.id===policy.replacementId);if(item?.presentation?.previewImage)visit(item.presentation.previewImage);
 for(const url of changed.keys())visit(url);
 for(const[url,bytes]of changed)writeFileSync(path.join(root,url),bytes);
 manifest.variants={[variant.id]:variant};manifest.files=[...kept].sort().map(url=>{const bytes=changed.get(url)??read(url);return{url,sha256:sha(bytes),bytes:bytes.length};});manifest.buildId=sha(json({variants:manifest.variants,files:manifest.files})).slice(0,24);writeFileSync(file,json(manifest));
 const keepDisk=new Set([...kept,prefix+'manifest.json']);
 for(const relative of readdirSync(path.join(root,prefix),{recursive:true,withFileTypes:true})){if(relative.isDirectory())continue;const directory=relative.parentPath??(relative as any).path;const disk=path.join(directory,relative.name),url='/'+path.relative(root,disk).split(path.sep).join('/');if(!keepDisk.has(url))rmSync(disk);}
 // Empty retired variant directories are not part of the public offering.
 const retired=path.join(root,prefix,'variants/island-line-remastered');if(existsSync(retired))rmSync(retired,{recursive:true});
 return {files:manifest.files.length,accepted,buildId:manifest.buildId};
}
