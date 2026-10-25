/** Append an independently audited import batch without reconverting the installed library. */
import {cpSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inventory,snapshot,sha256} from './inventory';
import {verifyBulk} from './verify';
export function appendBatch(batchRoot:string,refresh=false){
 const batch=path.resolve(batchRoot),library=path.resolve('reference-content/library'),output=path.resolve('reference-content/converted'),reports=path.resolve('reference-content/bulk-conversion');
 const read=(root:string,name:string)=>JSON.parse(readFileSync(path.join(root,name),'utf8'));
 const batchReports=path.join(batch,'reports'),batchLibrary=path.join(batch,'library'),batchOutput=path.join(batch,'converted');
 for(const audit of [verifyBulk({library,output,reportDirectory:reports}),verifyBulk({library:batchLibrary,output:batchOutput,reportDirectory:batchReports})])if(!audit.passed)throw Error(`Import audit failed: ${audit.errors.join('\n')}`);
 const incoming=read(batchReports,'report.json'),previous=read(reports,'report.json');
 const conflicts:string[]=[];
 const merge=(old:any[],added:any[],key:string)=>{const items=new Map(old.map(v=>[v[key],v]));for(const value of added){const existing=items.get(value[key]);if(existing&&JSON.stringify(existing)!==JSON.stringify(value)&&!(refresh&&(existing.sourceFile??existing.sourcePath)===(value.sourceFile??value.sourcePath)&&existing.sourceSha256===value.sourceSha256))conflicts.push(`Saved result differs: ${value[key]}`);items.set(value[key],value);}return [...items.values()];};
 const routes=merge(previous.routes,incoming.routes,'id'),trains=merge(previous.trains,incoming.trains,'id');
 const replaceable=incoming.routes.map((v:any)=>`routes/${v.id}/`).concat(incoming.trains.map((v:any)=>`trains/${v.id}/`));
 const copies:{source:string;target:string}[]=[];
 for(const [sourceRoot,targetRoot,list]of [[batchLibrary,library,read(batchReports,'source-before.json')],[batchOutput,output,read(batchReports,'output-files.json')]] as [string,string,{path:string;sha256:string}[]][]){
  for(const item of list){if(sourceRoot===batchOutput&&item.path==='trains/index.json')continue;const target=path.join(targetRoot,item.path);if(existsSync(target)){if(sha256(readFileSync(target))!==item.sha256){if(refresh&&sourceRoot===batchOutput&&replaceable.some((prefix:string)=>item.path.startsWith(prefix)))copies.push({source:path.join(sourceRoot,item.path),target});else conflicts.push(`Saved file differs: ${target}`);}}else copies.push({source:path.join(sourceRoot,item.path),target});}
 }
 if(conflicts.length)throw Error(`Import conflicts; installed inputs retained:\n${conflicts.join('\n')}`);
 const backup=path.join(reports,'import-batches',`${path.basename(batch)}-${Date.now()}`);mkdirSync(backup,{recursive:true});
 for(const file of ['inventory.json','source-before.json','report.json','output-files.json','verification.json','publish-report.json','publication.json'])if(existsSync(path.join(reports,file)))cpSync(path.join(reports,file),path.join(backup,file));
 cpSync(path.join(output,'trains/index.json'),path.join(backup,'train-index-before.json'));if(existsSync(path.join(batch,'archives.json')))cpSync(path.join(batch,'archives.json'),path.join(backup,'archives.json'));
 for(const {target}of copies)if(existsSync(target)){const saved=path.join(backup,'replaced-output',path.relative(output,target));mkdirSync(path.dirname(saved),{recursive:true});cpSync(target,saved);}
 for(const {source,target}of copies){mkdirSync(path.dirname(target),{recursive:true});cpSync(source,target);}
 const save=(name:string,value:unknown)=>writeFileSync(path.join(reports,name),JSON.stringify(value,null,2)+'\n');
 writeFileSync(path.join(output,'trains/index.json'),JSON.stringify({schemaVersion:1,trains},null,2)+'\n');
 const inv=inventory(library);save('inventory.json',inv);save('source-before.json',snapshot(library));
 save('report.json',{...previous,inventory:inv,routes,trains,importBatches:[...(previous.importBatches??[]),{batchRoot:batch,backup,sourceAudit:read(batchReports,'verification.json')}]});
 save('output-files.json',snapshot(output));const verification=verifyBulk({library,output,reportDirectory:reports});save('verification.json',verification);
 if(!verification.passed)throw Error(`Combined import audit failed: ${verification.errors.join('\n')}`);
 return {copiedFiles:copies.length,backup,verification};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(!process.argv[2])throw Error('Usage: append.ts <audited batch root>');console.log(JSON.stringify(appendBatch(process.argv[2],process.argv.includes('--refresh')),null,2));}
