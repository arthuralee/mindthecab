/** Saved-content-only staging/activation. No import, image generation or runtime changes. */
import {readFileSync,writeFileSync,mkdirSync,cpSync,symlinkSync,readdirSync,existsSync,renameSync,constants} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {verifyCanonicalContent} from '../content/verify';
import {applyLibraryMetadata} from '../content/libraryMetadata';
import {applyFServiceSelection,F_SERVICE_SELECTION,isRetiredFRoute,pruneRetiredFOwner} from '../content/fServiceSelection';
import {retainSavedGround} from './ground';
import {repairSavedFAnnouncements} from '../content/repair-f-announcements';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const family='nyc-f-remastered',prefix=`/content/routes/${family}/`;
const parse=(root:string,file:string)=>JSON.parse(readFileSync(path.join(root,file),'utf8'));
export function stageFRemaster(candidate:string,workRoot:string,publicRoot=path.resolve('public')) {
 const approval=parse(candidate,'approval.json'),mappingBytes=readFileSync(path.join(candidate,'mappings.json')),mappings=JSON.parse(mappingBytes.toString());
 assert.equal(approval.mappingsSha256,sha(mappingBytes),'Changed candidate mappings');
 const outputs=new Map<string,any>(approval.outputs.map((f:any)=>[f.path,f]));
 const checked=new Map<string,Buffer>();
 const candidateFile=(file:string)=>{if(path.isAbsolute(file)||file.includes('..'))throw Error('Unsafe candidate file');if(checked.has(file))return checked.get(file)!;const p=outputs.get(file),b=readFileSync(path.join(candidate,file));if(!p||p.bytes!==b.length||p.sha256!==sha(b))throw Error(`Unpinned/changed saved candidate ${file}`);checked.set(file,b);return b;};
 for(const file of outputs.keys())candidateFile(file);
 const liveSourceFile=path.join(publicRoot,'content/routes/nyc-f/manifest.json');
 const liveSourceManifestBytes=existsSync(liveSourceFile)?readFileSync(liveSourceFile):undefined;
 const archiveRoot=path.resolve(F_SERVICE_SELECTION.archivePublicRoot);
 const sourceRoot=liveSourceManifestBytes&&sha(liveSourceManifestBytes)===mappings.sourceManifestSha256?publicRoot:archiveRoot;
 const sourceManifestBytes=readFileSync(path.join(sourceRoot,'content/routes/nyc-f/manifest.json')),sourceManifest=JSON.parse(sourceManifestBytes.toString());
 assert.equal(sha(sourceManifestBytes),mappings.sourceManifestSha256,'Original family changed; review saved mappings');
 const sourcePins=new Map<string,any>(sourceManifest.files.map((f:any)=>[f.url,f]));
 if(liveSourceManifestBytes&&sourceRoot!==publicRoot){
  const liveSource=JSON.parse(liveSourceManifestBytes.toString());
  for(const [id,variant]of Object.entries(liveSource.variants))assert.deepEqual(variant,sourceManifest.variants[id],'Live source variant changed; review saved mappings');
  for(const pin of liveSource.files)if(/\/(?:assets|variants)\//.test(pin.url))assert.deepEqual(pin,sourcePins.get(pin.url),'Live source input changed; review saved mappings');
 }
 const sourceRead=(url:string)=>{const p=sourcePins.get(url),b=readFileSync(path.join(sourceRoot,url));if(!p||p.bytes!==b.length||p.sha256!==sha(b))throw Error(`Unpinned/changed original ${url}`);return b;};
 const catalogBytes=readFileSync(path.join(publicRoot,'content/catalog.json')),catalog=JSON.parse(catalogBytes.toString());
 const archiveCatalogFile=path.join(archiveRoot,'content/catalog.json');
 const archiveCatalog=existsSync(archiveCatalogFile)?JSON.parse(readFileSync(archiveCatalogFile,'utf8')):undefined;
 const targetManifestBytes=readFileSync(path.join(publicRoot,prefix,'manifest.json')),manifest=JSON.parse(targetManifestBytes.toString()),parentManifest=structuredClone(manifest);
 const stage=path.join(workRoot,'public');if(existsSync(stage))throw Error('Use a fresh staging directory');
 mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 // Unaffected owners remain the live immutable files during private verification.
 for(const item of readdirSync(path.join(publicRoot,'content'),{withFileTypes:true}))if(item.name!=='routes'&&item.name!=='catalog.json')symlinkSync(path.join(publicRoot,'content',item.name),path.join(stage,'content',item.name));
 for(const item of readdirSync(path.join(publicRoot,'content/routes'),{withFileTypes:true}))if(item.name!==family)symlinkSync(path.join(publicRoot,'content/routes',item.name),path.join(stage,'content/routes',item.name));
 cpSync(path.join(publicRoot,prefix),path.join(stage,prefix),{recursive:true,mode:constants.COPYFILE_FICLONE});
 const pins=new Map<string,any>(manifest.files.map((f:any)=>[f.url,f]));
 const put=(url:string,b:Buffer)=>{const file=path.join(stage,url);if(existsSync(file)&&url.startsWith(prefix+'assets/')&&!readFileSync(file).equals(b))throw Error('Immutable asset collision');mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);pins.set(url,{url,bytes:b.length,sha256:sha(b)});return url;};
 const asset=(ext:string,b:Buffer)=>put(prefix+'assets/'+sha(b)+ext,b);
 const imageMap=new Map<string,any>(mappings.images.map((m:any)=>[m.sourceUrl,m])),meshMap=new Map<string,any>(mappings.meshes.map((m:any)=>[m.sourceUrl,m]));
 const copied=new Map<string,string>(),candidateCopied=new Map<string,string>();
 const copyCandidate=(file:string):string=>{
  if(candidateCopied.has(file))return candidateCopied.get(file)!;
  const b=candidateFile(file);let output=b;
  if(file.endsWith('.gltf')){const g=JSON.parse(b.toString());for(const r of [...g.buffers??[],...g.images??[]]){if(!r.uri||r.uri.startsWith('data:'))continue;if(path.posix.isAbsolute(r.uri)||r.uri.includes(':')||r.uri.includes('..'))throw Error('Unconfined saved mesh resource');r.uri=copyCandidate(path.posix.join(path.posix.dirname(file),r.uri));}output=json(g);}
  const url=asset(path.extname(file),output);candidateCopied.set(file,url);return url;
 };
 const rewrite=(value:any,base?:string,key?:string):any=>{
  if(typeof value==='string'){if(value.startsWith('/content/'))return copySource(value);if(key==='uri'&&base&&!value.startsWith('data:'))return copySource(path.posix.resolve(path.posix.dirname(base),value));return value;}
  if(Array.isArray(value))return value.map(v=>rewrite(v,base));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['provenance','sources'].includes(k)?v:rewrite(v,base,k)]));return value;
 };
 const copySource=(url:string):string=>{
  if(copied.has(url))return copied.get(url)!;
  const b=sourceRead(url),replacement=meshMap.get(url)??imageMap.get(url);
  if(replacement){assert.equal(replacement.sourceSha256,sha(b),'Stale source replacement');const result=copyCandidate(replacement.file);copied.set(url,result);return result;}
  const out=/\.(gltf|json)$/.test(url)?json(rewrite(JSON.parse(b.toString()),url)):b;
  const result=asset(path.extname(url),out);copied.set(url,result);return result;
 };
 const summaries:any[]=[];
 for(const source of mappings.variants){
  if(!F_SERVICE_SELECTION.retainedSourceIds.includes(source.id))continue;
  const sourceVariant=sourceManifest.variants[source.id];if(!sourceVariant)throw Error('Missing source variant');
  const input=sourceRead(sourceVariant.serviceUrl);assert.equal(sha(input),source.serviceSha256,'Source service changed');
  const original=JSON.parse(input.toString()),service=rewrite(original),id=source.id+'-remastered';
  service.id=id;service.title=original.title+' [Remastered]';service.route.id=id;service.scenario.id=id;service.scenario.routeId=id;
  let changedPlacements=0,profilePlacements=0;
  for(const [key,a] of Object.entries(service.assets) as [string,any][]){
   const sourceAsset=original.assets[key],replacement=meshMap.get(sourceAsset.url),p=pins.get(a.url);
   a.bytes=p.bytes;a.sha256=p.sha256;
   if(imageMap.has(sourceAsset.url)){const size=imageMap.get(sourceAsset.url).outputDimensions;a.width=size[0];a.height=size[1];}
   if(replacement?.materialMode)a.materialMode=replacement.materialMode;
  }
  for(const p of service.placements){const m=meshMap.get(original.assets[p.assetId].url);if(m)changedPlacements++;if(m?.addedRailQuads)profilePlacements++;}
  const recovery=mappings.recovery?.variants.find((v:any)=>v.sourceVariantId===source.id),recoveredAssets=new Map<string,any>((mappings.recovery?.assets??[]).map((a:any)=>[a.id,a]));
  const includeRecovered=(assetId:string)=>{if(service.assets[assetId])return;const input=recoveredAssets.get(assetId);if(!input)throw Error('Missing saved recovered asset '+assetId);for(const dep of input.dependencies??[])includeRecovered(dep);const {file,alphaMode,...metadata}=input,url=copyCandidate(file),pin=pins.get(url);service.assets[assetId]={...metadata,url,bytes:pin.bytes,sha256:pin.sha256};};
  const placementIds=new Set(service.placements.map((p:any)=>p.id));
  for(const placement of recovery?.placements??[]){if(placementIds.has(placement.id))throw Error('Recovery duplicates an existing source placement');includeRecovered(placement.assetId);placementIds.add(placement.id);service.placements.push(placement);}
  // Everything operational is exact, except the identity of the separately selected route.
  for(const key of Object.keys(original).filter(k=>!['id','title','route','scenario','assets','placements'].includes(k)))assert.deepEqual(service[key],original[key],`Unexpected ${key} change`);
  assert.deepEqual(service.placements.slice(0,original.placements.length),original.placements,'Existing source placement changed');
  assert.deepEqual({...service.route,id:original.route.id},original.route);assert.deepEqual({...service.scenario,id:original.scenario.id,routeId:original.scenario.routeId},original.scenario);
  const local=prefix+`variants/${id}/`,serviceUrl=put(local+'service.json',json(service)),evidence:Record<string,string>={};
  for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url=sourceVariant.evidence?.[name];if(url)evidence[name]=put(local+name,sourceRead(url));}
  const stopCoverage=original.serviceStops.map((stop:any)=>({id:stop.id,name:stop.name,positionMeters:stop.positionMeters,changedPlacements:original.placements.filter((p:any)=>Math.abs(p.positionMeters-stop.positionMeters)<=225&&meshMap.has(original.assets[p.assetId].url)).length}));
  if(stopCoverage.some((stop:any)=>stop.changedPlacements===0))throw Error('No visible-area treatment at a source service stop; inspect coverage before claiming full extent');
  const summary={id,sourceId:source.id,sourceServiceSha256:sha(input),totalPlacements:original.placements.length,changedPlacements,profilePlacements,recoveredPlacements:recovery?.placements.length??0,endMeters:source.endMeters,stopCoverage};summaries.push(summary);
  evidence['REMASTER.md']=put(local+'REMASTER.md',Buffer.from(`# ${service.title}\n\nSource variant: ${source.id}. Full supplied extent: 0–${source.endMeters} m; all ${service.serviceStops.length} source stops and their operating/audio bindings retained.\n\nFaithful-realism visual pass: saved concrete restoration, code-authored ceramic/steel/rail surface detail, append-only rail profiles and source-matched saved Stillwell/departure architectural assets. ${changedPlacements}/${original.placements.length} source placements reference changed meshes. Station names, mosaics, advertisements, passengers, source colour bands and other inherited artwork remain; this is not a bespoke reconstruction of every object.\n\nFeedback recovery adds ${recovery?.placements.length??0} recovered or authored visual placements at their exact saved IR poses. Supplied track pieces resolve old folder references; through-track bed/running-rail continuations fill the uncovered 25 m switch blocks at 24050, 40525 and 44100 m (without changing existing switch pieces or helper rails); native zero-scale-to-one recovery restores Lexington platform/columns. Source baked brightness is retained through saved material calibration or original artwork fallback. Exact substitutions and source/output hashes are in faithful-evidence/mappings.json. Original placements and all operational data are unchanged.\n\nSource-study direction A selected by Arthur. Playable candidate awaits user visual review; style selection and integrity checks do not approve new artwork. All inherited import/operational limitations remain in IMPORT-REPORT, with the above repairs superseding the matching historical omissions. Cab, camera, train handling, recordings, announcements, stopping patterns and track alignment are unchanged.\n\nDetailed saved mappings, exact output hashes and candidate status are in the family evidence directory. Representative cab/motion/performance review is recorded in docs/reports/f-line-faithful-remaster.md.\n`));
  manifest.variants[id]={...sourceVariant,id,title:service.title,serviceUrl,presentation:{...sourceVariant.presentation,sceneryLighting:'daylight'},evidence,provenance:{sourceVariantId:source.id,sourceServiceSha256:sha(input),candidateApprovalSha256:sha(readFileSync(path.join(candidate,'approval.json')))}};
  const sourceItem=catalog.routes.find((r:any)=>r.id===source.id)??(isRetiredFRoute(source.id)?archiveCatalog?.routes.find((r:any)=>r.id===source.id):undefined);if(!sourceItem)throw Error('Missing catalog source');
  catalog.routes=catalog.routes.filter((r:any)=>r.id!==id);catalog.routes.push({...sourceItem,id,title:sourceItem.title+' [Remastered]',familyId:family,baseFamilyId:'nyc-f',edition:'remastered',manifestUrl:prefix+'manifest.json',presentation:{...sourceItem.presentation,shortenedForTesting:false,remasterNote:'Full source extent · faithful materials and selected geometry'}});
  const sourceLaunches=catalog.launches.filter((l:any)=>l.routeId===source.id);
  for(const launch of sourceLaunches){const launchId=launch.id+'-route-remastered',scenarioOverride=structuredClone(launch.scenarioOverride);if(scenarioOverride?.scenario){scenarioOverride.scenario.id=launchId;scenarioOverride.scenario.routeId=id;}catalog.launches=catalog.launches.filter((l:any)=>l.id!==launchId);catalog.launches.push({...launch,id:launchId,title:launch.title+' [Remastered route]',routeId:id,routeFamilyId:family,manifestUrl:prefix+'manifest.json',routeManifestUrl:prefix+'manifest.json',scenarioOverride,description:'Full source extent, faithful scenery material/geometry pass; existing train and sound retained.'});}
 }
 const approvalUrl=put(prefix+'faithful-evidence/approval.json',readFileSync(path.join(candidate,'approval.json')));
 put(prefix+'faithful-evidence/mappings.json',json({schemaVersion:1,provenance:mappings}));put(prefix+'faithful-evidence/coverage.json',json(summaries));
 // Temporary authoring evidence is archived privately; final publication prunes it.
 put(prefix+'REMASTER.md',Buffer.from(`# NYC Subway F remastered family\n\nExisting partial checkpoint retained. ${mappings.variants.length} additional full supplied service variants receive the faithful-realism pass. Per-variant REMASTER.md and faithful-evidence/coverage.json define actual coverage and retained source artwork. Pending playable user visual review. Saved status: ${approvalUrl.replace(prefix,'')}.\n`));
 manifest.sources=[...new Map([...manifest.sources,...sourceManifest.sources].map((s:any)=>[JSON.stringify(s),s])).values()];
 manifest.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha(json({variants:manifest.variants,files:manifest.files})).slice(0,24);
 writeFileSync(path.join(stage,prefix,'manifest.json'),json(manifest));writeFileSync(path.join(stage,'content/catalog.json'),json(applyLibraryMetadata(applyFServiceSelection(catalog))));
 const ground=retainSavedGround(stage,parentManifest,publicRoot,F_SERVICE_SELECTION.retainedSourceIds.map(id=>id+'-remastered'));
 repairSavedFAnnouncements(stage);
 const pruning=pruneRetiredFOwner(stage,JSON.parse(readFileSync(path.join(stage,'content/catalog.json'),'utf8')));
 const record={schemaVersion:1,candidate:path.resolve(candidate),publicRoot,stage,catalogSha256:sha(catalogBytes),sourceManifestSha256:liveSourceManifestBytes?sha(liveSourceManifestBytes):null,targetManifestSha256:sha(targetManifestBytes),summaries,ground,pruning,buildId:pruning?.buildId??ground?.buildId??manifest.buildId};
 mkdirSync(workRoot,{recursive:true});writeFileSync(path.join(workRoot,'staging.json'),json(record));
 return record;
}
export function activateFRemaster(workRoot:string) {
 const record=parse(workRoot,'staging.json'),{publicRoot,stage}=record;
 const reconcileGuard=()=>{
  assert.equal(sha(readFileSync(path.join(publicRoot,'content/catalog.json'))),record.catalogSha256,'Live catalog changed; restage against the latest content');
  const sourceFile=path.join(publicRoot,'content/routes/nyc-f/manifest.json');
  assert.equal(existsSync(sourceFile)?sha(readFileSync(sourceFile)):null,record.sourceManifestSha256,'Original family changed');
  assert.equal(sha(readFileSync(path.join(publicRoot,prefix,'manifest.json'))),record.targetManifestSha256,'Remastered family changed');
 };
 reconcileGuard();
 const verification=verifyCanonicalContent(stage),backup=path.join(workRoot,'original-public/content/routes');mkdirSync(backup,{recursive:true});
 writeFileSync(path.join(workRoot,'original-public/content/catalog.json'),readFileSync(path.join(publicRoot,'content/catalog.json')));
 reconcileGuard();
 renameSync(path.join(publicRoot,prefix),path.join(backup,family));
 try{renameSync(path.join(stage,prefix),path.join(publicRoot,prefix));}catch(error){renameSync(path.join(backup,family),path.join(publicRoot,prefix));throw error;}
 const catalogTemporary=path.join(publicRoot,'content/catalog.json.f-faithful.tmp');writeFileSync(catalogTemporary,readFileSync(path.join(stage,'content/catalog.json')));renameSync(catalogTemporary,path.join(publicRoot,'content/catalog.json'));
 writeFileSync(path.join(workRoot,'activation.json'),json({status:'active-awaiting-user-visual-review',buildId:record.buildId,verification,backup:path.join(workRoot,'original-public'),note:'Stage is partial after activation; never copy it over the full live tree'}));return verification;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [command,candidate,work]=process.argv.slice(2);if(command==='stage')console.log(JSON.stringify(stageFRemaster(path.resolve(candidate),path.resolve(work)),(_,v)=>Array.isArray(v)&&v.length>2?`[${v.length} records]`:v));else if(command==='activate')console.log(JSON.stringify(activateFRemaster(path.resolve(candidate))));else throw Error('Use stage <saved-candidate> <fresh-work-root> or activate <work-root>');}
