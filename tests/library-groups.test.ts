import {expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import type {ContentLibrary, LibraryItem} from '../src/content/library';
import {libraryFamilies, selectLibraryRoute} from '../src/client/libraryGroups';
const item = (id:string, familyId=id, baseFamilyId=familyId):LibraryItem => ({id,familyId,baseFamilyId,title:id,familyTitle:baseFamilyId,sourcePath:id,availability:'supported'});
it('combines original and remastered editions while retaining all service and configuration identities',()=>{
 const catalog:ContentLibrary={schemaVersion:1,defaultLaunchId:'remaster',routes:[item('r1','r'),item('r2','r'),{...item('remastered','r-remastered','r'),edition:'remastered'}],trains:[item('t1','t'),item('t2','t')],launches:[['original','r1','t1'],['variant','r2','t1'],['other','r2','t2'],['remaster','remastered','t2']].map(([id,routeId,trainId])=>({id,routeId,trainId,title:id,description:'',manifestUrl:'/content/test/manifest.json'}))};
 expect(libraryFamilies(catalog.routes)).toHaveLength(1);
 expect(libraryFamilies(catalog.trains)).toHaveLength(1);
 expect(selectLibraryRoute(catalog,['r1','r2','remastered'])?.id).toBe('remaster');
 expect(selectLibraryRoute(catalog,['r2'],catalog.launches[0])?.id).toBe('variant');
 expect(selectLibraryRoute(catalog,['r1','r2'],catalog.launches[3])?.id).toBe('other');
 expect(selectLibraryRoute(catalog,['remastered'],catalog.launches[0])?.id).toBe('remaster');
});
it('keeps schema-one catalogs selectable without family metadata',()=>{
 const old={id:'old',title:'Old route',sourcePath:'source',availability:'supported'} as LibraryItem;
 expect(libraryFamilies([old])).toEqual([{id:'old',title:'Old route',items:[old]}]);
});
it('puts the default route family first while preserving the remaining catalog order',()=>{
 const items=[item('other-a'),item('other-b'),item('island-full','island-remastered','island'),item('island-original','island')];
 const groups=libraryFamilies(items,'island-full');
 expect(groups.map(group=>group.id)).toEqual(['island','other-a','other-b']);
 expect(groups[0].items.map(route=>route.id)).toEqual(['island-full','island-original']);
 expect(libraryFamilies(items,'missing').map(group=>group.id)).toEqual(['other-a','other-b','island']);
 expect(items.map(route=>route.id)).toEqual(['other-a','other-b','island-full','island-original']);
});
it('makes every saved catalog launch reachable through its family and service variant',()=>{
 const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
 expect(catalog.launches.length).toBeGreaterThan(0);
 const groups=libraryFamilies(catalog.routes);
 expect(new Set(groups.map(group=>group.id)).size).toBe(groups.length);
 for(const route of catalog.routes)expect(groups.filter(group=>group.items.some(item=>item.id===route.id))).toHaveLength(1);
 for(const launch of catalog.launches){
  const group=groups.find(group=>group.items.some(item=>item.id===launch.routeId));
  expect(group,launch.id).toBeDefined();
  expect(selectLibraryRoute(catalog,[launch.routeId],launch)?.id).toBe(launch.id);
  expect(catalog.trains.some(train=>train.id===launch.trainId),launch.id).toBe(true);
 }
});
