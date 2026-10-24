/** Report comparisons; expected measurements come exclusively from official assembly CSV. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createService} from '../../src/core/service';
import {parseTrainDat} from '../../src/import/train';
import type {ImportedStop} from '../../src/content/imported';
import type {RouteDefinition} from '../../src/core/contracts';
const train=parseTrainDat(readFileSync('reference-content/library/Trains/Island Line A246/Train.dat','utf8'));
const rows=readFileSync('tests/fixtures/openbve-1.14.1.2-trajectories.csv','utf8').trim().split('\n').slice(1).map(line=>{const [profile,brake,tick,position,speed]=line.split(',');return{profile,brake,tick:Number(tick),position:Number(position),speed:Number(speed)};});
const stops:ImportedStop[]=[{id:'origin',name:'Origin',positionMeters:0,arrivalSeconds:0,departureSeconds:0,dwellSeconds:0,doorSide:'left',sourceLine:1},{id:'end',name:'End',positionMeters:10000,arrivalSeconds:1000,departureSeconds:1000,dwellSeconds:20,doorSide:'left',sourceLine:2}];
const results=[];
for(const profile of ['flat','transition'])for(const emergency of [false,true]){
 const route:RouteDefinition={schemaVersion:1,id:'benchmark',name:'Benchmark',speedLimitMps:100,stations:[],segments:profile==='flat'?[{id:'flat',lengthMeters:20000,gradient:0,curvaturePerMeter:0}]:[{id:'flat',lengthMeters:100,gradient:0,curvaturePerMeter:0},{id:'grade',lengthMeters:100,gradient:.03,curvaturePerMeter:0},{id:'flat2',lengthMeters:20000,gradient:0,curvaturePerMeter:0}]};
 const sim=createService(route,train,{startPositionMeters:0,initialSpeedMps:0,stops});const expected=rows.filter(r=>r.profile===`normalized-${profile}`&&r.brake===(emergency?'emergency':'service'));
 const byTick=new Map(expected.map(row=>[row.tick,row]));let maxPositionErrorMeters=0,maxSpeedErrorMps=0;const checkpoints=[];
 for(let tick=0;tick<3600;tick++){
  if(tick===0)sim.dispatch({type:'setPower',notch:3});if(tick===1200)sim.dispatch({type:'setPower',notch:0});if(tick===1800)sim.dispatch(emergency?{type:'emergency',active:true}:{type:'setBrake',notch:3});sim.step();
  const reference=byTick.get(tick+1);if(reference){const positionError=sim.state.positionMeters-reference.position,speedError=sim.state.speedMps-reference.speed;maxPositionErrorMeters=Math.max(maxPositionErrorMeters,Math.abs(positionError));maxSpeedErrorMps=Math.max(maxSpeedErrorMps,Math.abs(speedError));if((tick+1)%300===0)checkpoints.push({seconds:(tick+1)/60,positionErrorMeters:positionError,speedErrorMps:speedError});}
 }
 results.push({profile,brake:emergency?'emergency':'service',sampleCount:expected.length,maxPositionErrorMeters,maxSpeedErrorMps,referenceStoppingPositionMeters:expected.at(-1)!.position,modelStoppingPositionMeters:sim.state.positionMeters,passes:maxPositionErrorMeters<=2&&maxSpeedErrorMps<=.05,checkpoints});
}
const report={referenceVersion:'OpenBVE1.14.1.2',referenceCommit:'7523cdecb9f7fed599d0c0949cb15f6999072dc7',protocol:'60seconds at60Hz; driverpower3 t0;coast t20;brake3/emergency t30;120samples every0.5seconds;emptycars;allMR740kPa;frontchainage0;nominalcouplergaps0.3m;sourcefrontmotorflagrepaired0→1',predeclaredTolerances:{positionMeters:2,speedMps:.05},results};
writeFileSync('docs/reports/m2-native-trajectory-comparison.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(results.map(({profile,brake,maxPositionErrorMeters,maxSpeedErrorMps,passes})=>({profile,brake,maxPositionErrorMeters,maxSpeedErrorMps,passes})),null,2));
