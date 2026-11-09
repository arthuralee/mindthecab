import {it,expect} from 'vitest';
import {mkdtempSync,cpSync,existsSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {sha256} from '../tools/content/saved-inputs';
import {stageRouteSibling,activateRouteSibling} from '../tools/remaster/route-sibling';
import {authorRouteScenery} from '../tools/remaster/author-route-scenery';
import {authorRoutePromotion} from '../tools/remaster/promote-route';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function changeService(s:ReturnType<typeof setup>,change:(service:any,record:any)=>void){
 const recordFile=path.join(s.candidate,'candidate.json'),record=JSON.parse(readFileSync(recordFile,'utf8'));
 const pin=record.outputs.find((p:any)=>p.url.endsWith('/manifest.json')),manifestFile=path.join(s.candidate,'public',pin.url),manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
 const url=manifest.variants['harbour-test-remastered'].serviceUrl,file=path.join(s.candidate,'public',url),service=JSON.parse(readFileSync(file,'utf8'));
 change(service,record);const b=json(service);writeFileSync(file,b);
 for(const pins of [record.outputs,manifest.files])Object.assign(pins.find((p:any)=>p.url===url),{bytes:b.length,sha256:sha256(b)});
 const m=json(manifest);writeFileSync(manifestFile,m);Object.assign(pin,{bytes:m.length,sha256:sha256(m)});record.manifestSha256=sha256(m);writeFileSync(recordFile,json(record));
}
function setup(){
 const work=mkdtempSync(path.join(tmpdir(),'route-sibling-')),live=path.join(work,'live'),candidate=path.join(work,'candidate');
 cpSync(path.resolve('fixtures/development'),live,{recursive:true});
 const sourceFile=path.join(live,'content/routes/harbour-test/manifest.json'),sourceBytes=readFileSync(sourceFile),m=JSON.parse(sourceBytes.toString()),prefix='/content/routes/harbour-test-remastered/';
 const rewrite=(v:any):any=>typeof v==='string'?v.replace('/content/routes/harbour-test/',prefix):Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,a])=>[k,rewrite(a)])):v;
 const outputs:any[]=[];
 function put(url:string,b:Buffer){const f=path.join(candidate,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.push({url,bytes:b.length,sha256:sha256(b)});}
 for(const pin of m.files){const bytes=readFileSync(path.join(live,pin.url)),url=pin.url.replace('/content/routes/harbour-test/',prefix);let b=bytes;if(/\.(json|gltf)$/.test(url)){const value=rewrite(JSON.parse(bytes.toString()));if(pin.url===m.variants['harbour-test'].serviceUrl){value.id='harbour-test-remastered';value.route.id=value.id;value.scenario.id=value.id;value.scenario.routeId=value.id;}b=json(value);}put(url,b);}
 const target=rewrite(m),old=target.variants['harbour-test'];target.id='harbour-test-remastered';target.edition='remastered';old.id='harbour-test-remastered';target.variants={'harbour-test-remastered':old};target.files=[...outputs];const bytes=json(target);put(prefix+'manifest.json',bytes);
 writeFileSync(path.join(candidate,'candidate.json'),json({sourceFamily:'harbour-test',targetFamily:'harbour-test-remastered',sourceManifestSha256:sha256(sourceBytes),manifestSha256:sha256(bytes),coverage:[{sourceId:'harbour-test',id:'harbour-test-remastered'}],outputs}));
 return{work,live,candidate,sourceFile};
}
it('publishes only the saved sibling and preserves source, train, launch and default',()=>{
 const s=setup();try{
  const before=readFileSync(s.sourceFile),catalog=JSON.parse(readFileSync(path.join(s.live,'content/catalog.json'),'utf8')),stage=path.join(s.work,'stage');
  stageRouteSibling(s.candidate,stage,s.live);activateRouteSibling(stage);
  const after=JSON.parse(readFileSync(path.join(s.live,'content/catalog.json'),'utf8'));
  expect(readFileSync(s.sourceFile)).toEqual(before);expect(after.trains).toEqual(catalog.trains);expect(after.defaultLaunchId).toBe(catalog.defaultLaunchId);expect(after.launches[0]).toEqual(catalog.launches[0]);expect(after.launches[1].trainId).toBe(catalog.launches[0].trainId);expect(after.routes).toHaveLength(2);
 }finally{rmSync(s.work,{recursive:true,force:true});}
});

it('promotes the saved sibling under the main route and archives it while preserving its link', () => {
 const s=setup();
 try {
  const first=path.join(s.work,'first');
  stageRouteSibling(s.candidate,first,s.live);
  activateRouteSibling(first);
  const main=JSON.parse(readFileSync(s.sourceFile,'utf8'));
  main.edition='remastered';
  writeFileSync(s.sourceFile,json(main));
  const catalogPath=path.join(s.live,'content/catalog.json');
  const before=JSON.parse(readFileSync(catalogPath,'utf8'));
  const experiment='harbour-test-remastered';
  const experimentPath=path.join('content/routes',experiment,'manifest.json');
  const approved=readFileSync(path.join(s.live,experimentPath));
  const plan=path.join(s.work,'promotion.json'), candidate=path.join(s.work,'promoted'), stage=path.join(s.work,'stage');
  writeFileSync(plan,json({
   source:{family:experiment,variant:experiment,manifestSha256:sha256(approved)},
   target:{family:main.id,variant:main.id,manifestSha256:sha256(json(main))},
   launchId:before.defaultLaunchId,archivedFamilies:{[experiment]:sha256(approved)},
   title:'Harbour Line',description:'Remastered BVE route.',review:{date:'2026-11-09',by:'Reviewer',evidence:'Promote this route'},
  }));
  authorRoutePromotion(s.live,plan,candidate);
  stageRouteSibling(candidate,stage,s.live);
  const activation=activateRouteSibling(stage);
  const after=JSON.parse(readFileSync(catalogPath,'utf8'));
  expect(after.routes.map((item:any)=>item.id)).toEqual([main.id]);
  expect(after.launches.map((item:any)=>[item.id,item.routeId])).toEqual(before.launches.map((item:any)=>[item.id,main.id]));
  expect(after.trains).toEqual(before.trains);
  expect(after.defaultLaunchId).toBe(before.defaultLaunchId);
  expect(existsSync(path.join(s.live,experimentPath))).toBe(false);
  expect(readFileSync(path.join(activation.backup,'routes',experiment,'manifest.json'))).toEqual(approved);
 } finally {rmSync(s.work,{recursive:true,force:true});}
});
it('layers only selected scenery settings and preserves binary assets and source operations',()=>{
 const s=setup();try{
  const record=JSON.parse(readFileSync(path.join(s.candidate,'candidate.json'),'utf8')),file=path.join(s.work,'appearance.json'),settings={clearColor:[0,0,0],farClipMeters:180,fog:{density:.011,color:[0,0,0]}};
  writeFileSync(file,json({sourceManifestSha256:record.manifestSha256,variantIds:['harbour-test-remastered'],settings,reason:'Repair a clipped tunnel horizon'}));const out=path.join(s.work,'appearance');authorRouteScenery(s.candidate,file,out);
  const next=JSON.parse(readFileSync(path.join(out,'candidate.json'),'utf8'));for(const pin of record.outputs.filter((p:any)=>/\.(bin|png|wav)$/.test(p.url)))expect(next.outputs.find((p:any)=>p.url===pin.url)).toEqual(pin);
  const stage=stageRouteSibling(out,path.join(s.work,'stage'),s.live),manifest=JSON.parse(readFileSync(path.join(stage.stage,'content/routes/harbour-test-remastered/manifest.json'),'utf8')),url=manifest.variants['harbour-test-remastered'].serviceUrl,a=JSON.parse(readFileSync(path.join(s.candidate,'public',url),'utf8')),b=JSON.parse(readFileSync(path.join(out,'public',url),'utf8'));expect(b.scenery.farClipMeters).toBe(180);for(const key of Object.keys(a).filter(k=>k!=='scenery'))expect(b[key]).toEqual(a[key]);
  writeFileSync(file,json({sourceManifestSha256:record.manifestSha256,variantIds:['harbour-test-remastered'],settings:{serviceStops:[]},reason:'Invalid scope'}));expect(()=>authorRouteScenery(s.candidate,file,path.join(s.work,'invalid'))).toThrow('Unsupported scenery setting');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('requires exact source and target pins for a scoped scenery change',()=>{
 const s=setup();try{
  let original:any;
  changeService(s,service=>{original=structuredClone(service.scenery);service.scenery.rendering={exposure:1.1};});
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'unscoped'),s.live)).toThrow('Changed source service field scenery');
  changeService(s,(service,record)=>{record.sceneryOverrides=[{sourceId:'harbour-test',id:'harbour-test-remastered',sourceSha256:sha256(json(original)),targetSha256:sha256(json(service.scenery)),reason:'Saved lighting study'}];});
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'scoped'),s.live)).not.toThrow();
  changeService(s,service=>{service.scenery.rendering.exposure=1.2;});
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'stale'),s.live)).toThrow('Changed candidate scenery settings');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('requires a validated, hash-bound cab appearance scope without exempting operations',()=>{
 const s=setup();try{
  const events=[{positionMeters:0,value:.6,sourceLine:0},{positionMeters:40,value:.85,sourceLine:0}];
  changeService(s,service=>{service.brightnessEvents=events;});
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'unscoped-cab'),s.live)).toThrow('Changed source service field brightnessEvents');
  // Restore the fixture source curve before authoring a saved layer.
  const sourceManifest=JSON.parse(readFileSync(s.sourceFile,'utf8')),source=JSON.parse(readFileSync(path.join(s.live,sourceManifest.variants['harbour-test'].serviceUrl),'utf8'));
  changeService(s,service=>{if(source.brightnessEvents===undefined)delete service.brightnessEvents;else service.brightnessEvents=source.brightnessEvents;});
  const record=JSON.parse(readFileSync(path.join(s.candidate,'candidate.json'),'utf8')),plan=path.join(s.work,'cab-plan.json'),out=path.join(s.work,'cab');
  writeFileSync(plan,json({sourceManifestSha256:record.manifestSha256,variantIds:['harbour-test-remastered'],settings:{},cabBrightnessEvents:events,reason:'Readable cab under saved station lighting'}));authorRouteScenery(s.candidate,plan,out);
  expect(()=>stageRouteSibling(out,path.join(s.work,'scoped-cab'),s.live)).not.toThrow();
  const layered={...s,candidate:out};changeService(layered,service=>{service.brightnessEvents[0].value=.7;});
  expect(()=>stageRouteSibling(out,path.join(s.work,'stale-cab'),s.live)).toThrow('Changed candidate cab brightness');
  changeService(layered,service=>{service.brightnessEvents[0].value=.6;service.serviceStops[0].positionMeters+=2;});
  expect(()=>stageRouteSibling(out,path.join(s.work,'cab-operational-drift'),s.live)).toThrow('Changed source service field serviceStops');
  writeFileSync(plan,json({sourceManifestSha256:record.manifestSha256,variantIds:['harbour-test-remastered'],settings:{},cabBrightnessEvents:[{positionMeters:0,value:1.1,sourceLine:0}],reason:'Invalid brightness'}));
  expect(()=>authorRouteScenery(s.candidate,plan,path.join(s.work,'invalid-cab'))).toThrow('Invalid route brightness events');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects newly added operational fields even with a valid visual scope',()=>{
 const s=setup();try{
  changeService(s,(service,record)=>{record.sceneryOverrides=[{sourceId:'harbour-test',id:'harbour-test-remastered',sourceSha256:sha256(json(service.scenery)),targetSha256:sha256(json(service.scenery)),reason:'Visual only'}];service.adhesionEvents=[{positionMeters:20,value:.1}];});
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'stage'),s.live)).toThrow('Changed source service field adhesionEvents');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects changed source inputs and a catalog changed during review',()=>{
 const s=setup();try{
  const stage=path.join(s.work,'stage');stageRouteSibling(s.candidate,stage,s.live);
  const catalog=path.join(s.live,'content/catalog.json'),before=readFileSync(catalog);writeFileSync(catalog,Buffer.concat([before,Buffer.from('\n')]));
  expect(()=>activateRouteSibling(stage)).toThrow('Live catalog changed');expect(readFileSync(catalog)).toEqual(Buffer.concat([before,Buffer.from('\n')]));
  writeFileSync(s.sourceFile,Buffer.concat([readFileSync(s.sourceFile),Buffer.from('\n')]));expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'second-stage'),s.live)).toThrow('Original changed');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects a modified saved output before it can enter the library',()=>{
 const s=setup();try{
  const record=JSON.parse(readFileSync(path.join(s.candidate,'candidate.json'),'utf8')),pin=record.outputs[0];writeFileSync(path.join(s.candidate,'public',pin.url),'changed');
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'stage'),s.live)).toThrow('Content hash mismatch');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects operational drift even when a candidate has valid hashes',()=>{
 const s=setup();try{
  const recordFile=path.join(s.candidate,'candidate.json'),record=JSON.parse(readFileSync(recordFile,'utf8')),manifestPin=record.outputs.find((p:any)=>p.url.endsWith('/manifest.json')),manifestFile=path.join(s.candidate,'public',manifestPin.url),manifest=JSON.parse(readFileSync(manifestFile,'utf8')),serviceUrl=manifest.variants['harbour-test-remastered'].serviceUrl,file=path.join(s.candidate,'public',serviceUrl),service=JSON.parse(readFileSync(file,'utf8'));
  service.serviceStops[0].positionMeters+=5;const b=json(service);writeFileSync(file,b);
  for(const pins of [record.outputs,manifest.files])Object.assign(pins.find((p:any)=>p.url===serviceUrl),{bytes:b.length,sha256:sha256(b)});
  const m=json(manifest);writeFileSync(manifestFile,m);Object.assign(manifestPin,{bytes:m.length,sha256:sha256(m)});record.manifestSha256=sha256(m);writeFileSync(recordFile,json(record));
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'stage'),s.live)).toThrow('Changed source service field serviceStops');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('refuses to replace a layered remaster when its live parent has changed',()=>{
 const s=setup();try{
  const first=path.join(s.work,'first');stageRouteSibling(s.candidate,first,s.live);activateRouteSibling(first);
  const recordFile=path.join(s.candidate,'candidate.json'),record=JSON.parse(readFileSync(recordFile,'utf8'));record.parentTargetManifestSha256=record.manifestSha256;writeFileSync(recordFile,json(record));
  const target=path.join(s.live,'content/routes/harbour-test-remastered/manifest.json');writeFileSync(target,Buffer.concat([readFileSync(target),Buffer.from('\n')]));
  expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'second'),s.live)).toThrow('Live remaster changed');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('publishes explicit experiment labels and rejects launch IDs owned by another family',()=>{
 const s=setup();try{
  const file=path.join(s.candidate,'candidate.json'),record=JSON.parse(readFileSync(file,'utf8'));record.catalog={launchIdSuffix:'-pilot',launchTitleSuffix:' [Pilot]',routeTitle:'Fidelity pilot',presentation:{familyTitle:'Pilot'}};writeFileSync(file,json(record));
  const stage=stageRouteSibling(s.candidate,path.join(s.work,'stage'),s.live),c=JSON.parse(readFileSync(path.join(stage.stage,'content/catalog.json'),'utf8'));expect(c.routes[1].title).toBe('Fidelity pilot');expect(c.routes[1].familyTitle).toBe('Pilot');expect(c.launches[1].id).toBe(c.launches[0].id+'-pilot');expect(c.launches[1].title).toBe(c.launches[0].title+' [Pilot]');
  const live=path.join(s.live,'content/catalog.json'),catalog=JSON.parse(readFileSync(live,'utf8'));catalog.launches.push({...catalog.launches[0],id:c.launches[1].id});writeFileSync(live,json(catalog));expect(()=>stageRouteSibling(s.candidate,path.join(s.work,'collision'),s.live)).toThrow('Launch suffix collides');
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
