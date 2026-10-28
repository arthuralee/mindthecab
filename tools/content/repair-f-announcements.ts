import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {browserAudioDurationSeconds} from '../../src/import/audio';
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
export const savedFAnnouncements='reference-content/f-announcement-repair/saved-v3';

/** Apply saved source-bound recordings to a private family tree; never reimport scenery. */
export function repairSavedFAnnouncements(stagedRoot:string,candidateRoot=path.resolve(savedFAnnouncements)) {
 const root=path.resolve(stagedRoot);if(root===path.resolve('public'))throw Error('F audio recovery requires private staging');
 const catalogFile=path.join(root,'content/catalog.json');if(!existsSync(catalogFile))return [];
 const read=(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'));
 const catalog=read('/content/catalog.json'),routes=catalog.routes.filter((r:any)=>r.baseFamilyId==='nyc-f'&&r.id.startsWith('route-')&&(r.sourcePath??'').startsWith('Routes/NYC Subway F Line - v5.0 RC/Route/'));
 if(!routes.length)return [];
 const candidateBytes=readFileSync(path.join(candidateRoot,'candidate.json')),candidateSha256=sha(candidateBytes),pins=JSON.parse(readFileSync(path.join(candidateRoot,'pins.json'),'utf8'));
 if(candidateSha256!==pins.candidateSha256)throw Error('Changed saved F announcement candidate');
 const candidate=JSON.parse(candidateBytes.toString());if(candidate.schemaVersion!==1)throw Error('Unsupported F announcement candidate');
 const loaded=new Map<string,Buffer>(),reports:any[]=[];let catalogChanged=false;
 const urls=new Set<string>(routes.map((r:any)=>r.manifestUrl));
 for(const manifestUrl of urls){
  const manifest=read(manifestUrl),prefix=path.posix.dirname(manifestUrl)+'/',oldPins=new Map<string,any>(manifest.files.map((f:any)=>[f.url,f]));let changed=false;
  const verified=(url:string)=>{const bytes=readFileSync(path.join(root,url)),pin=oldPins.get(url);if(!pin||sha(bytes)!==pin.sha256||bytes.length!==pin.bytes)throw Error('Changed F recovery input '+url);return bytes;};
  const put=(url:string,bytes:Buffer|string)=>{if(!url.startsWith(prefix))throw Error('F recovery owner boundary');mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);const pin={url,sha256:sha(bytes),bytes:Buffer.byteLength(bytes)};oldPins.set(url,pin);};
  for(const route of routes.filter((r:any)=>r.manifestUrl===manifestUrl)){
   const variant=manifest.variants[route.id],sourceId=variant?.provenance?.sourceVariantId??route.id,saved=candidate.variants.find((v:any)=>v.id===sourceId);if(!variant||!saved)throw Error('Saved F recovery mapping absent for '+route.id);
   const service=JSON.parse(verified(variant.serviceUrl).toString());
   if(service.report.sourceSha256!==saved.sourceSha256||JSON.stringify(service.serviceStops.map(({id,positionMeters,sourceLine}:any)=>({id,positionMeters,sourceLine})))!==JSON.stringify(saved.stops))throw Error('Changed F source or stop anchors; review recovery mapping for '+route.id);
   const originalStops=new Map<string,any>(service.serviceStops.map((s:any)=>[s.id,{...s}]));
   const before={announcements:service.announcements.length,stationCues:service.serviceStops.reduce((n:number,s:any)=>n+Number(!!s.arrivalAssetId)+Number(!!s.departureAssetId),0)},repairs:any[]=[];
   const bind=(cue:any,existing?:string)=>{
    const resource=candidate.resources[cue.resourceId];if(!resource)throw Error('Unmapped F audio cue '+cue.requested);
    if(existing){const asset=service.assets[existing];if(!asset||asset.kind!=='audio')throw Error('Conflicting existing F audio '+route.id+': '+cue.requested);if(asset.sourceSha256===resource.sourceSha256)return existing;if(!cue.replacesSourceSha256||asset.sourceSha256!==cue.replacesSourceSha256)throw Error('Conflicting existing F audio '+route.id+': '+cue.requested);}
    let bytes=loaded.get(resource.file);
    if(!bytes){if(!/^audio\/[a-f0-9]{64}\.(wav|flac|mp3)$/.test(resource.file))throw Error('Unsafe F recovery resource');bytes=readFileSync(path.join(candidateRoot,resource.file));if(sha(bytes)!==resource.sha256||bytes.length!==resource.bytes||Math.abs(browserAudioDurationSeconds(bytes)-resource.duration)>1e-8)throw Error('Changed F recovery audio '+resource.file);loaded.set(resource.file,bytes);}
    const url=prefix+'assets/'+path.posix.basename(resource.file);if(oldPins.has(url))verified(url);else put(url,bytes);
    service.assets[cue.resourceId]={id:cue.resourceId,kind:'audio',url,sha256:resource.sha256,sourcePath:resource.sourcePath,sourceSha256:resource.sourceSha256,bytes:resource.bytes,dependencies:[]};
    if(!manifest.sources.some((s:any)=>s.path===resource.sourcePath&&s.sha256===resource.sourceSha256))manifest.sources.push({path:resource.sourcePath,sha256:resource.sourceSha256});
    repairs.push({...cue,...(existing?{previousAssetId:existing}:{}),sourcePath:resource.sourcePath,sourceSha256:resource.sourceSha256,outputSha256:resource.sha256,durationSeconds:resource.duration});return cue.resourceId;
   };
   const previous=new Map<string,any>();for(const cue of service.announcements){if(previous.has(cue.id))throw Error('Duplicate F announcement '+cue.id);previous.set(cue.id,cue);}
   if([...previous.keys()].some(id=>!saved.announcements.some((cue:any)=>cue.id===id)))throw Error('Unexpected F announcement; source review required');
   service.announcements=saved.announcements.map((cue:any)=>{const existing=previous.get(cue.id);if(existing&&(existing.positionMeters!==cue.positionMeters||existing.sourceLine!==cue.sourceLine))throw Error('Changed F announcement anchor '+cue.id);const assetId=bind(cue,existing?.assetId);return existing?{...existing,assetId}:{id:cue.id,positionMeters:cue.positionMeters,sourceLine:cue.sourceLine,assetId};});
   for(const cue of saved.stationSounds){const stop=service.serviceStops.find((s:any)=>s.id===cue.stopId);if(!stop)throw Error('Missing F station cue anchor');if(cue.arrival)stop.arrivalAssetId=bind(cue.arrival,stop.arrivalAssetId);if(cue.departure){const previous=stop.departureAssetId;stop.departureAssetId=bind(cue.departure,previous);if(previous!==stop.departureAssetId)stop.departureSoundDurationSeconds=candidate.resources[cue.departure.resourceId].duration;}}
   const after={announcements:service.announcements.length,stationCues:service.serviceStops.reduce((n:number,s:any)=>n+Number(!!s.arrivalAssetId)+Number(!!s.departureAssetId),0)};
   let launchBindings=0;
   for(const launch of catalog.launches??[])if(launch.routeId===route.id&&launch.scenarioOverride?.serviceStops){
    for(const override of launch.scenarioOverride.serviceStops){
     const stop=service.serviceStops.find((s:any)=>s.id===override.id&&s.positionMeters===override.positionMeters);if(!stop)throw Error('Conflicting F launch stop anchor '+launch.id+': '+override.id);
     for(const key of ['arrivalAssetId','departureAssetId','departureSoundDurationSeconds']){
      if(override[key]!==undefined&&override[key]!==stop[key]&&override[key]!==originalStops.get(override.id)?.[key])throw Error('Conflicting F launch audio binding '+launch.id+': '+override.id);
      if(stop[key]!==undefined&&override[key]!==stop[key]){override[key]=stop[key];catalogChanged=true;launchBindings++;}
     }
    }
   }
   reports.push({routeId:route.id,before,after,added:repairs.filter(r=>!r.previousAssetId).length,corrected:repairs.filter(r=>r.previousAssetId).length,launchBindings});if(!repairs.length)continue;
   const recovery={candidateSha256,before,after,repairs,limitations:candidate.limitations};
   service.report.overrides=service.report.overrides.filter((o:any)=>o.id!=='f-announcement-recovery');service.report.overrides.push({id:'f-announcement-recovery',reason:`Restored ${repairs.length} supplied station/announcement cues using pinned source-bound reference corrections. Sibling-set substitutions and original import omissions are recorded in IMPORT-REPORT.json.`,source:{file:saved.sourcePath,line:0}});
   put(variant.serviceUrl,json(service));
   const evidenceJson=variant.evidence['IMPORT-REPORT.json'],evidence=JSON.parse(verified(evidenceJson).toString());if(evidence.announcementRecovery&&evidence.announcementRecovery.candidateSha256!==candidateSha256)evidence.announcementRecoveryHistory=[...(evidence.announcementRecoveryHistory??[]),evidence.announcementRecovery];evidence.announcementRecovery=recovery;
   for(const item of evidence.items??[])if(/AUDIO_CONVERSION_FAILED|Missing station audio|audio\/marker fallback/.test(item.message))item.audioRecovery='See announcementRecovery: historical missing audio references were recovered; any marker limitation remains separate.';
   put(evidenceJson,json(evidence));
   const evidenceMd=variant.evidence['IMPORT-REPORT.md'];let note=verified(evidenceMd).toString();note=note.replace(/\n## F announcement recovery\n[\s\S]*$/,'');note+='\n## F announcement recovery\n\nRestored '+repairs.length+' source announcement/station cues. Announcements: '+before.announcements+' → '+after.announcements+'; station cues: '+before.stationCues+' → '+after.stationCues+'. Source chainages, cue roles and every service stop are retained. Filename corrections and supplied sibling-set substitutions are pinned in the JSON evidence. Historical audio-omission entries above describe the preceding import. '+candidate.limitations.join(' ')+'\n';put(evidenceMd,note);changed=true;
  }
  if(changed){manifest.files=[...oldPins.values()].sort((a:any,b:any)=>a.url.localeCompare(b.url));manifest.buildId=sha(json({variants:manifest.variants,files:manifest.files})).slice(0,24);writeFileSync(path.join(root,manifestUrl),json(manifest));}
 }
 if(catalogChanged)writeFileSync(catalogFile,json(catalog));
 return reports;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){if(!process.argv[2])throw Error('Usage: repair-f-announcements.ts <private staged public root>');console.log(JSON.stringify(repairSavedFAnnouncements(process.argv[2]),null,2));}
