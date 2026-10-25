import {readdirSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const sha256=(data:Uint8Array|string)=>createHash('sha256').update(data).digest('hex');
export function walk(root:string):string[]{
 return readdirSync(root,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>e.isDirectory()?walk(path.join(root,e.name)).map(f=>`${e.name}/${f}`):e.isFile()?[e.name]:[]);
}
export interface Variant {id:string;sourceFile:string;package:string;classification:string;railwayRoot?:string;trainRoot?:string}
export function inventory(library:string){
 const files=walk(library),routes:Variant[]=[],trains:Variant[]=[];
 for(const file of files){
  const parts=file.split('/'),pack=parts.slice(0,2).join('/');
  const routeDefinition=/\.rw$/i.test(file)||(/\.csv$/i.test(file)&&parts.slice(2).some(p=>p.toLowerCase()==='route'));
  if((parts[0]==='Routes'||parts[0]==='Addons')&&routeDefinition){
   const routeIndex=parts.findIndex((p,i)=>i>=2&&p.toLowerCase()==='route');
   const railwayRoot=routeIndex>=0?parts.slice(0,routeIndex).join('/'):parts.includes('Railway')?parts.slice(0,parts.indexOf('Railway')+1).join('/'):pack;
   routes.push({id:`route-${sha256(file).slice(0,16)}`,sourceFile:file,package:pack,railwayRoot,classification:parts[0]==='Addons'?'overlay':routeIndex>=0?'standalone':'embedded-backup'});
  }
  if(parts[0]==='Trains'&&/^train\.dat$/i.test(parts.at(-1)!))trains.push({id:`train-${sha256(file).slice(0,16)}`,sourceFile:file,package:pack,trainRoot:pack,classification:parts.length===3?'standalone':'embedded-configuration'});
 }
 return {schemaVersion:1,files:files.length,routePackages:new Set(routes.filter(r=>r.package.startsWith('Routes/')).map(r=>r.package)).size,trainPackages:new Set(trains.map(t=>t.package)).size,routes,trains};
}
export function snapshot(root:string){return walk(root).map(file=>({path:file,sha256:sha256(readFileSync(path.join(root,file)))}));}
