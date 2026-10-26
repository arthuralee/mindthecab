import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createFAnnouncementResolver} from './fAnnouncementSources';
import {normalizeBrowserWav,browserAudioDurationSeconds} from '../../src/import/audio';

const library=path.resolve('reference-content/library'),converted=path.resolve('reference-content/converted');
const destination=path.resolve(process.argv[2]??'reference-content/f-announcement-repair/saved-v2');
if(existsSync(destination))throw Error('Saved F announcement candidate already exists; use a fresh destination');
const sourceRoot='Routes/NYC Subway F Line - v5.0 RC',soundRoot=path.join(library,sourceRoot,'Sound');
const resolve=createFAnnouncementResolver(soundRoot),sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8'));
const resources:Record<string,any>={},inputs=new Map<string,string>(),unresolved:any[]=[],variants:any[]=[];
mkdirSync(path.join(destination,'audio'),{recursive:true});
function audio(requested:string,routeId:string,line:number,context?:{stopId:string;role:'arrival'|'departure'}){
 const resolved=resolve(requested,context);if(!resolved){unresolved.push({routeId,line,requested});return;}
 const sourcePath=path.posix.join(sourceRoot,'Sound',resolved.relative),bytes=readFileSync(path.join(library,sourcePath)),sourceSha256=sha(bytes);
 inputs.set(sourcePath,sourceSha256);
 const id='audio-f-recovered-'+sha(sourcePath+'|'+sourceSha256).slice(0,24);
 if(!resources[id]){
  const normalized=normalizeBrowserWav(bytes),duration=browserAudioDurationSeconds(normalized.bytes),hash=sha(normalized.bytes);
  const extension=Buffer.from(normalized.bytes).toString('ascii',0,4)==='RIFF'?'wav':Buffer.from(normalized.bytes).toString('ascii',0,4)==='fLaC'?'flac':'mp3';
  const file=`audio/${hash}.${extension}`;writeFileSync(path.join(destination,file),normalized.bytes);
  resources[id]={file,sha256:hash,bytes:normalized.bytes.length,duration,sourcePath,sourceSha256,...(normalized.conversion?{conversion:normalized.conversion}:{})};
 }
 const replacesSourceSha256=resolved.replaces?sha(readFileSync(path.join(soundRoot,resolved.replaces))):undefined;
 return {resourceId:id,requested,resolved:resolved.relative,reason:resolved.reason,...(replacesSourceSha256?{replacesSourceSha256}:{})};
}
for(const route of catalog.routes.filter((route:any)=>route.baseFamilyId==='nyc-f'&&route.id.startsWith('route-'))){
 const savedFile=path.join(converted,'routes',route.id,'route.json'),savedBytes=readFileSync(savedFile),saved=JSON.parse(savedBytes.toString()),n=saved.normalized;
 const sourceBytes=readFileSync(path.join(library,route.sourcePath));if(sha(sourceBytes)!==n.report.sourceSha256)throw Error('Changed F route source '+route.id);
 inputs.set(route.sourcePath,sha(sourceBytes));
 variants.push({id:route.id,sourcePath:route.sourcePath,sourceSha256:n.report.sourceSha256,normalizedSha256:sha(savedBytes),
  stops:n.serviceStops.map(({id,positionMeters,sourceLine}:any)=>({id,positionMeters,sourceLine})),
  announcements:n.pendingAnnouncements.map(({path:p,...cue}:any)=>({...cue,...audio(p,route.id,cue.sourceLine)})),
  stationSounds:n.sourceOperations.stationSounds.map(({arrivalPath,departurePath,...cue}:any)=>({...cue,...(arrivalPath?{arrival:audio(arrivalPath,route.id,cue.sourceLine,{stopId:cue.stopId,role:'arrival'})}:{}),...(departurePath?{departure:audio(departurePath,route.id,cue.sourceLine,{stopId:cue.stopId,role:'departure'})}:{})})),
 });
}
writeFileSync(path.join(destination,'unresolved.json'),JSON.stringify(unresolved,null,2)+'\n');
if(unresolved.length)throw Error(`${unresolved.length} unresolved F audio references; inspect saved candidate before publishing`);
const candidate={schemaVersion:1,scope:'Supplied F Line announcement reference recovery; all service variants retained',resources,variants,inputs:[...inputs].map(([sourcePath,sha256])=>({sourcePath,sha256})),
 limitations:['Four absent F6 departure roles use matching supplied F5 station cues; voice may differ.','Missing F8 base clips use supplied F5 sibling recordings; existing F8 route-specific clips are retained.','No new recordings, gain changes, timetable, train, scenery or stopping-pattern changes.']};
const bytes=JSON.stringify(candidate,null,2)+'\n';writeFileSync(path.join(destination,'candidate.json'),bytes);
writeFileSync(path.join(destination,'pins.json'),JSON.stringify({candidateSha256:sha(bytes)},null,2)+'\n');
console.log(JSON.stringify({destination,variants:variants.length,resources:Object.keys(resources).length,announcements:variants.reduce((n,v)=>n+v.announcements.length,0),stationCues:variants.reduce((n,v)=>n+v.stationSounds.length,0),unresolved:unresolved.length}));
