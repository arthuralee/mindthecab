import { readFileSync,existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolveLibraryLaunch, type ContentLibrary } from '../../src/content/library';
import type { RoutePackage,TrainPackage } from '../../src/content/packages';
export function verifyCanonicalContent(publicRoot=path.resolve('public')) {
 const read=<T>(url:string):T=>JSON.parse(readFileSync(path.join(publicRoot,url),'utf8'));
 const catalog=read<ContentLibrary>('/content/catalog.json');const seen=new Set<string>();
 const owners:{kind:'route'|'train';id:string;url:string}[]=[];
 for(const launch of catalog.launches){
  resolveLibraryLaunch(catalog,launch.id);
  for(const [kind,id,url] of [['route',launch.routeId,launch.routeManifestUrl],['train',launch.trainId,launch.trainManifestUrl]] as const){
   if(!url)throw Error(`Missing ${kind} manifest for ${launch.id}`);owners.push({kind,id,url});
  }
 }
 // Standalone trains are valid owners even when no matching railway is installed.
 for(const [kind,items]of [['route',catalog.routes],['train',catalog.trains]]as const)for(const item of items){
  const url=`/content/${kind==='route'?'routes':'trains'}/${item.id}/manifest.json`;
  if(existsSync(path.join(publicRoot,url)))owners.push({kind,id:item.id,url});
  else if(item.availability!=='unsupported')throw Error(`Missing ${kind} owner for ${item.id}`);
 }
 for(const {kind,id,url}of owners){
   if(seen.has(url))continue;seen.add(url);
   const manifest=read<RoutePackage|TrainPackage>(url), prefix=`/content/${kind==='route'?'routes':'trains'}/${id}/`;
   if(manifest.id!==id||manifest.kind!==kind)throw Error(`Package identity mismatch ${url}`);
   const pins=new Set(manifest.files.map(file=>file.url));
   const visit=(value:unknown)=>{if(typeof value==='string'&&value.startsWith('/content/')){if(!value.startsWith(prefix)||!pins.has(value))throw Error(`External or unpinned package dependency ${value}`);}else if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')for(const [key,entry] of Object.entries(value))if(!['sources','provenance'].includes(key))visit(entry);};
   for(const file of manifest.files){
    if(!file.url.startsWith(prefix)||file.url.includes('/../'))throw Error(`Unsafe owner URL ${file.url}`);
    const bytes=readFileSync(path.join(publicRoot,file.url));if(bytes.length!==file.bytes||createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw Error(`Owner package hash mismatch ${file.url}`);
    if(/\.(json|gltf)$/.test(file.url))visit(JSON.parse(bytes.toString()));
   }
   visit(kind==='route'?{serviceUrl:(manifest as RoutePackage).serviceUrl,deliveryManifestUrl:(manifest as RoutePackage).deliveryManifestUrl}:{trainUrl:(manifest as TrainPackage).trainUrl,panelUrl:(manifest as TrainPackage).panelUrl,assets:(manifest as TrainPackage).assets,cabDeliveryManifestUrl:(manifest as TrainPackage).cabDeliveryManifestUrl});
 }
 return {launches:catalog.launches.length,packages:seen.size};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(verifyCanonicalContent()));
