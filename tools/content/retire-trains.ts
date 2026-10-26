/** Scoped retirement of saved train owners; no source conversion or asset generation. */
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,symlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import type {ContentLibrary} from '../../src/content/library';
import {compatibleLaunchId,resolveLibraryLaunch} from '../../src/content/library';
import {applyApprovedTrainRetirements,approvedTrainRetirements} from './trainRetirements';
import {verifyCanonicalContent} from './verify';
const hash=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
function handling(train:any){
 const copy=structuredClone(train);
 for(const key of ['diagnostics','cockpit','sounds','playback'])delete copy[key];
 delete copy.definition.id;delete copy.definition.name;
 return copy;
}
function ownerSnapshot(publicRoot:string){
 const result:Record<string,string>={'content/catalog.json':hash(readFileSync(path.join(publicRoot,'content/catalog.json')))};
 for(const plural of ['routes','trains'])for(const id of readdirSync(path.join(publicRoot,'content',plural))){
  const file=`content/${plural}/${id}/manifest.json`;
  if(existsSync(path.join(publicRoot,file)))result[file]=hash(readFileSync(path.join(publicRoot,file)));
 }
 return result;
}
export function retireApprovedTrains(publicRoot=path.resolve('public'),activate=false,workParent=path.resolve('reference-content/train-retirements')){
 const snapshot=ownerSnapshot(publicRoot),before=read(path.join(publicRoot,'content/catalog.json')) as ContentLibrary;
 const catalog=applyApprovedTrainRetirements(before);
 const retired=approvedTrainRetirements.filter(retirement=>before.trains.some(train=>retirement.sourceIds.includes(train.id))&&!catalog.trains.some(train=>retirement.sourceIds.includes(train.id)));
 if(!retired.length)return {alreadyRetired:true};
 const affected=before.launches.filter(launch=>retired.some(retirement=>retirement.sourceIds.includes(launch.trainId)));
 const retiredFamilies=new Set(retired.map(retirement=>retirement.familyId));
 for(const family of retiredFamilies)if(catalog.trains.some(train=>train.familyId===family))throw Error(`Cannot archive a train family with retained configurations: ${family}`);
 // Check physics against both saved source configurations before deleting either owner.
 for(const retirement of retired){
  const replacement=catalog.trains.find(train=>train.id===retirement.replacementId)!;
  const replacementOwner=read(path.join(publicRoot,replacement.manifestUrl!));
  const replacementTrain=read(path.join(publicRoot,replacementOwner.variants[replacement.id].trainUrl));
  const originalOwner=read(path.join(publicRoot,`content/trains/${retirement.familyId}/manifest.json`));
  for(const id of retirement.sourceIds){
   const variant=originalOwner.variants[id];if(!variant)throw Error(`Missing retired configuration ${id}`);
   if(!isDeepStrictEqual(handling(read(path.join(publicRoot,variant.trainUrl))),handling(replacementTrain)))throw Error(`Replacement changes handling for ${id}`);
  }
 }
 for(const original of affected){
  const replacement=catalog.launches.find(launch=>launch.id===original.id)!;
  const comparable=(launch:typeof original)=>({routeId:launch.routeId,routeFamilyId:launch.routeFamilyId,routeManifestUrl:launch.routeManifestUrl,stops:launch.stops,distanceMeters:launch.distanceMeters,durationSeconds:launch.durationSeconds,
   override:launch.scenarioOverride?{...launch.scenarioOverride,scenario:launch.scenarioOverride.scenario?{...launch.scenarioOverride.scenario,trainId:'same'}:undefined}:undefined});
  if(!isDeepStrictEqual(comparable(original),comparable(replacement)))throw Error(`Retirement changes route operations: ${original.id}`);
  const compatible=resolveLibraryLaunch(catalog,compatibleLaunchId(replacement.routeId,replacement.trainId));
  if(compatible.routeId!==replacement.routeId||compatible.trainId!==replacement.trainId)throw Error('Compatible link no longer resolves to the same route and train');
 }
 mkdirSync(workParent,{recursive:true});const work=mkdtempSync(path.join(workParent,[...retiredFamilies].join('-')+'-'));
 const stage=path.join(work,'staged-public');mkdirSync(path.join(stage,'content/trains'),{recursive:true});
 symlinkSync(path.resolve(publicRoot,'content/routes'),path.join(stage,'content/routes'),'dir');
 for(const id of readdirSync(path.join(publicRoot,'content/trains')))if(!retiredFamilies.has(id))symlinkSync(path.resolve(publicRoot,'content/trains',id),path.join(stage,'content/trains',id),'dir');
 writeFileSync(path.join(stage,'content/catalog.json'),json(catalog));
 const verification=verifyCanonicalContent(stage);
 writeFileSync(path.join(work,'catalog.before.json'),json(before));
 mkdirSync(path.join(work,'content'),{recursive:true});writeFileSync(path.join(work,'content/catalog.json'),json(before));
 writeFileSync(path.join(work,'catalog.after.json'),json(catalog));
 const report={activated:false,archive:work,retiredFamilies:[...retiredFamilies],replacedLaunches:affected.map(launch=>launch.id),verification,sourceSnapshot:snapshot,
  userEvidence:retired.map(retirement=>retirement.userEvidence)};
 writeFileSync(path.join(work,'report.json'),json(report));
 if(!activate)return report;
 if(!isDeepStrictEqual(ownerSnapshot(publicRoot),snapshot))throw Error('Live content changed during retirement verification; reconcile and retry');
 const catalogFile=path.join(publicRoot,'content/catalog.json'),temporary=catalogFile+`.retire-${process.pid}.tmp`;
 writeFileSync(temporary,json(catalog));
 const moved:string[]=[];
 try{
  renameSync(temporary,catalogFile);
  for(const family of retiredFamilies){
   const archive=path.join(work,'content/trains',family);mkdirSync(path.dirname(archive),{recursive:true});
   renameSync(path.join(publicRoot,'content/trains',family),archive);moved.push(family);
  }
 }catch(error){
  for(const family of moved.reverse())renameSync(path.join(work,'content/trains',family),path.join(publicRoot,'content/trains',family));
  writeFileSync(temporary,json(before));renameSync(temporary,catalogFile);throw error;
 }
 const after=ownerSnapshot(publicRoot);
 for(const [file,sha] of Object.entries(snapshot))if(file!=='content/catalog.json'&&![...retiredFamilies].some(family=>file===`content/trains/${family}/manifest.json`)&&after[file]!==sha)throw Error(`Unrelated owner changed during retirement: ${file}`);
 report.activated=true;writeFileSync(path.join(work,'report.json'),json(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(retireApprovedTrains(undefined,process.argv.includes('--activate')),null,2));
