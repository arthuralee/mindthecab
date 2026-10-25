import {validateAnimatedCab} from '../src/content/cab';
import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {normalizeAnimatedCab,cabMotion} from '../src/import/animatedCab';
import {sourceCabMotion,sourceCabOffset} from '../src/client/sourceCab';
const state={speedMps:10,doorsOpen:false,brakeCylinderPressurePa:280000,mainReservoirPressurePa:750000,powerNotch:2,brakeNotch:0,emergencyBrake:false};
describe('finite source cab bindings',()=>{
 it('normalizes shipped A279 and KTrain cabs with no source expressions in output',()=>{
  for(const folder of ['Kwun Tong Line A279-A262','Tseung Kwan O Line K-Train 25m (A301-302)']){
   const source=readFileSync(`reference-content/library/Trains/${folder}/panel.animated`,'utf8');
   const cab=normalizeAnimatedCab(source,path=>'mesh:'+path);
   expect(cab.parts.length).toBeGreaterThan(3);
   expect(JSON.stringify(cab)).not.toContain('function');
   expect(cab.parts.some(p=>p.rotations.some(r=>r.motion.kind==='linear'&&r.motion.subject==='speed'))).toBe(true);
  }
 });
 it('uses the native front-half-car driver origin and preserves invisible source lamp states',()=>{
  expect(sourceCabOffset({xMeters:1.03,yMeters:2.2,zMeters:.62},22.5)).toEqual([-1.03,-2.2,-11.87]);
  const cab=normalizeAnimatedCab('[object]\nstates=empty.csv,on.csv\nStateFunction=If[rightdoors != 0,1,0]',p=>p==='empty.csv'?null:'on');
  expect(cab.parts[0].states).toEqual([null,'on']);
 });
 it('rejects unbound meshes and malformed runtime motions',()=>{
  const cab=normalizeAnimatedCab('[object]\nstates=body.csv',()=> 'body');
  expect(()=>validateAnimatedCab(cab,{})).toThrow('mesh/state');
  cab.parts[0].rotations=[{axis:[1,0,0],motion:{kind:'constant',value:NaN}}];
  expect(()=>validateAnimatedCab(cab,{body:{kind:'mesh'}})).toThrow('motion');
 });
 it('converts speed in source m/s and source pressure in Pa, rejecting arbitrary scripts',()=>{
  expect(sourceCabMotion(cabMotion('-3.55 + abs[speedometer] * 0.14'),state)).toBeCloseTo(-2.15);
  expect(sourceCabMotion(cabMotion('1.57 + mainReservoir * 0.0000050'),state)).toBeCloseTo(5.32);
  expect(()=>cabMotion('window.alert[1]')).toThrow('Unsupported');
 });
});
