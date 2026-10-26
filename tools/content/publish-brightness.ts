/** Scoped, recoverable activation of brightness-only route metadata. */
import{readFileSync,writeFileSync,mkdirSync,mkdtempSync,readdirSync,cpSync,symlinkSync,renameSync,rmSync,constants}from'node:fs';import path from'node:path';import{createHash}from'node:crypto';import{isDeepStrictEqual}from'node:util';import{pathToFileURL}from'node:url';
import{repairSavedCabBrightness}from'./repair-brightness';import{verifyCanonicalContent}from'./verify';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
export function stageCabBrightness(root=path.resolve('public')){
 const snapshot=()=>Object.fromEntries(['/content/catalog.json',...['routes','trains'].flatMap(k=>readdirSync(path.join(root,'content',k)).map(id=>`/content/${k}/${id}/manifest.json`))].map(url=>[url,sha(readFileSync(path.join(root,url)))]));
 const before=snapshot(),parent=path.resolve('reference-content/cab-brightness');mkdirSync(parent,{recursive:true});const work=mkdtempSync(path.join(parent,'publication-')),stage=path.join(work,'public');mkdirSync(path.join(stage,'content'),{recursive:true});
 cpSync(path.join(root,'content/routes'),path.join(stage,'content/routes'),{recursive:true,mode:constants.COPYFILE_FICLONE});symlinkSync(path.join(root,'content/trains'),path.join(stage,'content/trains'),'dir');writeFileSync(path.join(stage,'content/catalog.json'),readFileSync(path.join(root,'content/catalog.json')));
 const repairs=repairSavedCabBrightness(stage),affected=readdirSync(path.join(stage,'content/routes')).filter(id=>sha(readFileSync(path.join(stage,'content/routes',id,'manifest.json')))!==before[`/content/routes/${id}/manifest.json`]);
 for(const id of affected){const owner=JSON.parse(readFileSync(path.join(root,'content/routes',id,'manifest.json'),'utf8'));for(const v of Object.values(owner.variants)as any[]){const a=JSON.parse(readFileSync(path.join(root,v.serviceUrl),'utf8')),b=JSON.parse(readFileSync(path.join(stage,v.serviceUrl),'utf8'));delete a.brightnessEvents;delete b.brightnessEvents;delete a.report;delete b.report;if(!isDeepStrictEqual(a,b))throw Error('Brightness refresh changed route operations '+v.id);}}
 const verification=verifyCanonicalContent(stage),report={work,stage,repairs,affected,sourceSnapshot:before,verification,activated:false};writeFileSync(path.join(work,'stage.json'),json(report));
 return{...report,activate(){
  if(!isDeepStrictEqual(snapshot(),before))throw Error('Live library changed during brightness verification; restage');
  const moved:string[]=[],installed:string[]=[];mkdirSync(path.join(work,'previous-routes'),{recursive:true});
  try{for(const id of affected){renameSync(path.join(root,'content/routes',id),path.join(work,'previous-routes',id));moved.push(id);renameSync(path.join(stage,'content/routes',id),path.join(root,'content/routes',id));installed.push(id);}}
  catch(error){for(const id of installed)rmSync(path.join(root,'content/routes',id),{recursive:true});for(const id of moved)renameSync(path.join(work,'previous-routes',id),path.join(root,'content/routes',id));throw error;}
  report.activated=true;writeFileSync(path.join(work,'activation.json'),json(report));return report;
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const result=stageCabBrightness();const report=process.argv.includes('--activate')?result.activate():result;console.log(json({work:report.work,stage:report.stage,affected:report.affected,variants:report.repairs.length,events:report.repairs.reduce((n,r)=>n+r.events,0),verification:report.verification,activated:report.activated}));}
