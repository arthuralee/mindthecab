import {afterEach,expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import type {ContentLibrary} from '../src/content/library';
import {compatibleLaunchId,resolveLibraryLaunch} from '../src/content/library';
import {applyApprovedTrainRetirements} from '../tools/content/trainRetirements';
import {aggregateFamilyContent} from '../tools/content/families';
import {mergeBulkCatalog} from '../tools/bulk/catalog';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function catalog():ContentLibrary{return {schemaVersion:1,defaultLaunchId:'original-link',
 routes:[{id:'route',familyId:'route',title:'Route',sourcePath:'route',availability:'supported',manifestUrl:'/content/routes/route/manifest.json'}],
 trains:[
  {id:'a246',familyId:'a246',title:'Original',sourcePath:'source',availability:'supported',manifestUrl:'/content/trains/a246/manifest.json'},
  {id:'a246-remastered',familyId:'a246-remastered',title:'Remaster',sourcePath:'saved',availability:'supported',edition:'remastered',manifestUrl:'/content/trains/a246-remastered/manifest.json',remasterOfTrainIds:['a246','train-island-line-a246']},
 ],launches:[{id:'original-link',routeId:'route',routeFamilyId:'route',trainId:'a246',trainFamilyId:'a246',title:'Original',description:'Source 2D cab.',manifestUrl:'/content/routes/route/manifest.json',routeManifestUrl:'/content/routes/route/manifest.json',trainManifestUrl:'/content/trains/a246/manifest.json',stops:['First','Last'],distanceMeters:200}]};}
it('retires both configurations without changing route fields or stable service links',()=>{
 const source=catalog();source.trains.push({...source.trains[0],id:'train-island-line-a246'});
 source.launches.push({...source.launches[0],id:'full-route-link',trainId:'train-island-line-a246'});
 const before=JSON.stringify(source),result=applyApprovedTrainRetirements(source);
 expect(JSON.stringify(source)).toBe(before);
 expect(result.trains.map(train=>train.id)).toEqual(['a246-remastered']);
 expect(result.defaultLaunchId).toBe('original-link');
 for(const launch of result.launches){expect(launch).toMatchObject({trainId:'a246-remastered',routeId:'route',stops:['First','Last'],distanceMeters:200,trainManifestUrl:'/content/trains/a246-remastered/manifest.json'});}
 expect(applyApprovedTrainRetirements(result)).toEqual(result);
 expect(resolveLibraryLaunch(result,'original-link').trainId).toBe('a246-remastered');
 expect(resolveLibraryLaunch(result,compatibleLaunchId('route','a246-remastered')).id).toBe('original-link');
 expect(()=>resolveLibraryLaunch(result,compatibleLaunchId('other-route','a246-remastered'))).toThrow('unavailable');
});
it('requires explicit source compatibility and leaves source-only conversion inputs usable',()=>{
 const source=catalog();source.trains[1].remasterOfTrainIds=['a246'];
 expect(()=>applyApprovedTrainRetirements(source)).toThrow('explicitly inherit');
 source.trains.pop();expect(applyApprovedTrainRetirements(source)).toEqual(source);
});
it('keeps only remastered 1973 Stock while preserving all service links, stops and announcement overrides',()=>{
 const source=catalog();source.trains=source.trains.map((t,i)=>({...t,id:i?'train-lt1973-remastered':'train-lt1973',familyId:i?'lt1973-remastered':'lt1973',manifestUrl:`/content/trains/${i?'lt1973-remastered':'lt1973'}/manifest.json`,...(i?{remasterOfTrainIds:['train-lt1973'],presentation:{badge:'Cab remaster · candidate'}}:{})}));
 source.launches=[0,1,2].map(i=>({...source.launches[0],id:'piccadilly-'+i,trainId:'train-lt1973',trainFamilyId:'lt1973',trainManifestUrl:'/content/trains/lt1973/manifest.json',scenarioOverride:{serviceStops:[{id:'knightsbridge',positionMeters:72596,arrivalSeconds:690,departureSeconds:710,dwellSeconds:20,doorSide:'right',name:'Knightsbridge',sourceLine:526,arrivalAssetId:'restored-announcement'}]}}));
 const before=JSON.stringify(source),next=applyApprovedTrainRetirements(source);
 expect(JSON.stringify(source)).toBe(before);expect(next.trains.map(t=>t.id)).toEqual(['train-lt1973-remastered']);expect(next.trains[0].presentation?.badge).toBe('Cab remaster');
 for(const [i,launch]of next.launches.entries()){expect(launch.id).toBe(source.launches[i].id);expect(launch.trainId).toBe('train-lt1973-remastered');expect(launch.scenarioOverride).toEqual(source.launches[i].scenarioOverride);expect(launch.description).toBe('Saved remastered 1973 Stock cab.');}
 expect(applyApprovedTrainRetirements(next)).toEqual(next);
 expect(resolveLibraryLaunch(next,'compatible:route:train-lt1973-remastered').trainId).toBe('train-lt1973-remastered');
});
it('keeps a saved replacement when reimport replaces bulk launches that now use it',()=>{
 const source=applyApprovedTrainRetirements(catalog());source.launches[0].id='bulk-old';
 const bulk={routes:source.routes,trains:[{...catalog().trains[0],id:'train-island-line-a246'}],launches:[{...catalog().launches[0],id:'bulk-new',trainId:'train-island-line-a246'}]};
 const merged=mergeBulkCatalog(source,bulk);
 expect(merged.trains.some(train=>train.id==='a246-remastered')).toBe(true);
 const published=applyApprovedTrainRetirements(merged);
 expect(published.trains.map(train=>train.id)).toEqual(['a246-remastered']);
 expect(published.launches[0].trainId).toBe('a246-remastered');
});
it('retires the original C341 and preserves legacy and compatible links through reimport',()=>{
 const source=catalog();source.trains=source.trains.map((t,i)=>({...t,id:i?'train-trt-c341-remastered':'train-trt-c341',familyId:i?'trt-c341-remastered':'train-trt-c341',manifestUrl:`/content/trains/${i?'trt-c341-remastered':'train-trt-c341'}/manifest.json`,...(i?{remasterOfTrainIds:['train-trt-c341'],presentation:{badge:'Cab remaster · candidate'}}:{})}));
 source.launches[0]={...source.launches[0],trainId:'train-trt-c341',trainFamilyId:'train-trt-c341',trainManifestUrl:source.trains[0].manifestUrl,scenarioOverride:{scenario:{schemaVersion:1,id:'service',routeId:'route',trainId:'train-trt-c341',startPositionMeters:0,destinationStationId:'last'}}};
 const next=applyApprovedTrainRetirements(source);expect(next.trains.map(t=>t.id)).toEqual(['train-trt-c341-remastered']);expect(next.trains[0].presentation?.badge).toBe('Cab remaster · candidate');
 expect(next.launches[0]).toMatchObject({id:'original-link',routeId:'route',stops:['First','Last'],trainId:'train-trt-c341-remastered',scenarioOverride:{scenario:{trainId:'train-trt-c341-remastered'}}});
 for(const id of ['original-link',compatibleLaunchId('route','train-trt-c341-remastered')])expect(resolveLibraryLaunch(next,id).trainId).toBe('train-trt-c341-remastered');
 const reimport=mergeBulkCatalog(next,{routes:source.routes,trains:[source.trains[0]],launches:[source.launches[0]]},true);expect(applyApprovedTrainRetirements(reimport)).toEqual(next);
 expect(applyApprovedTrainRetirements(next)).toEqual(next);
});
it('omits the retired family during deterministic family packaging',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'train-retirement-')),out=mkdtempSync(path.join(tmpdir(),'train-retirement-out-'));roots.push(root,out);
 const c=catalog();c.routes=[];c.launches=[];c.defaultLaunchId='';
 mkdirSync(path.join(root,'content/routes'),{recursive:true});
 for(const item of c.trains){
  const prefix=`/content/trains/${item.id}/`,bytes=Buffer.from(JSON.stringify({definition:{id:item.id}}));
  mkdirSync(path.join(root,prefix),{recursive:true});writeFileSync(path.join(root,prefix,'train.json'),bytes);
  writeFileSync(path.join(root,prefix,'manifest.json'),JSON.stringify({schemaVersion:1,kind:'train',id:item.id,trainUrl:prefix+'train.json',assets:{},sources:[],files:[{url:prefix+'train.json',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}]}));
 }
 writeFileSync(path.join(root,'content/catalog.json'),JSON.stringify(c));aggregateFamilyContent(root,out);
 expect(existsSync(path.join(out,'content/trains/a246'))).toBe(false);
 expect(existsSync(path.join(out,'content/trains/a246-remastered/manifest.json'))).toBe(true);
 expect(existsSync(path.join(root,'content/trains/a246/manifest.json'))).toBe(true);
 expect(JSON.parse(readFileSync(path.join(out,'content/catalog.json'),'utf8')).trains.map((train:any)=>train.id)).toEqual(['a246-remastered']);
});
