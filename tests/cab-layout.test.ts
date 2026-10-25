import {describe,it,expect} from 'vitest';
import {fitCabPlane} from '../src/client/cabLayout';
describe('source cab projection',()=>{
 it('keeps every legacy instrument inside a wide desktop viewport',()=>{
  expect(fitCabPlane(1280,720,480,480)).toEqual({width:720,height:720});
 });
 it('retains normalized panel aspect and fits tall and narrow screens',()=>{
  expect(fitCabPlane(390,844,1024,768)).toEqual({width:390,height:292.5});
  expect(fitCabPlane(1280,720,1024,768)).toEqual({width:960,height:720});
 });
});

describe('outpainted width-bottom panels',()=>{
 it.each([[960,720,960,720],[1280,720,1280,960]])('fills %sx%s while retaining the authored lower controls', (viewportWidth,viewportHeight,width,height)=>{
  expect(fitCabPlane(viewportWidth,viewportHeight,1536,1152,'width-bottom')).toEqual({width,height});
  expect(viewportHeight-height).toBeLessThanOrEqual(0);
 });
 it('keeps contain as the legacy default',()=>{
  expect(fitCabPlane(1280,720,1536,1152)).toEqual(fitCabPlane(1280,720,1536,1152,'contain'));
  expect(fitCabPlane(1280,720,1536,1152)).toEqual({width:960,height:720});
 });
});
