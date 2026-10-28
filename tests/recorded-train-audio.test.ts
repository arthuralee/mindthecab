import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {loadRecordedTrainAudio} from '../tools/content/recorded-train-audio';
import {buildMuniRoute} from '../tools/muni-n-judah/build';
import {verifyCanonicalContent} from '../tools/content/verify';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function fixture(){
 const temporary=mkdtempSync(path.join(tmpdir(),'recorded-audio-')),root=path.join(temporary,'audio');mkdirSync(root);
 const ids=['traction-low','traction-high','braking','rolling','door-open','door-close','horn'];
 // Metadata-only FLAC headers exercise saved-file guards, not codec decoding or audible quality.
 const clips=ids.map((id,index)=>{const bytes=Buffer.alloc(42);bytes.write('fLaC');bytes[4]=128;bytes[7]=34;bytes.writeBigUInt64BE((48000n<<44n)|(15n<<36n)|128n,18);bytes[41]=index;writeFileSync(path.join(root,id+'.flac'),bytes);return {id,file:id+'.flac',sha256:sha(bytes),bytes:bytes.length,frames:128};});
 const report=Buffer.from(JSON.stringify({schemaVersion:1,clips}));writeFileSync(path.join(root,'prepared.json'),report);
 const policy={...JSON.parse(readFileSync('content/authored/muni-n-judah/audio.json','utf8')),preparedSha256:sha(report)};
 return {temporary,root,policy,bytes:()=>Buffer.from(JSON.stringify(policy))};
}
it('uses explicit recorded roles and speed-based traction/braking selections',()=>{
 const f=fixture();try{
  const audio=loadRecordedTrainAudio(f.root,f.bytes());
  expect(audio.sounds).toMatchObject({motor0:'traction-low.flac',motor1:'traction-high.flac',motor2:'braking.flac',run0:'rolling.flac',run4:'rolling.flac',horn0:'horn.flac',doorOpen:'door-open.flac',doorClose:'door-close.flac'});
  expect(audio.motorTables.p1[0].sampleIndex).toBe(0);expect(audio.motorTables.p1[60].sampleIndex).toBe(1);
  expect(audio.motorTables.p1[200].pitch).toBeCloseTo(1.16);expect(audio.motorTables.b1[100].sampleIndex).toBe(2);
  expect(audio.motorTables.b1[0].gain).toBe(0);
  expect(audio.motorTables.p2).toEqual([]);expect(audio.motorTables.b2).toEqual([]);
  f.policy.motorCurves.p1[1].pitch=NaN;expect(()=>loadRecordedTrainAudio(f.root,f.bytes())).toThrow('motor curve');
 }finally{rmSync(f.temporary,{recursive:true,force:true});}
});
it('refuses changed, escaped, incorrectly formatted or unbound saved recordings',()=>{
 const f=fixture();try{
  f.policy.roles.horn0='missing';expect(()=>loadRecordedTrainAudio(f.root,f.bytes())).toThrow('Missing sound role');f.policy.roles.horn0='horn';
  const file=path.join(f.root,'horn.flac'),bytes=readFileSync(file);writeFileSync(file,'changed');expect(()=>loadRecordedTrainAudio(f.root,f.bytes())).toThrow('Changed saved recording');writeFileSync(file,bytes);
  const outside=path.join(f.temporary,'outside.flac');writeFileSync(outside,bytes);rmSync(file);symlinkSync(outside,file);expect(()=>loadRecordedTrainAudio(f.root,f.bytes())).toThrow('Escaped');
  writeFileSync(path.join(f.root,'prepared.json'),'changed');expect(()=>loadRecordedTrainAudio(f.root,f.bytes())).toThrow('preparation report');
 }finally{rmSync(f.temporary,{recursive:true,force:true});}
});
it('owns train recordings without adding announcements or changing route operations',()=>{
 const f=fixture();try{
  const source=path.join(f.temporary,'source');mkdirSync(source);
  for(const name of ['plan.json','references.json'])writeFileSync(path.join(source,name),readFileSync(path.join('content/authored/muni-n-judah',name)));
  writeFileSync(path.join(source,'audio.json'),f.bytes());
  const built=buildMuniRoute(source,path.join(f.temporary,'public'),undefined,f.root),read=(url:string)=>JSON.parse(readFileSync(path.join(built.output,url),'utf8'));
  expect(verifyCanonicalContent(built.output)).toMatchObject({packages:2,launches:1});
  const launch=read('/content/catalog.json').launches[0],route=read(launch.routeManifestUrl),owner=read(launch.trainManifestUrl),variant=owner.variants[launch.trainId],service=read(route.variants[launch.routeId].serviceUrl),train=read(variant.trainUrl);
  expect(Object.values(variant.assets).filter((a:any)=>a.kind==='audio')).toHaveLength(7);
  expect(service.announcements).toEqual([]);expect(service.serviceStops.every((s:any)=>!s.arrivalAssetId&&!s.departureAssetId)).toBe(true);
  expect(service.serviceStops.map((s:any)=>s.positionMeters)).toEqual([55,425,1915,2170]);
  expect(train.definition.massKg).toBe(68946);expect(train.accelerationCurves.at(-1).initialAccelerationMps2).toBe(1);
  expect(service.audioEnvironment.keyframes[2].reflectionGain).toBe(.2);
 }finally{rmSync(f.temporary,{recursive:true,force:true});}
},30000);
