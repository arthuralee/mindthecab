/** Build transport encodings from pinned owners, preserving authored/master packages. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifyCanonicalContent} from './verify';
export const FLAC_DELIVERY_PROFILE='flac16-v1';
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const audio=/\.(wav|flac|mp3|ogg|opus)$/i;
/** The user explicitly requires local testing before any FLAC production write. */
export function assertFlacPublicationReviewed(reviewFile:string){
 if(!existsSync(reviewFile))throw Error('FLAC production publication awaits local user review; dry runs remain available');
 const review=JSON.parse(readFileSync(reviewFile,'utf8'));
 if(review.schemaVersion!==1||review.profile!==FLAC_DELIVERY_PROFILE||review.status!=='accepted'||typeof review.userEvidence!=='string'||!review.userEvidence.trim())throw Error('FLAC production publication awaits explicit user go-ahead after local testing; do not promote the review record automatically');
}
interface Pin {url:string;sha256:string;bytes:number}
export interface AudioInput {file:string;sha256:string;bytes:number}
export interface EncodedRecording {
 profile:string;inputSha256:string;outputSha256:string;file:string;bytes:number;
 sampleRateHz:number;channels:number;frames:number;bitsPerSample:number;
 [key:string]:unknown;
}
export function encodeFlacBatch(inputs:AudioInput[],cacheRoot:string):EncodedRecording[]{
 if(!inputs.length)return [];
 const temporary=mkdtempSync(path.join(tmpdir(),'flac-delivery-'));
 try{
  const batch=path.join(temporary,'batch.json'),result=path.join(temporary,'result.json');writeFileSync(batch,json(inputs));
  const script=fileURLToPath(new URL('../audio/prepare_flac.py',import.meta.url));
  execFileSync('python3',['-B',script,batch,path.resolve(cacheRoot),result],{stdio:'pipe',timeout:600000,maxBuffer:4*1024*1024});
  return JSON.parse(readFileSync(result,'utf8'));
 }finally{rmSync(temporary,{recursive:true,force:true});}
}
function containedFile(root:string,url:string){
 if(!url.startsWith('/content/')||/[?#\\]/.test(url)||path.posix.normalize(url)!==url)throw Error('Unsafe delivery URL '+url);
 const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep))throw Error('Delivery URL escapes root');
 let current=root;for(const part of path.relative(root,file).split(path.sep)){current=path.join(current,part);if(lstatSync(current).isSymbolicLink())throw Error('Symlink in delivery input '+current);}
 return file;
}
export function resolvedNewPath(directory:string){
 let existing=path.resolve(directory);const tail:string[]=[];
 while(!existsSync(existing)){tail.unshift(path.basename(existing));const parent=path.dirname(existing);if(parent===existing)throw Error('Invalid delivery path');existing=parent;}
 return path.join(realpathSync(existing),...tail);
}
/** Always writes a NEW complete public root. No catalog choices, source guards or acceptance are changed. */
export function buildFlacDelivery(sourceDirectory:string,destinationDirectory:string,cacheRoot:string,
 options:{encode?:typeof encodeFlacBatch}={}){
 const source=realpathSync(sourceDirectory),destination=resolvedNewPath(destinationDirectory),cache=resolvedNewPath(cacheRoot);
 if(destination===source||destination.startsWith(source+path.sep)||existsSync(destination))throw Error('FLAC delivery requires a new separate destination');
 if(cache===source||cache.startsWith(source+path.sep)||cache===destination||cache.startsWith(destination+path.sep))throw Error('FLAC cache must be separate from master and delivery trees');
 verifyCanonicalContent(source);
 const catalogFile=path.join(source,'content/catalog.json'),catalogBytes=readFileSync(catalogFile);
 const owners:any[]=[],snapshots=new Map<string,string>(),inputs=new Map<string,AudioInput>();
 snapshots.set(catalogFile,sha(catalogBytes));
 for(const kind of ['routes','trains']){
  const directory=path.join(source,'content',kind);if(!existsSync(directory))continue;
  for(const entry of readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   if(entry.isSymbolicLink())throw Error('Symlink in delivery owner input '+entry.name);
   if(!entry.isDirectory()||!existsSync(path.join(directory,entry.name,'manifest.json')))continue;const id=entry.name;
   const manifestUrl=`/content/${kind}/${id}/manifest.json`,file=containedFile(source,manifestUrl),bytes=readFileSync(file),manifest=JSON.parse(bytes.toString());
   if(![1,2].includes(manifest.schemaVersion)||manifest.id!==id||manifest.kind!==(kind==='routes'?'route':'train'))throw Error('Invalid delivery owner '+manifestUrl);
   snapshots.set(file,sha(bytes));
   const prefix=path.posix.dirname(manifestUrl)+'/',pins=new Map<string,Pin>(),saved=new Map<string,Buffer>();
   for(const pin of manifest.files as Pin[]){
    if(!pin.url.startsWith(prefix)||pins.has(pin.url))throw Error('Unsafe/duplicate delivery pin '+pin.url);
    const input=containedFile(source,pin.url),data=readFileSync(input);if(sha(data)!==pin.sha256||data.length!==pin.bytes)throw Error('Changed delivery input '+pin.url);
    pins.set(pin.url,pin);saved.set(pin.url,data);snapshots.set(input,pin.sha256);
    if(audio.test(pin.url))inputs.set(pin.sha256,{file:input,sha256:pin.sha256,bytes:pin.bytes});
   }
   owners.push({manifest,manifestUrl,prefix,pins,saved,manifestBytes:bytes,manifestSha256:sha(bytes)});
  }
 }
 const encoded=new Map((options.encode??encodeFlacBatch)([...inputs.values()],cache).map(row=>[row.inputSha256,row]));
 for(const [hash,input]of inputs){
  const row=encoded.get(hash);if(!row||row.profile!==FLAC_DELIVERY_PROFILE||row.bitsPerSample!==16||Number(row.clippedSamples??0)!==0)throw Error('Missing/wrong FLAC delivery encoding '+input.file);
  const bytes=readFileSync(row.file);if(bytes.length!==row.bytes||sha(bytes)!==row.outputSha256||bytes.toString('ascii',0,4)!=='fLaC'||bytes.length<42)throw Error('Changed FLAC delivery asset '+row.file);
  const packed=bytes.readBigUInt64BE(18);
  const rate=Number(packed>>44n),channels=Number((packed>>41n)&7n)+1,bits=Number((packed>>36n)&31n)+1,frames=Number(packed&0xfffffffffn);
  if(rate!==row.sampleRateHz||channels!==row.channels||bits!==16||frames!==row.frames)throw Error('FLAC delivery metadata mismatch '+row.file);
 }
 const checkSnapshot=()=>{for(const [file,expected]of snapshots)if(sha(readFileSync(file))!==expected)throw Error('Source changed during FLAC delivery build: '+file);};
 checkSnapshot();mkdirSync(destination,{recursive:true});
 const summaries:any[]=[];
 try{
  for(const owner of owners){
   const {manifest,manifestUrl,prefix,pins,saved}=owner as {manifest:any;manifestUrl:string;prefix:string;pins:Map<string,Pin>;saved:Map<string,Buffer>};
   const output=new Map<string,Buffer>(),memo=new Map<string,string>(),active=new Set<string>(),records:any[]=[];
   const evidence=new Set<string>();
   for(const variant of Object.values(manifest.variants??{[manifest.id]:manifest}) as any[])for(const value of Object.values(variant.evidence??{}))if(typeof value==='string')evidence.add(value);
   for(const pin of pins.values())if(/(?:^|\/)(?:IMPORT-REPORT\.json|candidate\.json|approval\.json|provenance\.json|AUDIO-DELIVERY\.json)$/.test(pin.url))evidence.add(pin.url);
   const transform=(url:string):string=>{
    if(memo.has(url))return memo.get(url)!;
    if(active.has(url))throw Error('Cyclic delivery dependency '+url);
    const pin=pins.get(url),original=saved.get(url);if(!pin||!original)throw Error('Unpinned delivery dependency '+url);
    active.add(url);let bytes=original,target=url;
    if(audio.test(url)){
     const recording=encoded.get(pin.sha256)!;bytes=readFileSync(recording.file);if(bytes.length!==recording.bytes||sha(bytes)!==recording.outputSha256)throw Error('FLAC cache changed during delivery build');target=prefix+'assets/'+recording.outputSha256+'.flac';
     const {file,...record}=recording;records.push({...record,inputRelativeUrl:url.slice(prefix.length)});
    }else if(/\.(json|gltf)$/i.test(url)&&!evidence.has(url)){
     const originalValue=JSON.parse(original.toString()),next=rewrite(originalValue,url);
     if(JSON.stringify(originalValue)!==JSON.stringify(next)){bytes=json(next);if(url.startsWith(prefix+'assets/'))target=prefix+'assets/'+sha(bytes)+path.posix.extname(url);}
    }
    const existing=output.get(target);if(existing&&!existing.equals(bytes))throw Error('Conflicting delivery output '+target);
    output.set(target,bytes);memo.set(url,target);active.delete(url);return target;
   };
   const rewrite=(value:any,base?:string,key?:string):any=>{
    if(typeof value==='string'){
     if(value.startsWith('/content/')){if(!value.startsWith(prefix))throw Error('External delivery dependency '+value);return transform(value);}
     if(key==='uri'&&base&&!value.startsWith('data:')){if(/^[a-z]+:/i.test(value))throw Error('External delivery URI '+value);const old=path.posix.resolve(path.posix.dirname(base),value),next=transform(old);return next===old?value:next;}
     return value;
    }
    if(Array.isArray(value))return value.map(item=>rewrite(item,base));
    if(value&&typeof value==='object'){
     const next=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance','sourcePath','sourceSha256'].includes(k)?v:rewrite(v,base,k)]));
     if(typeof value.url==='string'&&typeof next.url==='string'&&next.url!==value.url){const bytes=output.get(next.url);if(!bytes)throw Error('Missing rewritten delivery asset');if('bytes'in value)next.bytes=bytes.length;if('sha256'in value)next.sha256=sha(bytes);}
     return next;
    }
    return value;
   };
   // Evidence remains byte-exact. All other pinned runtime copies are rewritten,
   // including unreferenced documents retained by historical family assembly.
   for(const pin of pins.values())transform(pin.url);
   const next=rewrite(manifest);delete next.files;delete next.audioDelivery;
   const variants=manifest.variants??{[manifest.id]:manifest},nextVariants=next.variants??{[next.id]:next};
   for(const [id,variant]of Object.entries(variants) as [string,any][]){
    const delivered=nextVariants[id];if(!delivered||delivered.id!==variant.id)throw Error('Audio delivery changed variant identity');
    for(const key of ['trainUrl','panelUrl'])if(variant[key]&&!saved.get(variant[key])!.equals(output.get(delivered[key])!))throw Error('Audio delivery changed train/panel semantics');
    let beforeAssets=variant.assets??{},afterAssets=delivered.assets??{};
    if(variant.serviceUrl){
     const beforeService=JSON.parse(saved.get(variant.serviceUrl)!.toString()),afterService=JSON.parse(output.get(delivered.serviceUrl)!.toString());
     beforeAssets=beforeService.assets??{};afterAssets=afterService.assets??{};delete beforeService.assets;delete afterService.assets;
     if(JSON.stringify(beforeService)!==JSON.stringify(afterService))throw Error('Audio delivery changed route operations or cue bindings');
    }
    const identities=(assets:Record<string,any>)=>Object.fromEntries(Object.entries(assets).map(([key,asset])=>[key,Object.fromEntries(Object.entries(asset).filter(([field])=>!['url','bytes','sha256'].includes(field)))]));
    if(JSON.stringify(identities(beforeAssets))!==JSON.stringify(identities(afterAssets)))throw Error('Audio delivery changed recording/asset identity');
   }
   const audioChanged=[...pins.values()].some(pin=>audio.test(pin.url)&&memo.get(pin.url)!==pin.url);
   const changed=[...memo].some(([before,after])=>before!==after)||[...output].some(([url,bytes])=>saved.has(url)&&!saved.get(url)!.equals(bytes));
   if(changed){
    const reportUrl=prefix+'AUDIO-DELIVERY.json';
    output.set(reportUrl,json({schemaVersion:1,profile:FLAC_DELIVERY_PROFILE,sourceManifestSha256:owner.manifestSha256,recordings:records}));
    next.audioDelivery={profile:FLAC_DELIVERY_PROFILE,reportUrl};
    next.files=[...output].map(([url,bytes])=>({url,sha256:sha(bytes),bytes:bytes.length})).sort((a,b)=>a.url.localeCompare(b.url));
    next.buildId=sha(json({variants:next.variants??next,files:next.files})).slice(0,24);
   }else{next.files=manifest.files;if(manifest.audioDelivery)next.audioDelivery=manifest.audioDelivery;}
   for(const [url,bytes]of output){const file=path.join(destination,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);}
   const outManifest=path.join(destination,manifestUrl);mkdirSync(path.dirname(outManifest),{recursive:true});writeFileSync(outManifest,changed?json(next):owner.manifestBytes);
   summaries.push({manifestUrl,changed,audioChanged,recordings:records.length,inputAudioBytes:[...pins.values()].filter(pin=>audio.test(pin.url)).reduce((n,p)=>n+p.bytes,0),outputAudioBytes:[...output].filter(([url])=>audio.test(url)).reduce((n,[,b])=>n+b.length,0),buildId:next.buildId});
  }
  mkdirSync(path.join(destination,'content'),{recursive:true});writeFileSync(path.join(destination,'content/catalog.json'),catalogBytes);
  const verification=verifyCanonicalContent(destination);assertFlacDelivery(destination);checkSnapshot();
  const report={profile:FLAC_DELIVERY_PROFILE,sourceRoot:source,owners:summaries,verification,inputAudioBytes:summaries.reduce((n,s)=>n+s.inputAudioBytes,0),outputAudioBytes:summaries.reduce((n,s)=>n+s.outputAudioBytes,0)};
  writeFileSync(path.join(destination,'audio-delivery-build.json'),json(report));return report;
 }catch(error){writeFileSync(path.join(destination,'audio-delivery-failed.json'),json({error:String(error)}));throw error;}
}
/** Shipping gate: no fallback/muting or route-specific behavior. */
export function assertFlacDelivery(root:string){
 const visit=(value:any):void=>{
  if(Array.isArray(value)){value.forEach(visit);return;}
  if(value&&typeof value==='object'){
   if(value.kind==='audio'&&typeof value.url==='string'&&!value.url.endsWith('.flac'))throw Error('Declared delivery audio must use FLAC: '+value.url);
   for(const[key,entry]of Object.entries(value))if(!['sources','provenance'].includes(key))visit(entry);
  }
 };
 for(const kind of ['routes','trains']){const directory=path.join(root,'content',kind);if(!existsSync(directory))continue;
  for(const entry of readdirSync(directory,{withFileTypes:true})){if(!entry.isDirectory())continue;const id=entry.name;if(!existsSync(path.join(directory,id,'manifest.json')))continue;const manifest=JSON.parse(readFileSync(path.join(directory,id,'manifest.json'),'utf8'));
   visit(manifest);
   for(const pin of manifest.files as Pin[])if(/\.json$/i.test(pin.url)&&!/(IMPORT-REPORT|AUDIO-DELIVERY)\.json$/.test(pin.url))visit(JSON.parse(readFileSync(path.join(root,pin.url),'utf8')));
   for(const pin of manifest.files as Pin[])if(audio.test(pin.url)){
    const bytes=readFileSync(path.join(root,pin.url));if(!pin.url.endsWith('.flac')||bytes.length<42||bytes.toString('ascii',0,4)!=='fLaC'||Number((bytes.readBigUInt64BE(18)>>36n)&31n)+1!==16)throw Error('Delivery audio must be native 16-bit FLAC: '+pin.url);
   }
  }
 }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const [source,destination,cache]=process.argv.slice(2);if(!source||!destination||!cache)throw Error('Use <source-public-root> <new-delivery-public-root> <cache-directory>');
 console.log(JSON.stringify(buildFlacDelivery(source,destination,cache),null,2));
}
