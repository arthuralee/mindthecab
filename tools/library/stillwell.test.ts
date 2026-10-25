import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildStillwell,validateStillwellTargets,verifyStillwell,STILLWELL_PUBLIC_ROOT} from './stillwell';
const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
const candidate=read('reference-content/remaster/candidates/nyc-source-v1/manifest.json');
const overrides=read('reference-content/remaster/candidates/nyc-source-v1/overrides.json');
const manifest=read(path.join(STILLWELL_PUBLIC_ROOT,'content/library/nyc-f-r46/manifest.json'));
const service=read(path.join(STILLWELL_PUBLIC_ROOT,manifest.serviceUrl));
test('three exact source targets resolve; missing, stale, duplicate and renamed sources fail',()=>{
 assert.equal(validateStillwellTargets(service,candidate.entries,overrides).length,3);
 const target=candidate.entries[0].targetId;
 for(const mutate of [(s:any)=>delete s.assets[target],(s:any)=>s.assets[target].sourceSha256='stale',(s:any)=>s.assets[target].sourcePath='wrong']){const s=structuredClone(service);mutate(s);assert.throws(()=>validateStillwellTargets(s,candidate.entries,overrides));}
 assert.throws(()=>validateStillwellTargets(service,candidate.entries,[...overrides,overrides[0]]));
});
test('archived combined candidate preserves operating state, placement transforms, source cab and audio',()=>{const {coverage}=verifyStillwell();assert.deepEqual(coverage.replacements.filter(r=>r.id.startsWith('stillwell-')).map(r=>[r.placementCount,r.startMeters,r.endMeters]),[[33,950,1175],[16,1000,1135],[12,950,1175]]);});

test('packaging rejects tampered saved resources before publication',async()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'stillwell-invalid-'));
 try {
  writeFileSync(path.join(temp,'manifest.json'),JSON.stringify({entries:[],files:[candidate.files[0]]}));
  writeFileSync(path.join(temp,'provenance.json'),JSON.stringify({dependencies:[]}));
  writeFileSync(path.join(temp,candidate.files[0].file),'changed saved bytes');
  await assert.rejects(buildStillwell(path.join(temp,'public'),temp),/Saved resource changed/);
  rmSync(path.join(temp,candidate.files[0].file));
  await assert.rejects(buildStillwell(path.join(temp,'public'),temp),/ENOENT/);
 } finally {rmSync(temp,{recursive:true,force:true});}
});

test('saved manifest rejects duplicate and escaping resources',async()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'departure-invalid-'));
 try {
  writeFileSync(path.join(temp,'provenance.json'),JSON.stringify({dependencies:[]}));
  const resource={file:'asset.bin',sha256:candidate.files[0].sha256,bytes:candidate.files[0].bytes};
  writeFileSync(path.join(temp,resource.file),readFileSync('reference-content/remaster/candidates/nyc-source-v1/'+candidate.files[0].file));
  for(const files of [[resource,resource],[{...resource,file:'../escape'}],[{...resource,file:'https:escape'}],[{...resource,file:'/absolute'}]]){
   writeFileSync(path.join(temp,'manifest.json'),JSON.stringify({entries:[],files}));
   await assert.rejects(buildStillwell(path.join(temp,'public'),temp),/Duplicate saved resource|Unsafe saved path/);
  }
 }finally{rmSync(temp,{recursive:true,force:true});}
});
