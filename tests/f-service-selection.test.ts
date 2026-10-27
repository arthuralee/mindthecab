import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import type {ContentLibrary} from '../src/content/library';
import {applyFServiceSelection,F_SERVICE_SELECTION,isRetiredFRoute} from '../tools/content/fServiceSelection';
import {applyApprovedRouteRetirements} from '../tools/content/routeRetirements';
import {resolveLibraryLaunch} from '../src/content/library';

it('keeps only remastered Local/Express patterns with both starts, announcement styles and routings',()=>{
 const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
 const before=JSON.stringify(catalog),next=applyFServiceSelection(catalog),f=next.routes.filter(route=>route.baseFamilyId==='nyc-f');
 expect(f).toHaveLength(12);
 expect(f.every(route=>route.edition==='remastered')).toBe(true);
 for(const route of f){
  expect(route.sourcePath).toMatch(/Culver (?:LCL|EXP) - /);
  expect(route.sourcePath.includes('Culver LCL - ')).toBe(route.sourcePath.includes('Hillside LCL'));
  expect(next.launches.filter(launch=>launch.routeId===route.id)).toEqual(catalog.launches.filter(launch=>launch.routeId===route.id));
 }
 for(const edition of ['remastered']){
  const routes=f.filter(route=>route.edition===edition);
  expect(routes).toHaveLength(12);
  expect(routes.filter(route=>route.sourcePath.includes('/NTT/'))).toHaveLength(4);
  expect(routes.filter(route=>route.sourcePath.includes('/SMEE/'))).toHaveLength(8);
  expect(routes.filter(route=>route.sourcePath.includes('(1991)'))).toHaveLength(4);
  expect(routes.filter(route=>route.sourcePath.includes('Starting at Kings Highway'))).toHaveLength(6);
 }
 expect(next.trains).toEqual(catalog.trains);
 expect(next.routes.filter(route=>route.baseFamilyId!=='nyc-f')).toEqual(catalog.routes.filter(route=>route.baseFamilyId!=='nyc-f'));
 expect(JSON.stringify(catalog)).toBe(before);
 expect(applyFServiceSelection(next)).toBe(next);
});

it('removes every retired pairing, chooses a surviving default and leaves unfamiliar future services alone',()=>{
 const retired=['nyc-f','nyc-f-remastered',...F_SERVICE_SELECTION.retainedSourceIds,...F_SERVICE_SELECTION.retiredSourceIds.flatMap(id=>[id,id+'-remastered'])];
 const survivor=F_SERVICE_SELECTION.preferredRouteId;
 const catalog={schemaVersion:1,defaultLaunchId:'old-0',routes:[...retired,survivor,'future-f-service'].map(id=>({id,title:id,sourcePath:'source',availability:'supported'})),trains:[],launches:[...retired.map((routeId,i)=>({id:'old-'+i,routeId})),{id:'kept',routeId:survivor},{id:'future',routeId:'future-f-service'}]} as unknown as ContentLibrary;
 const before=JSON.stringify(catalog),next=applyApprovedRouteRetirements(catalog);
 expect(next.routes.map(route=>route.id)).toEqual([survivor,'future-f-service']);
 expect(next.launches.map(launch=>launch.id)).toEqual(['kept','future']);
 expect(next.defaultLaunchId).toBe('kept');
 expect(JSON.stringify(catalog)).toBe(before);
 expect(applyApprovedRouteRetirements(next)).toBe(next);
 expect(isRetiredFRoute('future-f-service')).toBe(false);
 expect(()=>resolveLibraryLaunch(next,'old-0')).toThrow();
});
