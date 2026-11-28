import {tmpdir} from 'node:os';
import path from 'node:path';
import {aggregateFamilyContent} from '../tools/content/families';
import { afterEach, describe, expect, it, vi } from "vitest";
import { createService } from "../src/core/service";
import { serviceDrivingCommands } from "../src/core/serviceReplay";
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { resolveLibraryLaunch, type ContentLibrary } from "../src/content/library";
import { parseTrainDat } from "../src/import/train";
import { decodeLegacy } from "../src/import/text";
import { routes } from "../tools/library/config";
import { importRwRoute } from "../src/import/route";
import {loadSessionContent} from '../src/client/sessionContent';
import {createHash,webcrypto} from 'node:crypto';
afterEach(()=>vi.unstubAllGlobals());
function localFetch(catalog: Buffer) {
 const files=new Map([['/content/catalog.json',catalog]]);
 vi.stubGlobal('crypto',webcrypto);
 vi.stubGlobal('fetch',async(url:string)=>{
  if(!files.has(url)){
   const file='public'+url;
   if(!existsSync(file))return new Response('',{status:404});
   files.set(url,readFileSync(file));
  }
  return new Response(files.get(url)!.toString());
 });
}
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
   const catalogBytes=readFileSync('public/content/catalog.json');
   localFetch(catalogBytes);const catalog=JSON.parse(catalogBytes.toString()) as ContentLibrary;
   expect(catalog.launches.length).toBeGreaterThanOrEqual(7);
   const retainedF=catalog.launches.filter(launch=>launch.routeFamilyId==='nyc-f-remastered');
   expect(retainedF.length).toBeGreaterThan(0);
   for(const launch of retainedF)expect(resolveLibraryLaunch(catalog,launch.id)).toBeDefined();
   for(const id of ['nyc-f-remastered-r46','nyc-f-r46'])expect(()=>resolveLibraryLaunch(catalog,id)).toThrow('unavailable');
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
 it('preserves current route operations, train handling and panel bindings through isolated family aggregation',()=>{
   const root=mkdtempSync(path.join(tmpdir(),'library-payload-')),out=mkdtempSync(path.join(tmpdir(),'library-payload-out-'));
   try{
    const read=(url:string)=>JSON.parse(readFileSync('public'+url,'utf8'));
    const catalog=read('/content/catalog.json') as ContentLibrary;
    const launch=(catalog.launches.find(launch=>launch.id==='island-line-full-remastered-a246-remastered')??catalog.launches.find(launch=>launch.id==='island-line-a246'))!;
    const routeOwner=read(launch.routeManifestUrl!),trainOwner=read(launch.trainManifestUrl!);
    const r=routeOwner.variants[launch.routeId],t=trainOwner.variants[launch.trainId];
    const service=read(r.serviceUrl),train=read(t.trainUrl),panel=read(t.panelUrl);
    // Media closures have their own pin tests. Exercise real saved operational data here.
    const operations={route:service.route,scenario:service.scenario,serviceStops:service.serviceStops,geometry:service.geometry,announcements:service.announcements,routeSignals:service.routeSignals,adhesionEvents:service.adhesionEvents,runSoundEvents:service.runSoundEvents};
    const put=(url:string,value:unknown)=>{const bytes=Buffer.from(JSON.stringify(value));mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);return{url,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};};
    const routeFile=put('/content/routes/r/service.json',operations),trainFile=put('/content/trains/t/train.json',train),panelFile=put('/content/trains/t/panel.json',panel);
    put('/content/routes/r/manifest.json',{schemaVersion:1,kind:'route',id:'r',serviceUrl:routeFile.url,files:[routeFile],sources:[]});
    put('/content/trains/t/manifest.json',{schemaVersion:1,kind:'train',id:'t',trainUrl:trainFile.url,panelUrl:panelFile.url,assets:{},files:[trainFile,panelFile],sources:[]});
    put('/content/catalog.json',{schemaVersion:1,defaultLaunchId:'test',routes:[{id:'r',title:'Route'}],trains:[{id:'t',title:'Train'}],launches:[{id:'test',routeId:'r',trainId:'t'}]});
    aggregateFamilyContent(root,out);
    const result=(kind:string,id:string)=>JSON.parse(readFileSync(path.join(out,`content/${kind}/${id}/manifest.json`),'utf8')).variants[id];
    for(const [url,value]of [[result('routes','r').serviceUrl,operations],[result('trains','t').trainUrl,train],[result('trains','t').panelUrl,panel]] as const)expect(JSON.parse(readFileSync(path.join(out,url),'utf8'))).toEqual(JSON.parse(JSON.stringify(value)));
   }finally{rmSync(root,{recursive:true,force:true});rmSync(out,{recursive:true,force:true});}
 });
 it('drives representative canonical RW and full F services through ordinary controls',async()=>{
   const catalogBytes=readFileSync('public/content/catalog.json');
   localFetch(catalogBytes);const catalog=JSON.parse(catalogBytes.toString()) as ContentLibrary;
   const selected=[catalog.launches.find(l=>l.id.startsWith('bulk-')&&/island-line/.test(l.trainId))??(catalog.launches.find(l=>l.id==='island-line-full-remastered-a246-remastered')??catalog.launches.find(l=>l.id==='island-line-a246'))!,catalog.launches.find(l=>l.id.startsWith('bulk-')&&['train-r46-2014-8-car','train-r46-2014-8-car-remastered'].includes(l.trainId))??catalog.launches.find(l=>l.id==='nyc-f-r46')!];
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
