import {afterEach,describe,expect,it,vi} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash,webcrypto} from 'node:crypto';
import {publishBulk} from '../tools/bulk/publish';
import {correctSourceText,type SourceCorrectionPlan} from '../tools/bulk/source-corrections';
import type {BulkPublicationPlan} from '../tools/bulk/publication-plan';
import {verifyPublishedBatch} from '../tools/bulk/verify-services';
import {parseTrainDat} from '../src/import/train';
import {a246Characteristics} from './fixtures/a246-characteristics';
import {loadSessionContent} from '../src/client/sessionContent';
import {createService} from '../src/core/service';
const roots:string[]=[];
afterEach(()=>{vi.unstubAllGlobals();for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'bulk-publish-'));roots.push(root);
 const save=(name:string,value:unknown)=>{const isConverted=name.startsWith('content/bulk/');const relative=isConverted?name.replace('content/bulk/','converted/'):name;const file=path.join(root,relative);mkdirSync(path.dirname(file),{recursive:true});const bytes=JSON.stringify(value);writeFileSync(file,bytes);return {url:isConverted?'converted:/'+name.slice('content/bulk/'.length):'/'+name,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};};
 const tid='train-island-line-a246',train=parseTrainDat(a246Characteristics,'fixture',{id:tid,name:'Fixture A246'});
 const tf=save(`content/bulk/trains/${tid}/train.json`,train),pf=save(`content/bulk/trains/${tid}/panel.json`,{schemaVersion:1,elements:[]});
 save(`content/bulk/trains/${tid}/assets.json`,{assets:{}});save(`content/bulk/trains/${tid}/manifest.json`,{files:[tf,pf],dependencyClosure:{sourceFiles:[]}});
 save('content/bulk/trains/index.json',{trains:[{id:tid,assetRoot:'Trains/Fixture',sourcePath:'Trains/Fixture/train.dat',status:'partial',diagnostics:[],trainUrl:tf.url,panelUrl:pf.url,manifestUrl:`converted:/trains/${tid}/manifest.json`}]});
 const stops=[{id:'one',name:'One',positionMeters:0,arrivalSeconds:0,departureSeconds:15,dwellSeconds:15,doorSide:'left',sourceLine:1},{id:'two',name:'Two',positionMeters:1000,arrivalSeconds:120,departureSeconds:140,dwellSeconds:20,doorSide:'left',sourceLine:2}];
 const normalized={schemaVersion:2,id:'route-fixture',title:'Fixture',route:{schemaVersion:1,id:'route-fixture',name:'Fixture',speedLimitMps:20,segments:[{id:'segment',lengthMeters:1000,curvaturePerMeter:0,gradient:0}],stations:stops.map(s=>({id:s.id,name:s.name,stopPositionMeters:s.positionMeters,platformSide:'left',dwellSeconds:s.dwellSeconds}))},serviceStops:stops,geometry:[{startMeters:0,lengthMeters:1000,position:{x:0,y:0,z:0},headingRadians:0,entryHeadingRadians:0,radiusMeters:0,gradient:0,heightMeters:0}],placements:[],announcements:[],markers:[],pendingAnnouncements:[],pendingMarkers:[],objectDefinitions:{},report:{importerVersion:'fixture',sourceSha256:'a'.repeat(64),sourceEncoding:'utf-8',diagnostics:[],supportedCommands:[],overrides:[]}};
 const route={normalized,unboundScenario:{schemaVersion:1,id:'unbound',routeId:'route-fixture',trainId:'unbound',startPositionMeters:0,destinationStationId:'two'},assetBindings:{}};
 const result={id:'route-fixture',sourceFile:'Routes/Fixture/route.csv',sourceSha256:'a'.repeat(64),normalizedPath:'routes/route-fixture/route.json',assets:[],diagnostics:[] as any[]};
 save('content/bulk/routes/route-fixture/route.json',route);save('content/bulk/routes/route-fixture/result.json',result);
 const catalog={schemaVersion:1,defaultLaunchId:'demo',routes:[{id:'demo-route',title:'Demo',availability:'supported',sourcePath:'demo'}],trains:[{id:'demo-train',title:'Demo',availability:'supported',sourcePath:'demo'}],launches:[{id:'demo',title:'Demo',routeId:'demo-route',trainId:'demo-train',manifestUrl:'/content/demo/manifest.json',description:'existing'}]};save('content/catalog.json',catalog);save('content/demo/manifest.json',{untouched:true});
 return {root,save,result,route,catalog};
}
describe('standard bulk service publication',()=>{
 it('checks every advertised pairing and detects missing routes or changed published operation fields',()=>{
  const f=fixture();Object.assign(f.route,{extent:{endMeters:1000},sourceFile:f.result.sourceFile,sourceSha256:f.result.sourceSha256});f.save('content/bulk/routes/route-fixture/route.json',f.route);
  f.save('content/bulk/routes/route-fixture/source-ir.json',{format:'csv',chainages:[{positionMeters:1000}],operations:[{name:'sta',args:['One'],distanceMeters:0,line:1},{name:'stop',args:['0'],distanceMeters:0,line:1},{name:'sta',args:['Two'],distanceMeters:1000,line:2},{name:'stop',args:['0'],distanceMeters:1000,line:2}],rejectedExpressions:[]});
  const fresh=path.join(f.root,'fresh-public');expect(publishBulk({publicRoot:fresh,convertedRoot:path.join(f.root,'converted')}).launches).toHaveLength(1);
  const file=path.join(fresh,'content/catalog.json'),catalog=JSON.parse(readFileSync(file,'utf8'));catalog.launches.push({...catalog.launches[0],id:'alternate-selection'});writeFileSync(file,JSON.stringify(catalog));
  const options={publicRoot:fresh,convertedRoot:path.join(f.root,'converted'),routeIds:['route-fixture'],replay:'unique' as const};const checked=verifyPublishedBatch(options);
  expect(checked.passed).toBe(true);expect(checked.checkedLaunches).toBe(2);expect(checked.replayedServices).toBe(1);expect(checked.launches[1].replayEquivalentTo).toBe(catalog.launches[0].id);
  expect(verifyPublishedBatch({...options,routeIds:['route-fixture','missing-route']}).passed).toBe(false);
  const manifest=JSON.parse(readFileSync(path.join(fresh,catalog.routes[0].manifestUrl),'utf8')),serviceFile=path.join(fresh,manifest.variants['route-fixture'].serviceUrl),service=JSON.parse(readFileSync(serviceFile,'utf8'));service.geometry[0].gradient=.01;writeFileSync(serviceFile,JSON.stringify(service));
  const broken=verifyPublishedBatch({...options,replay:'none'});expect(broken.passed).toBe(false);expect(broken.launches[0].error).toContain('operating data changed');
 });
 it('publishes only source-pinned authored pairings into explicit families and preserves their evidence',()=>{
  const f=fixture(),tid='train-island-line-a246';
  const manifest=JSON.parse(readFileSync(path.join(f.root,'converted/trains',tid,'manifest.json'),'utf8'));
  manifest.dependencyClosure.sourceFiles=[{path:'Trains/Fixture/train.dat',sha256:'b'.repeat(64)}];f.save(`content/bulk/trains/${tid}/manifest.json`,manifest);
  Object.assign(f.result,{requiredTrainFolder:'Unbundled source default'});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  const metadata={title:'Authored route',familyId:'separate-original',baseFamilyId:'separate-original',familyTitle:'Separate original',edition:'original' as const};
  const plan:BulkPublicationPlan={schemaVersion:1,scope:'personal-use-local-only',userEvidence:'Package all selected originals locally.',routes:{'route-fixture':{sourcePath:f.result.sourceFile,sourceSha256:f.result.sourceSha256,metadata,trains:[{trainId:tid,reason:'Explicit compatible selection',evidence:'Source author notes',requiredFolderOverride:{folder:'Unbundled source default',reason:'Source default is excluded',evidence:'Author recommends this formation'}}]}},trains:{[tid]:{sourcePath:'Trains/Fixture/train.dat',sourceSha256:'b'.repeat(64),metadata:{...metadata,title:'Authored train',familyId:'separate-train',baseFamilyId:'separate-train'}}}};
  const options={publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),plan};
  const changed=structuredClone(plan);changed.routes['route-fixture'].sourceSha256='c'.repeat(64);expect(()=>publishBulk({...options,plan:changed,dryRun:true})).toThrow('source pin');
  const wrongFolder=structuredClone(plan);delete wrongFolder.routes['route-fixture'].trains[0].requiredFolderOverride;expect(()=>publishBulk({...options,plan:wrongFolder,dryRun:true})).toThrow('required source folder');
  expect(publishBulk(options).launches).toEqual([`bulk-route-fixture-${tid}`]);
  const catalog=JSON.parse(readFileSync(path.join(f.root,'content/catalog.json'),'utf8'));expect(catalog.routes.find((r:any)=>r.id==='route-fixture')).toMatchObject(metadata);expect(catalog.launches.at(-1).title).toBe('Authored route · Authored train');
  const owner=JSON.parse(readFileSync(path.join(f.root,'content/routes/separate-original/manifest.json'),'utf8')),report=JSON.parse(readFileSync(path.join(f.root,owner.variants['route-fixture'].evidence['IMPORT-REPORT.json']),'utf8'));
  expect(report.publicationSelection).toEqual(plan.routes['route-fixture']);expect(report.publicationScope).toBe('personal-use-local-only');
 });
 it('retains approved source edits and their unavailable-behavior disclosure in family import evidence',()=>{
  const f=fixture(),bytes=Buffer.from('$Include(absent.inc)'),sourceSha256=createHash('sha256').update(bytes).digest('hex');
  const plan:SourceCorrectionPlan={schemaVersion:1,status:'accepted',scope:'personal-use-local-only',userEvidence:'User approved omitting this missing include locally.',edits:[{sourceFile:f.result.sourceFile,sourceSha256,line:1,totalLines:1,original:bytes.toString(),replacement:'',reason:'Missing source include'}],limitations:['Unknown include behavior remains unavailable.']};
  const sourceCorrection=correctSourceText(bytes,f.result.sourceFile,plan).correction!;
  Object.assign(f.result,{sourceSha256,sourceCorrection});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')}).launches).toHaveLength(1);
  const owner=JSON.parse(readFileSync(path.join(f.root,'content/routes/route-fixture/manifest.json'),'utf8')),evidence=owner.variants['route-fixture'].evidence;
  expect(JSON.parse(readFileSync(path.join(f.root,evidence['IMPORT-REPORT.json']),'utf8')).sourceCorrection).toEqual(sourceCorrection);
  expect(readFileSync(path.join(f.root,evidence['IMPORT-REPORT.md']),'utf8')).toContain('Unknown include behavior remains unavailable.');
  expect(owner.sources).toContainEqual({path:f.result.sourceFile,sha256:sourceSha256});
 });
 it('blocks relocated artwork even under generic scenery or exact limitation approval',()=>{
  const f=fixture();Object.assign(f.result,{dependencyAudit:{schemaVersion:1,packageRoot:'Routes/Fixture',findings:[{requestedPath:'Object/old/track.b3d',status:'relocated',candidates:[{path:'Object/new/track.b3d',sha256:'b'.repeat(64)}]}]}});
  f.result.diagnostics.push({severity:'error',code:'OBJECT_CONVERSION_FAILED',file:'route.csv',line:1,message:'Missing source dependency old/track.b3d relative to Routes/Fixture/Object'});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  const options={publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true};const report=publishBulk(options);expect(report.launches).toEqual([]);expect(report.pending.some(p=>p.message.startsWith('SOURCE_DEPENDENCY_RELOCATED:')&&!p.canAcceptLimitation)).toBe(true);
  const decisions=report.pending.map(p=>({featureId:p.featureId,decision:'accept-limitation' as const,reason:'Generic omission approval must not bypass a path repair',userEvidence:'fixture',scopeSha256:p.scopeSha256}));expect(publishBulk({...options,decisions}).launches).toEqual([]);
 });
 it('requires fresh dependency auditing for old missing-path conversions before republishing',()=>{
  const f=fixture();f.result.diagnostics.push({severity:'error',code:'OBJECT_CONVERSION_FAILED',file:'route.csv',line:1,message:'Missing source dependency old/track.b3d relative to Routes/Fixture/Object'});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  const report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toEqual([]);expect(report.pending.some(p=>p.message.startsWith('SOURCE_DEPENDENCY_AUDIT_REQUIRED:')&&!p.canAcceptLimitation)).toBe(true);
 });
 it('preserves unrelated family files and launch text byte-for-byte during incremental publication',()=>{
  const first=fixture();publishBulk({publicRoot:first.root,convertedRoot:path.join(first.root,'converted')});
  const ownerPath=path.join(first.root,'content/routes/route-fixture/manifest.json'),owner=JSON.parse(readFileSync(ownerPath,'utf8'));owner.buildId='a'.repeat(64);writeFileSync(ownerPath,JSON.stringify(owner));
  const before=readFileSync(ownerPath,'utf8'),oldCatalog=JSON.parse(readFileSync(path.join(first.root,'content/catalog.json'),'utf8'));
  const second=fixture();second.result.id='route-added';second.result.sourceFile='Routes/Added/route.csv';second.save('content/bulk/routes/route-fixture/result.json',second.result);
  publishBulk({publicRoot:first.root,convertedRoot:path.join(second.root,'converted'),incremental:true});
  expect(readFileSync(ownerPath,'utf8')).toBe(before);
  const current=JSON.parse(readFileSync(path.join(first.root,'content/catalog.json'),'utf8'));expect(current.launches).toHaveLength(oldCatalog.launches.length+1);
  for(const launch of oldCatalog.launches)expect(current.launches.find((l:any)=>l.id===launch.id)).toEqual(launch);
 });
 it('honors explicit source train folders and blocks missing stock instead of inferring a substitute',()=>{
  const f=fixture();Object.assign(f.result,{requiredTrainFolder:'lt1938'});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  let report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toHaveLength(0);expect(report.pending.some(p=>p.message.includes('lt1938')&&!p.canAcceptLimitation)).toBe(true);
  Object.assign(f.result,{requiredTrainFolder:'fixture'});f.save('content/bulk/routes/route-fixture/result.json',f.result);
  report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toHaveLength(1);
 });
 it('publishes a pinned service that the real session loader and controls can run, preserving demos',async()=>{
  const f=fixture(),demo=readFileSync(path.join(f.root,'content/demo/manifest.json'),'utf8');const report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')});expect(report.pending.filter(item=>!item.accepted)).toEqual([]);expect(report.launches).toHaveLength(1);
  vi.stubGlobal('crypto',webcrypto);vi.stubGlobal('fetch',async(url:string)=>{const file=path.join(f.root,url.slice(1));return existsSync(file)?new Response(readFileSync(file)):new Response('',{status:404});});
  const loaded=await loadSessionContent('?service='+report.launches[0]);expect(loaded.service.geometry).toHaveLength(1);expect(loaded.train.definition.id).toBe(loaded.service.scenario.trainId);
  const sim=createService(loaded.service.route,loaded.train,{startPositionMeters:loaded.service.scenario.startPositionMeters,stops:loaded.service.serviceStops});for(let i=0;i<1000;i++)sim.step();sim.dispatch({type:'toggleDoors'});sim.dispatch({type:'setBrake',notch:0});sim.dispatch({type:'setPower',notch:1});for(let i=0;i<1800;i++)sim.step();expect(Number.isFinite(sim.state.speedMps)).toBe(true);expect(sim.state.positionMeters).toBeGreaterThan(0);
  const manifest=readFileSync(path.join(f.root,loaded.launch!.manifestUrl.slice(1)),'utf8');expect(JSON.stringify(loaded.service.assets)).not.toContain('/content/bulk/');expect(existsSync(path.join(f.root,'content/bulk'))).toBe(false);publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')});expect(readFileSync(path.join(f.root,loaded.launch!.manifestUrl.slice(1)),'utf8')).toBe(manifest);expect(readFileSync(path.join(f.root,'content/demo/manifest.json'),'utf8')).toBe(demo);expect(JSON.parse(readFileSync(path.join(f.root,'content/catalog.json'),'utf8')).launches[0]).toEqual(f.catalog.launches[0]);
 });
 it('exports every usable train owner even when no compatible route launches',()=>{
  const f=fixture();f.result.sourceFile='Routes/NYC Subway F Line/route.csv';f.save('content/bulk/routes/route-fixture/result.json',f.result);
  expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')}).launches).toHaveLength(0);
  expect(existsSync(path.join(f.root,'content/trains/a246/manifest.json'))).toBe(true);
  expect(existsSync(path.join(f.root,'content/trains/a246/variants/train-island-line-a246/IMPORT-REPORT.md'))).toBe(true);
  expect(existsSync(path.join(f.root,'content/routes/train-packaging/manifest.json'))).toBe(false);
 });
 it('surfaces unknown features, accepts only the reviewed exact message, and leaves dry runs untouched',()=>{
  const f=fixture();f.result.diagnostics.push({severity:'warning',code:'UNKNOWN',file:'route.csv',line:4,message:'Needs native behavior'});f.save('content/bulk/routes/route-fixture/result.json',f.result);const before=readFileSync(path.join(f.root,'content/catalog.json'),'utf8');const report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toEqual([]);expect(report.pending.find(item=>!item.accepted)!.message).toContain('UNKNOWN');expect(readFileSync(path.join(f.root,'content/catalog.json'),'utf8')).toBe(before);const decisions=[{featureId:report.pending.find(item=>!item.accepted)!.featureId,decision:'accept-limitation' as const,reason:'User approved exact fixture omission',userEvidence:'Fixture user approval',scopeSha256:report.pending.find(item=>!item.accepted)!.scopeSha256}];expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true,decisions}).launches).toHaveLength(1);f.route.normalized.title='Saved conversion changed';f.save('content/bulk/routes/route-fixture/route.json',f.route);expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true,decisions}).launches).toEqual([]);f.result.diagnostics[0].message+=' changed';f.save('content/bulk/routes/route-fixture/result.json',f.result);expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true,decisions}).launches).toEqual([]);
 });

 it('revokes previously published bulk launches while retaining curated services when review becomes pending',()=>{
  const f=fixture();expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')}).launches).toHaveLength(1);f.result.diagnostics.push({severity:'warning',code:'NEW_FEATURE',file:'route.csv',line:7,message:'New unknown source operation'});f.save('content/bulk/routes/route-fixture/result.json',f.result);expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')}).launches).toEqual([]);const catalog=JSON.parse(readFileSync(path.join(f.root,'content/catalog.json'),'utf8'));expect(catalog.launches).toEqual(f.catalog.launches);
 });
 it('binds station arrival audio to its matching source stop in the published owner',()=>{
  const f=fixture(),bytes=Buffer.from('arrival audio fixture'),relative='assets/arrival.wav',target=path.join(f.root,'converted',relative);mkdirSync(path.dirname(target),{recursive:true});writeFileSync(target,bytes);
  Object.assign(f.route.normalized,{sourceOperations:{sections:[],signals:[],stationSounds:[{stopId:'two',arrivalPath:'arrival.wav',sourceLine:2}],ambientSounds:[{id:'crowd',positionMeters:50,xMeters:2,yMeters:0,radiusMeters:15,path:'arrival.wav',sourceLine:3}]}});
  (f.result.assets as any[]).push({id:'arrival-audio',kind:'audio',sourceFile:'Routes/Fixture/Sound/arrival.wav',sourceSha256:'a'.repeat(64),dependencies:[],files:[{path:relative,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length}]});
  f.save('content/bulk/routes/route-fixture/route.json',f.route);f.save('content/bulk/routes/route-fixture/result.json',f.result);
  expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted')}).launches).toHaveLength(1);
  const owner=JSON.parse(readFileSync(path.join(f.root,'content/routes/route-fixture/manifest.json'),'utf8'));
  const route=JSON.parse(readFileSync(path.join(f.root,owner.variants['route-fixture'].serviceUrl),'utf8'));
  expect(route.serviceStops[0].arrivalAssetId).toBeUndefined();expect(route.serviceStops[1].arrivalAssetId).toBe('arrival-audio');expect(route.ambientSounds).toEqual([{id:'crowd',positionMeters:50,xMeters:2,yMeters:0,radiusMeters:15,assetId:'arrival-audio',sourceLine:3}]);expect(route.assets['arrival-audio'].url).toContain('/content/routes/route-fixture/');
 });
 it('publishes source station audio omissions under the authorized recovery policy',()=>{
  const f=fixture();Object.assign(f.route.normalized,{sourceOperations:{sections:[],signals:[],stationSounds:[{stopId:'one',arrivalPath:'arrival.wav',sourceLine:1}]}});f.save('content/bulk/routes/route-fixture/route.json',f.route);const report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toHaveLength(1);expect(report.pending.some(p=>p.message.includes('Missing station audio')&&p.accepted)).toBe(true);expect(existsSync(path.join(f.root,'content/routes'))).toBe(false);
 });
 it('refuses timetable and unresolved geometry repairs even if a diagnostic is accepted',()=>{
  const f=fixture();f.route.normalized.serviceStops[1].arrivalSeconds=0;f.save('content/bulk/routes/route-fixture/route.json',f.route);const report=publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true});expect(report.launches).toEqual([]);expect(report.pending.some(p=>p.message.includes('timetable'))).toBe(true);const decisions=report.pending.map(p=>({featureId:p.featureId,decision:'accept-limitation' as const,reason:'Not sufficient to repair an invalid service',userEvidence:'Fixture approval',scopeSha256:p.scopeSha256}));expect(publishBulk({publicRoot:f.root,convertedRoot:path.join(f.root,'converted'),dryRun:true,decisions}).launches).toEqual([]);
 });
});
