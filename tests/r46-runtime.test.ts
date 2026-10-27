import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseTrainDat } from '../src/import/train';
import { applyExtensionsFormation } from '../src/import/formation';
import { parsePanel2Cfg, bindPanelImages, panelImagePaths } from '../src/import/panel2';
import { createService } from '../src/core/service';
import type { RouteDefinition } from '../src/core/contracts';
import type { ImportedStop } from '../src/content/imported';
const root='reference-content/library/Trains/R46 2014 (8 Car)/';
const available=existsSync(root+'train.dat');
const source=available ? readFileSync(root+'train.dat','utf8') : '';

const train=available ? applyExtensionsFormation(parseTrainDat(source,'R46/train.dat',{id:'r46',name:'R46'},{cabSectionAlias:true}),readFileSync(root+'extensions.cfg','utf8'),8) : null!;
const stop:ImportedStop={id:'origin',name:'Origin',positionMeters:10,arrivalSeconds:0,departureSeconds:30,dwellSeconds:30,doorSide:'left',sourceLine:1,departureAssetId:'cue',departureSoundDurationSeconds:6};
const route:RouteDefinition={schemaVersion:1,id:'test',name:'Test',speedLimitMps:30,segments:[{id:'flat',lengthMeters:1000,curvaturePerMeter:0,gradient:0}],stations:[{id:stop.id,name:stop.name,stopPositionMeters:10,platformSide:'left',dwellSeconds:30}]};
function sim(extra={}) {return createService(route,train,{startPositionMeters:10,stops:[stop,{...stop,id:'end',positionMeters:900}],...extra});}
function ticks(s:ReturnType<typeof sim>,n:number){const events=[];for(let i=0;i<n;i++){s.step();events.push(...s.drainEvents());}return events;}
describe.skipIf(!available)('normalized R46 source compatibility',()=>{
 it('retains declared physics units while deriving native formation extent',()=>{
  expect(train.car.motorCars).toBe(24);expect(train.definition.massKg).toBe(984000);
  expect(train.formation?.physicalCarCount).toBe(8);expect(train.formation?.lengthMeters).toBeCloseTo(178.74,8);
  expect(train.brake.type).toBe(0);expect(train.definition.maxBrakeNotch).toBe(5);
  expect(train.cockpit).toEqual({xMeters:.3,yMeters:2.7,zMeters:-.812});
  expect(parseTrainDat(source).cockpit).toEqual({xMeters:0,yMeters:0,zMeters:0});
 });
 it('normalizes source cab images and supported instruments without plugin expressions',()=>{
  const panel=parsePanel2Cfg(readFileSync(root+'Panel2.cfg','utf8'));
  expect(panel.cab?.viewport).toEqual({width:1280,height:720});
  expect(panel.cab?.elements.some(e=>e.type==='needle')).toBe(true);
  expect(panel.cab?.limitations.join(' ')).toMatch(/plugin|unsupported/i);
  const paths=panelImagePaths(panel);expect(paths.length).toBeGreaterThan(5);
  const bound=bindPanelImages(panel,p=>'asset:'+p);expect(bound.cab?.elements.every(e=>e.image.assetId.startsWith('asset:'))).toBe(true);
  expect(JSON.stringify(bound.cab?.elements)).not.toMatch(/ats199|StateFunction/i);
 });
 it('holds a station exit until boarding and doors permit departure',()=>{
  const s=sim({routeSignals:[{id:'exit',positionMeters:20,clearAspect:4,departureStopId:'origin'}]});
  expect(s.state.routeSignals?.[0].aspect).toBe('stop');ticks(s,1801);
  expect(s.state.routeSignals?.[0].aspect).toBe('stop');s.dispatch({type:'toggleDoors'});ticks(s,1);
  expect(s.state.routeSignals?.[0].aspect).toBe('clear');
 });
 it('emits a source arrival cue once per stop and again after reset',()=>{
  const s=sim({stops:[{...stop,arrivalAssetId:'arrival'},{...stop,id:'end',positionMeters:900,arrivalAssetId:'end-arrival'}]});
  expect(ticks(s,1).filter(e=>e.type==='arrivalCue').map(e=>e.assetId)).toEqual(['arrival']);
  expect(ticks(s,100).filter(e=>e.type==='arrivalCue')).toHaveLength(0);
  s.reset();expect(ticks(s,1).filter(e=>e.type==='arrivalCue').map(e=>e.assetId)).toEqual(['arrival']);
 });
 it('does not emit an arrival cue when the selected train starts moving',()=>{const s=sim({initialSpeedMps:10,stops:[{...stop,arrivalAssetId:'arrival'},{...stop,id:'end',positionMeters:900}]});expect(ticks(s,1).filter(e=>e.type==='arrivalCue')).toHaveLength(0);});
 it('emits the source predeparture cue once and resets its ledger',()=>{
  const s=sim();expect(ticks(s,1439).filter(e=>e.type==='departureCue')).toHaveLength(0);
  expect(ticks(s,5).filter(e=>e.type==='departureCue')).toHaveLength(1);
  expect(ticks(s,100).filter(e=>e.type==='departureCue')).toHaveLength(0);
  s.reset();expect(ticks(s,1444).filter(e=>e.type==='departureCue')).toHaveLength(1);
 });
 it('does not announce departure while closed doors prevent the required dwell',()=>{
  const s=sim({initialSpeedMps:0});expect(ticks(s,2400).filter(e=>e.type==='departureCue')).toHaveLength(0);
 });
 it('intervenes when crossing an uncleared approach timer',()=>{
  const s=sim({signalEnforcement:true,initialSpeedMps:10,routeSignals:[{id:'timer',positionMeters:11,clearAspect:4,approachTimer:{distanceMeters:55,secondsToClear:4.53}}]});
  const events=ticks(s,20);expect(events.some(e=>e.type==='intervention')).toBe(true);expect(s.state.emergencyBrake).toBe(true);
 });
 it('straight-air pressure responds to service release and emergency application',()=>{
  const s=sim({initialSpeedMps:10});s.dispatch({type:'setBrake',notch:0});ticks(s,180);
  const released=s.state.brakeCylinderPressurePa;expect(released).toBeLessThan(10000);
  s.dispatch({type:'emergency',active:true});ticks(s,180);expect(s.state.brakeCylinderPressurePa).toBeGreaterThan(released);
  expect(s.state.brakePipePressurePa).toBeLessThan(train.brake.brakePipeNormalPressurePa!);
 });
});
