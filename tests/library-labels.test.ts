import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {isShortenedTestRoute, libraryRouteLabel, libraryVariantLabel} from '../src/client/libraryLabels';
import type {ContentLibrary,LibraryItem} from '../src/content/library';
it('keeps operation, announcement style, start and year visible for all full F variants',()=>{
 const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
 const routes=catalog.routes.filter(route=>route.id.startsWith('route-')&&/\/Route\/NYCT-F/.test(route.sourcePath));
 expect(routes.length).toBeGreaterThan(0);
 const before=JSON.stringify(routes);
 const labels=routes.map(route=>libraryVariantLabel(route,libraryRouteLabel(route)));expect(new Set(labels).size).toBe(routes.length);
 for(const [index,route]of routes.entries()){
  const compact = (/Culver LCL - /.test(route.sourcePath) && /Hillside LCL/.test(route.sourcePath)) || (/Culver EXP - /.test(route.sourcePath) && !/Hillside LCL/.test(route.sourcePath));
  expect(labels[index]).toMatch(compact ? / · (?:Local|Express) · / : /Culver (?:Local|Express)/);
  expect(labels[index]).toContain('→ 179th Street');
  expect(labels[index]).toContain(route.sourcePath.includes('/NTT/')?'Automatic announcements':'Manual announcements');
  expect(labels[index]).not.toMatch(/\b(?:NTT|SMEE|CI|KH|LCL|EXP)\b/);
  if(route.sourcePath.includes('(1991)')){
   expect(labels[index]).toContain('1991');
   expect(labels[index]).toContain(compact ? 'via 53rd Street' : 'Sixth Avenue / 53rd Street Local');
  }
  expect(labels[index]).toContain(route.sourcePath.includes('Starting at Kings Highway')?'Kings Highway':'Coney Island–Stillwell Avenue');
  if(route.sourcePath.includes('Culver LCL & EXP'))expect(labels[index]).toContain('Culver Local then Express');
  if(route.sourcePath.includes('Hillside LCL')&&!compact)expect(labels[index]).toContain('Hillside Local');
 }
 expect(routes.map(route=>libraryVariantLabel(route,libraryRouteLabel(route)))).toEqual(labels);
 expect(JSON.stringify(routes)).toBe(before);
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
  'nyc-f','nyc-f-remastered','tsuen-wan',
 ].filter(id=>catalog.routes.some(route=>route.id===id)));
});
it('uses explicit coverage metadata and never mistakes short source services or partial artwork for truncation',()=>{
 const source={id:'route-short',title:'Depot service',sourcePath:'source',availability:'supported'} as LibraryItem;
 expect(isShortenedTestRoute(source)).toBe(false);
 expect(isShortenedTestRoute({...source,presentation:{badge:'Partial remaster · candidate'}})).toBe(false);
 expect(isShortenedTestRoute({...source,presentation:{shortenedForTesting:true}})).toBe(true);
 expect(isShortenedTestRoute({...source,id:'island-line',presentation:{shortenedForTesting:false}})).toBe(false);
});
