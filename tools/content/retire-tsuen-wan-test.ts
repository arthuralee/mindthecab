/** Explicit, recoverable retirement of the prepared three-stop Tsuen Wan route. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,readdirSync,cpSync,symlinkSync,renameSync,rmSync}from'node:fs';
import path from'node:path';import{createHash}from'node:crypto';
import{applyApprovedRouteRetirements,pruneRetiredTsuenWanOwner,TSUEN_WAN_TEST_RETIREMENT as policy}from'./routeRetirements';
import{verifyCanonicalContent}from'./verify';
const root=path.resolve('public'),catalogFile=path.join(root,'content/catalog.json'),catalogBytes=readFileSync(catalogFile),catalog=JSON.parse(catalogBytes.toString());
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const family=path.join('content/routes',policy.familyId),manifest=JSON.parse(readFileSync(path.join(root,family,'manifest.json'),'utf8'));
if(!catalog.routes.some((r:any)=>r.id===policy.sourceId)&&!manifest.variants[policy.sourceId]){console.log('Shortened Tsuen Wan test route already retired.');process.exit(0);}
if(!manifest.variants[policy.replacementId])throw Error('Full Tsuen Wan route is missing');
const hashes=new Map<string,string>();for(const kind of['routes','trains'])for(const id of readdirSync(path.join(root,'content',kind))){const relative=`content/${kind}/${id}/manifest.json`;hashes.set(relative,sha(readFileSync(path.join(root,relative))));}
const parent=path.resolve('reference-content/route-retirements/tsuen-wan-test');mkdirSync(parent,{recursive:true});const work=mkdtempSync(path.join(parent,'retirement-')),archive=path.join(work,'original-public'),stage=path.join(work,'staged-public');
mkdirSync(path.join(archive,'content'),{recursive:true});writeFileSync(path.join(archive,'content/catalog.json'),catalogBytes);cpSync(path.join(root,family),path.join(archive,family),{recursive:true});
for(const pin of manifest.files){const b=readFileSync(path.join(archive,pin.url));if(sha(b)!==pin.sha256||b.length!==pin.bytes)throw Error('Changed archive pin '+pin.url);}
cpSync(path.join(archive,family),path.join(stage,family),{recursive:true});const next=applyApprovedRouteRetirements(catalog),pruned=pruneRetiredTsuenWanOwner(stage,next);writeFileSync(path.join(stage,'content/catalog.json'),json(next));
for(const kind of['routes','trains']){mkdirSync(path.join(stage,'content',kind),{recursive:true});for(const id of readdirSync(path.join(root,'content',kind))){if(kind==='routes'&&id===policy.familyId)continue;symlinkSync(path.join(root,'content',kind,id),path.join(stage,'content',kind,id));}}
const verification=verifyCanonicalContent(stage);
const kept=JSON.parse(readFileSync(path.join(stage,family,'manifest.json'),'utf8'));for(const pin of kept.files)if(pin.url.includes('/variants/'+policy.replacementId+'/')||pin.url.includes('/assets/')){const old=manifest.files.find((p:any)=>p.url===pin.url);if(!old||old.sha256!==pin.sha256||old.bytes!==pin.bytes)throw Error('Changed full-route dependency '+pin.url);}
if(!readFileSync(catalogFile).equals(catalogBytes)||[...hashes].some(([p,hash])=>sha(readFileSync(path.join(root,p)))!==hash))throw Error('Live library changed; archive retained, reconcile before activation');
const displaced=path.join(work,'displaced-family');let installed=false;renameSync(path.join(root,family),displaced);
try{renameSync(path.join(stage,family),path.join(root,family));installed=true;const temp=catalogFile+'.retirement.tmp';writeFileSync(temp,json(next));renameSync(temp,catalogFile);}
catch(error){if(installed)rmSync(path.join(root,family),{recursive:true,force:true});renameSync(displaced,path.join(root,family));writeFileSync(catalogFile,catalogBytes);throw error;}
rmSync(displaced,{recursive:true});const report={archive,retiredRouteId:policy.sourceId,retiredLaunchIds:catalog.launches.filter((l:any)=>l.routeId===policy.sourceId).map((l:any)=>l.id),keptRouteId:policy.replacementId,pruned,verification,userEvidence:policy.userEvidence};writeFileSync(path.join(work,'activation.json'),json(report));console.log(json(report));
