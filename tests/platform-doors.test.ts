import { describe,it,expect } from 'vitest';
import { advanceDoorFraction,platformDoorTarget } from '../src/client/platformDoors';
describe('exported platform door presentation',()=>{
 it('follows actual stationary aligned open doors, independently of reference camera',()=>{
  expect(platformDoorTarget({doorsOpen:true,positionMeters:445,speedMps:0},445)).toBe(1);
  expect(platformDoorTarget({doorsOpen:true,positionMeters:451,speedMps:0},445)).toBe(0);
  expect(platformDoorTarget({doorsOpen:true,positionMeters:445,speedMps:1},445)).toBe(0);
  expect(platformDoorTarget({doorsOpen:false,positionMeters:445,speedMps:0},445)).toBe(0);
  expect(platformDoorTarget({doorsOpen:true,positionMeters:NaN,speedMps:0},445)).toBe(0);
 });
 it('clamps non-finite inputs, long frames, and both end stops',()=>{
  expect(advanceDoorFraction(NaN,Infinity,Infinity)).toBe(0);
  expect(advanceDoorFraction(4,1,1)).toBe(1);
  expect(advanceDoorFraction(-1,0,1)).toBe(0);
  let value=0;for(let i=0;i<100;i++)value=advanceDoorFraction(value,1,.016);expect(value).toBe(1);
  for(let i=0;i<100;i++)value=advanceDoorFraction(value,0,.016);expect(value).toBe(0);
  expect(advanceDoorFraction(0,1,100)).toBeLessThan(.06);
 });
});
