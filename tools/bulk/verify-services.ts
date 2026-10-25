import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import type {ImportedService} from '../../src/content/imported';
import type {ImportedTrain} from '../../src/import/train';
import type {ContentLibrary} from '../../src/content/library';
import type {RoutePackage,TrainPackage,RouteFamilyPackage,TrainFamilyPackage} from '../../src/content/packages';
import {createService,type ServiceConfiguration} from '../../src/core/service';
import {serviceDrivingCommands} from '../../src/core/serviceReplay';

interface SourceCommand {name:string;args:string[];distanceMeters:number;line:number}
interface SourceIr {format:string;commands?:SourceCommand[];operations?:SourceCommand[];chainages:{positionMeters:number}[];rejectedExpressions:{line:number;expression:string}[]}
function assert(condition:unknown,message:string):asserts condition {if(!condition)throw new Error(message);}
/** Independent source command grouping: one marker per player station, no adapter calls. */
export function expectedSourceStops(ir:SourceIr){
 const expected:{name:string;positionMeters:number;sourceLine:number}[]=[];
 let station:SourceCommand|undefined,recorded=false;
 for(const command of ir.commands??ir.operations??[]){
  if(command.name==='station'||command.name==='sta'){station=command;recorded=false;continue;}
  if(command.name!=='stop'||!station||recorded)continue;
  recorded=true;
  if(/^(?:P|L|B|D)(?::|$)/i.test(station.args[1]||''))continue;
  if(station.name==='station'&&!station.args[0]&&Number(station.args[3])===1)continue;
  expected.push({name:station.args[0]||`Station ${expected.length+1}`,positionMeters:command.distanceMeters,sourceLine:station.line});
 }
 return expected;
}
export function verifyServiceSemantics(service:ImportedService,ir:SourceIr,declaredEnd:number){
 const expected=expectedSourceStops(ir),stops=service.serviceStops;
 assert(stops.length===expected.length,`Expected ${expected.length} source stops, normalized ${stops.length}`);
 assert(stops.length>0,'No player service stops');
 let previousDeparture=0,previousPosition=-Infinity;
 for(const [index,stop]of stops.entries()){
  const source=expected[index];assert(stop.name===source.name&&stop.positionMeters===source.positionMeters,`Source stop ${index} mismatch`);
  assert(stop.positionMeters>=previousPosition,`Backward player stop ${stop.name}`);
  assert([stop.positionMeters,stop.arrivalSeconds,stop.departureSeconds,stop.dwellSeconds].every(Number.isFinite),`Nonfinite stop ${stop.name}`);
  assert((index===0||stop.arrivalSeconds>previousDeparture)&&stop.departureSeconds>=stop.arrivalSeconds&&stop.dwellSeconds>=0,`Nonmonotonic timetable ${stop.name}`);
  previousDeparture=stop.departureSeconds;previousPosition=stop.positionMeters;
 }
 assert(new Set(stops.map(s=>s.id)).size===stops.length,'Duplicate normalized stop IDs');
 const geometryEnd=service.geometry.at(-1)!.startMeters+service.geometry.at(-1)!.lengthMeters;
 assert(geometryEnd>=declaredEnd&&geometryEnd-declaredEnd<25.000001,`Geometry ${geometryEnd} fails complete declared extent ${declaredEnd}`);
 assert(stops.at(-1)!.positionMeters<=geometryEnd,'Last stop beyond geometry');
 assert(service.scenario.destinationStationId===stops.at(-1)!.id,'Destination is not last passenger stop');
 for(const [index,block]of service.geometry.entries())assert([block.startMeters,block.lengthMeters,block.position.x,block.position.y,block.position.z,block.gradient,block.radiusMeters,block.headingRadians,block.entryHeadingRadians].every(Number.isFinite)&&block.lengthMeters>0&&(index===0||block.startMeters===service.geometry[index-1].startMeters+service.geometry[index-1].lengthMeters),`Invalid geometry block ${index}`);
 for(const signal of service.routeSignals??[])assert(Number.isFinite(signal.positionMeters)&&signal.positionMeters<=geometryEnd&&Number.isFinite(signal.clearAspect),`Invalid signal ${signal.id}`);
 return {stopCount:stops.length,firstStop:stops[0].name,lastStop:stops.at(-1)!.name,firstStopMeters:stops[0].positionMeters,lastStopMeters:stops.at(-1)!.positionMeters,declaredEndMeters:declaredEnd,geometryEndMeters:geometryEnd,signalCount:service.routeSignals?.length??0,timetableEndSeconds:stops.at(-1)!.departureSeconds};
}
export function replayService(service:ImportedService,train:ImportedTrain,maxTicks=1500000,onProgress?:(completedStops:number,positionMeters:number)=>void){
 const configuration:ServiceConfiguration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals,adhesionEvents:service.adhesionEvents};
 const started=performance.now();
 const sim=createService(service.route,train,configuration);let lastProgressTick=0,progress=0;const arrivals:{id:string;errorMeters:number}[]=[];let reportedStops=0;let state=sim.state;
 for(let tick=0;tick<maxTicks&&state.phase!=='completed';tick++){
  for(const command of serviceDrivingCommands(state,train,configuration))sim.dispatch(command);
  state=sim.step();
  for(const event of sim.drainEvents())if(event.type==='stationArrived')arrivals.push({id:event.stationId??'',errorMeters:state.stopErrorMeters??0});
  if(state.completedStopIds.length>=reportedStops+5){reportedStops=state.completedStopIds.length;onProgress?.(reportedStops,state.positionMeters);}
  assert([state.positionMeters,state.speedMps,state.timeSeconds].every(Number.isFinite),'Nonfinite runtime state');
  if(state.positionMeters>progress+.1||state.phase!=='driving'){progress=state.positionMeters;lastProgressTick=tick;}
  assert(tick-lastProgressTick<18000,`Replay stalled at ${state.positionMeters.toFixed(2)}m, stop ${state.nextStop?.name}, emergency=${state.emergencyBrake}, nextSignal=${state.routeSignals?.find(s=>s.positionMeters>=state.positionMeters)?.aspect}`);
 }
 assert(sim.state.phase==='completed',`Replay did not complete after ${maxTicks} ticks`);
 assert(JSON.stringify(sim.state.completedStopIds)===JSON.stringify(service.serviceStops.map(s=>s.id)),'Replay skipped or reordered stops');
 assert(sim.state.speedMps===0,'Completed service is moving');
 return {completed:true,wallMilliseconds:performance.now()-started,ticks:sim.state.tick,seconds:sim.state.timeSeconds,completedStopIds:sim.state.completedStopIds,arrivalErrors:arrivals};
}
export function verifySavedServices(options:{root?:string;replay?:'none'|'sample'|'unique';reportPath?:string}={}){
 const root=options.root??process.cwd(),read=<T>(file:string)=>JSON.parse(readFileSync(path.join(root,file),'utf8')) as T;
 const inventory=read<{routes:{id:string;sourceFile:string;classification:string}[]}>('reference-content/bulk-conversion/inventory.json');
 const catalog=read<ContentLibrary>('public/content/catalog.json');
 const rows:Record<string,unknown>[]=[],replayed=new Map<string,string>();
 for(const variant of inventory.routes.filter(r=>r.classification==='standalone')){
  const row:Record<string,unknown>={id:variant.id,sourceFile:variant.sourceFile};rows.push(row);
  try{
   const saved=read<{normalized:ImportedService;extent:{endMeters:number};unboundScenario:ImportedService['scenario']}>(`reference-content/converted/routes/${variant.id}/route.json`),ir=read<SourceIr>(`reference-content/converted/routes/${variant.id}/source-ir.json`);
   saved.normalized.scenario=saved.unboundScenario;
   const sourceEnd=Math.max(0,...ir.chainages.map(c=>c.positionMeters),...(ir.commands??ir.operations??[]).map(c=>c.distanceMeters));
   assert(saved.extent.endMeters===sourceEnd,'Saved extent disagrees with raw source chainages');
   Object.assign(row,verifyServiceSemantics(saved.normalized,ir,sourceEnd));
   const launch=catalog.launches.find(l=>l.routeId===variant.id);assert(launch,'Primary full route has no registered launch');
   const routeOwner=read<RoutePackage | RouteFamilyPackage>('public'+launch.routeManifestUrl!),trainOwner=read<TrainPackage | TrainFamilyPackage>('public'+launch.trainManifestUrl!);
   const routeManifest=routeOwner.schemaVersion===2?routeOwner.variants[launch.routeId]:routeOwner,trainManifest=trainOwner.schemaVersion===2?trainOwner.variants[launch.trainId]:trainOwner;
   assert(routeManifest&&trainManifest,'Missing published family variant');
   const service=read<ImportedService>('public'+routeManifest.serviceUrl),train=read<ImportedTrain>('public'+trainManifest.trainUrl);
   const selection=launch.scenarioOverride;if(selection?.scenario)service.scenario=selection.scenario;if(selection?.serviceStops)service.serviceStops=selection.serviceStops;
   Object.assign(row,{publishedLaunchId:launch.id,trainId:train.definition.id});
   assert(service.serviceStops.length===saved.normalized.serviceStops.length,'Published service truncates normalized stops');
   const {id:trainIdentity,name:trainName,...trainDefinition}=train.definition;
   const signature=createHash('sha256').update(JSON.stringify({segments:service.route.segments.map(({id,...segment})=>segment),geometry:service.geometry,stops:service.serviceStops.map(({sourceLine,...stop})=>stop),signals:service.routeSignals?.map(({id,sourceLine,placementId,modelIndex,...signal})=>signal),limits:service.speedLimitEvents,adhesion:service.adhesionEvents,train:{definition:trainDefinition,accelerationCurves:train.accelerationCurves,delays:train.delays,jerk:train.jerk,brake:train.brake,car:train.car,serviceDecelerationMps2:train.serviceDecelerationMps2,staticFriction:train.staticFriction,rollingCoefficient:train.rollingCoefficient,aerodynamicCoefficient:train.aerodynamicCoefficient}})).digest('hex');
   const sample=variant.sourceFile.includes('Island Line - Sheung Wan')||(/NYC Subway F/.test(variant.sourceFile)&&/SMEE\/F \[CI To 179 - Culver LCL - 6 Av LCL - Queens EXP\]\.csv$/.test(variant.sourceFile));
   if(options.replay==='unique'||(options.replay==='sample'&&sample)){
    if(replayed.has(signature))row.replayEquivalentTo=replayed.get(signature);else{console.log(`Replay ${variant.id}: ${service.serviceStops.length} stops, ${row.geometryEndMeters}m`);row.replay=replayService(service,train,1500000,(count,position)=>console.log(`  ${variant.id}: ${count}/${service.serviceStops.length} stops, ${position.toFixed(1)}m`));replayed.set(signature,variant.id);}
   }
   row.passed=true;
  }catch(error){row.passed=false;row.error=String(error);}
 }
 const report={schemaVersion:1,checkedAt:new Date().toISOString(),primaryRoutes:rows.length,passed:rows.every(row=>row.passed),replayMode:options.replay??'none',replayedServices:replayed.size,routes:rows};
 if(options.reportPath)writeFileSync(options.reportPath,JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const replay=process.argv.includes('--replay-all')?'unique':process.argv.includes('--replay-sample')?'sample':'none';const report=verifySavedServices({replay,reportPath:path.resolve('reference-content/bulk-conversion/service-verification.json')});console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;}
