import { afterEach, describe, expect, it, vi } from "vitest";
import { createService } from "../src/core/service";
import { serviceDrivingCommands } from "../src/core/serviceReplay";
import { readFileSync, existsSync } from "node:fs";
import { resolveLibraryLaunch, type ContentLibrary } from "../src/content/library";
import { parseTrainDat } from "../src/import/train";
import { decodeLegacy } from "../src/import/text";
import { routes } from "../tools/library/config";
import { importRwRoute } from "../src/import/route";
import {loadSessionContent} from '../src/client/sessionContent';
import {createHash,webcrypto} from 'node:crypto';
afterEach(()=>vi.unstubAllGlobals());
function localFetch(){vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('fetch',async(url:string)=>{const file='public'+url;return existsSync(file)?new Response(readFileSync(file)):new Response('',{status:404});});}
const source = "reference-content/library";
describe("content library selection", () => {
 it("refuses unknown, disabled and external manifests with actionable errors", () => {
   const catalog: ContentLibrary = {schemaVersion:1,defaultLaunchId:"test",routes:[{id:"r",title:"r",sourcePath:"r",availability:"unsupported",reason:"Unsupported CSV; select RW."}],trains:[],launches:[{id:"test",title:"test",routeId:"r",trainId:"t",manifestUrl:"https://bad/manifest.json",description:""}]};
   expect(()=>resolveLibraryLaunch(catalog,"missing")).toThrow("Choose a validated service");
   expect(()=>resolveLibraryLaunch(catalog,"test")).toThrow("Unsupported CSV");
 });
 it.skipIf(!existsSync(source))("imports actual Tsuen Wan stop bounds and operational identity", () => {
   const r=routes["tsuen-wan"];
   const normalized=importRwRoute(decodeLegacy(readFileSync(`${source}/${r.source}/${r.file}`)).text,{sourceFile:r.file,sourceSha256:"test",encoding:"big5",endMeters:r.end,service:{id:"tsuen-wan-a279",title:r.title,routeId:"tsuen-wan",routeName:r.title,trainId:"a279",startMeters:r.start,lastStopMeters:r.last}});
   expect(normalized.serviceStops.map(s=>[s.name,s.positionMeters])).toEqual([["Yau Ma Tei",10],["Mong Kok",985],["Prince Edward",1560]]);
   expect(normalized.scenario).toMatchObject({trainId:"a279",startPositionMeters:10,destinationStationId:"prince-edward"});
   expect(normalized.report.diagnostics.filter(d=>d.severity==="error")).toEqual([]);
 });
 it.skipIf(!existsSync(source))("retains A279 source dynamics and refuses unsupported brake systems", () => {
   const text=decodeLegacy(readFileSync(`${source}/Trains/Kwun Tong Line A279-A262/train.dat`)).text;
   const train=parseTrainDat(text,"a279",{id:"a279",name:"A279 generic cab"});
   expect(train.sourceFormat).toBe("OPENBVE");
   expect(train.definition).toMatchObject({id:"a279",massKg:236000,maxPowerNotch:4,maxBrakeNotch:3});
   expect(train.serviceDecelerationMps2).toBeCloseTo(2.05/3.6);
   expect(train.accelerationCurves[3].initialAccelerationMps2).toBe(1);
   expect(train.delays.powerUp).toBe(0.7);
   expect(train.diagnostics.join(" ")).not.toContain("massless");
   expect(()=>parseTrainDat(text.replace(/#BRAKE\s+1/,"#BRAKE\n2"),"a279")).toThrow("electric-command brake");
 });
 it('loads every canonical catalog route/train pairing through the actual session loader',async()=>{
   localFetch();const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
   expect(catalog.launches.length).toBeGreaterThanOrEqual(7);
   for(const id of ['nyc-f-remastered-r46','nyc-f-r46'])expect(resolveLibraryLaunch(catalog,id)).toBeDefined();
   for(const launch of catalog.launches){
    const loaded=await loadSessionContent('?service='+encodeURIComponent(launch.id));
    expect(loaded.train.definition.id,launch.id).toBe(launch.trainId);expect(loaded.service.route.id).toBe(launch.routeId);
    expect(loaded.service.scenario.trainId).toBe(launch.trainId);expect(loaded.service.serviceStops.length).toBeGreaterThan(1);
    for(const ownerUrl of [launch.routeManifestUrl!,launch.trainManifestUrl!]){
     const owner=JSON.parse(readFileSync('public'+ownerUrl,'utf8')),prefix=ownerUrl.replace('manifest.json','');
     expect(owner.files.every((file:{url:string})=>file.url.startsWith(prefix)),launch.id).toBe(true);
    }
   }
 },60000);
 it.skipIf(!existsSync('reference-content/family-migration/baseline.json'))('preserves every saved route, train and panel operational payload across family migration',()=>{
   const baseline=JSON.parse(readFileSync('reference-content/family-migration/baseline.json','utf8'));
   const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
   const read=(url:string)=>JSON.parse(readFileSync('public'+url,'utf8'));
   const canonical=(value:any):any=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().filter(key=>!['sha256','bytes'].includes(key)).map(key=>[key,canonical(value[key])])):typeof value==='string'&&value.startsWith('/content/')?'CONTENT_URL':value;
   const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
   for(const kind of ['routes','trains'] as const)expect(catalog[kind].map(item=>item.id).sort()).toEqual(Object.keys(baseline.hashes[kind]).sort());
   expect(catalog.launches.map(({id,routeId,trainId})=>({id,routeId,trainId}))).toEqual(baseline.catalog.launches.map(({id,routeId,trainId}:any)=>({id,routeId,trainId})));
   for(const kind of ['routes','trains'] as const)for(const item of catalog[kind]){
    if(!baseline.hashes[kind][item.id])continue;
    const owner=read(item.manifestUrl??`/content/${kind}/${item.id}/manifest.json`);
    const variant=owner.schemaVersion===2?owner.variants[item.id]:owner;
    expect(hash(read(variant.serviceUrl??variant.trainUrl)),item.id).toBe(baseline.hashes[kind][item.id]);
    if(variant.panelUrl)expect(hash(read(variant.panelUrl)),item.id+' panel').toBe(baseline.hashes.panels[item.id]);
   }
 },60000);
 it('drives representative canonical RW and full F services through ordinary controls',async()=>{
   localFetch();const catalog=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary;
   const selected=[catalog.launches.find(l=>l.id.startsWith('bulk-')&&/island-line/.test(l.trainId))??catalog.launches.find(l=>l.id==='island-line-a246')!,catalog.launches.find(l=>l.id.startsWith('bulk-')&&l.trainId==='train-r46-2014-8-car')??catalog.launches.find(l=>l.id==='nyc-f-r46')!];
   for(const launch of selected){
    const {service,train}=await loadSessionContent('?service='+encodeURIComponent(launch.id));
    const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,adhesionEvents:service.adhesionEvents,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals};
    const sim=createService(service.route,train,configuration),limit=Math.ceil((service.serviceStops.at(-1)!.departureSeconds+7200)*60);
    let state=sim.state;
    for(let tick=0;tick<limit&&state.phase!=='completed';tick++){
     for(const command of serviceDrivingCommands(state,train,configuration))sim.dispatch(command);state=sim.step();sim.drainEvents();
    }
    expect(sim.state.phase,`${launch.id}: stop ${sim.state.nextStop?.id}, position ${sim.state.positionMeters}, time ${sim.state.timeSeconds}`).toBe('completed');
    expect(sim.state.completedStopIds).toEqual(service.serviceStops.map(stop=>stop.id));expect(sim.state.speedMps).toBe(0);
   }
 },300000);
});
