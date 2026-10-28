/** Build immutable geometry delivery packages from exact pinned masters, without activation. */
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync,copyFileSync,constants} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {localRead,pinIndex,pinnedRead,savedName,sha256} from './saved-inputs';
import {verifyCanonicalContent} from './verify';
import {batchGltfPrimitives} from './gltf-batching';
export const GEOMETRY_DELIVERY_PROFILE='static-primitives-v1';
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
function name(url:unknown):string {
 if(typeof url!=='string'||!url.startsWith('/content/'))throw Error('Invalid geometry delivery URL');
 savedName(url.slice(1));return url.slice(1);
}
function owners(catalog:any):string[]{
 const urls=new Set<string>();
 for(const launch of catalog.launches??[])for(const key of ['routeManifestUrl','trainManifestUrl'])if(launch[key])urls.add(launch[key]);
 for(const kind of ['routes','trains'])for(const item of catalog[kind]??[])if(item.manifestUrl)urls.add(item.manifestUrl);
 return [...urls].sort();
}
/** Selected route owners only; other owners and catalog are copied verbatim into a new complete root. */
export function buildGeometryDelivery(sourceDirectory:string,destinationDirectory:string,manifestUrls:string[],options:{copyOnly?:boolean}={}){
 const source=realpathSync(sourceDirectory),destination=path.join(realpathSync(path.dirname(path.resolve(destinationDirectory))),path.basename(destinationDirectory));
 if(existsSync(destination)||destination===source||destination.startsWith(source+path.sep)||source.startsWith(destination+path.sep))throw Error('Use a new separate geometry delivery destination');
 if(!manifestUrls.length||new Set(manifestUrls).size!==manifestUrls.length)throw Error('Select distinct route manifest URLs');
 const catalogBytes=localRead(source,'content/catalog.json'),catalog=JSON.parse(catalogBytes.toString()),ownerUrls=owners(catalog),selected=new Set(manifestUrls);
 for(const url of selected)if(!/^\/content\/routes\/[^/]+\/manifest\.json$/.test(url)||!ownerUrls.includes(url))throw Error('Select an installed route owner '+url);
 const snapshots=new Map<string,string>([['content/catalog.json',sha256(catalogBytes)]]),summaries:any[]=[];
 const put=(url:string,bytes:Buffer)=>{const file=path.join(destination,name(url));mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);};
 mkdirSync(destination);
 for(const manifestUrl of ownerUrls){
  const bytes=localRead(source,name(manifestUrl)),manifest=JSON.parse(bytes.toString()),prefix=path.posix.dirname(manifestUrl)+'/',pins=pinIndex(manifest.files,'url',url=>{name(url);if(!(url as string).startsWith(prefix))throw Error('Cross-owner geometry pin');});
  snapshots.set(name(manifestUrl),sha256(bytes));
  const saved=new Map<string,Buffer>();
  for(const [url,pin]of pins){const b=pinnedRead(source,name(url),pin);saved.set(url,b);snapshots.set(name(url),pin.sha256);}
  if(!selected.has(manifestUrl)||options.copyOnly){
   for(const [url,b]of saved){const file=path.join(destination,name(url));mkdirSync(path.dirname(file),{recursive:true});copyFileSync(path.join(source,name(url)),file,constants.COPYFILE_FICLONE);if(sha256(readFileSync(file))!==sha256(b))throw Error('Source changed during geometry snapshot '+url);}
   put(manifestUrl,bytes);continue;
  }
  if(manifest.kind!=='route'||manifest.schemaVersion!==2||manifestUrl!==`/content/routes/${manifest.id}/manifest.json`)throw Error('Geometry delivery requires a canonical route family');
  const output=new Map(saved),replacements=new Map<string,string>(),records:any[]=[],oldBuffers=new Set<string>();
  const read=(url:string)=>{const b=saved.get(url);if(!b)throw Error('Unpinned geometry dependency '+url);return b;};
  const asset=(extension:string,b:Buffer)=>{const url=prefix+'assets/'+sha256(b)+extension;output.set(url,b);return url;};
  for(const [url,b]of saved)if(url.endsWith('.gltf')){
   const g=JSON.parse(b.toString()),buffers=(g.buffers??[]).map((buffer:any)=>{
    const uri=buffer.uri;if(typeof uri!=='string')throw Error('Missing geometry buffer URI');
    let data:Buffer;
    if(uri.startsWith('data:')){if(!/^data:application\/(?:octet-stream|gltf-buffer);base64,/.test(uri))throw Error('Unsupported data buffer URI');data=Buffer.from(uri.slice(uri.indexOf(',')+1),'base64');}
    else {if(/^[a-z]+:/i.test(uri))throw Error('External geometry buffer URI');const dependency=path.posix.resolve(path.posix.dirname(url),uri);data=read(dependency);}
    if(!Number.isSafeInteger(buffer.byteLength)||buffer.byteLength!==data.length)throw Error('Geometry buffer size mismatch');return data;
   });
   const result=batchGltfPrimitives(g,buffers);
   if(!result.changed)continue;
   const binaryUrl=asset('.bin',result.binary);result.document.buffers[0].uri=binaryUrl;
   const outputUrl=asset('.gltf',json(result.document));replacements.set(url,outputUrl);output.delete(url);
   for(const buffer of g.buffers??[])if(!buffer.uri.startsWith('data:'))oldBuffers.add(path.posix.resolve(path.posix.dirname(url),buffer.uri));
   records.push({sourceRelativeUrl:url.slice(prefix.length),sourceSha256:sha256(b),outputUrl,outputSha256:sha256(output.get(outputUrl)!),binaryUrl,before:result.before,after:result.after,inputBufferBytes:buffers.reduce((n:number,b:Buffer)=>n+b.length,0),outputBufferBytes:result.binary.length,indexedVertexBytesVerified:true});
  }
  const evidence=new Set<string>();
  for(const variant of Object.values(manifest.variants) as any[])for(const url of Object.values(variant.evidence??{}))if(typeof url==='string')evidence.add(url);
  for(const url of saved.keys())if(/(?:IMPORT-REPORT|approval|candidate|provenance|AUDIO-DELIVERY|GEOMETRY-DELIVERY)\.json$/.test(url))evidence.add(url);
  const transformed=new Map<string,string>(),active=new Set<string>();
  const transform=(url:string):string=>{
   if(replacements.has(url))return replacements.get(url)!;
   if(transformed.has(url))return transformed.get(url)!;
   if(!url.endsWith('.json')||evidence.has(url)||!saved.has(url)||!records.length)return url;
   if(active.has(url))throw Error('Cyclic geometry dependency '+url);
   active.add(url);const original=JSON.parse(saved.get(url)!.toString()),next=rewrite(original,url);let target=url;
   if(JSON.stringify(original)!==JSON.stringify(next)){
    const b=json(next);target=url.startsWith(prefix+'assets/')?asset('.json',b):url;output.set(target,b);
    if(target!==url){output.delete(url);replacements.set(url,target);}
   }
   active.delete(url);transformed.set(url,target);return target;
  };
  const rewrite=(value:any,base:string,key?:string):any=>{
   if(typeof value==='string'){
    if(value.startsWith('/content/'))return transform(value);
    if(key==='uri'&&!value.startsWith('data:')){const resolved=path.posix.resolve(path.posix.dirname(base),value),next=transform(resolved);return next===resolved?value:next;}
    return value;
   }
   if(Array.isArray(value))return value.map(v=>rewrite(v,base));
   if(value&&typeof value==='object'){
    const next=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance','sourcePath','sourceSha256'].includes(k)?v:rewrite(v,base,k)]));
    if(typeof next.url==='string'&&next.url.startsWith(prefix)){const bytes=output.get(next.url);if(!bytes)throw Error('Missing geometry output');if('sha256'in value)next.sha256=sha256(bytes);if('bytes'in value)next.bytes=bytes.length;}
    return next;
   }
   return value;
  };
  for(const url of saved.keys())if(url.endsWith('.json'))transform(url);
  const next=rewrite(manifest,manifestUrl);delete next.files;
  if(records.length){
   // Keep exact evidence dependencies, even when a report references an original glTF.
   const referenced=new Set<string>();
   const collect=(value:any,base:string,key?:string):void=>{
    if(typeof value==='string'){if(value.startsWith('/content/'))referenced.add(value);else if(key==='uri'&&!value.startsWith('data:'))referenced.add(path.posix.resolve(path.posix.dirname(base),value));}
    else if(Array.isArray(value))value.forEach(v=>collect(v,base));else if(value&&typeof value==='object')for(const [k,v]of Object.entries(value))if(!['sources','provenance'].includes(k))collect(v,base,k);
   };
   collect(next,manifestUrl);
   // Closure restoration handles byte-exact reports which still need source assets.
   for(const [url,b]of output)if(/\.(json|gltf)$/.test(url))collect(JSON.parse(b.toString()),url);
   for(const url of referenced)if(!output.has(url)&&saved.has(url)){const b=saved.get(url)!;output.set(url,b);if(/\.(json|gltf)$/.test(url))collect(JSON.parse(b.toString()),url);}
   for(const url of oldBuffers)if(!referenced.has(url))output.delete(url);
   const reportUrl=prefix+'GEOMETRY-DELIVERY.json';
   output.set(reportUrl,json({schemaVersion:1,profile:GEOMETRY_DELIVERY_PROFILE,sourceManifestSha256:sha256(bytes),scope:'Lossless static primitive batching within existing glTF mesh/material boundaries; source masters and review evidence retained.',assets:records}));
   next.geometryDelivery={profile:GEOMETRY_DELIVERY_PROFILE,reportUrl};
   for(const variant of Object.values(next.variants) as any[])variant.evidence={...variant.evidence,'GEOMETRY-DELIVERY.json':reportUrl};
   next.files=[...output].map(([url,b])=>({url,sha256:sha256(b),bytes:b.length})).sort((a,b)=>a.url.localeCompare(b.url));
   next.buildId=sha256(json({variants:next.variants,files:next.files})).slice(0,24);
  }else next.files=manifest.files;
  for(const [url,b]of output)put(url,b);put(manifestUrl,records.length?json(next):bytes);
  summaries.push({manifestUrl,changedAssets:records.length,primitivesBefore:records.reduce((n,r)=>n+r.before,0),primitivesAfter:records.reduce((n,r)=>n+r.after,0),buildId:next.buildId});
 }
 put('/content/catalog.json',catalogBytes);
 const verification=verifyCanonicalContent(destination);
 for(const [file,hash]of snapshots)if(sha256(localRead(source,file))!==hash)throw Error('Source changed during geometry build '+file);
 const report={profile:GEOMETRY_DELIVERY_PROFILE,sourceRoot:source,sourceCatalogSha256:sha256(catalogBytes),owners:summaries,verification,copyOnly:options.copyOnly??false};
 writeFileSync(path.join(destination,'geometry-delivery-build.json'),json(report));return report;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const [source,destination,...selection]=process.argv.slice(2),copyOnly=selection.includes('--copy-only'),urls=selection.filter(arg=>arg!=='--copy-only');
 if(!source||!destination||!urls.length)throw Error('Use <source-public-root> <new-public-root> <route-manifest-url>... [--copy-only]');
 console.log(JSON.stringify(buildGeometryDelivery(source,destination,urls,{copyOnly}),null,2));
}
