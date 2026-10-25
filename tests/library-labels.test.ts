import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {isShortenedTestRoute, libraryRouteLabel, libraryVariantLabel} from '../src/client/libraryLabels';
import type {ContentLibrary,LibraryItem} from '../src/content/library';
it('keeps source operation, formation family, start and year visible for all full F variants',()=>{
 const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
 const routes=catalog.routes.filter(route=>route.id.startsWith('route-')&&/\/Route\/NYCT-F/.test(route.sourcePath));
 expect(routes).toHaveLength(36);
 const labels=routes.map(libraryRouteLabel);expect(new Set(labels).size).toBe(36);
 for(const [index,route]of routes.entries()){
  expect(labels[index]).toMatch(/Culver (?:LCL|EXP)/);expect(labels[index]).toMatch(/NTT|SMEE/);
  if(route.sourcePath.includes('(1991)'))expect(labels[index]).toContain('1991');
  if(route.sourcePath.includes('Starting at Kings Highway'))expect(labels[index]).toContain('KH To 179');
 }
 expect(routes.map(libraryRouteLabel)).toEqual(labels);
});
it('preserves curated compact labels and full generic bulk titles',()=>{
 const route={id:'nyc-f',title:'NYC Subway F · Coney Island → Neptune Avenue',sourcePath:'source',availability:'experimental'} as LibraryItem;
 expect(libraryRouteLabel(route)).toBe('NYC Subway F');
 expect(libraryRouteLabel({...route,id:'route-example',title:'Island Line · Quarry Bay bound'})).toBe('Island Line · Quarry Bay bound');
});

it('marks remastered variants without repeating the edition in their names',()=>{
 const item={id:'island-line-remastered',title:'Island Line — Remastered · Sheung Wan → Admiralty',sourcePath:'source',availability:'supported',edition:'remastered'} as LibraryItem;
 expect(libraryVariantLabel(item,libraryRouteLabel(item))).toBe('[Remastered] Island Line');
 expect(libraryVariantLabel({...item,title:'MTR A246 — Remastered cab'})).toBe('[Remastered] MTR A246 cab');
 expect(libraryVariantLabel({...item,id:'original',title:'Full source',edition:'original'})).toBe('Full source');
});


it('marks only the saved shortened checkpoints, including remastered copies',()=>{
 const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
 expect(catalog.routes.filter(isShortenedTestRoute).map(route=>route.id).sort()).toEqual([
  'island-line','island-line-remastered','nyc-f','nyc-f-remastered','tsuen-wan',
 ]);
});
it('uses explicit coverage metadata and never mistakes short source services or partial artwork for truncation',()=>{
 const source={id:'route-short',title:'Depot service',sourcePath:'source',availability:'supported'} as LibraryItem;
 expect(isShortenedTestRoute(source)).toBe(false);
 expect(isShortenedTestRoute({...source,presentation:{badge:'Partial remaster · candidate'}})).toBe(false);
 expect(isShortenedTestRoute({...source,presentation:{shortenedForTesting:true}})).toBe(true);
 expect(isShortenedTestRoute({...source,id:'island-line',presentation:{shortenedForTesting:false}})).toBe(false);
});
