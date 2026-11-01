import {parseAnimatedParts,compileAnimatedSignalModel} from '../src/import/animated';
import {describe,it,expect} from 'vitest';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {importCsvRoute,tokenizeCsvRoute} from '../src/import/csvRoute';
import {routes} from '../tools/library/config';
import {createService,serviceConfiguration} from '../src/core/service';
import {parseTrainDat} from '../src/import/train';
import {a246Characteristics} from './fixtures/a246-characteristics';
import type {ImportedService} from '../src/content/imported';
const options={sourceFile:'fixture.csv',sourceSha256:'fixture',encoding:'utf8',endMeters:200,service:{id:'fixture',title:'Fixture',routeId:'csv-fixture',routeName:'Fixture',trainId:'r46',startMeters:25,lastStopMeters:150}};
const source=`Route.Gauge 1435
Train.Folder R46
Train.Run(0) 2
With Structure
.Rail(0) rail.csv
.Ground(0) ground.b3d
.DikeL(1) left.csv
.DikeR(1) right.csv
Signal(31).Load Culver\\Elevated\\El_SignalSingleG.animated
With Cycle
.Ground(0) 0
With Track
0,.railtype 0;0,.dike 0;0;1,.pitch 10
20,.sta Origin;11.0430;11.0500;0;-1;1;ats;;30;50;origin.wav
25,.stop 0,.limit 36
50,.curve -100;-80,.SigF 31;1;2;3,.Section 0;2;4
100,.sta Destination;;;0;1;1;ats;;11;50;destination.wav
150,.stop 0,.dikeend 0,.announce arrival.wav
`;
describe('CSV source adapter to shared route IR',()=>{
 it('uses native numeric prefixes for rail coordinates without changing source text or weakening operating indices',()=>{
  const text='With Structure\n.Rail(0) rail.csv\n.Rail(12) rail2.csv\nWith Track\n0,.RailStart 2;-1.5.000000;0;12,.Sta A;00.00;00.01\n25,.Stop 0\n50,.RailEnd 2;-1.5.000000;0;12,.Rail 2;-1.5.000000;0;12\n100,.Sta B;00.02;00.03\n150,.Stop 0';
  const native=importCsvRoute(text,options),clean=importCsvRoute(text.replaceAll('-1.5.000000','-1.5'),options);
  expect(native.geometry).toEqual(clean.geometry);expect(native.placements).toEqual(clean.placements);expect(native.serviceStops).toEqual(clean.serviceStops);
  expect(native.report.diagnostics.filter(d=>d.code==='SOURCE_NATIVE_RAIL_COORDINATE')).toHaveLength(3);
  expect(tokenizeCsvRoute(text).operations.find(c=>c.name==='railend')!.args[1]).toBe('-1.5.000000');
  expect(()=>importCsvRoute(text.replaceAll('-1.5.000000','missing'),options)).toThrow('Invalid VB6');
  expect(()=>importCsvRoute(text.replaceAll('-1.5.000000','1e999'),options)).toThrow('non-finite rail coordinate');
  expect(()=>importCsvRoute(text.replace('.RailStart 2;','.RailStart 2junk;'),options)).toThrow('not finite');
  expect(()=>importCsvRoute(text+'\n160,.Limit 3.6junk',options)).toThrow('invalid speed limit');
 });
 it('carries imported operating events through the same configuration used by the player and replays',()=>{
  const text='With Track\n0,.Sta A;00.00;00.01\n25,.Stop 0\n25.01,.Destination 1;-1;5;-1;1\n25.05,.Buffer\n100,.Sta B;00.02;00.03\n150,.Stop 0';
  const imported=importCsvRoute(text,options),configuration=serviceConfiguration(imported as unknown as ImportedService);
  const sim=createService(imported.route,parseTrainDat(a246Characteristics),{...configuration,initialSpeedMps:10});
  sim.step();expect(sim.state.destinationCode).toBe(5);expect(sim.state.positionMeters).toBe(25.05);expect(sim.state.bufferCollision).toBeDefined();
 });
 it('retains buffer collisions and typed destination events, including their supplied trackside structures',()=>{
  const route=importCsvRoute(source.replace('With Track','With Structure\n.Beacon(2) destination.csv\nWith Track')+'175,.Destination 1;2;4;3;1;2;3\n190,.Buffer\n',options);
  expect(route.destinationEvents).toEqual([{id:'destination-21-0',positionMeters:175,appliesTo:'player',forwardCode:4,backwardCode:3,triggerOnce:true,sourceLine:21}]);
  expect(route.bufferStops).toEqual([{positionMeters:190,sourceLine:22}]);
  expect(route.placements.some(p=>p.assetId==='freeobj:200000002'&&p.positionMeters===175)).toBe(true);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
  expect(()=>importCsvRoute(source+'175,.Destination 7;0;1;2;1',options)).toThrow('invalid destination');
 });
 it('retains native transponder/pattern commands under the existing explicit plugin limitation without changing route speed limits',()=>{
  const route=importCsvRoute(source+'175,.Tr 3\n180,.Transponder 1;1;0\n185,.Pattern 0;25\n',options);
  expect(route.report.diagnostics.filter(d=>d.code==='SOURCE_NATIVE_PLUGIN_BEACON')).toHaveLength(3);
  expect(route.speedLimitEvents).toEqual([{positionMeters:25,speedMps:10}]);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 });
 it('uses native built-in SigF fallback indices with their source pose and section offset',()=>{
  const route=importCsvRoute(source.replace('Signal(31).Load Culver\\Elevated\\El_SignalSingleG.animated','').replace('.SigF 31;1;2;3','.SigF 2;1;-1;-1;90;10;20'),options);
  expect(route.routeSignals![0]).toMatchObject({modelIndex:2,sectionIndex:1,sectionOffset:1,clearAspect:4,departureStopId:route.serviceStops[0].id,genericPosition:{xMeters:-1,yMeters:4.8,yawRadians:Math.PI/2,pitchRadians:Math.PI/18,rollRadians:Math.PI/9}});
  expect(route.report.diagnostics.some(d=>d.code==='SOURCE_NATIVE_SIGNAL_PRESENTATION')).toBe(true);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 });
 it('matches native rejection of an undeclared non-default head without inventing its signal semantics',()=>{
  const route=importCsvRoute(source.replace('Signal(31).Load Culver\\Elevated\\El_SignalSingleG.animated',''),options);
  expect(route.routeSignals).toEqual([]);expect(route.sourceOperations.sections).toEqual([{positionMeters:50,aspects:[0,2,4],sourceLine:16}]);
  expect(route.report.diagnostics.some(d=>d.code==='SOURCE_NATIVE_INVALID_SIGNAL_REFERENCE')).toBe(true);
 });
 it('retains Doppler ambient source position and native 15m radius independently of announcements',()=>{
  const route=importCsvRoute(source+'175,.Doppler station.wav;2;3\n',options);
  expect(route.sourceOperations.ambientSounds).toEqual([{id:'ambient-19',positionMeters:175,path:'station.wav',xMeters:2,yMeters:3,radiusMeters:15,sourceLine:19}]);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
  expect(()=>importCsvRoute(source+'175,.Doppler station.wav;NaN;3\n',options)).toThrow('invalid Doppler');
 });
 it('keeps plugin beacons as explicit training-system limitations with their trackside meshes',()=>{
  const route=importCsvRoute(source.replace('With Track','With Structure\n.Beacon(2) tripcock.x\nWith Track')+'175,.Beacon 44003;2;0;0\n',options);
  expect(route.report.diagnostics.some(d=>d.code==='SOURCE_NATIVE_PLUGIN_BEACON')).toBe(true);
  expect(route.placements.some(p=>p.assetId==='freeobj:200000002')).toBe(true);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 });
 it('does not invent passenger calls at unnamed forced-red CSV control points',()=>{
  const route=importCsvRoute(source.replace('50,.curve','40,.sta ;;;;1;1,.stop 0\n50,.curve'),options);
  expect(route.serviceStops.map(s=>s.name)).toEqual(['Origin','Destination']);
  expect(route.report.diagnostics.some(d=>d.code==='SOURCE_DUMMY_STATION')).toBe(true);
 });
 it('keeps at least 250 metres of forward scenery beyond the NYC terminal',()=>{
  expect(routes['nyc-f'].end-routes['nyc-f'].last).toBeGreaterThanOrEqual(250);
 });
 it('normalizes source station times/doors/stopbounds, geometry, run and speed events',()=>{
  const route=importCsvRoute(source,options);
  expect(route.serviceStops.map(s=>[s.positionMeters,s.doorSide,s.arrivalSeconds,s.departureSeconds,s.dwellSeconds])).toEqual([[25,'left',0,30,30],[150,'right',62,73,11]]);
  expect(route.speedLimitEvents).toEqual([{positionMeters:25,speedMps:10}]);expect(route.runSoundEvents).toEqual([{positionMeters:0,runIndex:2}]);
  expect(route.geometry.find(b=>b.startMeters===50)?.cantMeters).toBe(-.08);
  expect(route.placements.some(p=>p.assetId==='dikel:1')).toBe(true);expect(route.placements.some(p=>p.assetId==='diker:1')).toBe(true);
  expect(route.routeSignals?.[0]).toMatchObject({positionMeters:50,clearAspect:4});
  expect(route.sourceOperations.stationSounds[0].departurePath).toBe('origin.wav');
  expect(route.routeSignals?.[0].departureStopId).toBe(route.serviceStops[0].id);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 });
 it('preserves backwards inline source chainage and records it instead of inventing a repair',()=>{
  const tokens=tokenizeCsvRoute('With Track\n100,.stop 0,6,.pitch 20');expect(tokens.operations[1]).toMatchObject({name:'pitch',distanceMeters:6});expect(tokens.diagnostics).toHaveLength(1);
 });
 it('maps CSV texture backgrounds to shared back declarations and resolves the selected index',()=>{
  const backgroundSource=source.replace('With Cycle', 'Texture.Background(0) daytime.bmp\nTexture.Background(2) sky.bmp\nWith Cycle').replace('0,.railtype 0;0', '0,.back 2,.railtype 0;0');
  const tokens=tokenizeCsvRoute(backgroundSource);
  expect(tokens.declarations.find(declaration=>declaration.name==='back'&&declaration.index===2)).toMatchObject({section:'object',value:'sky.bmp'});
  const route=importCsvRoute(backgroundSource,options);
  expect(route.backgroundPath).toBe('sky.bmp');
  expect(route.objectDefinitions['back:2'].path).toBe('sky.bmp');
 });
 it('rejects invalid source clock minutes/seconds and nonfinite signal metadata',()=>{
  expect(importCsvRoute(source.replace('11.0430','11.6030'),options).report.diagnostics.some(d=>d.code==='TIMETABLE_REPAIR')).toBe(true);
  expect(importCsvRoute(source.replace('11.0430','11.0460'),options).report.diagnostics.some(d=>d.code==='TIMETABLE_REPAIR')).toBe(true);
  expect(()=>importCsvRoute(source.replace('.SigF 31;1;2;3','.SigF 31;NaN;2;3'),options)).toThrow('invalid signal index');
  expect(()=>importCsvRoute(source.replace('.SigF 31;1;2;3','.SigF 31;1;Infinity;3'),options)).toThrow('invalid signal index');
  expect(importCsvRoute(source.replace('.stop 0,.limit 36','.stop 0,.limit 0'),options).speedLimitEvents?.[0].speedMps).toBe(120/3.6);
  expect(importCsvRoute(source.replace('0;-1;1;ats','0;0;1;ats'),options).serviceStops[0].doorSide).toBe('none');
 });
 it('holds every head bound to the station departure section',()=>{
  const route=importCsvRoute(source.replace('.SigF 31;1;2;3,.Section 0;2;4','.SigF 31;1;2;3,.SigF 31;1;-2;3,.Section 0;2;4'),options);
  expect(route.routeSignals).toHaveLength(2);
  expect(route.routeSignals!.every(signal=>signal.departureStopId===route.serviceStops[0].id)).toBe(true);
 });
 it('binds section offsets in source expression order, including implicit and invalid sections',()=>{
  const before=importCsvRoute(source,options).routeSignals![0];expect(before.sectionIndex).toBe(1);expect(before.clearAspect).toBe(4);
  const implicit=importCsvRoute(source.replace('.SigF 31;1;2;3','.SigF 31;0;2;3'),options).routeSignals![0];expect(implicit.sectionIndex).toBe(0);expect(implicit.clearAspect).toBe(4);
  const invalid=importCsvRoute(source.replace('.SigF 31;1;2;3','.SigF 31;5;2;3'),options).routeSignals![0];expect(invalid.sectionIndex).toBe(5);expect(invalid.clearAspect).toBe(0);
  const previous=importCsvRoute(source.replace('.SigF 31;1;2;3,.Section 0;2;4','.Section 0;2,.SigF 31;-1;2;3'),options).routeSignals![0];expect(previous.sectionIndex).toBe(0);expect(previous.clearAspect).toBe(4);
 });
 it('counts legacy signal-created sections when binding BVE4 platform monitors',()=>{
  const mixed=source.replace('.Section 0;2;4','.Signal -2;label;2;3');
  const route=importCsvRoute(mixed,options);
  expect(route.sourceOperations.sections).toEqual([{positionMeters:50,aspects:[0,4],sourceLine:16}]);
  expect(route.routeSignals!.find(signal=>signal.modelIndex===31)).toMatchObject({sectionIndex:1,clearAspect:4});
  expect(route.routeSignals).toHaveLength(2);
 });
 it('rejects macros, unsupported operational commands and unknown source signal semantics',()=>{
  expect(()=>tokenizeCsvRoute('$Include(path)')).toThrow('unsupported macro');
  const route=importCsvRoute(source+'175,.unknownOperation 21;0;0\n',options);expect(route.report.diagnostics.some(d=>d.code==='UNSUPPORTED_COMMAND'&&d.severity==='error')).toBe(true);
  expect(()=>importCsvRoute(source,{...options,readSignalSource:()=>`[Object]\nStates=red.csv\nStateFunction=pluginState[0]`})).toThrow('Unreviewed animated state expression');
 });
 const actual='reference-content/library/Routes/NYC Subway F Line - v5.0 RC/Route/NYCT-F [v5.0]/SMEE/F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP].csv';
 it.skipIf(!existsSync(actual))('imports the real first three F-line stops and source timer restrictions',()=>{
  const bytes=readFileSync(actual);const route=importCsvRoute(bytes.toString(),{...options,readSignalSource:(name:string)=>readFileSync(path.join('reference-content/library/Routes/NYC Subway F Line - v5.0 RC/Object',name.replace(/\\/g,'/')),'utf8'),sourceFile:actual,sourceSha256:createHash('sha256').update(bytes).digest('hex'),endMeters:2350,service:{...options.service,startMeters:1145,lastStopMeters:2349}});
  expect(route.serviceStops.map(s=>[s.name,s.positionMeters])).toEqual([['Stillwell Av-Coney Island',1145],['West 8th Street - New York Aquarium',1723],['Neptune Avenue',2349]]);
  expect(route.backgroundPath).toBe('8thAve\\Back_Mt.bmp');
  expect(route.objectDefinitions['back:2']).toEqual({path:'8thAve\\Back_Mt.bmp',line:1811});
  expect(route.routeSignals).toHaveLength(11);expect(route.routeSignals?.filter(s=>s.approachTimer).map(s=>[s.positionMeters,s.approachTimer?.distanceMeters,Number(s.approachTimer?.secondsToClear.toFixed(2))])).toEqual([[1297,55,4.53],[1297,55,4.53],[1872,40,4.53]]);
  expect(route.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);expect(route.report.overrides.some(o=>o.id==='nyc-f-missing-null-rail')).toBe(true);
  const context=routes['nyc-f'];
  const extended=importCsvRoute(bytes.toString(),{...options,readSignalSource:(name:string)=>readFileSync(path.join('reference-content/library/Routes/NYC Subway F Line - v5.0 RC/Object',name.replace(/\\/g,'/')),'utf8'),sourceFile:actual,sourceSha256:createHash('sha256').update(bytes).digest('hex'),endMeters:context.end,service:{...options.service,startMeters:context.start,lastStopMeters:context.last}});
  expect(extended.serviceStops).toEqual(route.serviceStops);
  expect(extended.geometry.slice(0,route.geometry.length)).toEqual(route.geometry);
  expect(extended.route.segments.slice(0,route.route.segments.length)).toEqual(route.route.segments);
  expect(extended.geometry.at(-1)?.startMeters).toBe(2600);
  expect(extended.routeSignals?.find(signal=>signal.positionMeters===2351)).toMatchObject({departureStopId:extended.serviceStops.at(-1)!.id});
  const extendedPlacements=new Map(extended.placements.map(placement=>[placement.id,placement]));
  for(const placement of route.placements){
   const continued=extendedPlacements.get(placement.id);
   expect(continued).toBeDefined();
   // The final block now has the next rail point for source pitch interpolation.
   if(placement.positionMeters>=2325){
    expect({...continued,pitchRadians:placement.pitchRadians}).toEqual(placement);
   }else expect(continued).toEqual(placement);
  }
  expect(extended.report.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 });
});

it.skipIf(!existsSync('reference-content/library/Routes/NYC Subway F Line - v5.0 RC'))('compiles every declared full F-line signal model from source content',()=>{
 const root='reference-content/library/Routes/NYC Subway F Line - v5.0 RC';
 const sourceFile=path.join(root,'Route/NYCT-F [v5.0]/SMEE/F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP].csv');
 const parsed=tokenizeCsvRoute(readFileSync(sourceFile,'utf8'));
 const models=Object.values(parsed.signals);
 expect(models.length).toBeGreaterThan(20);
 for(const model of models){
  const file=path.join(root,'Object',model.path.replace(/\\/g,'/'));
  const parts=parseAnimatedParts(readFileSync(file,'utf8'),file);
  expect(compileAnimatedSignalModel(parts)).toHaveLength(parts.length);
 }
});
