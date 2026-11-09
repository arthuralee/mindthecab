/** Route-only saved-content publication. Never imports BVE, authors images or touches train owners. */
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync,renameSync,rmSync,symlinkSync,mkdtempSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256} from './package';
import {validateRangeOverrides,type RangeOverride} from './overrides';
import {sourcePlacementMatrix} from './islandSource';
import {verifyCanonicalContent} from '../content/verify';
import {ISLAND_ROUTE_RETIREMENT,applyApprovedRouteRetirements,pruneRetiredIslandOwner} from '../content/routeRetirements';
import type {ImportedService} from '../../src/content/imported';
import type {ContentLibrary} from '../../src/content/library';
export const FULL_ISLAND_ID='island-line-full-remastered';
export const FULL_ISLAND_LAUNCH=FULL_ISLAND_ID+'-a246-remastered';
const sourceId='route-1d9108616e2c03da',family='island-line-remastered';
const prefix=`/content/routes/${family}/`;
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const read=(root:string,url:string)=>readFileSync(path.join(root,url));
const parse=(root:string,url:string)=>JSON.parse(read(root,url).toString());

export function stageFullIsland(publicRoot:string,candidate:string,workRoot:string){
 const approval=parse(candidate,'approval.json'),provenance=parse(candidate,'provenance.json');
 if(provenance.sourceVariantId!==sourceId)throw Error('Expected the full Island source variant');
 const outputPins=new Map<string,any>(approval.outputs.map((f:any)=>[f.path,f]));
 for(const file of approval.outputs){const bytes=read(candidate,file.path);if(sha256(bytes)!==file.sha256||bytes.length!==file.bytes)throw Error(`Changed candidate output ${file.path}`);}
 const candidateBytes=(file:string)=>{if(!outputPins.has(file))throw Error(`Unpinned saved candidate ${file}`);return read(candidate,file);};
 const catalogBytes=read(publicRoot,'/content/catalog.json'),catalogInput=JSON.parse(catalogBytes.toString()) as ContentLibrary;
 let catalog=catalogInput;
 const sourceRoot=catalog.routes.some(r=>r.id===sourceId)?publicRoot:path.resolve(ISLAND_ROUTE_RETIREMENT.archivePublicRoot);
 const sourceCatalog=sourceRoot===publicRoot?catalog:parse(sourceRoot,'content/catalog.json') as ContentLibrary;
 const sourceItem=sourceCatalog.routes.find(r=>r.id===sourceId)!;
 if(!sourceItem?.manifestUrl)throw Error('Full original route is not playable');
 const sourceManifestBytes=read(sourceRoot,sourceItem.manifestUrl),sourceManifest=JSON.parse(sourceManifestBytes.toString());
 const sourceVariant=sourceManifest.variants[sourceId];
 const serviceBytes=read(sourceRoot,sourceVariant.serviceUrl);
 if(sha256(serviceBytes)!==provenance.sourceServiceSha256)throw Error('Source service changed; review and reauthor instead of retargeting saved art');
 const service:ImportedService=JSON.parse(serviceBytes.toString()),original=structuredClone(service);
 if(service.signalVisualBindings?.length)throw Error('Source now has operational mesh signal bindings; review their placement mapping before baking scenes');
 const ranges=JSON.parse(candidateBytes('ranges.json').toString()) as RangeOverride[];
 const bounds=JSON.parse(candidateBytes('route.json').toString());
 const errors=validateRangeOverrides(service,ranges,ranges.map(r=>r.resourceId),{startMeters:0,endMeters:service.route.segments.reduce((n,s)=>n+s.lengthMeters,0)});
 if(errors.length)throw Error(errors.join('\n'));
 const manifest=parse(publicRoot,prefix+'manifest.json');
 assert(!manifest.variants[FULL_ISLAND_ID]?.evidence?.['PROMOTION.json'],'Main Island route has a saved promotion; use its saved package');
 const stage=path.join(workRoot,'staged-public');
 if(existsSync(stage))throw Error('Use a fresh staging work directory');
 mkdirSync(path.join(stage,prefix),{recursive:true});
 cpSync(path.join(publicRoot,prefix),path.join(stage,prefix),{recursive:true});
 const originalTargetSha256=sha256(read(publicRoot,prefix+'manifest.json'));
 const pins=new Map<string,any>(manifest.files.map((f:any)=>[f.url,f]));
 const put=(url:string,bytes:Buffer)=>{const file=path.join(stage,url);if(existsSync(file)&&!readFileSync(file).equals(bytes)&&url.startsWith(prefix+'assets/'))throw Error(`Immutable asset conflict ${url}`);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);pins.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});return url;};
 const asset=(ext:string,bytes:Buffer)=>put(prefix+'assets/'+sha256(bytes)+ext,bytes);
 const inputPins=new Map<string,any>(sourceManifest.files.map((f:any)=>[f.url,f])),copied=new Map<string,string>();
 const copy=(url:string):string=>{
  if(copied.has(url))return copied.get(url)!;
  const pin=inputPins.get(url),bytes=read(sourceRoot,url);
  if(!pin||sha256(bytes)!==pin.sha256||bytes.length!==pin.bytes)throw Error(`Unpinned or changed source resource ${url}`);
  const output=/\.(gltf|json)$/.test(url)?json(rewrite(JSON.parse(bytes.toString()),url)):bytes;
  const target=asset(path.extname(url),output);copied.set(url,target);return target;
 };
 const rewrite=(value:any,base?:string,key?:string):any=>{
  if(typeof value==='string'){
   if(value.startsWith('/content/'))return copy(value);
   if(key==='uri'&&base&&!value.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),value));
   return value;
  }
  if(Array.isArray(value))return value.map(v=>rewrite(v,base));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['provenance','sources'].includes(k)?v:rewrite(v,base,k)]));
  return value;
 };
 const nodeOwners=new Map<string,string>();
 const scenes=ranges.map(range=>{
  const file=range.resourceId,g=JSON.parse(candidateBytes(file).toString());
  // Preserve the complete source placement identity and transform, including handedness.
  const placements=original.placements.filter(p=>p.positionMeters>=range.startMeters&&p.positionMeters<range.endMeters);
  for(const placement of placements){const nodes=g.nodes.filter((n:any)=>n.name===placement.id);assert.equal(nodes.length,1,`Missing/ambiguous source placement ${placement.id}`);assert.deepEqual(nodes[0].matrix,sourcePlacementMatrix(placement));}
  for(const resource of [...g.buffers,...g.images]){
   if(typeof resource.uri!=='string'||resource.uri.startsWith('/')||resource.uri.includes('..')||resource.uri.includes(':'))throw Error(`Unsafe candidate dependency ${resource.uri}`);
   const resourcePath=path.posix.join(path.posix.dirname(file),resource.uri);resource.uri=asset(path.extname(resourcePath),candidateBytes(resourcePath));
  }
  const id=`scene/island-full-${range.startMeters}`,url=asset('.gltf',json(g));
  for(const node of g.nodes){if(!node.name)continue;if(nodeOwners.has(node.name))throw Error(`Ambiguous node ${node.name}`);nodeOwners.set(node.name,id);}
  return {asset:{id,url,kind:'mesh' as const,sourcePath:range.resourceId,sourceSha256:sha256(candidateBytes(file)),bytes:read(stage,url).length,dependencies:[],materialMode:'pbr' as const},placement:{id,assetId:id,positionMeters:range.startMeters,endMeters:range.endMeters,position:{x:0,y:0,z:0},yawRadians:0,pitchRadians:0,rollRadians:0,kind:'free' as const,sourceLine:0}};
 });
 // All source placements are represented in saved scenes. Preserve non-mesh resources and events.
 service.assets=Object.fromEntries(Object.entries(service.assets).filter(([,a])=>a.kind!=='mesh').map(([id,a])=>[id,{...a,url:copy(a.url)}]));
 for(const scene of scenes)service.assets[scene.asset.id]=scene.asset;
 service.placements=scenes.map(s=>s.placement);
 const bindings=JSON.parse(candidateBytes('world-bindings.json').toString());
 service.platformDoors=bindings.platformDoors.map((door:any)=>{
  const placementId=nodeOwners.get(door.leftNode);
  if(!placementId||nodeOwners.get(door.rightNode)!==placementId)throw Error(`Missing saved door pair ${door.leftNode}`);
  return {placementId,leftNode:door.leftNode,rightNode:door.rightNode,slideVector:door.slideVector,travelMeters:door.travelMeters,stopMeters:door.stopMeters};
 });
 service.scenery=bindings.scenery;
 const presentationVariant=manifest.variants[FULL_ISLAND_ID]??manifest.variants['island-line-remastered'];
 const checkpoint=parse(publicRoot,presentationVariant.serviceUrl);
 service.sceneryWindow=checkpoint.sceneryWindow;
 service.id=FULL_ISLAND_ID;service.title='Island Line — Remastered · Sheung Wan → Quarry Bay';service.route.id=FULL_ISLAND_ID;
 service.scenario={...service.scenario,id:FULL_ISLAND_ID,routeId:FULL_ISLAND_ID};
 // Identity changes are the only operational differences. Keep source spelling, stops, times and sound cues.
 for(const key of ['geometry','serviceStops','announcements','markers','adhesionEvents','backgroundEvents','signalVisualBindings'] as const)assert.deepEqual(service[key],original[key],`${key} changed`);
 assert.deepEqual({...service.route,id:original.route.id},original.route);
 const variantPrefix=prefix+`variants/${FULL_ISLAND_ID}/`;
 const serviceUrl=put(variantPrefix+'service.json',json(service));
 const evidence:Record<string,string>={};
 for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url=sourceVariant.evidence[name],pin=inputPins.get(url),bytes=read(sourceRoot,url);if(!pin||sha256(bytes)!==pin.sha256)throw Error(`Changed import evidence ${url}`);evidence[name]=put(variantPrefix+name,bytes);}
 const notePath=approval.evidence?.report??'docs/reports/island-full-remaster.md';
 if(!/^docs\/reports\/[a-z0-9-]+\.md$/.test(notePath))throw Error('Expected a repository remaster report');
 const note=readFileSync(notePath);
 evidence['REMASTER.md']=put(variantPrefix+'REMASTER.md',note);
 // Keep the actual saved-output approval and source-bound mappings alongside the variant.
 for(const name of ['approval.json','provenance.json','ranges.json','route.json','world-bindings.json','softening.json',...(outputPins.has('screendoors.json')?['screendoors.json']:[])])put(variantPrefix+name,read(candidate,name));
 manifest.variants[FULL_ISLAND_ID]={id:FULL_ISLAND_ID,title:service.title,serviceUrl,presentation:{...sourceVariant.presentation,cameraPitchRadians:presentationVariant.presentation.cameraPitchRadians},evidence,provenance:{sourceVariantId:sourceId,sourceServiceSha256:sha256(serviceBytes),candidateApprovalSha256:sha256(read(candidate,'approval.json')),sourceManifestSha256:sha256(sourceManifestBytes)}};
 manifest.sources=[...new Map([...manifest.sources,...sourceManifest.sources].map((source:any)=>[JSON.stringify(source),source])).values()];
 put(prefix+'IMPORT-REPORT.json',json({schemaVersion:1,familyId:family,baseFamilyId:'island-line',edition:'remastered',variants:Object.values(manifest.variants).map((v:any)=>({id:v.id,title:v.title,evidence:v.evidence})),notes:'Saved remastered variants; per-variant source reports and remaster coverage remain authoritative.'}));
 put(prefix+'IMPORT-REPORT.md',Buffer.from('# Island Line remastered family\n\n'+Object.values(manifest.variants).map((v:any)=>`- ${v.id}: ${v.title}\n`).join('')+'\nPer-variant import and remaster reports define source limitations, coverage and review status.\n'));
 manifest.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);
 writeFileSync(path.join(stage,prefix,'manifest.json'),json(manifest));
 const upsert=<T extends {id:string}>(items:T[],item:T)=>[...items.filter(i=>i.id!==item.id),item];
 const priorRoute=catalog.routes.find(route=>route.id===FULL_ISLAND_ID),hasScreenDoors=outputPins.has('screendoors.json');
 catalog.routes=upsert(catalog.routes,{...sourceItem,...priorRoute,id:FULL_ISLAND_ID,title:service.title,familyId:family,baseFamilyId:'island-line',edition:'remastered',manifestUrl:prefix+'manifest.json',sourcePath:'Saved full Island Line remaster',presentation:{...priorRoute?.presentation,shortenedForTesting:false,remasterNote:hasScreenDoors?'Full 0–7900 m scenery; screen doors at all nine passenger stations':'Full 0–7900 m scenery; source layouts and artwork retained'}});
 const sourceLaunch=catalog.launches.find(l=>l.id===FULL_ISLAND_LAUNCH)??sourceCatalog.launches.find(l=>l.routeId===sourceId&&l.trainId==='a246-remastered');if(!sourceLaunch)throw Error('Expected existing compatible A246 full-source pairing');
 const launch=structuredClone(catalog.launches.find(launch=>launch.id===FULL_ISLAND_LAUNCH)??sourceLaunch);Object.assign(launch,{id:FULL_ISLAND_LAUNCH,title:service.title+' · MTR A246 — Remastered cab',routeId:FULL_ISLAND_ID,routeFamilyId:family,manifestUrl:prefix+'manifest.json',routeManifestUrl:prefix+'manifest.json',distanceMeters:bounds.endMeters,durationSeconds:service.serviceStops.at(-1)!.departureSeconds,description:hasScreenDoors?'Full source extent to Quarry Bay with softened imagery, dimensional rail/platform detail, station lighting and screen doors at all nine passenger stations. Added doors follow the existing source-artwork approximation. A246 cab, operations and audio retained.':'Full source extent to Quarry Bay with softened source imagery, dimensional rail/platform details and station lighting. Existing A246 cab and source operations/audio retained.'});
 if(launch.scenarioOverride?.scenario)launch.scenarioOverride.scenario={...launch.scenarioOverride.scenario,id:FULL_ISLAND_LAUNCH,routeId:FULL_ISLAND_ID};
 catalog.launches=upsert(catalog.launches,launch);
 catalog=applyApprovedRouteRetirements(catalog);pruneRetiredIslandOwner(stage,catalog);
 writeFileSync(path.join(stage,'content/catalog.json'),json(catalog));
 // Link unaffected live families for verification only; never activate a stale complete library tree.
 for(const plural of ['routes','trains']){mkdirSync(path.join(stage,'content',plural),{recursive:true});for(const id of readdirSync(path.join(publicRoot,'content',plural))){if(plural==='routes'&&id===family)continue;symlinkSync(path.join(publicRoot,'content',plural,id),path.join(stage,'content',plural,id));}}
 const verification=verifyCanonicalContent(stage);
 const report={schemaVersion:1,stage,candidate,sourcePublicRoot:sourceRoot,sourceManifestUrl:sourceItem.manifestUrl,sourceManifestSha256:sha256(sourceManifestBytes),targetManifestSha256:originalTargetSha256,catalogSha256:sha256(catalogBytes),candidateApprovalSha256:sha256(read(candidate,'approval.json')),chunks:scenes.length,sourcePlacements:original.placements.length,doors:service.platformDoors!.length,stations:bounds.stations,verification,activated:false};
 writeFileSync(path.join(workRoot,'stage.json'),json(report));return report;
}

export function activateFullIsland(publicRoot:string,workRoot:string){
 const report=parse(workRoot,'stage.json'),stage=report.stage,snapshot=path.join(workRoot,'snapshot');
 if(existsSync(snapshot))throw Error('Existing snapshot retained; prepare a fresh stage for another activation');
 if(sha256(read(publicRoot,'content/catalog.json'))!==report.catalogSha256||sha256(read(report.sourcePublicRoot??publicRoot,report.sourceManifestUrl))!==report.sourceManifestSha256||sha256(read(publicRoot,prefix+'manifest.json'))!==report.targetManifestSha256)throw Error('Live source, remaster or catalog changed; reconcile into a fresh stage');
 if(sha256(read(report.candidate,'approval.json'))!==report.candidateApprovalSha256)throw Error('Candidate review metadata changed; restage');
 const verification=verifyCanonicalContent(stage);
 // Recheck immediately before the scoped switch, after full hash verification.
 if(sha256(read(publicRoot,'content/catalog.json'))!==report.catalogSha256||sha256(read(report.sourcePublicRoot??publicRoot,report.sourceManifestUrl))!==report.sourceManifestSha256||sha256(read(publicRoot,prefix+'manifest.json'))!==report.targetManifestSha256)throw Error('Live content changed during verification; restage');
 mkdirSync(snapshot,{recursive:true});cpSync(path.join(publicRoot,'content/catalog.json'),path.join(snapshot,'catalog.json'));
 const target=path.join(publicRoot,prefix),backup=path.join(snapshot,family);renameSync(target,backup);
 try{renameSync(path.join(stage,prefix),target);const temp=path.join(publicRoot,'content/catalog.json.island-full.tmp');cpSync(path.join(stage,'content/catalog.json'),temp);renameSync(temp,path.join(publicRoot,'content/catalog.json'));}
 catch(error){rmSync(target,{recursive:true,force:true});renameSync(backup,target);cpSync(path.join(snapshot,'catalog.json'),path.join(publicRoot,'content/catalog.json'));throw error;}
 const activated={...report,verification,activated:true,snapshot};writeFileSync(path.join(workRoot,'activation.json'),json(activated));return activated;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const publicRoot=path.resolve('public');
 if(process.argv.includes('--activate')){const work=process.argv[2];if(!work||work.startsWith('--'))throw Error('Pass the reviewed work directory before --activate');console.log(JSON.stringify(activateFullIsland(publicRoot,path.resolve(work)),null,2));}
 else {const candidate=path.resolve(process.argv[2]??'reference-content/remaster/candidates/island-full-screendoors-v2');mkdirSync('reference-content/island-full',{recursive:true});const work=process.argv[3]?path.resolve(process.argv[3]):mkdtempSync(path.resolve('reference-content/island-full/stage-'));console.log(JSON.stringify(stageFullIsland(publicRoot,candidate,work),null,2));}
}
