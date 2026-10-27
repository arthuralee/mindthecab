/** Read-only preflight for saved conversions, including reports predating dependency auditing. */
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createSourceDependencyResolver,sourcePathRecoveries,railwayRoot,dependencyBlocker,type DependencyFinding} from './dependencies';
import type {BulkRouteResult} from './routes';
export function checkSavedDependencies(options:{library:string;converted:string;routeIds?:string[]}){
 const library=path.resolve(options.library),rows:{routeId:string;finding:DependencyFinding;reconversionRequired:boolean}[]=[],resolvers=new Map<string,ReturnType<typeof createSourceDependencyResolver>>(),knownIds=new Set<string>();let routesChecked=0;
 for(const id of readdirSync(path.join(options.converted,'routes')).sort()){
  const result:BulkRouteResult=JSON.parse(readFileSync(path.join(options.converted,'routes',id,'result.json'),'utf8'));knownIds.add(result.id);if(options.routeIds?.length&&!options.routeIds.includes(result.id))continue;routesChecked++;
  const root=result.dependencyAudit?path.resolve(library,result.dependencyAudit.packageRoot):railwayRoot(library,path.resolve(library,result.sourceFile));
  if(root!==library&&!root.startsWith(library+path.sep))throw Error('Dependency audit root escapes source library');
  let resolver=resolvers.get(root);if(!resolver){resolver=createSourceDependencyResolver(root,sourcePathRecoveries.filter(r=>r.packageRoot===path.relative(library,root).split(path.sep).join('/')));resolvers.set(root,resolver);}
  const requests=new Map<string,{base:string;reference:string;omitted:boolean;required?:boolean}>();
  for(const finding of result.dependencyAudit?.findings??[])requests.set(finding.requestedPath,{base:root,reference:finding.requestedPath,omitted:finding.status!=='recovered',required:finding.required});
  for(const d of result.diagnostics){const m=/Missing source dependency (.*?) relative to ([^;\r\n]+)/.exec(d.message);if(m){const base=path.resolve(library,m[2].trim()),reference=m[1];const key=path.relative(root,path.resolve(base,reference.replaceAll('\\','/')));requests.set(key,{...requests.get(key),base,reference,omitted:true});}}
  for(const {base,reference,omitted,required} of requests.values()){
   const resolution=resolver(base,reference),finding=resolution.finding&&{...resolution.finding,required};
   if(finding)rows.push({routeId:result.id,finding,reconversionRequired:dependencyBlocker(finding)||(required!==false&&omitted&&finding.status==='recovered')});
   // A formerly missing exact path now exists; the saved conversion still lacks it.
   else if(omitted&&resolution.file)rows.push({routeId:result.id,finding:{requestedPath:path.relative(root,path.resolve(base,reference.replaceAll('\\','/'))).split(path.sep).join('/'),status:'recovered',candidates:[]},reconversionRequired:required!==false});
  }
 }
 if(options.routeIds?.some(id=>!knownIds.has(id)))throw Error('Unknown route ID requested');
 return {schemaVersion:1,routesChecked,findings:rows,reconversionRequired:rows.filter(r=>r.reconversionRequired).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const arg=(name:string,fallback:string)=>{const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];},route=arg('--route','');
 const report=checkSavedDependencies({library:arg('--library','reference-content/library'),converted:arg('--converted','reference-content/converted'),routeIds:route?[route]:undefined});
 const output=path.resolve(arg('--report','reference-content/bulk-conversion/dependency-preflight.json'));mkdirSync(path.dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({routesChecked:report.routesChecked,findings:report.findings.length,reconversionRequired:report.reconversionRequired,report:output}));if(report.reconversionRequired)process.exitCode=2;
}
