import test from 'node:test';
import assert from 'node:assert/strict';
import {placementHash,validateDepartureTargets} from './departure';
const p={id:'p',assetId:'mesh',positionMeters:1250,position:{x:1,y:2,z:3},yawRadians:0,pitchRadians:0,rollRadians:0,kind:'free',sourceLine:1};
const service:any={placements:[p],assets:{mesh:{id:'mesh',kind:'mesh',sourcePath:'source.csv',sourceSha256:'abc'}}};
const entry={id:'departure-test',targetId:'mesh',sourcePath:'source.csv',sourceSha256:'abc',placementIds:['p'],placementHashes:{p:placementHash(p)}};
test('departure locks exact source and placement including all transforms',()=>{
 assert.equal(validateDepartureTargets(service,[entry]).length,1);
 for(const mutate of [(s:any)=>s.placements[0].position.x++,(s:any)=>s.placements[0].positionMeters=1800,(s:any)=>s.assets.mesh.sourceSha256='stale',(s:any)=>delete s.assets.mesh]){const s=structuredClone(service);mutate(s);assert.throws(()=>validateDepartureTargets(s,[entry]));}
 assert.throws(()=>validateDepartureTargets(service,[entry,entry]));
 assert.throws(()=>validateDepartureTargets(service,[{...entry,placementIds:['p','p']}]));
 assert.throws(()=>validateDepartureTargets(service,[{...entry,placementHashes:{}}]));
});
