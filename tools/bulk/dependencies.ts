/** Offline dependency preflight. Basename matches are evidence, never implicit substitutions. */
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createPathResolver} from '../../src/import/files';

export interface SourcePathRecovery {packageRoot:string;requestedPath:string;targetPath:string;targetSha256:string;evidence:string}
export interface DependencyFinding {
 requestedPath:string;status:'missing'|'relocated'|'ambiguous'|'recovery-conflict'|'recovered';
 candidates:{path:string;sha256:string}[];recovery?:SourcePathRecovery;
 required?:boolean;
}
export interface DependencyAudit {schemaVersion:1;packageRoot:string;findings:DependencyFinding[]}
export const sourcePathRecoveries:SourcePathRecovery[]=JSON.parse(readFileSync(new URL('./source-path-recoveries.json',import.meta.url),'utf8')).recoveries;
export const dependencyBlocker=(finding:DependencyFinding)=>finding.required!==false&&['relocated','ambiguous','recovery-conflict'].includes(finding.status);
export const pathKey=(value:string)=>value.replaceAll('\\','/').toLowerCase();
export function railwayRoot(library:string,source:string){
 let root=path.dirname(source);while(root!==library&&root.startsWith(library+path.sep)&&!existsSync(path.join(root,'Object')))root=path.dirname(root);
 return existsSync(path.join(root,'Object'))?root:path.dirname(source);
}
export function createSourceDependencyResolver(root:string,recoveries:SourcePathRecovery[]=[]){
 root=path.resolve(root);const strict=createPathResolver(root),cache=new Map<string,{file?:string;finding?:DependencyFinding}>();
 const relative=(file:string)=>path.relative(root,file).split(path.sep).join('/');
 let files:string[]|undefined;
 const candidates=(name:string)=>{
  if(!files){files=[];const visit=(directory:string)=>{for(const e of readdirSync(directory,{withFileTypes:true})){const file=path.join(directory,e.name);if(e.isSymbolicLink())throw Error('Symlink not allowed inside content package: '+file);if(e.isDirectory())visit(file);else if(e.isFile())files!.push(file);}};visit(root);}
  return files.filter(file=>path.basename(file).toLowerCase()===name).map(file=>({path:relative(file),sha256:createHash('sha256').update(readFileSync(file)).digest('hex')})).sort((a,b)=>a.path.localeCompare(b.path,'en'));
 };
 return (base:string,reference:string):{file?:string;finding?:DependencyFinding}=>{
  // Always check confinement, including on cache hits; never search another package.
  const exact=strict(base,reference);if(exact)return {file:exact};
  const requestedPath=relative(path.resolve(base,reference.replaceAll('\\','/'))),key=pathKey(requestedPath);
  if(cache.has(key))return cache.get(key)!;
  const matches=recoveries.filter(r=>pathKey(r.requestedPath)===key);
  const recovery=matches[0];let file:string|undefined;
  if(matches.length>1)throw Error('Duplicate reviewed dependency recovery '+requestedPath);
  if(recovery){const target=strict(root,recovery.targetPath);if(target&&createHash('sha256').update(readFileSync(target)).digest('hex')===recovery.targetSha256)file=target;}
  const found=candidates(path.posix.basename(key)),status:DependencyFinding['status']=file?'recovered':recovery?'recovery-conflict':found.length>1?'ambiguous':found.length?'relocated':'missing';
  const value={file,finding:{requestedPath,status,candidates:found,...(recovery?{recovery}:{})}};cache.set(key,value);return value;
 };
}
