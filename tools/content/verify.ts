import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolveLibraryLaunch,type ContentLibrary} from '../../src/content/library';
import {selectFamilyVariant,type RouteFamilyPackage,type TrainFamilyPackage} from '../../src/content/packages';
export function verifyCanonicalContent(publicRoot=path.resolve('public')) {
 const read=(url:string)=>JSON.parse(readFileSync(path.join(publicRoot,url),'utf8'));
 const catalog=read('/content/catalog.json') as ContentLibrary;
 const owners=new Map<string,{kind:'route'|'train';ids:Set<string>}>();
 const manifests=new Map<string,RouteFamilyPackage|TrainFamilyPackage>();
 const ownerAt=(url:string)=>{
  if(!manifests.has(url))manifests.set(url,read(url));
  return manifests.get(url)!;
 };
 const add=(kind:'route'|'train',id:string,url:string)=>{
  const owner=owners.get(url)??{kind,ids:new Set<string>()};
  if(owner.kind!==kind)throw Error(`Conflicting manifest kind ${url}`);
  owner.ids.add(id);
  owners.set(url,owner);
 };
 for(const {id} of catalog.launches){
  const launch=resolveLibraryLaunch(catalog,id);
  const route=selectFamilyVariant(ownerAt(launch.routeManifestUrl) as RouteFamilyPackage,'route',launch.routeFamilyId,launch.routeId);
  const train=selectFamilyVariant(ownerAt(launch.trainManifestUrl) as TrainFamilyPackage,'train',launch.trainFamilyId,launch.trainId);
  if(!route.serviceUrl||route.deliveryManifestUrl)throw Error(`Launch needs a standard route service: ${id}`);
  if(!train.trainUrl||!train.panelUrl||!train.assets)throw Error(`Launch needs a train and panel: ${id}`);
  add('route',launch.routeId,launch.routeManifestUrl);
  add('train',launch.trainId,launch.trainManifestUrl);
 }
 for(const [kind,items] of [['route',catalog.routes],['train',catalog.trains]] as const)for(const item of items){
  if(!item.manifestUrl)continue;
  if(!existsSync(path.join(publicRoot,item.manifestUrl))&&item.availability==='unsupported')continue;
  add(kind,item.id,item.manifestUrl);
 }
 let variants=0,files=0,bytes=0;
 for(const [url,{kind,ids}]of owners){
  const m=ownerAt(url),prefix=path.posix.dirname(url)+'/';
  if(m.kind!==kind||m.schemaVersion!==2||url!==`/content/${kind==='route'?'routes':'trains'}/${m.id}/manifest.json`)throw Error(`Package identity mismatch ${url}`);
  const pins=new Map<string,any>();for(const f of m.files){if(pins.has(f.url))throw Error(`Duplicate package pin ${f.url}`);pins.set(f.url,f);}
  const visit=(value:any,base?:string,key?:string):void=>{
   if(typeof value==='string'){
    let target:string|undefined;if(value.startsWith('/content/'))target=value;
    else if(key==='uri'&&base&&!value.startsWith('data:')){if(/^[a-z]+:/i.test(value))throw Error(`External runtime URI ${value}`);target=path.posix.resolve(path.posix.dirname(base),value);}
    if(target&&(!target.startsWith(prefix)||!pins.has(target)))throw Error(`External or unpinned package dependency ${target}`);
   }else if(Array.isArray(value))value.forEach(v=>visit(v,base));
   else if(value&&typeof value==='object')for(const [k,v]of Object.entries(value))if(!['sources','provenance'].includes(k))visit(v,base,k);
  };
  for(const f of m.files){
   if(!f.url.startsWith(prefix)||path.posix.normalize(f.url)!==f.url||/[?#\\]/.test(f.url))throw Error(`Unsafe package URL ${f.url}`);
   const b=readFileSync(path.join(publicRoot,f.url));if(b.length!==f.bytes||createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error(`Owner package hash mismatch ${f.url}`);
   files++;bytes+=b.length;if(/\.(json|gltf)$/i.test(f.url)&&!/(?:IMPORT-REPORT)\.json$/.test(f.url))visit(JSON.parse(b.toString()),f.url);
  }
  visit(m.audioDelivery,url);
  visit((m as {geometryDelivery?: unknown}).geometryDelivery,url);
  const records=m.variants;
  for(const id of ids)if(!records[id]||records[id].id!==id)throw Error(`Missing family variant ${id} in ${url}`);
  for(const [id,v]of Object.entries(records) as [string,any][]){if(v.id!==id)throw Error(`Variant identity mismatch ${id}`);variants++;visit(kind==='route'?{serviceUrl:v.serviceUrl,deliveryManifestUrl:v.deliveryManifestUrl}:{trainUrl:v.trainUrl,panelUrl:v.panelUrl,assets:v.assets,cabDeliveryManifestUrl:v.cabDeliveryManifestUrl});}
 }
 return {launches:catalog.launches.length,packages:owners.size,variants,files,bytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(verifyCanonicalContent()));
