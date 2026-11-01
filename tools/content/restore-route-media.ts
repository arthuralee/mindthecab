/** Restore only missing, source-anchored cues/markers from an explicitly selected saved conversion. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,symlinkSync,cpSync,renameSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,localRead} from './saved-inputs';
import {verifyCanonicalContent} from './verify';
import {createSourceDependencyResolver,sourcePathRecoveries,dependencyBlocker} from '../bulk/dependencies';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
export function stageRouteMedia(root:string,converted:string,library:string,planFile:string,work:string){
 root=path.resolve(root);converted=path.resolve(converted);library=path.resolve(library);work=path.resolve(work);assert(!existsSync(work),'Use a fresh stage');
 const pb=readFileSync(planFile),plan=JSON.parse(pb.toString())as {families:{id:string;manifestSha256:string;variants:{id:string;resultSha256:string;normalizedSha256:string}[]}[]};
 const selected=new Set(plan.families.map(f=>f.id));for(const f of selected)assert(/^[a-z0-9][a-z0-9_-]*$/.test(f));
 const catalog=readFileSync(path.join(root,'content/catalog.json')),stage=path.join(work,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 for(const e of readdirSync(path.join(root,'content'),{withFileTypes:true}))if(e.name!=='routes')symlinkSync(path.join(root,'content',e.name),path.join(stage,'content',e.name));
 for(const e of readdirSync(path.join(root,'content/routes'),{withFileTypes:true}))if(!selected.has(e.name))symlinkSync(path.join(root,'content/routes',e.name),path.join(stage,'content/routes',e.name));
 const snapshots:Record<string,string>={},changes:any[]=[];
 for(const family of plan.families){
  const prefix=`/content/routes/${family.id}/`,sourceBytes=readFileSync(path.join(root,prefix,'manifest.json'));assert.equal(sha256(sourceBytes),family.manifestSha256,'Source owner changed');snapshots[family.id]=sha256(sourceBytes);
  cpSync(path.join(root,prefix),path.join(stage,prefix),{recursive:true});const m=JSON.parse(sourceBytes.toString()),pins=new Map<string,any>(m.files.map((p:any)=>[p.url,p]));
  const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(stage,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);pins.set(url,{url,sha256:sha256(b),bytes:b.length});};
  for(const selectedVariant of family.variants){
   const id=selectedVariant.id,v=m.variants[id];assert(v,'Missing route variant');const rb=readFileSync(path.join(converted,'routes',id,'result.json'));assert.equal(sha256(rb),selectedVariant.resultSha256,'Saved conversion changed');const r=JSON.parse(rb.toString()),nb=localRead(converted,r.normalizedPath);assert.equal(sha256(nb),selectedVariant.normalizedSha256,'Saved normalized route changed');const n=JSON.parse(nb.toString());assert.equal(r.id,id);assert(r.dependencyAudit&&!r.dependencyAudit.findings.some(dependencyBlocker),'Unresolved source dependencies');
   const source=readFileSync(path.join(library,r.sourceFile));assert.equal(sha256(source),r.sourceSha256,'Changed route source');
   assert((v.provenance?.sources??m.sources).some((s:any)=>s.path===r.sourceFile&&s.sha256===r.sourceSha256),'Conversion does not match the installed variant source');
   const original=parse(path.join(root,v.serviceUrl)),service=structuredClone(original),pkg=path.resolve(library,r.dependencyAudit.packageRoot),resolver=createSourceDependencyResolver(pkg,sourcePathRecoveries.filter(p=>p.packageRoot===r.dependencyAudit.packageRoot));
   assert.equal(sha256(source),n.sourceSha256,'Changed conversion route source');
   // Match every new record to its exact source command. Never infer a cue from a filename.
   const additions:any[]=[];
   for(const [pendingKey,serviceKey,kind,folder]of [['pendingAnnouncements','announcements','audio','Sound'],['pendingMarkers','markers','texture','Object']]as const){
    for(const pending of n.normalized[pendingKey]??[]){
     if(service[serviceKey].some((x:any)=>x.id===pending.id))continue;
     const resolved=resolver(path.join(pkg,folder),pending.path);if(!resolved.file)continue;
     const sourceFile=path.relative(library,resolved.file).split(path.sep).join('/'),matches=r.assets.filter((a:any)=>a.kind===kind&&a.sourceFile===sourceFile);assert(matches.length<=1,'Ambiguous source-media asset');if(!matches.length)continue;
     const a=matches[0],raw=readFileSync(resolved.file);assert.equal(sha256(raw),a.sourceSha256,'Changed source media');assert.equal(a.files.length,1,'Unexpected media closure');assert.equal(a.dependencies.length,0);
     const f=a.files[0],b=localRead(converted,f.path);assert.equal(sha256(b),f.sha256);assert.equal(b.length,f.bytes);
     const existing=Object.values(service.assets).find((x:any)=>x.kind===kind&&x.sourcePath===sourceFile&&x.sourceSha256===a.sourceSha256)as any;
     const assetId=existing?.id??a.id,url=existing?.url??prefix+'assets/'+sha256(b)+path.extname(f.path);
     if(existing)assert.equal(sha256(readFileSync(path.join(stage,url))),sha256(b),'Existing source media has a different saved treatment');
     if(!existing){assert(!service.assets[assetId],'Conflicting source-media identity');put(url,b);service.assets[assetId]={id:assetId,kind,url,sourcePath:sourceFile,sourceSha256:a.sourceSha256,bytes:b.length,dependencies:[]};}
     for(const sources of [m.sources,v.provenance?.sources].filter(Boolean))if(!sources.some((s:any)=>s.path===sourceFile))sources.push({path:sourceFile,sha256:a.sourceSha256});
     const {path:requested,...record}=pending;service[serviceKey].push({...record,assetId});additions.push({serviceKey,record,assetId,requestedPath:requested,sourceFile,sourceSha256:a.sourceSha256,outputUrl:url,outputSha256:sha256(b)});
    }
    service[serviceKey].sort((a:any,b:any)=>(a.positionMeters??a.startMeters)-(b.positionMeters??b.startMeters)||a.id.localeCompare(b.id));
   }
   for(const key of Object.keys(original).filter(k=>!['assets','announcements','markers'].includes(k)))assert.deepEqual(service[key],original[key],'Changed non-media service data');
   for(const key of ['announcements','markers'])for(const old of original[key])assert.deepEqual(service[key].find((x:any)=>x.id===old.id),old,'Changed existing source cue');
   if(!additions.length)continue;
   const vp=path.posix.dirname(v.serviceUrl)+'/',evidenceUrl=vp+'MEDIA-RECOVERY.json';
   const report={schemaVersion:1,provenance:{sourceFamily:family.id,sourceVariantId:id,sourceRoute:r.sourceFile,sourceRouteSha256:r.sourceSha256,originalServiceSha256:sha256(readFileSync(path.join(root,v.serviceUrl))),conversionResultSha256:sha256(readFileSync(path.join(converted,'routes',id,'result.json'))),additions,dependencyAudit:r.dependencyAudit,reviewStatus:'awaiting-runtime-and-listening-review',method:'Missing records restored at their original source positions/lines. Existing geometry, placements, operations, recordings and cues retained.'}};
   put(evidenceUrl,json(report));v.evidence={...v.evidence,'MEDIA-RECOVERY.json':evidenceUrl};
   const noteUrl=v.evidence['IMPORT-REPORT.md'];if(noteUrl)put(noteUrl,Buffer.concat([readFileSync(path.join(root,noteUrl)),Buffer.from(`\n## Source media restoration\n\n${additions.filter(a=>a.serviceKey==='announcements').length} missing source announcement cues and ${additions.filter(a=>a.serviceKey==='markers').length} source markers restored from package-local files. Complete ADPCM recordings are decoded to PCM without trimming, gain or resampling; a mislabeled GIF milestone is decoded without redrawing. Earlier missing-media entries describe the prior checkpoint. Exact source hashes, command anchors, retained limitations and review status: MEDIA-RECOVERY.json. Listening acceptance pending.\n`)]));
   put(v.serviceUrl,json(service));changes.push({family:family.id,id,announcements:additions.filter(a=>a.serviceKey==='announcements').length,markers:additions.filter(a=>a.serviceKey==='markers').length});
  }
  m.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));m.buildId=sha256(json({variants:m.variants,files:m.files})).slice(0,24);writeFileSync(path.join(stage,prefix,'manifest.json'),json(m));
 }
 const stagedSnapshots=Object.fromEntries([...selected].map(f=>[f,sha256(readFileSync(path.join(stage,`content/routes/${f}/manifest.json`)))])),record={schemaVersion:1,root,converted,library,planFile,planSha256:sha256(pb),stage,catalogSha256:sha256(catalog),snapshots,stagedSnapshots,changes,verification:verifyCanonicalContent(stage)};
 writeFileSync(path.join(work,'staging.json'),json(record));return record;
}
export function activateRouteMedia(work:string){
 work=path.resolve(work);const r=parse(path.join(work,'staging.json'));
 const guard=()=>{assert.equal(sha256(readFileSync(path.join(r.root,'content/catalog.json'))),r.catalogSha256,'Catalog changed; restage');assert.equal(sha256(readFileSync(r.planFile)),r.planSha256);for(const family of Object.keys(r.snapshots)){assert.equal(sha256(readFileSync(path.join(r.root,`content/routes/${family}/manifest.json`))),r.snapshots[family],'Live route changed');assert.equal(sha256(readFileSync(path.join(r.stage,`content/routes/${family}/manifest.json`))),r.stagedSnapshots[family],'Stage changed');}};
 guard();const verification=verifyCanonicalContent(r.stage),backup=path.join(work,'original-public/content/routes');mkdirSync(backup,{recursive:true});guard();const moved:string[]=[];
 try{for(const family of Object.keys(r.snapshots)){const target=path.join(r.root,'content/routes',family);renameSync(target,path.join(backup,family));moved.push(family);renameSync(path.join(r.stage,'content/routes',family),target);}}catch(e){for(const family of moved.reverse()){const target=path.join(r.root,'content/routes',family);if(existsSync(target))renameSync(target,path.join(work,'failed-'+family));renameSync(path.join(backup,family),target);}throw e;}
 const result={status:'source-media-restored-awaiting-listening-review',backup,verification,changes:r.changes};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [cmd,a,b,c,d,e]=process.argv.slice(2);if(cmd==='stage')console.log(JSON.stringify(stageRouteMedia(a,b,c,d,e)));else if(cmd==='activate')console.log(JSON.stringify(activateRouteMedia(a)));else throw Error('Use stage <public-root> <saved-conversion> <source-library> <pinned-plan> <fresh-work> | activate <work>');}
