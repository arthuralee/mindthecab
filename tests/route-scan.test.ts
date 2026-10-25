import {describe,it,expect} from 'vitest';
import {RouteScan,routeScanUrl} from '../src/client/routeScan';
describe('internal camera scan transport',()=>{
 it('holds on unfinished scenery, then advances only from the last rendered position',()=>{
  const scan=new RouteScan(0,7900);scan.toggle();scan.frame(.1);expect(scan.positionMeters).toBe(0);
  scan.rendered(true);scan.frame(.1);expect(scan.positionMeters).toBe(10);scan.frame(.1);expect(scan.positionMeters).toBe(10);
  scan.rendered(false);scan.frame(.1);expect(scan.positionMeters).toBe(10);
  scan.rendered(true);scan.frame(.1);expect(scan.positionMeters).toBe(20);
 });
 it('bounds stalled-frame movement, stops at each endpoint, and rewinds only on explicit play',()=>{
  const scan=new RouteScan(0,100,90);scan.metersPerSecond=500;scan.rendered(true);scan.toggle();scan.frame(5);expect(scan.positionMeters).toBe(100);expect(scan.playing).toBe(false);
  scan.toggle();expect(scan.positionMeters).toBe(0);expect(scan.playing).toBe(true);scan.rendered(true);scan.frame(5);expect(scan.positionMeters).toBe(25);
  scan.direction=-1;scan.rendered(true);scan.frame(5);expect(scan.positionMeters).toBe(0);expect(scan.playing).toBe(false);
 });
 it('pauses in a hidden tab without advancing or catching up on return',()=>{
  const scan=new RouteScan(0,7900,3000);scan.rendered(true);scan.toggle();scan.frame(30,false);expect(scan.positionMeters).toBe(3000);expect(scan.playing).toBe(false);scan.frame(.1,true);expect(scan.positionMeters).toBe(3000);
 });
 it('seeks and selects stations within source bounds, ignoring invalid inputs',()=>{
  const scan=new RouteScan(100,1000,NaN),stops=[{positionMeters:900},{positionMeters:250},{positionMeters:0},{positionMeters:500}];
  expect(scan.positionMeters).toBe(100);scan.seek(Infinity);expect(scan.positionMeters).toBe(100);
  scan.station(stops,1);expect(scan.positionMeters).toBe(250);scan.station(stops,1);expect(scan.positionMeters).toBe(500);scan.station(stops,-1);expect(scan.positionMeters).toBe(250);
  scan.seek(5000);expect(scan.positionMeters).toBe(1000);scan.station(stops,1);expect(scan.positionMeters).toBe(1000);scan.seek(-10);expect(scan.positionMeters).toBe(100);
 });
 it('bookmarks the selected service and exact view settings without auto-starting a scan',()=>{
  const url=new URL(routeScanUrl('http://localhost/?service=compatible%3Ar%3At&other=value',{positionMeters:3045.37,metersPerSecond:250,direction:-1,cabVisible:true,hudVisible:false}));
  expect(url.searchParams.get('service')).toBe('compatible:r:t');expect(url.searchParams.get('other')).toBe('value');expect(url.searchParams.get('at')).toBe('3045.4');expect(url.searchParams.get('direction')).toBe('-1');expect(url.searchParams.get('cab')).toBe('1');expect(url.searchParams.get('hud')).toBe('0');expect(url.searchParams.get('inspect')).toBe('route');
 });
});
