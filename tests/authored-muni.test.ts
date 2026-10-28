import {it,expect} from 'vitest';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildMuniRoute} from '../tools/muni-n-judah/build';
import {verifyCanonicalContent} from '../tools/content/verify';
import {createService} from '../src/core/service';
import {serviceDrivingCommands} from '../src/core/serviceReplay';
import {sampleImportedTrack} from '../src/import/track';
import type {ImportedService} from '../src/content/imported';
import type {ImportedTrain} from '../src/import/train';
import {encodePng} from '../src/import/image';
import {photoCabPanel} from '../tools/muni-n-judah/photoCab';

it('authors an isolated, complete N Judah library and drives every stop through the climbing tunnel',()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'authored-muni-'));
 try{
  const first=buildMuniRoute('content/authored/muni-n-judah',path.join(temp,'first'));
  const read=(url:string)=>JSON.parse(readFileSync(path.join(first.output,url),'utf8'));
  expect(verifyCanonicalContent(first.output)).toMatchObject({launches:1,packages:2,variants:2});
  const catalog=read('/content/catalog.json'),launch=catalog.launches[0];
  const routeOwner=read(launch.routeManifestUrl),trainOwner=read(launch.trainManifestUrl);
  const service=read(routeOwner.variants[launch.routeId].serviceUrl) as ImportedService;
  const train=read(trainOwner.variants[launch.trainId].trainUrl) as ImportedTrain;
  expect(service.serviceStops.map(s=>s.id)).toEqual(['duboce-church','duboce-noe','carl-cole','carl-stanyan']);
  expect(train.definition.massKg).toBe(68946);
  expect(train.formation?.lengthMeters).toBeCloseTo(45.72);
  expect(train.sounds).toEqual({});
  expect(service.assets['portal-east']).toBeTruthy();expect(service.assets['portal-west']).toBeTruthy();
  expect(service.serviceStops[1].positionMeters).toBeLessThan(first.report.tunnel.startMeters);
  expect(service.serviceStops[2].positionMeters).toBeGreaterThan(first.report.tunnel.endMeters);
  const entrance=sampleImportedTrack(service.geometry,first.report.tunnel.startMeters),exit=sampleImportedTrack(service.geometry,first.report.tunnel.endMeters);
  expect(exit.position.y-entrance.position.y).toBeGreaterThan(35);
  // Integrated track must remain near the geographic endpoint in its initial west-facing frame.
  const end=sampleImportedTrack(service.geometry,first.report.trackLengthMeters);
  expect(end.position.x).toBeCloseTo((37.7653-37.7695)*111320,-1);
  expect(Math.abs(end.position.z-(-122.4288+122.4540)*111320*Math.cos(37.7695*Math.PI/180))).toBeLessThan(15);
  const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals};
  const sim=createService(service.route,train,configuration);let ticks=0,maxSpeed=0;
  for(;ticks<80000&&sim.state.phase!=='completed';ticks++){
   for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
   sim.step();maxSpeed=Math.max(maxSpeed,sim.state.speedMps);
  }
  expect(ticks,JSON.stringify(sim.state)).toBeLessThan(80000);
  expect(sim.state.completedStopIds).toEqual(service.serviceStops.map(s=>s.id));
  expect(sim.state.missedStopIds).toEqual([]);expect(sim.state.emergencyBrake).toBe(false);
  expect(Math.abs(sim.state.stopErrorMeters!)).toBeLessThan(5);expect(maxSpeed).toBeGreaterThan(9);
  const second=buildMuniRoute('content/authored/muni-n-judah',path.join(temp,'second'));
  expect(second.buildId).toBe(first.buildId);
  for(const owner of [routeOwner,trainOwner])for(const file of owner.files)expect(readFileSync(path.join(first.output,file.url)).equals(readFileSync(path.join(second.output,file.url))),file.url).toBe(true);
  expect(()=>buildMuniRoute('content/authored/muni-n-judah',first.output)).toThrow();
 }finally{rmSync(temp,{recursive:true,force:true});}
},30000);

it('packages saved photo art within each owner and rejects changed materials or opaque windshields',()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'authored-muni-photo-')),source=path.join(temp,'source'),materials=path.join(temp,'materials');
 mkdirSync(source);mkdirSync(materials);
 try{
  for(const file of ['plan.json','references.json','cab-layout.json'])copyFileSync(path.join('content/authored/muni-n-judah',file),path.join(source,file));
  const textures=['asphalt','siding','concrete','facades','cab'].map((id,index)=>{
   const width=id==='cab'?1536:4,height=id==='cab'?1024:4,pixels=new Uint8Array(width*height*4);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels.set([80+index*10,90,100,id==='cab'&&y<height*.6?0:255],(y*width+x)*4);
   const bytes=encodePng({width,height,pixels});writeFileSync(path.join(materials,id+'.png'),bytes);
   return {id,file:id+'.png',sha256:createHash('sha256').update(bytes).digest('hex')};
  });
  writeFileSync(path.join(source,'materials.json'),JSON.stringify({schemaVersion:1,textures}));
  const built=buildMuniRoute(source,path.join(temp,'public'),materials);
  expect(verifyCanonicalContent(built.output)).toMatchObject({packages:2,launches:1});
  const trainRoot=path.join(built.output,'content/trains/sf-siemens-lrv4');
  const owner=JSON.parse(readFileSync(path.join(trainRoot,'manifest.json'),'utf8')),variant=owner.variants['sf-siemens-lrv4'];
  expect(variant.cabDeliveryManifestUrl).toBeUndefined();
  const panel=JSON.parse(readFileSync(path.join(built.output,variant.panelUrl),'utf8')).cab;
  expect(panel.elements.filter((e:any)=>e.type==='number-strip').map((e:any)=>e.subject)).toEqual([{kind:'speed',unit:'mph',digit:1},{kind:'speed',unit:'mph',digit:0}]);
  expect(panel.elements.filter((e:any)=>e.type==='lamp')).toHaveLength(3);
  expect(Object.values(variant.assets).every((a:any)=>a.url.startsWith('/content/trains/sf-siemens-lrv4/'))).toBe(true);
  writeFileSync(path.join(materials,'cab.png'),'changed');
  expect(()=>buildMuniRoute(source,path.join(temp,'bad'),materials)).toThrow('Changed saved material');
  const opaque=encodePng({width:1536,height:1024,pixels:new Uint8Array(1536*1024*4).fill(255)});
  expect(()=>photoCabPanel(Buffer.from(opaque),JSON.parse(readFileSync(path.join(source,'cab-layout.json'),'utf8')),()=>({assetId:'test',transparentColor:[0,0,255]}))).toThrow('windshield');
 }finally{rmSync(temp,{recursive:true,force:true});}
},30000);
