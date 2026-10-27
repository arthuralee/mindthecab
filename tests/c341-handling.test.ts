import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {applyC341Handling,type C341HandlingProfile} from '../tools/c341-remaster/handling';
import {accelerationAt,type ImportedTrain} from '../src/import/train';
const profile=JSON.parse(readFileSync(new URL('../tools/c341-remaster/handling-profile.json',import.meta.url),'utf8')) as C341HandlingProfile;
function source(){return {definition:{id:'train-trt-c341',name:'Source',maxPowerNotch:4,massKg:231000,maxTractionForceN:397833.3333333334,maxBrakeForceN:288750},accelerationCurves:structuredClone(profile.priorCurves),brake:{servicePressurePa:600000},delays:{powerUp:.5},jerk:{powerUp:.5},motorTables:{p1:[{sampleIndex:0,pitch:1,gain:1}]},sounds:{motor0:'source.wav'},diagnostics:['ACCELERATION_RECOVERY: retained'],cockpit:{xMeters:-.85,yMeters:2.5,zMeters:-2.5}} as unknown as ImportedTrain;}
it('bounds traction, orders every notch and tapers continuously through both speed breakpoints',()=>{
 const input=source(),before=structuredClone(input),train=applyC341Handling(input,profile,profile.sourceTrainSha256);expect(input).toEqual(before);
 expect(train.definition.maxTractionForceN).toBe(231000);
 for(const speedKmh of [0,20,40,60,80,90,100,130]){const values=train.accelerationCurves.map(c=>accelerationAt(c,speedKmh/3.6));expect(values.every(v=>v>0&&v<=1)).toBe(true);expect(values.every((v,i)=>i===0||v>values[i-1])).toBe(true);}
 const p4=train.accelerationCurves[3];expect(accelerationAt(p4,0)).toBe(1);expect(accelerationAt(p4,80/3.6)).toBeCloseTo(.5,12);
 for(const boundary of [40/3.6,90/3.6])expect(accelerationAt(p4,boundary-1e-8)).toBeCloseTo(accelerationAt(p4,boundary+1e-8),7);
 const stripped=structuredClone(train);stripped.accelerationCurves=before.accelerationCurves;stripped.definition.maxTractionForceN=before.definition.maxTractionForceN;stripped.diagnostics=before.diagnostics;expect(stripped).toEqual(before);
});
it('rejects stale source, changed prior handling, unbound authorization and invalid notch envelopes',()=>{
 const train=source();expect(()=>applyC341Handling(train,profile,'changed')).toThrow('conflict');
 train.accelerationCurves[0].exponent=2;expect(()=>applyC341Handling(train,profile,profile.sourceTrainSha256)).toThrow('conflict');
 for(const change of [(p:C341HandlingProfile)=>p.userEvidence='',(p:C341HandlingProfile)=>p.curves[3].initialAccelerationMps2=1.1,(p:C341HandlingProfile)=>p.curves[2].stageOneAccelerationMps2=.5,(p:C341HandlingProfile)=>p.curves[0].stageOneSpeedMps=100,(p:C341HandlingProfile)=>p.curves[1].exponent=NaN]){const p=structuredClone(profile);change(p);expect(()=>applyC341Handling(source(),p,p.sourceTrainSha256)).toThrow();}
});
