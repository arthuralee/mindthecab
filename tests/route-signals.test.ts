import {describe,it,expect} from 'vitest';
import {stepRouteSignals,type RouteSignalDefinition} from '../src/core/routeSignals';
const signals:RouteSignalDefinition[]=[{id:'timer',positionMeters:1297,clearAspect:4,approachTimer:{distanceMeters:55,secondsToClear:4.53}},{id:'ordinary',positionMeters:1373,clearAspect:4}];
describe('normalized single-player source signals',()=>{
 it('selects sparse BVE4 aspects with native upper-bound selection and station red holds',()=>{
  const signal:RouteSignalDefinition={id:'bve4',positionMeters:100,clearAspect:4,modelParts:[{rule:{kind:'aspect',aspects:[0,4,5]},stateCount:3}]};
  expect(stepRouteSignals([signal],{},0,0).signals[0]).toMatchObject({sourceAspect:4,visualState:1,aspect:'clear'});
  expect(stepRouteSignals([signal],{},0,0,0,new Set(['bve4'])).signals[0]).toMatchObject({sourceAspect:0,visualState:0,aspect:'stop'});
  expect(stepRouteSignals([{...signal,clearAspect:2}],{},0,0).signals[0].visualState).toBe(1);
 });
 it('holds timed source signal red until native rounded state becomes clear',()=>{
  let result=stepRouteSignals(signals,{},1241,100);expect(result.next?.aspect).toBe('stop');expect(result.timers.timer).toBe(0);
  for(let i=0;i<271;i++)result=stepRouteSignals(signals,result.timers,1242,1/60);
  expect(result.next?.aspect).toBe('stop');
  result=stepRouteSignals(signals,result.timers,1242,1/60);expect(result.next?.aspect).toBe('clear');expect(result.next?.visualState).toBe(2);expect(result.next?.sourceAspect).toBe(4);
 });
 it('resets on leaving the approach interval and never consumes wall-clock pause time',()=>{
  const first=stepRouteSignals(signals,{},1250,2);
  expect(stepRouteSignals(signals,first.timers,1250,0).timers).toEqual(first.timers);
  expect(stepRouteSignals(signals,first.timers,1200,1).timers.timer).toBe(0);
 });
 it('keeps ordinary single-player ahead sections clear and selects nearest upcoming signal',()=>{
  const state=stepRouteSignals(signals,{},1300,0);expect(state.next?.id).toBe('ordinary');expect(state.next?.aspect).toBe('clear');
  expect(stepRouteSignals(signals,{},1400,0).next).toBeUndefined();
 });
 it('rejects malformed timers and nonfinite clock inputs',()=>{
  expect(()=>stepRouteSignals([{...signals[0],approachTimer:{distanceMeters:55,secondsToClear:0}}],{},0,1)).toThrow('Invalid normalized');
  expect(()=>stepRouteSignals(signals,{},0,NaN)).toThrow('Invalid normalized');
 });
});

describe('source-derived multihead signal rules',()=>{
 const model:RouteSignalDefinition={id:'source',positionMeters:100,clearAspect:4,modelParts:[
  {rule:{kind:'approach',distanceMeters:60,ratePerSecond:.5/1.49,maximum:2},stateCount:3},
  {rule:{kind:'section',divisor:4},stateCount:2},
  {rule:{kind:'repeat',ratePerSecond:.95,modulus:2},stateCount:2},
 ]};
 it('preserves intermediate yellow and timed green states with independent repeating heads',()=>{
  const yellow=stepRouteSignals([model],{},40,1.5,0).signals[0];
  expect(yellow.partStates).toEqual([1,1,0]);expect(yellow.aspect).toBe('stop');
  const green=stepRouteSignals([model],{},40,4.47,1.5).signals[0];
  expect(green.partStates).toEqual([2,1,1]);expect(green.aspect).toBe('clear');expect(green.visualState).toBe(11);
 });
 it('resets timer during station hold, then starts the approach release',()=>{
  const hold=stepRouteSignals([model],{source:4},40,2,0,new Set(['source']));
  expect(hold.timers.source).toBe(0);expect(hold.signals[0].partStates).toEqual([0,0,0]);
  expect(stepRouteSignals([model],hold.timers,40,1).signals[0].aspect).toBe('stop');
 });
});
