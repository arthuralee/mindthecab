import {expect,it} from 'vitest';
import {importRwRoute} from '../src/import/route';
import {buildSourceStops,parseSourceTime} from '../src/import/timetable';
const options={sourceFile:'Routes/Long Route.rw',sourceSha256:'abcdef0123456789',encoding:'utf-8'};
it('imports the full declared route and every player stop with genuine source times over midnight',()=>{
 const route=importRwRoute('[Railway]\n0 @station(Origin,23.5900,23.5915)\n10 @stop(0)\n2000 @station(Pass,P,)\n2010 @stop(0)\n4000 @station(Middle,00.0100,00.0115)\n4010 @stop(0)\n6000 @station(Terminal,00.0400,T)\n6010 @stop(0)\n7000 @pitch(5)',options);
 expect(route.geometry.at(-1)!.startMeters+25).toBe(7025);
 expect(route.serviceStops.map(s=>s.name)).toEqual(['Origin','Middle','Terminal']);
 expect(route.serviceStops.map(s=>s.arrivalSeconds)).toEqual([0,120,300]);
 expect(route.serviceStops.map(s=>s.departureSeconds)).toEqual([15,135,315]);
 expect(route.scenario.startPositionMeters).toBe(10);
 expect(route.scenario.destinationStationId).toBe(route.serviceStops.at(-1)!.id);
 expect(route.route.name).toBe('Long Route');
 expect(route.serviceStops.every(s=>s.doorSide==='both')).toBe(true);
});
it('supplies distance-based monotonic targets for any number of untimed stops, with repair evidence',()=>{
 const source='[Railway]\n'+Array.from({length:12},(_,i)=>`${i*1000} @station(Station ${i},,)\n${i*1000+5} @stop(0)`).join('\n');
 const route=importRwRoute(source,options);
 expect(route.serviceStops).toHaveLength(12);
 for(let i=1;i<12;i++)expect(route.serviceStops[i].arrivalSeconds).toBeGreaterThan(route.serviceStops[i-1].departureSeconds);
 expect(route.report.diagnostics.filter(d=>d.code==='TIMETABLE_REPAIR')).toHaveLength(24);
 expect(route.geometry.at(-1)!.startMeters).toBe(11000);
});
it('honors explicit selected bounds without trimming unselected source geometry',()=>{
 const route=importRwRoute('[Railway]\n0 @station(A,,)\n10 @stop(0)\n5000 @station(B,,)\n5010 @stop(0)\n9000 @pitch(0)',{...options,service:{id:'selected',title:'selected',routeId:'route',routeName:'route',trainId:'train',startMeters:5000,lastStopMeters:6000}});
 expect(route.serviceStops.map(s=>s.name)).toEqual(['B']);expect(route.geometry.at(-1)!.startMeters).toBe(9000);
});
it('reads BVE clock time fields',()=>{expect(parseSourceTime('12.3456')).toBe(45296);expect(parseSourceTime('S:12.3456')).toBe(45296);expect(parseSourceTime('T')).toBeUndefined();});
it('preserves bare final chainage beyond the last command',()=>{
 const full=importRwRoute('[Railway]\n0 @station(A,,)\n5 @stop(0)\n12000',options);
 expect(full.geometry.at(-1)!.startMeters).toBe(12000);
});

it('uses native CSV named doors, blank both doors, zero none and skips dummy station markers',()=>{
 const stops=buildSourceStops(['','L','R','B','0'].flatMap((side,i)=>[{name:'sta',args:[`Stop ${i}`,'','','',side],distanceMeters:i*100,line:i*2+1},{name:'stop',args:['0'],distanceMeters:i*100+5,line:i*2+2}]),0,1000,()=>{});
 expect(stops.map(s=>s.doorSide)).toEqual(['both','left','right','both','none']);
});

it('drives all twelve normalized stops to completion through ordinary service controls',async()=>{
 const {createService}=await import('../src/core/service');
 const {serviceDrivingCommands}=await import('../src/core/serviceReplay');
 const {parseTrainDat}=await import('../src/import/train');
 const {a246Characteristics}=await import('./fixtures/a246-characteristics');
 const source='[Railway]\n'+Array.from({length:12},(_,i)=>`${i*500} @station(Station ${i},,)\n${i*500+5} @stop(0)`).join('\n')+'\n6000';
 const route=importRwRoute(source,options),train=parseTrainDat(a246Characteristics);
 const config={startPositionMeters:route.scenario.startPositionMeters,stops:route.serviceStops};
 const sim=createService(route.route,train,config);
 for(let tick=0;tick<120000&&sim.state.phase!=='completed';tick++){
  for(const command of serviceDrivingCommands(sim.state,train,config))sim.dispatch(command);
  sim.step();sim.drainEvents();
 }
 expect(sim.state.phase).toBe('completed');
 expect(sim.state.completedStopIds).toEqual(route.serviceStops.map(s=>s.id));
 expect(sim.state.speedMps).toBe(0);
});
it('repairs late source clock conflicts with a positive distance-based trip instead of zero-duration travel',()=>{
 const route=importRwRoute('[Railway]\n0 @station(A,10.0000,10.0015)\n5 @stop(0)\n1000 @station(B,,)\n1005 @stop(0)\n3000 @station(C,10.0030,10.0040)\n3005 @stop(0)',options);
 expect(route.serviceStops[2].arrivalSeconds).toBeGreaterThan(route.serviceStops[1].departureSeconds);
 expect(route.serviceStops[2].arrivalSeconds-route.serviceStops[1].departureSeconds).toBe(200);
 expect(route.serviceStops[2].departureSeconds).toBeGreaterThan(route.serviceStops[2].arrivalSeconds);
 expect(route.report.diagnostics.some(d=>d.message.includes('distance-based target'))).toBe(true);
});
