import { describe, it, expect } from 'vitest';
import { savedCabControlValue, savedCabValue, validateSavedCabControls } from '../src/client/savedCabControls';
import type { CabState } from '../src/client/cab';
import type { SavedCabControl } from '../src/content/remastered';
const state:CabState={speedMps:20,doorsOpen:true,doorSide:'left',powerNotch:3,brakeNotch:0,emergencyBrake:false,brakeCylinderPressurePa:0,mainReservoirPressurePa:700000,brakePipePressurePa:550000,straightAirPipePressurePa:250000};
describe('source-calibrated saved cab controls',()=>{
 it('uses source MPH digits and individual door sides',()=>{
  expect(savedCabValue({kind:'speed',unit:'mph',digit:1},state,5)).toBe(4);
  expect(savedCabValue({kind:'speed',unit:'mph',digit:0},state,5)).toBe(4);
  expect(savedCabValue({kind:'doors',state:'left-open'},state,5)).toBe(1);
  expect(savedCabValue({kind:'doors',state:'right-open'},state,5)).toBe(0);
  expect(savedCabValue({kind:'doors',state:'closed'},{...state,doorsOpen:false},5)).toBe(1);
 });
 it('keeps brake precedence and the source five-notch emergency detent',()=>{
  expect(savedCabValue({kind:'controller'},state,5)).toBe(3);
  expect(savedCabValue({kind:'controller'},{...state,brakeNotch:5},5)).toBe(-5);
  expect(savedCabValue({kind:'controller'},{...state,emergencyBrake:true},5)).toBe(-6);
 });
 it('uses exact source pressure units, offset and sweep without substituting cylinder pressure',()=>{
  const control:SavedCabControl={kind:'rotation',node:'needle',subject:{kind:'pressure',circuit:'brake-pipe'},axis:'z',minimum:34.4738,maximum:1103.16,initialRadians:1.9722220547535922,finalRadians:-Math.PI*2};
  expect(savedCabControlValue(control,state,5)).toBeCloseTo(1.9722220547535922+(-Math.PI*2-1.9722220547535922)*(550-34.4738)/(1103.16-34.4738),12);
  expect(savedCabControlValue({...control,subject:{kind:'pressure',circuit:'straight-air-pipe'}},state,5)).not.toBe(savedCabControlValue(control,state,5));
 });
 it('rejects missing nodes and invalid calibration before rendering',()=>{
  const control:SavedCabControl={kind:'rotation',node:'needle',subject:{kind:'speed',unit:'mph'},axis:'z',minimum:0,maximum:0,initialRadians:0,finalRadians:1};
  expect(()=>validateSavedCabControls([control],new Set())).toThrow(/Missing/);
  expect(()=>validateSavedCabControls([control],new Set(['needle']))).toThrow(/range/);
 });
});
