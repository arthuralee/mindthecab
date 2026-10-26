/** Family-scoped publication with immutable input checks and a recoverable backup. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,readdirSync,cpSync,symlinkSync,renameSync,rmSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {repairSavedPiccadillyAnnouncements,savedPiccadillyAnnouncements} from './repair-piccadilly-announcements';
import {verifyCanonicalContent} from './verify';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
export function stagePiccadillyAnnouncements(root=path.resolve('public'),candidateRoot=path.resolve(savedPiccadillyAnnouncements),workParent=path.resolve('reference-content/piccadilly-announcement-repair')){
 const snapshot=()=>Object.fromEntries(['/content/catalog.json',...['routes','trains'].flatMap(k=>readdirSync(path.join(root,'content',k)).map(id=>`/content/${k}/${id}/manifest.json`))].map(url=>[url,sha(readFileSync(path.join(root,url)))]));
 const before=snapshot(),owner='content/routes/piccadilly-line';mkdirSync(workParent,{recursive:true});const work=mkdtempSync(path.join(workParent,'publication-')),stage=path.join(work,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 cpSync(path.join(root,owner),path.join(stage,owner),{recursive:true});writeFileSync(path.join(stage,'content/catalog.json'),readFileSync(path.join(root,'content/catalog.json')));
 const repairs=repairSavedPiccadillyAnnouncements(stage,candidateRoot),manifest=JSON.parse(readFileSync(path.join(root,owner,'manifest.json'),'utf8'));
 const originalCatalog=readFileSync(path.join(root,'content/catalog.json')),previousCatalog=JSON.parse(originalCatalog.toString()),nextCatalog=JSON.parse(readFileSync(path.join(stage,'content/catalog.json'),'utf8'));
 for(const launch of nextCatalog.launches){const previous=previousCatalog.launches.find((l:any)=>l.id===launch.id);if(manifest.variants[launch.routeId]&&launch.scenarioOverride?.serviceStops){const stop=launch.scenarioOverride.serviceStops.find((s:any)=>s.id==='knightsbridge'),oldStop=previous?.scenarioOverride?.serviceStops?.find((s:any)=>s.id==='knightsbridge');if(stop&&!oldStop?.arrivalAssetId)delete stop.arrivalAssetId;}}
 if(!isDeepStrictEqual(previousCatalog,nextCatalog))throw Error('Audio recovery changed unrelated catalog fields');
 for(const v of Object.values(manifest.variants)as any[]){
  const a=JSON.parse(readFileSync(path.join(root,v.serviceUrl),'utf8')),b=JSON.parse(readFileSync(path.join(stage,v.serviceUrl),'utf8'));
  // Only the new arrival binding, one asset and recovery evidence may differ.
  if(!a.serviceStops.find((s:any)=>s.id==='knightsbridge').arrivalAssetId){const stop=b.serviceStops.find((s:any)=>s.id==='knightsbridge');delete b.assets[stop.arrivalAssetId];delete stop.arrivalAssetId;}
  delete a.report;delete b.report;if(!isDeepStrictEqual(a,b))throw Error('Audio recovery changed route operations/scenery '+v.id);
 }
 for(const kind of ['routes','trains']){mkdirSync(path.join(stage,'content',kind),{recursive:true});for(const id of readdirSync(path.join(root,'content',kind))){if(kind==='routes'&&id==='piccadilly-line')continue;symlinkSync(path.join(root,'content',kind,id),path.join(stage,'content',kind,id));}}
 const verification=verifyCanonicalContent(stage),report={work,stage,sourceSnapshot:before,repairs,verification,activated:false};writeFileSync(path.join(work,'stage.json'),json(report));
 return {...report,activate(){
  if(!isDeepStrictEqual(snapshot(),before))throw Error('Live library changed during announcement verification; restage');
  const target=path.join(root,owner),backup=path.join(work,'previous-piccadilly-line'),catalogFile=path.join(root,'content/catalog.json'),temp=path.join(root,'content/catalog.piccadilly-audio.tmp');writeFileSync(path.join(work,'previous-catalog.json'),originalCatalog);renameSync(target,backup);let installed=false;
  try{renameSync(path.join(stage,owner),target);installed=true;writeFileSync(temp,readFileSync(path.join(stage,'content/catalog.json')));renameSync(temp,catalogFile);}catch(error){if(installed)rmSync(target,{recursive:true});renameSync(backup,target);writeFileSync(catalogFile,originalCatalog);rmSync(temp,{force:true});throw error;}
  report.activated=true;writeFileSync(path.join(work,'activation.json'),json(report));return report;
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const staged=stagePiccadillyAnnouncements(),report=process.argv.includes('--activate')?staged.activate():staged;console.log(json({work:report.work,stage:report.stage,repairs:report.repairs,verification:report.verification,activated:report.activated}));}
