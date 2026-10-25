import {describe,it,expect} from 'vitest';
import {stepRouteSignals,type RouteSignalDefinition} from '../src/core/routeSignals';
const signals:RouteSignalDefinition[]=[{id:'timer',positionMeters:1297,clearAspect:4,approachTimer:{distanceMeters:55,secondsToClear:4.53}},{id:'ordinary',positionMeters:1373,clearAspect:4}];
describe('normalized single-player source signals',()=>{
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
