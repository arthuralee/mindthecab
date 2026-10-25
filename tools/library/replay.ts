import {readFileSync,writeFileSync} from 'node:fs';
import {createService} from '../../src/core/service';
import {serviceDrivingCommands} from '../../src/core/serviceReplay';
import type {ContentLibrary} from '../../src/content/library';
import type {ImportedService,ContentManifest} from '../../src/content/imported';
import type {ImportedTrain} from '../../src/import/train';
const catalog:ContentLibrary=JSON.parse(readFileSync('public/content/library/catalog.json','utf8'));
const results=[];
for(const launch of catalog.launches){
 const manifest:ContentManifest=JSON.parse(readFileSync(`public${launch.manifestUrl}`,'utf8'));
 const service:ImportedService=JSON.parse(readFileSync(`public${manifest.serviceUrl}`,'utf8'));
 const train:ImportedTrain=JSON.parse(readFileSync(`public${manifest.trainUrl}`,'utf8'));
 const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,adhesionEvents:service.adhesionEvents,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals};
 const sim=createService(service.route,train,configuration);
 let interventions=0,maxOverspeedMps=0;
 const departureCues:string[]=[];
 for(let tick=0;tick<40000 && sim.state.phase!=='completed';tick++){
  for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
  sim.step();
  for(const event of sim.drainEvents()){
   if(event.type==='intervention')interventions++;
   if(event.type==='departureCue')departureCues.push(event.stationId!);
  }
  maxOverspeedMps=Math.max(maxOverspeedMps,sim.state.speedMps-sim.state.speedLimitMps);
 }
 results.push({id:launch.id,phase:sim.state.phase,completed:sim.state.completedStopIds,seconds:sim.state.timeSeconds,positionMeters:sim.state.positionMeters,interventions,maxOverspeedMps,departureCues});
}
console.log(JSON.stringify(results,null,2));
if(process.argv.includes('--save'))writeFileSync('docs/reports/m4-library-replay.json',JSON.stringify(results,null,2)+'\n');
if(results.some(r=>r.phase!=='completed'))process.exitCode=1;
