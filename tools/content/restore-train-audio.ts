/** Restore complete source recordings from pinned saved decodes, preserving asset IDs and sound roles. */
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,symlinkSync,cpSync,renameSync,unlinkSync} from 'node:fs';
import path from 'node:path';import {pathToFileURL}from'node:url';import assert from'node:assert/strict';
import{sha256,localRead}from'./saved-inputs';import{sourceMediaRecoveries,recoveredSourceMedia}from'../bulk/source-media-recoveries';import{verifyCanonicalContent}from'./verify';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n'),parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
export function restoreSavedTrainAudio(root:string,families?:string[]){
 assert(path.resolve(root)!==path.resolve('public'),'Restore train audio in private staging');const changes:any[]=[];
 for(const family of families??readdirSync(path.join(root,'content/trains'))){
  assert(/^[a-z0-9][a-z0-9_-]*$/.test(family));const prefix=`/content/trains/${family}/`,file=path.join(root,prefix,'manifest.json');if(!existsSync(file))continue;
  const m=parse(file),pins=new Map<string,any>(m.files.map((p:any)=>[p.url,p])),removed=new Set<string>(),planned=new Map<string,Buffer>();let changed=false;
  for(const v of Object.values(m.variants)as any[]){const records:any[]=[];
   for(const a of Object.values(v.assets)as any[]){
    if(a.kind!=='audio')continue;const matches=sourceMediaRecoveries.filter(r=>r.kind==='audio'&&r.sourcePath===a.sourcePath);if(!matches.length)continue;assert.equal(matches.length,1,'Ambiguous recording recovery');const r=matches[0];assert.equal(a.sourceSha256,r.sourceSha256,'Source recording identity changed');
    const old=planned.get(a.url)??readFileSync(path.join(root,a.url)),current=sha256(old);if(current===r.sha256)continue;assert.equal(current,r.sourceSha256,'Unknown saved recording treatment');
    const next=recoveredSourceMedia(a.sourcePath,old)!;const pin=pins.get(a.url);assert(pin&&pin.sha256===current&&pin.bytes===old.length,'Changed train audio pin');
    const previousUrl=a.url,url=prefix+'assets/'+sha256(next)+'.wav';removed.add(previousUrl);planned.set(url,next);pins.set(url,{url,sha256:sha256(next),bytes:next.length});a.url=url;a.bytes=next.length;if('sha256'in a)a.sha256=sha256(next);
    records.push({assetId:a.id,sourcePath:a.sourcePath,sourceSha256:a.sourceSha256,previousUrl,outputUrl:url,outputSha256:sha256(next),outputBytes:next.length,method:r.method??'Complete native-rate/channel MS ADPCM source decode to PCM16; no trim, gain, filtering or replacement recording.'});changed=true;
   }
   if(!records.length)continue;
   const evidenceUrl=prefix+`variants/${v.id}/AUDIO-RECOVERY.json`,record={schemaVersion:1,provenance:{records,method:'Pinned source-media preparations; see individual methods and saved decode provenance. Sound roles and motor tables are retained; no replacement recordings are generated.',reviewStatus:'awaiting-listening-review'}};planned.set(evidenceUrl,json(record));pins.set(evidenceUrl,{url:evidenceUrl,sha256:sha256(json(record)),bytes:json(record).length});v.evidence={...v.evidence,'AUDIO-RECOVERY.json':evidenceUrl};changes.push({family,variant:v.id,recordings:records.length});
  }
  if(!changed)continue;
  const retained=new Set(Object.values(m.variants).flatMap((v:any)=>Object.values(v.assets).map((a:any)=>a.url)));
  for(const url of removed)if(!retained.has(url))pins.delete(url);
  for(const[url,b]of planned){const f=path.join(root,url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);}
  for(const url of removed)if(!retained.has(url))unlinkSync(path.join(root,url));
  m.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));m.buildId=sha256(json({variants:m.variants,files:m.files})).slice(0,24);writeFileSync(file,json(m));
 }
 return changes;
}
export function stageTrainAudio(root:string,work:string,families:string[]){
 root=path.resolve(root);work=path.resolve(work);assert(!existsSync(work),'Use a fresh stage');const selected=new Set(families),stage=path.join(work,'public');mkdirSync(path.join(stage,'content/trains'),{recursive:true});
 const snapshots:Record<string,string>={};for(const e of readdirSync(path.join(root,'content'),{withFileTypes:true}))if(e.name!=='trains')symlinkSync(path.join(root,'content',e.name),path.join(stage,'content',e.name));
 for(const e of readdirSync(path.join(root,'content/trains'),{withFileTypes:true}))if(selected.has(e.name)){snapshots[e.name]=sha256(readFileSync(path.join(root,'content/trains',e.name,'manifest.json')));cpSync(path.join(root,'content/trains',e.name),path.join(stage,'content/trains',e.name),{recursive:true});}else symlinkSync(path.join(root,'content/trains',e.name),path.join(stage,'content/trains',e.name));
 assert.equal(Object.keys(snapshots).length,selected.size,'Missing source family');const changes=restoreSavedTrainAudio(stage,families);assert.deepEqual(restoreSavedTrainAudio(stage,families),[],'Restoration must be idempotent');
 const record={root,stage,snapshots,stagedSnapshots:Object.fromEntries(families.map(f=>[f,sha256(readFileSync(path.join(stage,'content/trains',f,'manifest.json')))])),catalogSha256:sha256(readFileSync(path.join(root,'content/catalog.json'))),changes,verification:verifyCanonicalContent(stage)};writeFileSync(path.join(work,'staging.json'),json(record));return record;
}
export function activateTrainAudio(work:string){
 work=path.resolve(work);const r=parse(path.join(work,'staging.json'));const guard=()=>{assert.equal(sha256(readFileSync(path.join(r.root,'content/catalog.json'))),r.catalogSha256,'Catalog changed; restage');for(const f of Object.keys(r.snapshots)){assert.equal(sha256(readFileSync(path.join(r.root,'content/trains',f,'manifest.json'))),r.snapshots[f],'Live train changed');assert.equal(sha256(readFileSync(path.join(r.stage,'content/trains',f,'manifest.json'))),r.stagedSnapshots[f],'Staged train changed');}};
 guard();const verification=verifyCanonicalContent(r.stage),backup=path.join(work,'original-public/content/trains');mkdirSync(backup,{recursive:true});guard();const moved:string[]=[];
 try{for(const f of Object.keys(r.snapshots)){const target=path.join(r.root,'content/trains',f);renameSync(target,path.join(backup,f));moved.push(f);renameSync(path.join(r.stage,'content/trains',f),target);}}catch(e){for(const f of moved.reverse()){const target=path.join(r.root,'content/trains',f);if(existsSync(target))renameSync(target,path.join(work,'failed-'+f));renameSync(path.join(backup,f),target);}throw e;}
 const result={status:'source-audio-restored-awaiting-listening-review',backup,changes:r.changes,verification};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[cmd,a,b,...families]=process.argv.slice(2);if(cmd==='stage')console.log(JSON.stringify(stageTrainAudio(a,b,families)));else if(cmd==='activate')console.log(JSON.stringify(activateTrainAudio(a)));else throw Error('Use stage <public-root> <fresh-work> <family>... | activate <work>');}
