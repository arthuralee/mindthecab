/** Author once from the selected saved tile; stage saved outputs; activate the F owner only. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync,symlinkSync,readdirSync,renameSync,constants} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sharp} from './surfaces';
import {sourceToneGain} from './recovery';
import {groundPrefix as prefix,groundHash as sha,groundJson as json,groundMesh,applySavedGround} from './ground';
import {verifyCanonicalContent} from '../content/verify';
import {F_SERVICE_SELECTION,pruneRetiredFOwner} from '../content/fServiceSelection';
const [command,candidateArg,workArg]=process.argv.slice(2),candidate=path.resolve(candidateArg??'reference-content/remaster/candidates/f-ground-v1'),live=path.resolve('public'),family='nyc-f-remastered';
const readLive=(url:string)=>readFileSync(path.join(live,url));
if(command==='author'){
 assert(!existsSync(candidate),'Use a fresh saved ground candidate');mkdirSync(path.join(candidate,'assets'),{recursive:true});
 const parentBytes=readLive(prefix+'manifest.json'),manifest=JSON.parse(parentBytes.toString()),pins=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p])),outputs=new Map<string,any>(),replacements:any[]=[],retained:any[]=[];
 const read=(url:string)=>{const b=readLive(url),p=pins.get(url);assert(p&&p.sha256===sha(b)&&p.bytes===b.length,'Unpinned ground input');return b;};
 const put=(ext:string,b:Buffer)=>{const file='assets/'+sha(b)+ext,url=prefix+file;writeFileSync(path.join(candidate,file),b);outputs.set(url,{url,file,sha256:sha(b),bytes:b.length});return url;};
 const sampleRoot='reference-content/f-ground-preview/v1',sample=JSON.parse(readFileSync(sampleRoot+'/preview.json','utf8')),tile=readFileSync(path.join(sampleRoot,'public',sample.texture.output));assert.equal(sha(tile),path.posix.basename(sample.texture.output,'.png'));
 const tileUrl=put('.png',tile),tileStats=await sharp(tile).stats(),images=new Map<string,{url:string;gain:number[]}>(),services:any[]=[],assets=new Map<string,any>();
 for(const [id,v]of Object.entries(manifest.variants)as [string,any][]){if(!id.startsWith('route-'))continue;const service=JSON.parse(read(v.serviceUrl).toString());services.push({id,service});for(const a of Object.values(service.assets)as any[])assets.set(a.url,a);}
 for(const a of assets.values())if(a.kind==='texture'&&/\/(?:New Ballast\d*|Ballast)\.bmp$/i.test(a.sourcePath??'')){
  const b=read(a.url),stats=await sharp(b).stats(),gain=sourceToneGain(stats.channels.slice(0,3).map((c:any)=>c.mean),tileStats.channels.slice(0,3).map((c:any)=>c.mean));
  if(!gain){retained.push({sourceUrl:a.url,sourcePath:a.sourcePath,reason:'Source is brighter than the selected tile; retain existing artwork.'});continue;}
  images.set(a.url,{url:tileUrl,gain});replacements.push({kind:'texture',sourceUrl:a.url,sourceSha256:sha(b),sourcePath:a.sourcePath,url:tileUrl,sourceDimensions:[b.readUInt32BE(16),b.readUInt32BE(20)],linearGain:gain});
 }
 let uvBytes=0;
 for(const a of assets.values())if(a.kind==='mesh'){
  const b=read(a.url),g=JSON.parse(b.toString()),result=groundMesh(g,a.url,read,images,put);if(!result)continue;
  replacements.push({kind:'mesh',sourceUrl:a.url,sourceSha256:sha(b),url:put('.gltf',result.bytes),uvBytes:result.uvBytes});uvBytes+=result.uvBytes;
 }
 const meshes=new Set(replacements.filter(r=>r.kind==='mesh').map(r=>r.sourceUrl)),variantCount=services.filter(({service})=>Object.values(service.assets).some((a:any)=>meshes.has(a.url))).length;
 const record={schemaVersion:1,savedCandidate:path.relative(process.cwd(),candidate),parentManifestSha256:sha(parentBytes),selectedSampleApprovalSha256:sha(readFileSync(sampleRoot+'/preview.json')),sourceStudy:{status:'sample-selected-rollout-authorized',userEvidence:'i think that looks pretty good... worth doing if its truly low effort'},status:'awaiting-broader-user-review',tileMeters:1.5,replacements,retained,outputs:[...outputs.values()],variantCount,uvBytes,addedGeometry:0,addedPrimitives:0,addedMaterials:0,uniqueTileDimensions:[256,256],tools:{author:sha(readFileSync('tools/f-remaster/ground-family.ts')),transform:sha(readFileSync('tools/f-remaster/ground.ts'))}};
 writeFileSync(path.join(candidate,'approval.json'),json(record));cpSync(sampleRoot+'/generation.json',path.join(candidate,'generation.json'));console.log(JSON.stringify({candidate,variants:variantCount,meshes:meshes.size,textures:images.size,retained:retained.length,uvBytes}));
}else if(command==='stage'){
 const work=path.resolve(workArg!),stage=path.join(work,'public');assert(!existsSync(work),'Use a fresh ground stage');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 const manifestBytes=readLive(prefix+'manifest.json'),catalogBytes=readLive('content/catalog.json');
 for(const d of readdirSync(path.join(live,'content'),{withFileTypes:true}))if(d.name!=='routes'&&d.name!=='catalog.json')symlinkSync(path.join(live,'content',d.name),path.join(stage,'content',d.name));
 for(const d of readdirSync(path.join(live,'content/routes'),{withFileTypes:true}))if(d.name!==family)symlinkSync(path.join(live,'content/routes',d.name),path.join(stage,'content/routes',d.name));
 cpSync(path.join(live,prefix),path.join(stage,prefix),{recursive:true,mode:constants.COPYFILE_FICLONE});writeFileSync(path.join(stage,'content/catalog.json'),catalogBytes);
 const result=applySavedGround(stage,candidate,F_SERVICE_SELECTION.retainedSourceIds.map(id=>id+'-remastered')),pruning=pruneRetiredFOwner(stage,JSON.parse(catalogBytes.toString()));writeFileSync(path.join(work,'staging.json'),json({candidate,stage,publicRoot:live,manifestSha256:sha(manifestBytes),catalogSha256:sha(catalogBytes),...result,pruning,buildId:pruning?.buildId??result.buildId}));console.log(JSON.stringify({result,pruning}));
}else if(command==='activate'){
 const work=candidate,record=JSON.parse(readFileSync(path.join(work,'staging.json'),'utf8')),guard=()=>{assert.equal(sha(readLive(prefix+'manifest.json')),record.manifestSha256,'Live F owner changed; restage');assert.equal(sha(readLive('content/catalog.json')),record.catalogSha256,'Live catalog changed; restage');};guard();
 const verification=verifyCanonicalContent(record.stage);guard();const backup=path.join(work,'previous-owner');assert(!existsSync(backup));renameSync(path.join(live,prefix),backup);try{renameSync(path.join(record.stage,prefix),path.join(live,prefix));}catch(e){renameSync(backup,path.join(live,prefix));throw e;}
 writeFileSync(path.join(work,'activation.json'),json({status:'active-awaiting-broader-user-review',buildId:record.buildId,verification,backup,catalogChanged:false,note:'Stage is partial after activation. Backup contains only the previous F remastered owner.'}));console.log(JSON.stringify(verification));
}else throw Error('Use author <fresh-candidate>, stage <saved-candidate> <fresh-work>, or activate <work>');
