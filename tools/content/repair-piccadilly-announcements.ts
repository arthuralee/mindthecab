/** Restore the saved Knightsbridge recording without reimporting route scenery. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {normalizeBrowserWav,browserAudioDurationSeconds} from '../../src/import/audio';
import {hasPiccadillyCardLayer,assertInstalledPiccadillyCard} from './piccadilly-card-announcements';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
export const savedPiccadillyAnnouncements='reference-content/piccadilly-announcement-repair/saved-v1';
const owner='/content/routes/piccadilly-line/';

/** Explicit authoring step. Ordinary publication only copies the saved PCM bytes. */
export function savePiccadillyAnnouncement(candidateRoot=path.resolve(savedPiccadillyAnnouncements),root=path.resolve('public'),batch=path.resolve('reference-content/piccadilly-import')){
 if(existsSync(candidateRoot))throw Error('Retain the saved Piccadilly candidate; choose a new path');
 const sourcePath='Routes/Piccadilly Line/Sound/Piccadilly.Line/aa_kbrg_eb.wav',source=readFileSync(path.join(batch,'library',sourcePath)),audio=normalizeBrowserWav(source);
 if(audio.conversion?.kind!=='ima-adpcm-to-pcm')throw Error('Expected source IMA ADPCM recording');
 const sourceSha256=sha(source),outputSha256=sha(audio.bytes),file=`audio/${outputSha256}.wav`,resourceId='audio-'+sha(sourcePath+':'+sourceSha256).slice(0,24);
 const manifest=JSON.parse(readFileSync(path.join(root,owner,'manifest.json'),'utf8'));
 const variants=Object.values(manifest.variants).map((v:any)=>{
  const service=JSON.parse(readFileSync(path.join(root,v.serviceUrl),'utf8')),ir=JSON.parse(readFileSync(path.join(batch,'converted/routes',v.id,'source-ir.json'),'utf8'));
  if(sha(readFileSync(path.join(batch,'library',ir.sourceFile)))!==ir.sourceSha256||service.report.sourceSha256!==ir.sourceSha256)throw Error('Changed Piccadilly route source '+v.id);
  const stop=service.serviceStops.find((s:any)=>s.id==='knightsbridge'),cue=ir.operations.find((c:any)=>c.name==='sta'&&c.line===stop?.sourceLine);
  if(!stop||cue?.args[0]!=='Knightsbridge'||cue.args[7].replaceAll('\\','/').toLowerCase()!=='piccadilly.line/aa_kbrg_eb.wav')throw Error('Changed Knightsbridge source cue '+v.id);
  return {id:v.id,sourcePath:ir.sourceFile,sourceSha256:ir.sourceSha256,stop:{id:stop.id,positionMeters:stop.positionMeters,sourceLine:stop.sourceLine}};
 });
 const candidate={schemaVersion:1,resource:{id:resourceId,sourcePath,sourceSha256,file,sha256:outputSha256,bytes:audio.bytes.length,durationSeconds:browserAudioDurationSeconds(audio.bytes),conversion:audio.conversion},variants};
 mkdirSync(path.join(candidateRoot,'audio'),{recursive:true});writeFileSync(path.join(candidateRoot,file),audio.bytes);writeFileSync(path.join(candidateRoot,'candidate.json'),json(candidate));writeFileSync(path.join(candidateRoot,'pins.json'),json({candidateSha256:sha(json(candidate))}));return candidate;
}

export function repairSavedPiccadillyAnnouncements(root:string,candidateRoot=path.resolve(savedPiccadillyAnnouncements)){
 if(path.resolve(root)===path.resolve('public'))throw Error('Piccadilly audio recovery requires private staging');
 const manifestFile=path.join(root,owner,'manifest.json');if(!existsSync(manifestFile))return [];
 // The authorized card layer deliberately replaces this older Knightsbridge call.
 // Verify its complete saved bindings rather than restoring the superseded clip.
 if(hasPiccadillyCardLayer(root,'piccadilly-line')){assertInstalledPiccadillyCard(root,'piccadilly-line');return [];}
 const candidateBytes=readFileSync(path.join(candidateRoot,'candidate.json')),pins=JSON.parse(readFileSync(path.join(candidateRoot,'pins.json'),'utf8'));
 if(sha(candidateBytes)!==pins.candidateSha256)throw Error('Changed saved Piccadilly announcement candidate');
 const candidate=JSON.parse(candidateBytes.toString()),resource=candidate.resource;
 if(candidate.schemaVersion!==1||!/^audio\/[a-f0-9]{64}\.wav$/.test(resource.file))throw Error('Invalid Piccadilly audio candidate');
 const audio=readFileSync(path.join(candidateRoot,resource.file));
 if(sha(audio)!==resource.sha256||audio.length!==resource.bytes||browserAudioDurationSeconds(audio)!==resource.durationSeconds)throw Error('Changed saved Piccadilly recording');
 const manifest=JSON.parse(readFileSync(manifestFile,'utf8')),files=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p])),reports:any[]=[];
 if(manifest.sources.some((s:any)=>s.path===resource.sourcePath&&s.sha256!==resource.sourceSha256))throw Error('Changed Knightsbridge source recording identity');
 const catalogFile=path.join(root,'content/catalog.json'),catalog=existsSync(catalogFile)?JSON.parse(readFileSync(catalogFile,'utf8')):undefined;let catalogChanged=false;
 const read=(url:string)=>{const b=readFileSync(path.join(root,url)),p=files.get(url);if(!url.startsWith(owner)||!p||sha(b)!==p.sha256||b.length!==p.bytes)throw Error('Changed Piccadilly input '+url);return b;};
 const put=(url:string,b:Uint8Array|string)=>{if(!url.startsWith(owner)||path.posix.normalize(url)!==url)throw Error('Piccadilly owner boundary');mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),b);files.set(url,{url,sha256:sha(b),bytes:Buffer.byteLength(b)});};
 for(const [id,v]of Object.entries(manifest.variants)as[string,any][]){
  const saved=candidate.variants.find((s:any)=>s.id===id),service=JSON.parse(read(v.serviceUrl).toString());
  if(!saved||saved.sourceSha256!==service.report.sourceSha256)throw Error('Changed Piccadilly source; review announcement mapping '+id);
  const stop=service.serviceStops.find((s:any)=>s.id===saved.stop.id);
  if(!stop||stop.positionMeters!==saved.stop.positionMeters||stop.sourceLine!==saved.stop.sourceLine)throw Error('Changed Knightsbridge stop anchor '+id);
  if(stop.arrivalAssetId){const a=service.assets[stop.arrivalAssetId];if(!a||a.sourceSha256!==resource.sourceSha256||sha(read(a.url))!==resource.sha256)throw Error('Conflicting Knightsbridge arrival recording '+id);}
  let launchBindings=0;
  for(const launch of catalog?.launches??[])if(launch.routeId===id&&launch.scenarioOverride?.serviceStops){
   const override=launch.scenarioOverride.serviceStops.find((s:any)=>s.id===stop.id);
   if(!override||override.positionMeters!==stop.positionMeters||override.sourceLine!==stop.sourceLine)throw Error('Changed Knightsbridge launch stop '+launch.id);
   const assetId=stop.arrivalAssetId??resource.id;if(override.arrivalAssetId&&override.arrivalAssetId!==assetId)throw Error('Conflicting Knightsbridge launch recording '+launch.id);
   if(override.arrivalAssetId!==assetId){override.arrivalAssetId=assetId;catalogChanged=true;launchBindings++;}
  }
  if(stop.arrivalAssetId){if(launchBindings)reports.push({routeId:id,stopId:stop.id,launchBindings});continue;}
  if(service.assets[resource.id])throw Error('Conflicting Piccadilly audio asset '+resource.id);
  const url=owner+'assets/'+path.posix.basename(resource.file);if(files.has(url)){if(sha(read(url))!==resource.sha256)throw Error('Conflicting Piccadilly PCM output');}else put(url,audio);
  service.assets[resource.id]={id:resource.id,kind:'audio',url,sourcePath:resource.sourcePath,sourceSha256:resource.sourceSha256,bytes:resource.bytes,dependencies:[],conversion:resource.conversion};stop.arrivalAssetId=resource.id;
  const reason='Recovered the source Knightsbridge IMA ADPCM recording as saved 16-bit PCM, retaining its sample rate, channel count, decoded samples and arrival-stop binding. No replacement voice or volume treatment.';
  service.report.overrides=service.report.overrides.filter((o:any)=>o.id!=='piccadilly-announcement-recovery');service.report.overrides.push({id:'piccadilly-announcement-recovery',reason,source:{file:saved.sourcePath,line:saved.stop.sourceLine}});
  put(v.serviceUrl,json(service));
  const evidenceUrl=v.evidence['IMPORT-REPORT.json'],evidence=JSON.parse(read(evidenceUrl).toString());
  evidence.piccadillyAnnouncementRecovery={candidateSha256:pins.candidateSha256,stop:saved.stop,...resource,reason};
  for(const item of evidence.items??[])if(/aa_kbrg_eb|Station cue must use PCM/.test(item.message??''))item.audioRecovery='Historical import omission: source recording restored; see piccadillyAnnouncementRecovery.';
  put(evidenceUrl,json(evidence));
  const mdUrl=v.evidence['IMPORT-REPORT.md'];put(mdUrl,read(mdUrl).toString()+'\n## Knightsbridge announcement recovery\n\n'+reason+' Duration: '+resource.durationSeconds+' seconds. Earlier audio-omission records above describe the original import and are resolved by this recovery.\n');
  const sourcePin={path:resource.sourcePath,sha256:resource.sourceSha256};if(!manifest.sources.some((s:any)=>s.path===sourcePin.path&&s.sha256===sourcePin.sha256))manifest.sources.push(sourcePin);
  reports.push({routeId:id,stopId:stop.id,assetId:resource.id,durationSeconds:resource.durationSeconds,outputSha256:resource.sha256,launchBindings});
 }
 if(reports.length){manifest.files=[...files.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha(json({variants:manifest.variants,files:manifest.files})).slice(0,24);writeFileSync(manifestFile,json(manifest));}
 if(catalogChanged)writeFileSync(catalogFile,json(catalog));
 return reports;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){if(!process.argv[2])throw Error('Usage: repair-piccadilly-announcements.ts --save | <private staged public root>');console.log(json(process.argv[2]==='--save'?savePiccadillyAnnouncement():repairSavedPiccadillyAnnouncements(path.resolve(process.argv[2]))));}
