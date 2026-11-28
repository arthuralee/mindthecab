import {bindTrainSoundAssets} from './train-sound-bindings';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ContentManifest, ImportedService, ImportedAsset } from '../../src/content/imported';
import type { ImportedTrain } from '../../src/import/train';
import type { SavedDeliveryManifest } from '../../src/content/delivery';
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
export interface CanonicalPairInput {
 publicRoot: string; routeId: string; trainId: string; manifest: ContentManifest; service: ImportedService; train: ImportedTrain; panel?: unknown; delivery?: SavedDeliveryManifest;
 resolveInputUrl?: (url: string) => string; dryRun?: boolean; writeRoute?: boolean; writeTrain?: boolean;
}
/** Copy dependency closures into their owner. Never changes or deletes source packages. */
export function exportCanonicalPair(input: CanonicalPairInput) {
 const { publicRoot, routeId, trainId, manifest } = input;
 for (const id of [routeId, trainId]) if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) throw Error(`Invalid canonical package ID: ${id}`);
 const read = (url: string) => readFileSync(input.resolveInputUrl?.(url) ?? path.join(publicRoot, url));
 const pins = new Map(manifest.files.map(file => [file.url, file]));
 function owner(kind: 'routes' | 'trains', id: string) {
  const prefix = `/content/${kind}/${id}/`, files = new Map<string, Buffer>(), urls = new Map<string, string>();
  const put = (relative: string, bytes: Buffer) => { const url = prefix + relative; files.set(url, bytes); return url; };
  const copy = (url: string): string => {
   if (urls.has(url)) return urls.get(url)!;
   const pin = pins.get(url);
   if(!pin)throw Error(`Unpinned source dependency: ${url}`);
   const bytes = read(url);
   if (pin && (pin.bytes !== bytes.length || pin.sha256 !== hash(bytes))) throw Error(`Source package hash mismatch: ${url}`);
   const destination = prefix + 'assets/' + hash(url).slice(0, 16) + '-' + path.posix.basename(url);
   urls.set(url, destination);
   let output = bytes;
   if (/\.(json|gltf)$/.test(url)) output = json(rewrite(JSON.parse(bytes.toString()), url));
   files.set(destination, output); return destination;
  };
  const rewrite = (value: unknown, base?: string, key?: string): any => {
   if (typeof value === 'string') {
    if (/^(\/content\/|converted:)/.test(value)) return copy(value);
    if(key==='uri'&&/^https?:/.test(value))throw Error(`External runtime asset is not self-contained: ${value}`);
    if (key === 'uri' && base && !/^data:/.test(value)) return copy(path.posix.join(path.posix.dirname(base), value));
    return value;
   }
   if (Array.isArray(value)) return value.map(entry => rewrite(entry, base));
   if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, rewrite(entry, base, key)]));
   return value;
  };
  const assets = (items: Record<string, ImportedAsset>) => Object.fromEntries(Object.entries(items).map(([id, asset]) => [id, { ...asset, url: copy(asset.url) }]));
  const finish = (metadata: Record<string, unknown>) => {
   const entries = [...files].map(([url, bytes]) => ({url, sha256: hash(bytes), bytes: bytes.length})).sort((a,b)=>a.url.localeCompare(b.url));
   const output = { schemaVersion: 1, kind: kind === 'routes' ? 'route' : 'train', id, buildId: hash(json({ metadata, entries })).slice(0,24), ...metadata, files: entries, sources: manifest.sources, referenceCommit: manifest.referenceCommit };
   const manifestUrl=prefix+'manifest.json';
   if (!input.dryRun && (kind === 'routes' ? input.writeRoute !== false : input.writeTrain !== false)) {
   for (const [url, bytes] of files) { const file = path.join(publicRoot,url); mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes); }
   writeFileSync(path.join(publicRoot,manifestUrl),json(output));
   }
   return manifestUrl;
  };
  return {prefix,put,copy,rewrite,assets,finish,files};
 }
 const route = owner('routes', routeId), train = owner('trains', trainId);
 const routeAssets: Record<string, ImportedAsset> = {}, trainAssets: Record<string, ImportedAsset> = {};
 for (const [id,asset] of Object.entries(input.service.assets)) (/^Trains\//i.test(asset.sourcePath) ? trainAssets : routeAssets)[id]=asset;
 const ownedTrainAssets=input.writeTrain === false ? {} : train.assets(trainAssets);
 const trainJson=structuredClone(input.train); trainJson.definition.id=trainId;
 if(input.writeTrain!==false)trainJson.sounds=bindTrainSoundAssets(trainJson.sounds,ownedTrainAssets,manifest.presentation?.assetSourcePrefix);
 const trainUrl=input.writeTrain === false ? train.prefix+'train.json' : train.put('train.json',json(train.rewrite(trainJson)));
 const panelUrl=input.panel===undefined?undefined:input.writeTrain === false ? train.prefix+'panel.json' : train.put('panel.json',json(train.rewrite(input.panel)));
 const service=structuredClone(input.service); service.id=routeId;service.route.id=routeId;service.scenario.routeId=routeId;service.scenario.id=routeId;service.scenario.trainId='';
 // Bindings are supplied by the selected train package at runtime.
 service.trainUrl='';delete service.panelUrl;service.assets=input.writeRoute === false ? {} : route.assets(routeAssets);
 const serviceUrl=route.put('route.json',json(service));
 const presentation={...manifest.presentation};delete presentation.deliveryManifestUrl;
 let deliveryManifestUrl: string|undefined, cabDeliveryManifestUrl: string|undefined;
 if (input.delivery) {
  const delivery=input.delivery;
  function resources(target: ReturnType<typeof owner>, roots: string[], namespace: string) {
   const selected=new Set<string>();
   const visit=(id:string)=>{if(selected.has(id))return;const resource=delivery.resources[id];if(!resource)throw Error(`Missing delivery resource ${id}`);selected.add(id);for(const dependency of resource.dependencies)visit(dependency);};
   roots.forEach(visit);
   return Object.fromEntries([...selected].map(id=>{const resource=delivery.resources[id],url=target.copy(resource.url),bytes=target.files.get(url)!;return[namespace+id,{...resource,id:namespace+id,dependencies:resource.dependencies.map(id=>namespace+id),url,bytes:bytes.length,sha256:hash(bytes)}];}));
  }
  const routeResources=resources(route,[...delivery.chunks,...delivery.originalChunks].map(chunk=>chunk.resourceId),'route/');
  deliveryManifestUrl=route.put('delivery.json',json({schemaVersion:3,kind:'route-delivery',id:routeId,buildId:delivery.buildId,resources:routeResources,chunks:delivery.chunks.map(chunk=>({...chunk,resourceId:'route/'+chunk.resourceId})),originalChunks:delivery.originalChunks.map(chunk=>({...chunk,resourceId:'route/'+chunk.resourceId})),worldBindings:delivery.worldBindings,sampleBounds:delivery.sampleBounds,provenance:delivery.provenance}));
  const cabResources=resources(train,[delivery.cab.resourceId],'train/');
  cabDeliveryManifestUrl=train.put('cab-delivery.json',json({schemaVersion:3,kind:'cab-delivery',id:trainId,buildId:delivery.buildId,resources:cabResources,cab:{...delivery.cab,resourceId:'train/'+delivery.cab.resourceId},provenance:delivery.provenance}));
 }
 const routePresentation={...presentation}; delete (routePresentation as Partial<typeof presentation>).cabKind;delete (routePresentation as Partial<typeof presentation>).assetSourcePrefix;
 const routeManifestUrl=route.finish({serviceUrl,presentation:routePresentation,deliveryManifestUrl});
 const trainManifestUrl=train.finish({trainUrl,panelUrl,assets:ownedTrainAssets,presentation:{cabKind:manifest.presentation?.cabKind??(panelUrl?'source':'generic'),assetSourcePrefix:manifest.presentation?.assetSourcePrefix??'',cameraEye:manifest.presentation?.cameraEye,cameraPitchRadians:manifest.presentation?.cameraPitchRadians},cabDeliveryManifestUrl});
 return {routeManifestUrl,trainManifestUrl,scenarioOverride:{scenario:input.service.scenario,serviceStops:input.service.serviceStops}};
}

/** Publish a train independently of whether a matching route is presently installed. */
export function exportCanonicalTrain(input:Omit<CanonicalPairInput,'routeId'|'service'|'delivery'|'writeRoute'|'writeTrain'>&{assets:Record<string,ImportedAsset>}) {
 const empty:ImportedService={schemaVersion:2,id:'train-packaging',title:'Train packaging',route:{schemaVersion:1,id:'train-packaging',name:'Train packaging',segments:[],stations:[],speedLimitMps:0},scenario:{schemaVersion:1,id:'train-packaging',routeId:'train-packaging',trainId:input.trainId,startPositionMeters:0,destinationStationId:''},serviceStops:[],geometry:[],placements:[],assets:input.assets,announcements:[],markers:[],trainUrl:'',report:{importerVersion:'owner-packaging',sourceSha256:'',sourceEncoding:'utf-8',diagnostics:[],supportedCommands:[],overrides:[]}};
 return exportCanonicalPair({...input,routeId:'train-packaging',service:empty,writeRoute:false,writeTrain:true}).trainManifestUrl;
}
