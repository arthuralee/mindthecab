import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolveLibraryLaunch,type ContentLibrary} from '../../src/content/library';
export function verifyCanonicalContent(publicRoot=path.resolve('public')) {
 const read=(url:string)=>JSON.parse(readFileSync(path.join(publicRoot,url),'utf8'));
 const catalog=read('/content/catalog.json') as ContentLibrary,owners=new Map<string,{kind:string;ids:Set<string>}>();
 const add=(kind:string,id:string,url:string|undefined)=>{if(!url)throw Error(`Missing ${kind} manifest for ${id}`);const owner=owners.get(url)??{kind,ids:new Set()};if(owner.kind!==kind)throw Error(`Conflicting manifest kind ${url}`);owner.ids.add(id);owners.set(url,owner);};
 for(const launch of catalog.launches){resolveLibraryLaunch(catalog,launch.id);if(!launch.routeManifestUrl&&!launch.trainManifestUrl)continue;add('route',launch.routeId,launch.routeManifestUrl);add('train',launch.trainId,launch.trainManifestUrl);}
 for(const [kind,items] of [['route',catalog.routes],['train',catalog.trains]] as const)for(const item of items){const url=(item as typeof item & {manifestUrl?:string}).manifestUrl??`/content/${kind==='route'?'routes':'trains'}/${item.id}/manifest.json`;if(existsSync(path.join(publicRoot,url)))add(kind,item.id,url);else if((item as any).manifestUrl&&item.availability!=='unsupported'&&!catalog.launches.some(l=>!l.routeManifestUrl&&!l.trainManifestUrl&&(kind==='route'?l.routeId:l.trainId)===item.id))throw Error(`Missing ${kind} owner for ${item.id}`);}
 let variants=0,files=0,bytes=0;
 for(const [url,{kind,ids}]of owners){
  const m=read(url),prefix=path.posix.dirname(url)+'/';
  if(m.kind!==kind||![1,2].includes(m.schemaVersion)||url!==`/content/${kind==='route'?'routes':'trains'}/${m.id}/manifest.json`)throw Error(`Package identity mismatch ${url}`);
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
  visit(m.geometryDelivery,url);
  const records=m.schemaVersion===2?m.variants:{[m.id]:m};
  for(const id of ids)if(!records[id]||records[id].id!==id)throw Error(`Missing family variant ${id} in ${url}`);
  for(const [id,v]of Object.entries(records) as [string,any][]){if(v.id!==id)throw Error(`Variant identity mismatch ${id}`);variants++;visit(kind==='route'?{serviceUrl:v.serviceUrl,deliveryManifestUrl:v.deliveryManifestUrl}:{trainUrl:v.trainUrl,panelUrl:v.panelUrl,assets:v.assets,cabDeliveryManifestUrl:v.cabDeliveryManifestUrl});}
 }
 return {launches:catalog.launches.length,packages:owners.size,variants,files,bytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(verifyCanonicalContent()));
