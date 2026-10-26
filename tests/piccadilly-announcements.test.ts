import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import path from 'node:path';import os from 'node:os';import {createHash} from 'node:crypto';
import {repairSavedPiccadillyAnnouncements} from '../tools/content/repair-piccadilly-announcements';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
it('restores only the pinned source arrival recording, remains idempotent and stops on anchor/audio conflicts',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'piccadilly-audio-'));
 try{
  const stage=path.join(root,'stage'),candidateRoot=path.join(root,'saved'),owner='/content/routes/piccadilly-line/',serviceUrl=owner+'variants/route-test/service.json',mdUrl=owner+'variants/route-test/IMPORT-REPORT.md',evidenceUrl=owner+'variants/route-test/IMPORT-REPORT.json';
  const pcm=Buffer.alloc(46);pcm.write('RIFF');pcm.writeUInt32LE(38,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(8000,24);pcm.writeUInt32LE(16000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(2,40);
  const resource={id:'audio-recovered',sourcePath:'source.wav',sourceSha256:'source-audio-hash',file:'audio/'+sha(pcm)+'.wav',sha256:sha(pcm),bytes:pcm.length,durationSeconds:1/8000,conversion:{kind:'ima-adpcm-to-pcm'}};
  const stop={id:'knightsbridge',positionMeters:72596,sourceLine:526},service={serviceStops:[{...stop,dwellSeconds:20,arrivalSeconds:690,departureSeconds:710}],assets:{},announcements:[{id:'retain',positionMeters:1}],geometry:[{startMeters:72500,lengthMeters:100}],brightnessEvents:[{positionMeters:10,value:.5}],report:{sourceSha256:'source-route-hash',overrides:[]}};
  const candidate={schemaVersion:1,resource,variants:[{id:'route-test',sourcePath:'route.csv',sourceSha256:'source-route-hash',stop}]},candidateBytes=JSON.stringify(candidate);
  mkdirSync(path.join(candidateRoot,'audio'),{recursive:true});writeFileSync(path.join(candidateRoot,resource.file),pcm);writeFileSync(path.join(candidateRoot,'candidate.json'),candidateBytes);writeFileSync(path.join(candidateRoot,'pins.json'),JSON.stringify({candidateSha256:sha(candidateBytes)}));
  const files:any[]=[];for(const [url,value]of [[serviceUrl,JSON.stringify(service)],[mdUrl,'Historical omission'],[evidenceUrl,JSON.stringify({items:[{message:'Station cue must use PCM'}]})]]){mkdirSync(path.dirname(path.join(stage,url)),{recursive:true});writeFileSync(path.join(stage,url),value);files.push({url,sha256:sha(value),bytes:Buffer.byteLength(value)});}
  const manifest={variants:{'route-test':{id:'route-test',serviceUrl,evidence:{'IMPORT-REPORT.md':mdUrl,'IMPORT-REPORT.json':evidenceUrl}}},files,sources:[]},manifestFile=path.join(stage,owner,'manifest.json');writeFileSync(manifestFile,JSON.stringify(manifest));
  const catalogFile=path.join(stage,'content/catalog.json');writeFileSync(catalogFile,JSON.stringify({launches:[{id:'launch-test',routeId:'route-test',scenarioOverride:{serviceStops:[{...stop,dwellSeconds:25}]}}]}));
  const report=repairSavedPiccadillyAnnouncements(stage,candidateRoot);expect(report).toHaveLength(1);
  expect(JSON.parse(readFileSync(catalogFile,'utf8')).launches[0].scenarioOverride.serviceStops[0]).toEqual({...stop,dwellSeconds:25,arrivalAssetId:resource.id});
  const repaired=JSON.parse(readFileSync(path.join(stage,serviceUrl),'utf8'));expect(repaired.serviceStops[0].arrivalAssetId).toBe(resource.id);expect(repaired.geometry).toEqual(service.geometry);expect(repaired.brightnessEvents).toEqual(service.brightnessEvents);expect(repaired.announcements).toEqual(service.announcements);
  const before=readFileSync(manifestFile);expect(repairSavedPiccadillyAnnouncements(stage,candidateRoot)).toEqual([]);expect(readFileSync(manifestFile)).toEqual(before);
  const updateService=(s:any)=>{const bytes=JSON.stringify(s),m=JSON.parse(readFileSync(manifestFile,'utf8')),pin=m.files.find((p:any)=>p.url===serviceUrl);pin.sha256=sha(bytes);pin.bytes=Buffer.byteLength(bytes);writeFileSync(path.join(stage,serviceUrl),bytes);writeFileSync(manifestFile,JSON.stringify(m));};
  repaired.serviceStops[0].positionMeters++;updateService(repaired);expect(()=>repairSavedPiccadillyAnnouncements(stage,candidateRoot)).toThrow('stop anchor');
  repaired.serviceStops[0].positionMeters--;repaired.assets[resource.id].sourceSha256='different-recording';updateService(repaired);expect(()=>repairSavedPiccadillyAnnouncements(stage,candidateRoot)).toThrow('Conflicting Knightsbridge');
  writeFileSync(path.join(candidateRoot,resource.file),'corrupt');expect(()=>repairSavedPiccadillyAnnouncements(stage,candidateRoot)).toThrow('Changed saved Piccadilly recording');
 }finally{rmSync(root,{recursive:true,force:true});}
});
