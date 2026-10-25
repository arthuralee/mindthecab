import { describe, expect, it } from "vitest";
import { createService } from "../src/core/service";
import { serviceDrivingCommands } from "../src/core/serviceReplay";
import { readFileSync, existsSync } from "node:fs";
import { resolveLibraryLaunch, type ContentLibrary } from "../src/content/library";
import { parseTrainDat } from "../src/import/train";
import { decodeLegacy } from "../src/import/text";
import { routes, selections } from "../tools/library/config";
import { importRwRoute } from "../src/import/route";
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
 it.skipIf(!existsSync("public/content/library/catalog.json"))("resolves original, remastered and CSV-backed route/train choices with distinct identities and correct asset namespaces", () => {
   const catalog=JSON.parse(readFileSync("public/content/library/catalog.json","utf8")) as ContentLibrary;
   expect(catalog.launches).toHaveLength(7);
   expect(catalog.defaultLaunchId).toBe("island-line-remastered-a246-remastered");
   expect(new Set(catalog.launches.map(launch=>launch.routeId)).size).toBe(5);
   expect(resolveLibraryLaunch(catalog,"nyc-f-remastered-r46")).toMatchObject({routeId:"nyc-f-remastered",trainId:"r46"});
   expect(resolveLibraryLaunch(catalog,"nyc-f-r46")).toMatchObject({routeId:"nyc-f",trainId:"r46"});
   for(const id of Object.keys(selections)) {
     const launch=resolveLibraryLaunch(catalog,id);
     const manifest=JSON.parse(readFileSync(`public${launch.manifestUrl}`,"utf8"));
     const service=JSON.parse(readFileSync(`public${manifest.serviceUrl}`,"utf8"));
     const train=JSON.parse(readFileSync(`public${manifest.trainUrl}`,"utf8"));
     expect(service.scenario.trainId).toBe(launch.trainId);
     expect(train.definition.id).toBe(launch.trainId);
     expect(service.trainUrl).toBe(manifest.trainUrl);
     expect(manifest.files.every((f:{url:string})=>f.url.startsWith(launch.manifestUrl.replace("manifest.json","")))).toBe(true);
     if(launch.trainId==="a279") expect(manifest.presentation.cabKind).toBe("generic");
   }
 });
 it.skipIf(!existsSync("public/content/library/catalog.json"))("completes all source-backed services through ordinary controls", () => {
   const catalog=JSON.parse(readFileSync("public/content/library/catalog.json","utf8")) as ContentLibrary;
   const timings:Record<string,number>={};
   for(const launch of catalog.launches) {
     const manifest=JSON.parse(readFileSync(`public${launch.manifestUrl}`,"utf8"));
     const service=JSON.parse(readFileSync(`public${manifest.serviceUrl}`,"utf8"));
     const train=JSON.parse(readFileSync(`public${manifest.trainUrl}`,"utf8"));
     const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,adhesionEvents:service.adhesionEvents,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals};
     const sim=createService(service.route,train,configuration);
     for(let tick=0;tick<40000 && sim.state.phase!=="completed";tick++) {
       for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
       sim.step();sim.drainEvents();
     }
     expect(sim.state.phase,launch.id).toBe("completed");
     expect(sim.state.completedStopIds).toEqual(service.serviceStops.map((stop:{id:string})=>stop.id));
     expect(sim.state.speedMps).toBe(0);
     timings[launch.id]=sim.state.timeSeconds;
   }
   expect(timings["island-line-a279"]).toBeGreaterThan(timings["island-line-a246"]+60);
   expect(timings["tsuen-wan-a279"]).toBeGreaterThan(timings["tsuen-wan-a246"]+30);
 });

});
