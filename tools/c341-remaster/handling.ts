/** Offline, source-bound authored dynamics. Ordinary train fields drive the runtime. */
import {isDeepStrictEqual} from 'node:util';
import type {AccelerationCurve,ImportedTrain} from '../../src/import/train';

export interface C341HandlingProfile {
 schemaVersion:1; id:string; sourceTrainSha256:string; authoredNotNative:true;
 userEvidence:string; rationale:string; reviewStatus:'awaiting-driving-review';
 references:{url:string;supports:string}[];
 priorCurves:AccelerationCurve[]; curves:AccelerationCurve[];
}
export function applyC341Handling(train:ImportedTrain,profile:C341HandlingProfile,sourceSha256:string):ImportedTrain {
 if(profile.schemaVersion!==1||profile.authoredNotNative!==true||profile.reviewStatus!=='awaiting-driving-review'||!profile.userEvidence?.trim()||!profile.rationale?.trim()||profile.sourceTrainSha256!==sourceSha256||train.definition.id!=='train-trt-c341'||train.definition.maxPowerNotch!==4||!isDeepStrictEqual(train.accelerationCurves,profile.priorCurves))throw Error('C341 handling source/profile conflict');
 if(profile.curves.length!==4)throw Error('C341 handling must cover all four notches');
 for(const [index,c]of profile.curves.entries()){
  if(!Object.values(c).every(v=>Number.isFinite(v)&&v>0)||Math.max(c.initialAccelerationMps2,c.stageOneAccelerationMps2)>1||c.stageOneSpeedMps>c.stageTwoSpeedMps||c.exponent<1||index>0&&(c.initialAccelerationMps2<=profile.curves[index-1].initialAccelerationMps2||c.stageOneAccelerationMps2<=profile.curves[index-1].stageOneAccelerationMps2))throw Error('Invalid progressive C341 traction envelope');
 }
 const next=structuredClone(train);next.accelerationCurves=structuredClone(profile.curves);
 next.definition.maxTractionForceN=next.definition.massKg*Math.max(...profile.curves.map(c=>Math.max(c.initialAccelerationMps2,c.stageOneAccelerationMps2)));
 next.diagnostics=[...next.diagnostics,`AUTHORED_HANDLING: ${profile.id}: ${profile.rationale} Source/native recovery retained privately; this saved profile is not recovered native physics.`];
 return next;
}
