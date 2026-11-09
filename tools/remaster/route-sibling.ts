/** Stage and activate a saved, self-contained sibling route family. Never authors assets. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,symlinkSync,renameSync,cpSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,pinnedRead,savedName} from '../content/saved-inputs';
import {verifyCanonicalContent} from '../content/verify';
import {validateScenery} from '../../src/content/scenery';
import {validateBrightnessEvents} from '../../src/content/brightness';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(file:string)=>JSON.parse(readFileSync(file,'utf8'));

function promoteCatalog(catalog: any, promotion: any, routeId: string, family: string) {
 const route = catalog.routes.find((item: any) => item.id === routeId && item.familyId === family);
 const launch = catalog.launches.find((item: any) => item.id === promotion.launchId && item.routeId === routeId && item.routeFamilyId === family);
 assert(route && launch, 'Missing canonical route or launch');
 const train = catalog.trains.find((item: any) => item.id === launch.trainId);
 assert(train, 'Missing canonical train');
 const retired = new Set(catalog.routes.filter((item: any) => Object.hasOwn(promotion.archivedFamilies, item.familyId)).map((item: any) => item.id));
 assert(retired.has(promotion.source.variant), 'Promotion source is missing from the catalog');
 const scenario = (override: any) => override?.scenario
  ? {...override, scenario: {...override.scenario, id: undefined, routeId: undefined}}
  : override;
 const service = ({id, title, description, routeId, routeFamilyId, manifestUrl, routeManifestUrl, scenarioOverride, ...fields}: any) => ({...fields, scenarioOverride: scenario(scenarioOverride)});
 const canonical = {...launch, title: `${promotion.title} · ${train.title}`, description: promotion.description};
 catalog.routes = catalog.routes.filter((item: any) => !retired.has(item.id)).map((item: any) => item.id === routeId
  ? {...item, title: promotion.title, presentation: {...item.presentation, remasterNote: promotion.description}}
  : item);
 catalog.launches = catalog.launches.map((item: any) => {
  if (item.id === launch.id) return canonical;
  if (!retired.has(item.routeId)) return item;
  assert.deepEqual(service(item), service(launch), 'Cannot preserve a link to a different service: ' + item.id);
  const override = item.scenarioOverride;
  return {...canonical, id: item.id, ...(override?.scenario ? {scenarioOverride: {...override, scenario: {...override.scenario, routeId}}} : {})};
 });
 if (catalog.launches.some((item: any) => item.id === catalog.defaultLaunchId && item.routeId === routeId)) catalog.defaultLaunchId = launch.id;
}

export function stageRouteSibling(candidate:string,work:string,publicRoot=path.resolve('public')) {
 candidate=path.resolve(candidate);work=path.resolve(work);publicRoot=path.resolve(publicRoot);
 assert(!existsSync(work),'Use a fresh stage directory');
 const record=parse(path.join(candidate,'candidate.json'));
 const promotion=record.promotion, archivedFamilies:Record<string,string>=promotion?.archivedFamilies??{};
 const labels=record.catalog??{},launchSuffix=labels.launchIdSuffix??'-route-remastered';
 assert(/^-[a-z0-9][a-z0-9_-]*$/.test(launchSuffix),'Unsafe launch suffix');
 for(const family of [record.sourceFamily,record.targetFamily])assert(/^[a-z0-9][a-z0-9_-]*$/.test(family),'Invalid family');
 assert.notEqual(record.sourceFamily,record.targetFamily);
 const sourceUrl=`/content/routes/${record.sourceFamily}/manifest.json`,prefix=`/content/routes/${record.targetFamily}/`,targetUrl=prefix+'manifest.json';
 const sourceBytes=readFileSync(path.join(publicRoot,sourceUrl));assert.equal(sha256(sourceBytes),record.sourceManifestSha256,'Original changed; review candidate inputs');
 const source=parse(path.join(publicRoot,sourceUrl));
 const targetFile=path.join(publicRoot,targetUrl),targetHash=existsSync(targetFile)?sha256(readFileSync(targetFile)):null;
 if(record.parentTargetManifestSha256&&targetHash)assert([record.parentTargetManifestSha256,record.manifestSha256].includes(targetHash),'Live remaster changed; rebase saved layer before staging');
 if(promotion){
  assert.equal(record.coverage.length,1,'Select one canonical route to promote');
  assert.equal(targetHash,promotion.target.manifestSha256,'Promotion target changed');
  assert.equal(record.coverage[0].id,promotion.target.variant);
  assert.equal(record.coverage[0].sourceId,promotion.source.variant);
  for(const [family,digest] of Object.entries(archivedFamilies)){
   assert(/^[a-z0-9][a-z0-9_-]*$/.test(family)&&family!==record.targetFamily,'Invalid retired family');
   assert.equal(sha256(readFileSync(path.join(publicRoot,'content/routes',family,'manifest.json'))),digest,'Retired family changed');
  }
 }
 const catalogBytes=readFileSync(path.join(publicRoot,'content/catalog.json')),catalog=JSON.parse(catalogBytes.toString());
 const stage=path.join(work,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 for(const item of readdirSync(path.join(publicRoot,'content'),{withFileTypes:true}))if(!['routes','catalog.json'].includes(item.name))symlinkSync(path.join(publicRoot,'content',item.name),path.join(stage,'content',item.name));
 for(const item of readdirSync(path.join(publicRoot,'content/routes'),{withFileTypes:true}))if(item.name!==record.targetFamily&&!Object.hasOwn(archivedFamilies,item.name))symlinkSync(path.join(publicRoot,'content/routes',item.name),path.join(stage,'content/routes',item.name));
 const seen=new Set<string>();
 for(const pin of record.outputs){assert(pin.url.startsWith(prefix)&&!seen.has(pin.url),'Unsafe or duplicate candidate output');seen.add(pin.url);const name=pin.url.slice(1);savedName(name);const b=pinnedRead(path.join(candidate,'public'),name,pin);const file=path.join(stage,pin.url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);}
 const targetBytes=readFileSync(path.join(stage,targetUrl));assert.equal(sha256(targetBytes),record.manifestSha256,'Changed candidate manifest');
 const target=JSON.parse(targetBytes.toString());assert.equal(target.id,record.targetFamily);assert.equal(target.kind,'route');assert.equal(target.edition,'remastered');assert.equal(target.baseFamilyId,promotion?parse(targetFile).baseFamilyId:(source.baseFamilyId??source.id));
 const sourceLaunches=catalog.launches.filter((l:any)=>l.routeFamilyId===record.sourceFamily),newIds=new Set<string>();
 for(const coverage of record.coverage){
  const original=catalog.routes.find((r:any)=>r.id===coverage.sourceId);assert(original&&source.variants[coverage.sourceId]&&target.variants[coverage.id],'Missing source/target variant');
  const id=coverage.id;newIds.add(id);
  const originalService=parse(path.join(publicRoot,source.variants[coverage.sourceId].serviceUrl)),service=parse(path.join(stage,target.variants[id].serviceUrl));
  assert.equal(service.id,id);assert.deepEqual({...service.route,id:originalService.route.id},originalService.route);assert.deepEqual({...service.scenario,id:originalService.scenario.id,routeId:originalService.scenario.routeId},originalService.scenario);
  const visual=record.sceneryOverrides?.find((v:any)=>v.sourceId===coverage.sourceId&&v.id===id);
  if(visual){assert.equal(sha256(json(originalService.scenery)),visual.sourceSha256,'Changed source scenery settings');assert.equal(sha256(json(service.scenery)),visual.targetSha256,'Changed candidate scenery settings');assert(typeof visual.reason==='string'&&visual.reason.length>0,'Missing visual-setting scope');validateScenery(service.scenery);}
  const cabVisual=record.cabBrightnessOverrides?.find((v:any)=>v.sourceId===coverage.sourceId&&v.id===id);
  if(cabVisual){assert.equal(sha256(json(originalService.brightnessEvents??[])),cabVisual.sourceSha256,'Changed source cab brightness');assert.equal(sha256(json(service.brightnessEvents??[])),cabVisual.targetSha256,'Changed candidate cab brightness');assert(typeof cabVisual.reason==='string'&&cabVisual.reason.length>0,'Missing cab brightness scope');assert(Array.isArray(service.brightnessEvents),'Missing saved cab brightness curve');validateBrightnessEvents(service.brightnessEvents);}
  const preserved=new Set([...Object.keys(originalService),...Object.keys(service)].filter(k=>!['id','title','route','scenario','assets',...(visual?['scenery']:[]),...(cabVisual?['brightnessEvents']:[])].includes(k)));
  for(const key of preserved)assert.deepEqual(service[key],originalService[key],`Changed source service field ${key}`);
  assert.deepEqual(Object.keys(service.assets).sort(),Object.keys(originalService.assets).sort(),'Changed asset identities');
  for(const [assetId,a]of Object.entries(originalService.assets)as [string,any][]){
   const next=service.assets[assetId];for(const key of ['id','kind','sourcePath','sourceSha256'])assert.deepEqual(next[key],a[key],'Changed source asset identity');
   const deps=a.dependencies??[],nextDeps=next.dependencies??[];assert.equal(nextDeps.length,deps.length,'Changed dependency count');
   for(let i=0;i<deps.length;i++)if(deps[i].startsWith('/content/'))assert(nextDeps[i].startsWith(prefix),'Dependency escaped sibling');else assert.equal(nextDeps[i],deps[i],'Changed dependency identity');
   if(!['mesh','texture'].includes(a.kind))assert.equal(sha256(readFileSync(path.join(publicRoot,a.url))),sha256(readFileSync(path.join(stage,next.url))),'Changed nonvisual asset');
  }
  if(promotion)continue;
  catalog.routes=catalog.routes.filter((r:any)=>r.id!==id);catalog.routes.push({...original,id,title:labels.routeTitle??original.title,familyTitle:labels.presentation?.familyTitle??original.familyTitle,familyId:record.targetFamily,baseFamilyId:record.sourceFamily,edition:'remastered',manifestUrl:targetUrl,presentation:{...original.presentation,...labels.presentation,remasterNote:labels.note??'Saved route visual remaster'}});
  for(const launch of sourceLaunches.filter((l:any)=>l.routeId===coverage.sourceId)){
   const launchId=launch.id+launchSuffix,override=structuredClone(launch.scenarioOverride);
   const collision=catalog.launches.find((l:any)=>l.id===launchId);assert(!collision||collision.routeFamilyId===record.targetFamily,'Launch suffix collides with another family');
   if(override?.scenario){override.scenario.id=launchId;override.scenario.routeId=id;}
   catalog.launches=catalog.launches.filter((l:any)=>l.id!==launchId);
   catalog.launches.push({...launch,id:launchId,title:launch.title+(labels.launchTitleSuffix??' [Remastered route]'),routeId:id,routeFamilyId:record.targetFamily,routeManifestUrl:targetUrl,manifestUrl:targetUrl,scenarioOverride:override,description:labels.description??'Saved visual remaster; original train, operations and recordings retained.'});
  }
 }
 assert.equal(newIds.size,Object.keys(target.variants).length,'Candidate coverage mismatch');
 if(promotion)promoteCatalog(catalog,promotion,record.coverage[0].id,record.targetFamily);
 writeFileSync(path.join(stage,'content/catalog.json'),json(catalog));
 const verification=verifyCanonicalContent(stage);
 const staging={schemaVersion:1,candidate,publicRoot,stage,sourceFamily:record.sourceFamily,targetFamily:record.targetFamily,sourceUrl,targetUrl,sourceManifestSha256:sha256(sourceBytes),targetManifestSha256:targetHash,catalogSha256:sha256(catalogBytes),stagedManifestSha256:sha256(targetBytes),stagedCatalogSha256:sha256(json(catalog)),verification,archivedFamilies};
 writeFileSync(path.join(work,'staging.json'),json(staging));return staging;
}
export function activateRouteSibling(work:string){
 const r=parse(path.join(work,'staging.json')),{stage,publicRoot}=r;
 const archivedFamilies:Record<string,string>=r.archivedFamilies??{};
 const guard=()=>{
  assert.equal(sha256(readFileSync(path.join(publicRoot,'content/catalog.json'))),r.catalogSha256,'Live catalog changed; restage');
  assert.equal(sha256(readFileSync(path.join(publicRoot,r.sourceUrl))),r.sourceManifestSha256,'Source family changed');
  const target=path.join(publicRoot,r.targetUrl);assert.equal(existsSync(target)?sha256(readFileSync(target)):null,r.targetManifestSha256,'Target family changed');
  assert.equal(sha256(readFileSync(path.join(stage,r.targetUrl))),r.stagedManifestSha256,'Staged manifest changed');
  assert.equal(sha256(readFileSync(path.join(stage,'content/catalog.json'))),r.stagedCatalogSha256,'Staged catalog changed');
  for(const [family,digest] of Object.entries(archivedFamilies)){
   assert(/^[a-z0-9][a-z0-9_-]*$/.test(family)&&family!==r.targetFamily,'Invalid retired family');
   assert.equal(sha256(readFileSync(path.join(publicRoot,'content/routes',family,'manifest.json'))),digest,'Retired family changed; restage');
  }
 };
 guard();const verification=verifyCanonicalContent(stage),backup=path.join(work,'original-public/content');mkdirSync(path.join(backup,'routes'),{recursive:true});
 cpSync(path.join(publicRoot,'content/catalog.json'),path.join(backup,'catalog.json'));
 guard();const target=path.dirname(path.join(publicRoot,r.targetUrl)),old=path.join(backup,'routes',r.targetFamily),saved=existsSync(target);
 if(saved)renameSync(target,old);
 const moved:string[]=[];
 try{
  renameSync(path.dirname(path.join(stage,r.targetUrl)),target);
  for(const family of Object.keys(archivedFamilies)){
   renameSync(path.join(publicRoot,'content/routes',family),path.join(backup,'routes',family));
   moved.push(family);
  }
  const temp=path.join(publicRoot,'content/catalog.json.route-sibling.tmp');writeFileSync(temp,readFileSync(path.join(stage,'content/catalog.json')));renameSync(temp,path.join(publicRoot,'content/catalog.json'));
 }catch(error){for(const family of moved.reverse())renameSync(path.join(backup,'routes',family),path.join(publicRoot,'content/routes',family));if(existsSync(target))renameSync(target,path.join(work,'failed-target'));if(saved)renameSync(old,target);throw error;}
 const result={status:'active-awaiting-user-visual-review',verification,backup,sourceFamily:r.sourceFamily,targetFamily:r.targetFamily,archivedFamilies:moved};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [cmd,a,b,c]=process.argv.slice(2);if(cmd==='stage'&&a&&b)console.log(JSON.stringify(stageRouteSibling(a,b,c)));else if(cmd==='activate'&&a)console.log(JSON.stringify(activateRouteSibling(a)));else throw Error('Use stage <saved-candidate> <fresh-work-root> [public-root] or activate <work-root>');}
