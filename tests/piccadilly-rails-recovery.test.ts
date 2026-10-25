import {test,expect} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {convertRoutes} from '../tools/bulk/routes';
import {repairPiccadillyRails} from '../tools/content/repairPiccadillyRails';
test('rail repair stages only absent source rail assets and placements while preserving current operations and live bytes',async()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'piccadilly-rail-repair-'));
 try {
  const batch=path.join(root,'batch'),library=path.join(batch,'library'),converted=path.join(batch,'converted'),live=path.join(root,'live'),stage=path.join(root,'stage');
  mkdirSync(path.join(library,'Object'),{recursive:true});mkdirSync(path.join(batch,'reports'));
  writeFileSync(path.join(library,'Object/rail.csv'),'CreateMeshBuilder\nAddVertex,.001,.05,.\nAddVertex,.001,-.1,.\nAddVertex,.1,.05,25\nAddFace,0,1,2');
  writeFileSync(path.join(library,'route.rw'),'[Object]\nRail(0)=rail.csv\n[Railway]\n0 @station(Origin) @stop(0)\n25 @station(Next) @stop(0)\n50');
  const variants=[{id:'route-fixture',sourceFile:'route.rw',railwayRoot:'.'}];writeFileSync(path.join(batch,'reports/inventory.json'),JSON.stringify({routes:variants}));
  const [result]=await convertRoutes({library,output:converted,variants});
  const savedFile=path.join(converted,result.normalizedPath!),saved=JSON.parse(readFileSync(savedFile,'utf8'));
  const serviceUrl='/content/routes/piccadilly-line/variants/route-fixture/service.json',service={...saved.normalized,placements:[],assets:{},scenario:{startPositionMeters:0,arbitraryAuthoredValue:'retain'},backgroundEvents:[{positionMeters:25,assetId:'unchanged-background'}]},family=path.join(live,'content/routes/piccadilly-line');
  mkdirSync(path.dirname(path.join(live,serviceUrl)),{recursive:true});writeFileSync(path.join(live,serviceUrl),JSON.stringify(service));
  const manifest={schemaVersion:2,kind:'route',id:'piccadilly-line',variants:{'route-fixture':{id:'route-fixture',serviceUrl}},sources:[],files:[]};writeFileSync(path.join(family,'manifest.json'),JSON.stringify(manifest));
  const original=readFileSync(path.join(family,'manifest.json'));
  const report=await repairPiccadillyRails(batch,stage,live),repaired=JSON.parse(readFileSync(path.join(stage,serviceUrl),'utf8'));
  expect(report.variants[0].restoredRailPlacements).toBe(saved.normalized.placements.filter((p:any)=>p.kind==='rail').length);
  expect(repaired.scenario).toEqual(service.scenario);expect(repaired.backgroundEvents).toEqual(service.backgroundEvents);expect(repaired.geometry).toEqual(service.geometry);expect(repaired.serviceStops).toEqual(service.serviceStops);
  expect(repaired.placements.every((p:any)=>p.kind==='rail'&&repaired.assets[p.assetId])).toBe(true);
  for(const asset of Object.values(repaired.assets) as any[]){const bytes=readFileSync(path.join(stage,asset.url));expect(path.basename(asset.url,path.extname(asset.url))).toBe(createHash('sha256').update(bytes).digest('hex'));expect(asset.bytes).toBe(bytes.length);}
  expect(readFileSync(path.join(family,'manifest.json'))).toEqual(original);
  expect(()=>readFileSync(path.join(stage,'content/catalog.json'))).toThrow();
 } finally {rmSync(root,{recursive:true,force:true});}
});
