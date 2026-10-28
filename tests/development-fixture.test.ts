import {it,expect} from 'vitest';
import {mkdtempSync,readFileSync,readdirSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildDevelopmentFixture} from '../tools/fixtures/build';
import {verifyCanonicalContent} from '../tools/content/verify';
import {assertFlacDelivery} from '../tools/content/flac-delivery';
import {createService} from '../src/core/service';
import {serviceDrivingCommands} from '../src/core/serviceReplay';
import type {ImportedService} from '../src/content/imported';
import type {ImportedTrain} from '../src/import/train';
import type {ContentLibrary} from '../src/content/library';
const root=path.resolve('fixtures/development');
function inventory(directory:string,prefix=''):string[]{return readdirSync(directory).sort().flatMap(name=>statSync(path.join(directory,name)).isDirectory()?inventory(path.join(directory,name),prefix+name+'/'):[prefix+name]);}

it('keeps a complete, tiny saved library reproducible from repository-owned inputs',()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'development-fixture-')),out=path.join(temp,'public');
 try{
  buildDevelopmentFixture('fixtures/development-source',out);
  const saved=inventory(root).filter(f=>f.startsWith('content/'));
  expect(inventory(out)).toEqual(saved);
  for(const file of saved)expect(readFileSync(path.join(out,file)).equals(readFileSync(path.join(root,file))),file).toBe(true);
  const result=verifyCanonicalContent(root);
  assertFlacDelivery(root);
  expect(result).toMatchObject({launches:1,packages:2,variants:2});
  expect(saved.reduce((sum,file)=>sum+statSync(path.join(root,file)).size,0)).toBeLessThan(128*1024);
  expect(()=>buildDevelopmentFixture('fixtures/development-source',out)).toThrow();
 }finally{rmSync(temp,{recursive:true,force:true});}
});

it('drives the saved three-stop service to completion with ordinary controls and no missed stops',()=>{
 const read=(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'));
 const catalog=read('/content/catalog.json') as ContentLibrary,launch=catalog.launches[0];
 const route=read(launch.routeManifestUrl!),trainOwner=read(launch.trainManifestUrl!);
 const service=read(route.variants[launch.routeId].serviceUrl) as ImportedService;
 const train=read(trainOwner.variants[launch.trainId].trainUrl) as ImportedTrain;
 const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals};
 const sim=createService(service.route,train,{...configuration,signalEnforcement:true});
 let ticks=0,maxSpeed=0;
 for(;ticks<20000&&sim.state.phase!=='completed';ticks++){
  for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
  sim.step();maxSpeed=Math.max(maxSpeed,sim.state.speedMps);
 }
 expect(ticks).toBeLessThan(20000);expect(maxSpeed).toBeGreaterThan(10);
 expect(service.serviceStops).toHaveLength(3);expect(sim.state.completedStopIds).toEqual(service.serviceStops.map(stop=>stop.id));
 expect(sim.state.missedStopIds).toEqual([]);expect(sim.state.emergencyBrake).toBe(false);
 expect(sim.state.speedMps).toBe(0);expect(Math.abs(sim.state.stopErrorMeters!)).toBeLessThan(5);
});
