import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {displayName} from '../src/client/displayNames';
import {libraryRouteLabel,libraryVariantLabel} from '../src/client/libraryLabels';
import {libraryFamilies} from '../src/client/libraryGroups';
import type {ContentLibrary} from '../src/content/library';

describe('player-facing imported names',()=>{
 it.each([
  ['Island Line_up.rw','Island Line_up'],
  ['F [CI To 179 - Culver LCL].csv · R46','F [CI To 179 - Culver LCL] · R46'],
  ['North Point.RW · Depot.CsV','North Point · Depot'],
  ['route.csv (1991) · NTT','route (1991) · NTT'],
  ['St. John · 1.5 km · .csville','St. John · 1.5 km · .csville'],
 ])('removes filename formats without losing route information: %s',(source,expected)=>{
  expect(displayName(source)).toBe(expected);
  expect(displayName(displayName(source))).toBe(expected);
 });
 it('cleans every installed catalog label while retaining source metadata and unique F variants',()=>{
  const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
  const before=JSON.stringify(catalog);
  expect(catalog.launches.some(launch=>/\.(?:rw|csv)\b/i.test(launch.title))).toBe(true);
  const labels=[
   ...catalog.routes.map(libraryRouteLabel),
   ...catalog.trains.map(train=>libraryVariantLabel(train)),
   ...libraryFamilies(catalog.routes).map(family=>family.title),
   ...libraryFamilies(catalog.trains).map(family=>family.title),
   ...catalog.launches.map(launch=>displayName(launch.title)),
  ];
  for(const label of labels)expect(label).not.toMatch(/\.(?:rw|csv)\b/i);
  expect(JSON.stringify(catalog)).toBe(before);
 });
});
