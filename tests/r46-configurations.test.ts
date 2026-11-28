import {expect,it} from 'vitest';
import type {ContentLibrary} from '../src/content/library';
import {withCompatibleRemasteredTrains,resolveLibraryLaunch} from '../src/content/library';
import {libraryTrainChoices} from '../src/client/libraryGroups';
import {consolidateR46Configurations,canonicalR46TrainId} from '../tools/content/r46Configurations';
import {applyApprovedTrainRetirements} from '../tools/content/trainRetirements';

const four='train-r46-2014-4-car',eight='train-r46-2014-8-car';
function fixture():ContentLibrary {
 const ids=[four,four+'-56c7cfd45c',four+'-f077817f46',eight,eight+'-56c7cfd45c',eight+'-f077817f46','r46'];
 return {schemaVersion:1,defaultLaunchId:'old-r46',routes:[{id:'route',title:'Route',sourcePath:'source',availability:'supported',familyId:'route',manifestUrl:'/content/routes/route/manifest.json'}],
  trains:ids.flatMap(id=>[false,true].map(remastered=>({id:id+(remastered?'-remastered':''),title:id,sourcePath:id,availability:'supported' as const,familyId:remastered?'r46-remastered':'r46',edition:remastered?'remastered' as const:'original' as const,manifestUrl:`/content/trains/${remastered?'r46-remastered':'r46'}/manifest.json`,...(remastered?{remasterOfTrainIds:[id]}:{})}))),
  launches:ids.map(id=>({id:'old-'+id,routeId:'route',routeFamilyId:'route',trainId:id,trainFamilyId:'r46',title:id,description:'Source service',manifestUrl:'/content/routes/route/manifest.json',routeManifestUrl:'/content/routes/route/manifest.json',trainManifestUrl:'/content/trains/r46/manifest.json',scenarioOverride:{scenario:{id:'scenario',trainId:id,startTimeSeconds:0} as any},stops:['First','Last']}))};
}
it('keeps two lengths per cab edition and every stable service link without changing source input',()=>{
 const source=fixture(),before=structuredClone(source),next=consolidateR46Configurations(source);
 expect(next.trains.map(t=>t.id)).toEqual([four,four+'-remastered',eight,eight+'-remastered']);
 expect(next.trains.map(t=>t.title)).toEqual(['R46 · 4 cars','R46 · 4 cars','R46 · 8 cars','R46 · 8 cars']);
 expect(next.launches.map(l=>l.id)).toEqual(source.launches.map(l=>l.id));expect(next.defaultLaunchId).toBe(source.defaultLaunchId);
 for(const launch of source.launches){const resolved=resolveLibraryLaunch(next,launch.id);expect(resolved.trainId).toBe(canonicalR46TrainId(launch.trainId));expect(resolved.scenarioOverride?.scenario?.trainId).toBe(resolved.trainId);expect(resolved.stops).toEqual(launch.stops);}
 const expanded=withCompatibleRemasteredTrains(next),choices=libraryTrainChoices(expanded,'route');
 expect(choices.map(l=>l.trainId).sort()).toEqual(next.trains.map(t=>t.id).sort());
 expect(next.trains.filter(t=>t.edition==='remastered').map(t=>t.remasterOfTrainIds)).toEqual([[four],[eight]]);
 expect(source).toEqual(before);
});
it('preserves a route pairing that was available only through a duplicate configuration',()=>{
 const source=fixture();source.launches=[source.launches.find(l=>l.trainId===eight+'-56c7cfd45c')!];
 const next=withCompatibleRemasteredTrains(consolidateR46Configurations(source));
 expect(libraryTrainChoices(next,'route').map(l=>l.trainId)).toEqual([four,four+'-remastered']);
});
it('leaves unrelated and source-only catalogs intact until the replacement exists',()=>{
 const source=fixture();source.trains=source.trains.filter(t=>t.id==='r46');source.launches=source.launches.filter(l=>l.trainId==='r46');
 expect(consolidateR46Configurations(source)).toEqual(source);
});
it('retires original formations and historical aliases into the matching remastered length',()=>{
 const source=fixture(),before=structuredClone(source),next=applyApprovedTrainRetirements(source);
 expect(source).toEqual(before);expect(next.trains.map(t=>t.id)).toEqual([four+'-remastered',eight+'-remastered']);
 expect(next.launches.map(l=>l.id)).toEqual(source.launches.map(l=>l.id));expect(next.defaultLaunchId).toBe(source.defaultLaunchId);
 for(const original of source.launches){
  const launch=resolveLibraryLaunch(next,original.id),expected=canonicalR46TrainId(original.trainId)+'-remastered';
  expect(launch).toMatchObject({routeId:original.routeId,trainId:expected,trainFamilyId:'r46-remastered',trainManifestUrl:'/content/trains/r46-remastered/manifest.json',stops:original.stops});
  expect(launch.scenarioOverride?.scenario?.trainId).toBe(expected);
  expect(()=>resolveLibraryLaunch(next,`compatible:${launch.routeId}:${expected}`)).toThrow('unavailable');
 }
 expect(applyApprovedTrainRetirements(next)).toEqual(next);
});
it('does not retire a formation into the other length when its remaster is unavailable',()=>{
 const source=consolidateR46Configurations(fixture());source.trains=source.trains.filter(t=>t.id!==four+'-remastered');
 const next=applyApprovedTrainRetirements(source);
 expect(next.trains.map(t=>t.id)).toEqual([four,eight+'-remastered']);
 expect(next.launches.find(l=>l.trainId===four)).toBeDefined();
});
