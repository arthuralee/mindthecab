import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {ContentManifest,ImportedService} from '../../src/content/imported';
import type {SavedDeliveryManifest} from '../../src/content/delivery';
import type {ImportedTrain} from '../../src/import/train';
import {publishImmutable} from '../remaster/immutable';
export const REMASTERED_LAUNCH_ID='island-line-remastered-a246-remastered';
export const REMASTERED_ROUTE_ID='island-line-remastered';
export const REMASTERED_TRAIN_ID='a246-remastered';
export const REMASTERED_LIBRARY_PREFIX=`/content/library/${REMASTERED_LAUNCH_ID}/`;
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
/** Pure relocation of an already-published saved candidate. No authoring or generation. */
export async function buildIndependentRemaster(publicRoot=path.resolve('public'),sourceManifestUrl='/content/remastered/manifest.json') {
 const local=(url:string)=>{if(!url.startsWith('/content/')||url.split('/').includes('..')||/[?#\\]/.test(url))throw new Error(`Unsafe content URL ${url}`);return path.join(publicRoot,url);};
 let inputBytes:Buffer;
 try {inputBytes=readFileSync(local(sourceManifestUrl));} catch {throw new Error("Saved remaster delivery is missing. Run npm run build:content, then npm run build:remaster with the intended saved candidate selection, then npm run build:library. Packaging does not generate or approve new art.");}
 const input:SavedDeliveryManifest=JSON.parse(inputBytes.toString());
 if(input.schemaVersion!==3)throw new Error('Expected saved remaster delivery schema3');
 const originalManifestBytes=readFileSync(local('/content/island-line/manifest.json'));
 const originalManifest:ContentManifest=JSON.parse(originalManifestBytes.toString());
 if(originalManifest.buildId!==input.provenance.sourceBuildId)throw new Error('Saved remaster source build differs from original manifest; restore its pinned source manifest before repackaging.');
 const oldBase=`/content/remastered/${input.buildId}/`;
 const version=sha(Buffer.concat([inputBytes,Buffer.from(REMASTERED_LAUNCH_ID),readFileSync(fileURLToPath(import.meta.url))])).slice(0,24);
 const prefix=REMASTERED_LIBRARY_PREFIX+version+'/';
 const rewrite=(value:unknown):unknown=>typeof value==='string' ? (value.startsWith(oldBase)?prefix+value.slice(oldBase.length):value) : Array.isArray(value)?value.map(rewrite):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v)])):value;
 const files=new Map<string,Uint8Array>();
 const delivery=rewrite(input) as SavedDeliveryManifest;
 delivery.id=REMASTERED_LAUNCH_ID;
 for(const [id,resource] of Object.entries(input.resources)) {
  if(!resource.url.startsWith(oldBase))throw new Error(`Resource outside saved package: ${resource.url}`);
  const bytes=readFileSync(local(resource.url));
  if(bytes.length!==resource.bytes||sha(bytes)!==resource.sha256)throw new Error(`Saved remaster hash mismatch: ${id}`);
  if(resource.url===input.serviceUrl) {
   const sourceService=JSON.parse(bytes.toString()) as ImportedService;
   if(sourceService.route.id!=='island-line'||sourceService.scenario.routeId!=='island-line'||sourceService.scenario.trainId!=='a246')throw new Error('Saved Island remaster requires source route island-line and train a246; other remaster targets need a dedicated package configuration.');
  }
  if(resource.url===input.trainUrl && (JSON.parse(bytes.toString()) as ImportedTrain).definition.id!=='a246')throw new Error('Saved Island remaster requires source train a246.');
  for(const dependency of resource.dependencies)if(!input.resources[dependency])throw new Error(`Missing saved resource dependency ${dependency}`);
  let output:Uint8Array=bytes;
  if(/\.(json|gltf)$/.test(resource.url)) {
   const json=rewrite(JSON.parse(bytes.toString())) as any;
   if(resource.url===input.serviceUrl) {
    const service=json as ImportedService;
    service.id=REMASTERED_LAUNCH_ID;service.title='Island Line Remastered · Sheung Wan → Central → Admiralty';
    service.route.id=REMASTERED_ROUTE_ID;service.route.name='Island Line — Remastered';
    service.scenario.id=REMASTERED_LAUNCH_ID;service.scenario.routeId=REMASTERED_ROUTE_ID;service.scenario.trainId=REMASTERED_TRAIN_ID;
   }
   if(resource.url===input.trainUrl){const train=json as ImportedTrain;train.definition.id=REMASTERED_TRAIN_ID;train.definition.name='MTR A246 — Remastered cab';}
   output=Buffer.from(JSON.stringify(json));
  }
  const target=delivery.resources[id];
  target.sha256=sha(output);target.bytes=output.length;
  files.set(target.url,output);
 }
 const serviceBytes=files.get(delivery.serviceUrl);
 if(!serviceBytes)throw new Error('Saved delivery does not include its service');
 const normalizedService=JSON.parse(Buffer.from(serviceBytes).toString()) as ImportedService;
 for(const asset of Object.values(normalizedService.assets)) {
  const bytes=files.get(asset.url);if(!bytes)throw new Error(`Missing relocated source asset ${asset.id}`);
  asset.bytes=bytes.length;
  if(asset.kind==='mesh') {
   const gltf=JSON.parse(Buffer.from(bytes).toString());
   for(const buffer of gltf.buffers??[]) {
    const url=buffer.uri.startsWith('/')?buffer.uri:path.posix.join(path.posix.dirname(asset.url),buffer.uri);
    const binary=files.get(url);if(!binary)throw new Error(`Missing relocated mesh buffer ${url}`);asset.bytes+=binary.length;
   }
  }
 }
 const normalizedServiceBytes=Buffer.from(JSON.stringify(normalizedService));files.set(delivery.serviceUrl,normalizedServiceBytes);
 const serviceResource=Object.values(delivery.resources).find(resource=>resource.url===delivery.serviceUrl)!;
 serviceResource.sha256=sha(normalizedServiceBytes);serviceResource.bytes=normalizedServiceBytes.length;
 delivery.buildId=sha(JSON.stringify(Object.values(delivery.resources).map(r=>[r.id,r.url,r.sha256]))).slice(0,24);
 const deliveryUrl=prefix+'delivery.json';files.set(deliveryUrl,Buffer.from(JSON.stringify(delivery,null,2)));
 const service=JSON.parse(Buffer.from(files.get(delivery.serviceUrl)!).toString()) as ImportedService;
 const manifest:ContentManifest={schemaVersion:2,id:REMASTERED_LAUNCH_ID,buildId:'',serviceUrl:delivery.serviceUrl,trainUrl:delivery.trainUrl,files:[...files].map(([url,bytes])=>({url,sha256:sha(bytes),bytes:bytes.length})).sort((a,b)=>a.url.localeCompare(b.url,'en')),sources:[{path:sourceManifestUrl,sha256:sha(inputBytes)},{path:'/content/island-line/manifest.json',sha256:sha(originalManifestBytes)}],referenceCommit:originalManifest.referenceCommit,presentation:{cabKind:'source',assetSourcePrefix:'Trains/Island Line A246/',deliveryManifestUrl:deliveryUrl,cameraPitchRadians:.191986217719376}};
 manifest.buildId=sha(JSON.stringify(manifest.files)).slice(0,20);
 if(!files.has(service.panelUrl!))throw new Error('Independent remaster panel is missing');
 const versionFiles=new Map([...files].map(([url,bytes])=>[url.slice(prefix.length),bytes]));
 await publishImmutable(local(REMASTERED_LIBRARY_PREFIX),version,versionFiles,JSON.stringify(manifest,null,2));
 return manifest;
}

/** Validate delivery semantics in addition to the outer manifest's disk hashes. */
export function verifyIndependentRemaster(publicRoot=path.resolve('public')) {
 const read=(url:string)=>readFileSync(path.join(publicRoot,url));
 const outer:ContentManifest=JSON.parse(read(REMASTERED_LIBRARY_PREFIX+'manifest.json').toString());
 const pinned=new Map(outer.files.map(file=>[file.url,file]));
 const deliveryUrl=outer.presentation?.deliveryManifestUrl;
 if(!deliveryUrl||!pinned.has(deliveryUrl))throw new Error('Independent delivery manifest is not pinned');
 const validate=(url:string,expected:{sha256:string;bytes:number})=>{if(!url.startsWith(REMASTERED_LIBRARY_PREFIX)||url.split('/').includes('..'))throw new Error(`Escaping independent namespace: ${url}`);const bytes=read(url);if(bytes.length!==expected.bytes||sha(bytes)!==expected.sha256)throw new Error(`Independent hash mismatch: ${url}`);return bytes;};
 const delivery:SavedDeliveryManifest=JSON.parse(validate(deliveryUrl,pinned.get(deliveryUrl)!).toString());
 if(outer.id!==REMASTERED_LAUNCH_ID||delivery.id!==outer.id||delivery.serviceUrl!==outer.serviceUrl||delivery.trainUrl!==outer.trainUrl)throw new Error('Independent delivery identity mismatch');
 for(const resource of Object.values(delivery.resources)) {
  const pin=pinned.get(resource.url);
  if(!pin||pin.sha256!==resource.sha256||pin.bytes!==resource.bytes)throw new Error(`Unpinned independent resource ${resource.id}`);
  const bytes=validate(resource.url,resource);
  for(const id of resource.dependencies)if(!delivery.resources[id])throw new Error(`Unresolved independent dependency ${id}`);
  if(resource.kind==='gltf'){
   const gltf=JSON.parse(bytes.toString());
   for(const dependency of [...(gltf.buffers??[]),...(gltf.images??[])]){
    const url=dependency.uri.startsWith('/')?dependency.uri:path.posix.join(path.posix.dirname(resource.url),dependency.uri);
    if(!pinned.has(url))throw new Error(`Unpinned independent glTF dependency ${url}`);
   }
  }
 }
 for(const chunk of [...delivery.chunks,...delivery.originalChunks])if(!delivery.resources[chunk.resourceId])throw new Error(`Missing independent chunk ${chunk.id}`);
 if(!delivery.resources[delivery.cab.resourceId])throw new Error('Missing independent cab');
 const service:ImportedService=JSON.parse(read(outer.serviceUrl).toString());
 const train:ImportedTrain=JSON.parse(read(outer.trainUrl).toString());
 if(service.id!==outer.id||service.route.id!==REMASTERED_ROUTE_ID||service.scenario.id!==outer.id||service.scenario.routeId!==REMASTERED_ROUTE_ID||service.scenario.trainId!==REMASTERED_TRAIN_ID||train.definition.id!==REMASTERED_TRAIN_ID)throw new Error('Independent operating identity mismatch');
 for(const asset of Object.values(service.assets))if(!asset.url.startsWith(REMASTERED_LIBRARY_PREFIX)||!pinned.has(asset.url))throw new Error(`Source asset escaped independent namespace: ${asset.id}`);
 if(!service.panelUrl||!pinned.has(service.panelUrl))throw new Error('Independent panel is not pinned');
 return {outer,delivery,service,train};
}
