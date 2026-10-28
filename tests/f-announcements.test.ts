import {expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createFAnnouncementResolver} from '../tools/content/fAnnouncementSources';
import {repairSavedFAnnouncements} from '../tools/content/repair-f-announcements';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
it('preserves exact recordings and same-format aliases but rejects unreviewed extension and cross-set substitutions',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'f-sound-paths-'));
 const put=(file:string)=>{mkdirSync(path.dirname(path.join(root,file)),{recursive:true});writeFileSync(path.join(root,file),'fixture');};
 try {
  for(const f of ['CulverS/F6/AveX_arr.wav','CulverS/F6/Kings Highway_dep.wav','CulverS/F5/W8_arr.flac','CulverS/F8/21_dep.flac','CulverS/F5/21_dep.flac','CulverS/F5/75_dep.flac','CulverS/F6/ely_dep.wav','CulverS/F6/QP_dep.wav'])put(f);
  const resolve=createFAnnouncementResolver(root);
  expect(()=>resolve('CulverS\\F6\\AveX_arr.flac')).toThrow('Unreviewed audio extension');
  expect(resolve('CulverS/F6/kingshwy_dep.wav')?.relative).toBe('CulverS/F6/Kings Highway_dep.wav');
  expect(()=>resolve('CulverS/F8/W8_arr.flac')).toThrow('Unreviewed cross-set');
  expect(resolve('CulverS/F8/21_dep.flac')?.relative).toBe('CulverS/F8/21_dep.flac');
  expect(()=>resolve('CulverS/F6/75_dep.wav')).toThrow('Missing same-set');
  expect(resolve('CulverS/F6/Ely_dep.wav',{stopId:'queens-plaza',role:'departure'})).toMatchObject({relative:'CulverS/F6/QP_dep.wav',replaces:'CulverS/F6/ely_dep.wav'});
  expect(resolve('CulverS/F6/Ely_dep.wav',{stopId:'23rd-street-ely-avenue',role:'departure'})?.relative).toBe('CulverS/F6/ely_dep.wav');
  for(const invalid of ['../CulverS/F6/AveX_arr.wav','CulverS/F6/AveX_dep.flac','AnotherRoute/AveX_arr.wav','CulverS/F8/Unknown_arr.flac'])expect(resolve(invalid)).toBeUndefined();
 } finally {rmSync(root,{recursive:true});}
});
it('rejects ambiguous extension substitutions',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'f-sound-ambiguous-'));mkdirSync(path.join(root,'CulverS/F6'),{recursive:true});
 try {for(const ext of ['wav','flac'])writeFileSync(path.join(root,'CulverS/F6/AveX_arr.'+ext),'fixture');expect(()=>createFAnnouncementResolver(root)('CulverS/F6/AveX_arr.mp3')).toThrow('Ambiguous');}
 finally {rmSync(root,{recursive:true});}
});
it('restores saved cues at source anchors, preserves operations, is idempotent and refuses stale source mappings',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'f-sound-package-')),candidateRoot=path.join(root,'candidate'),prefix='/content/routes/nyc-f/';
 const wav=Buffer.alloc(204);wav.write('RIFF');wav.writeUInt32LE(196,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(160,40);
 const audioFile='audio/'+sha(wav)+'.wav',sourcePath='Routes/NYC Subway F Line - v5.0 RC/Route/test.csv',stop={id:'station',name:'Station',positionMeters:100,sourceLine:20,departureSeconds:15};
 const candidate={schemaVersion:1,resources:{recovered:{file:audioFile,sha256:sha(wav),bytes:wav.length,duration:.01,sourcePath:'source-recording.wav',sourceSha256:sha(wav)}},variants:[{id:'route-test',sourcePath,sourceSha256:'source-v1',stops:[{id:stop.id,positionMeters:100,sourceLine:20}],announcements:[{id:'next-stop',positionMeters:90,sourceLine:10,resourceId:'recovered',requested:'source.wav'}],stationSounds:[{stopId:stop.id,sourceLine:20,departure:{resourceId:'recovered',requested:'departure.wav'}}]}],limitations:[]};
 const put=(url:string,value:unknown)=>{const b=JSON.stringify(value,null,2)+'\n';mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),b);return{url,sha256:sha(b),bytes:Buffer.byteLength(b)};};
 try {
  mkdirSync(path.join(candidateRoot,'audio'),{recursive:true});writeFileSync(path.join(candidateRoot,audioFile),wav);const b=JSON.stringify(candidate);writeFileSync(path.join(candidateRoot,'candidate.json'),b);writeFileSync(path.join(candidateRoot,'pins.json'),JSON.stringify({candidateSha256:sha(b)}));
  put('/content/catalog.json',{routes:[{id:'route-test',baseFamilyId:'nyc-f',sourcePath,manifestUrl:prefix+'manifest.json'}],launches:[{id:'same-train',routeId:'route-test',trainId:'kept-train',scenarioOverride:{serviceStops:[stop]}}]});
  const serviceUrl=prefix+'variants/route-test/service.json',evidenceJson=prefix+'variants/route-test/IMPORT-REPORT.json',evidenceMd=prefix+'variants/route-test/IMPORT-REPORT.md';
  const original={serviceStops:[stop],announcements:[],assets:{},geometry:[{startMeters:0,lengthMeters:125}],scenario:{trainId:'unchanged'},report:{sourceSha256:'source-v1',overrides:[]}};
  const files=[put(serviceUrl,original),put(evidenceJson,{items:[]})];mkdirSync(path.dirname(path.join(root,evidenceMd)),{recursive:true});writeFileSync(path.join(root,evidenceMd),'Original evidence\n');files.push({url:evidenceMd,sha256:sha('Original evidence\n'),bytes:18});
  put(prefix+'manifest.json',{id:'nyc-f',variants:{'route-test':{serviceUrl,evidence:{'IMPORT-REPORT.json':evidenceJson,'IMPORT-REPORT.md':evidenceMd}}},files,sources:[]});
  expect(repairSavedFAnnouncements(root,candidateRoot)[0].added).toBe(2);
  const patched=JSON.parse(readFileSync(path.join(root,serviceUrl),'utf8'));
  expect(patched.geometry).toEqual(original.geometry);expect(patched.scenario).toEqual(original.scenario);
  expect(patched.announcements[0]).toMatchObject({positionMeters:90,sourceLine:10,assetId:'recovered'});
  expect(patched.serviceStops[0]).toEqual({...stop,departureAssetId:'recovered',departureSoundDurationSeconds:.01});
  const catalog=JSON.parse(readFileSync(path.join(root,'content/catalog.json'),'utf8'));
  expect(catalog.launches[0]).toMatchObject({trainId:'kept-train',scenarioOverride:{serviceStops:[{...stop,departureAssetId:'recovered',departureSoundDurationSeconds:.01}]}});
  const manifest=readFileSync(path.join(root,prefix,'manifest.json'));
  expect(repairSavedFAnnouncements(root,candidateRoot)[0].added).toBe(0);expect(readFileSync(path.join(root,prefix,'manifest.json'))).toEqual(manifest);
  // Remastered IDs resolve their saved recovery through explicit provenance.
  const remastered=JSON.parse(manifest.toString()),variant=remastered.variants['route-test'];delete remastered.variants['route-test'];remastered.variants['route-saved-remaster']={...variant,provenance:{sourceVariantId:'route-test'}};
  put(prefix+'manifest.json',remastered);put('/content/catalog.json',{...catalog,routes:catalog.routes.map((r:any)=>({...r,id:'route-saved-remaster'})),launches:catalog.launches.map((l:any)=>({...l,routeId:'route-saved-remaster'}))});
  const remasteredBefore=readFileSync(path.join(root,prefix,'manifest.json'));expect(repairSavedFAnnouncements(root,candidateRoot)[0]).toMatchObject({routeId:'route-saved-remaster',added:0,corrected:0});expect(readFileSync(path.join(root,prefix,'manifest.json'))).toEqual(remasteredBefore);
  writeFileSync(path.join(root,prefix,'manifest.json'),manifest);put('/content/catalog.json',catalog);
  // A reviewed source-hash replacement can correct an existing wrong-station clip,
  // including the launch copy and duration; arbitrary replacements still conflict.
  patched.assets.wrong={...patched.assets.recovered,id:'wrong',sourceSha256:'known-wrong-source'};
  patched.serviceStops[0].departureAssetId='wrong';patched.serviceStops[0].departureSoundDurationSeconds=1;
  candidate.variants[0].stationSounds[0].departure={...candidate.variants[0].stationSounds[0].departure,replacesSourceSha256:'known-wrong-source'} as any;
  const correctedCandidate=JSON.stringify(candidate);writeFileSync(path.join(candidateRoot,'candidate.json'),correctedCandidate);writeFileSync(path.join(candidateRoot,'pins.json'),JSON.stringify({candidateSha256:sha(correctedCandidate)}));
  catalog.launches[0].scenarioOverride.serviceStops[0]={...patched.serviceStops[0]};put('/content/catalog.json',catalog);
  const replacePin=put(serviceUrl,patched),replacementManifest=JSON.parse(manifest.toString());Object.assign(replacementManifest.files.find((p:any)=>p.url===serviceUrl),replacePin);put(prefix+'manifest.json',replacementManifest);
  expect(repairSavedFAnnouncements(root,candidateRoot)[0].corrected).toBe(1);
  expect(JSON.parse(readFileSync(path.join(root,'content/catalog.json'),'utf8')).launches[0].scenarioOverride.serviceStops[0]).toMatchObject({departureAssetId:'recovered',departureSoundDurationSeconds:.01});
  expect(repairSavedFAnnouncements(root,candidateRoot)[0].corrected).toBe(0);
  // Explicit approach replacements must update the existing event's asset ID,
  // preserving its source anchor and leaving the station departure alone.
  const replacementWav=Buffer.from(wav);replacementWav[44]=17;const replacementHash=sha(replacementWav),replacementFile='audio/'+replacementHash+'.wav';writeFileSync(path.join(candidateRoot,replacementFile),replacementWav);
  (candidate.resources as any).automatic={...candidate.resources.recovered,file:replacementFile,sha256:replacementHash,sourceSha256:replacementHash,sourcePath:'explicit-replacement.wav'};
  candidate.variants[0].announcements[0]={...candidate.variants[0].announcements[0],resourceId:'automatic',replacesSourceSha256:sha(wav)} as any;
  const approachCandidate=JSON.stringify(candidate);writeFileSync(path.join(candidateRoot,'candidate.json'),approachCandidate);writeFileSync(path.join(candidateRoot,'pins.json'),JSON.stringify({candidateSha256:sha(approachCandidate)}));
  expect(repairSavedFAnnouncements(root,candidateRoot)[0].corrected).toBe(1);const withApproach=JSON.parse(readFileSync(path.join(root,serviceUrl),'utf8'));
  expect(withApproach.announcements[0]).toEqual({id:'next-stop',positionMeters:90,sourceLine:10,assetId:'automatic'});expect(withApproach.serviceStops[0].departureAssetId).toBe('recovered');expect(withApproach.assets.automatic.sha256).toBe(replacementHash);expect(repairSavedFAnnouncements(root,candidateRoot)[0].corrected).toBe(0);
  const currentManifest=JSON.parse(readFileSync(path.join(root,prefix,'manifest.json'),'utf8'));
  patched.report.sourceSha256='different-source';const newPin=put(serviceUrl,patched),m=currentManifest;Object.assign(m.files.find((p:any)=>p.url===serviceUrl),newPin);put(prefix+'manifest.json',m);
  expect(()=>repairSavedFAnnouncements(root,candidateRoot)).toThrow('Changed F source');
 } finally {rmSync(root,{recursive:true});}
});
