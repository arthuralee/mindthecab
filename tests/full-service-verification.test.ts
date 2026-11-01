import {expect,it} from 'vitest';
import {importRwRoute} from '../src/import/route';
import {expectedSourceStops,verifyServiceSemantics,replayService} from '../tools/bulk/verify-services';
import {tokenizeRw} from '../src/import/text';
import {parseTrainDat} from '../src/import/train';
import {a246Characteristics} from './fixtures/a246-characteristics';
import {verificationDrivingCommands} from '../tools/content/verification-driver';
const source='[Railway]\n0 @station(A,,)\n5 @stop(0)\n100 @station(Pass,P,)\n105 @stop(0)\n500 @station(B,,)\n505 @stop(0)\n700';
const parsed=tokenizeRw(source),ir={...parsed,format:'rw',chainages:[{positionMeters:700}],rejectedExpressions:[]};
const route=importRwRoute(source,{sourceFile:'fixture.rw',sourceSha256:'fixture',encoding:'utf8'});
it('independently checks every passenger marker and the complete tail',()=>{
 expect(expectedSourceStops(ir).map(s=>s.name)).toEqual(['A','B']);
 expect(verifyServiceSemantics(route as any,ir,700)).toMatchObject({stopCount:2,lastStopMeters:505,geometryEndMeters:725});
 const broken=structuredClone(route);broken.serviceStops.pop();expect(()=>verifyServiceSemantics(broken as any,ir,700)).toThrow('source stops');
 const truncated=structuredClone(route);truncated.geometry.pop();truncated.geometry.pop();expect(()=>verifyServiceSemantics(truncated as any,ir,700)).toThrow('complete declared extent');
});
it('records ordinary-control completion and refuses a truncated stop sequence',()=>{
 const result=replayService(route as any,parseTrainDat(a246Characteristics));
 expect(result.completedStopIds).toEqual(route.serviceStops.map(s=>s.id));expect(result.completed).toBe(true);
});
it('drives a slow-braking imported train and serves a zero-dwell terminal using ordinary controls',()=>{
 const imported=importRwRoute('[Railway]\n0 @station(A,,) @stop(0)\n700 @station(B,,) @stop(0)\n1000',{sourceFile:'slow.rw',sourceSha256:'slow',encoding:'utf8'});
 imported.serviceStops.at(-1)!.dwellSeconds=0;imported.serviceStops.at(-1)!.departureSeconds=imported.serviceStops.at(-1)!.arrivalSeconds;
 const train=parseTrainDat(a246Characteristics);train.serviceDecelerationMps2=.3;const before=JSON.stringify(train);
 const result=replayService(imported as any,train,200000,undefined,verificationDrivingCommands);
 expect(result.completedStopIds).toEqual(imported.serviceStops.map(s=>s.id));expect(result.arrivalErrors.every(a=>a.errorMeters>=-5&&a.errorMeters<=10)).toBe(true);expect(JSON.stringify(train)).toBe(before);
});
