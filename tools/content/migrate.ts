import {librarySnapshot} from './activate-owners';
import {standardizeIslandOwners} from '../remaster/standardize';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {publishFamilyOverlay} from './families';
import { pathToFileURL } from 'node:url';
import type { ContentLibrary } from '../../src/content/library';
import type { ContentManifest, ImportedService } from '../../src/content/imported';
import type { ImportedTrain } from '../../src/import/train';
import type { SavedDeliveryManifest } from '../../src/content/delivery';
import { exportCanonicalPair } from './package';

/** Migrate existing working packages by copying only; legacy inputs remain intact. */
export function migrateCurrentContent(publicRoot=path.resolve('public'), sourceCatalogUrl='/content/library/catalog.json', destinationRoot=publicRoot, options:{updateRemasterNotes?:boolean;prepareOwners?:(root:string)=>void}={}) {
 const finalRoot=destinationRoot;
 const scratch=mkdtempSync(path.join(tmpdir(),'mindthecab-curated-overlay-'));
 destinationRoot=scratch;
 try {
 const read=<T>(url:string):T=>JSON.parse(readFileSync(path.join(publicRoot,url),'utf8'));
 const catalog=read<ContentLibrary>(sourceCatalogUrl);
 if(catalog.schemaVersion!==1)throw Error('Unsupported library catalog version');
 const remasterFacts=new Map<string,{sourceManifest:string;sourceBuildId:string;notes:string;description:string}>();
 const routeManifests=new Map<string,string>(), trainManifests=new Map<string,string>();
 for(const launch of catalog.launches) {
  const manifest=read<ContentManifest>(launch.manifestUrl);
  const service=read<ImportedService>(manifest.serviceUrl),train=read<ImportedTrain>(manifest.trainUrl);
  const panel=service.panelUrl?read(service.panelUrl):undefined;
  const delivery=manifest.presentation?.deliveryManifestUrl?read<SavedDeliveryManifest>(manifest.presentation.deliveryManifestUrl):undefined;
  const exported=exportCanonicalPair({publicRoot:destinationRoot,resolveInputUrl:url=>path.join(publicRoot,url),routeId:launch.routeId,trainId:launch.trainId,manifest,service,train,panel,delivery,writeRoute:!routeManifests.has(launch.routeId),writeTrain:!trainManifests.has(launch.trainId)});
  if(launch.routeId.endsWith('-remastered'))remasterFacts.set(launch.routeId,{sourceManifest:launch.manifestUrl,sourceBuildId:manifest.buildId,notes:launch.notes??'Candidate awaiting user review.',description:launch.description});
  if(launch.trainId.endsWith('-remastered'))remasterFacts.set(launch.trainId,{sourceManifest:launch.manifestUrl,sourceBuildId:manifest.buildId,notes:launch.notes??'Candidate awaiting user review.',description:'Saved dimensional A246 cab. Original train handling and recordings retained.'});
  Object.assign(launch,exported,{manifestUrl:exported.routeManifestUrl});
  routeManifests.set(launch.routeId,exported.routeManifestUrl);trainManifests.set(launch.trainId,exported.trainManifestUrl);
 }
 const addOwnedFile=(manifestUrl:string,name:string,bytes:Buffer)=>{
  const fileUrl=path.posix.dirname(manifestUrl)+'/'+name;
  if(name==='REMASTER.md'&&!options.updateRemasterNotes){
   let existingUrl=fileUrl;
   const oldCatalogFile=path.join(finalRoot,'content/catalog.json');
   if(existsSync(oldCatalogFile)){
    const oldCatalog=JSON.parse(readFileSync(oldCatalogFile,'utf8')) as ContentLibrary;
    const variantId=path.posix.basename(path.posix.dirname(manifestUrl));
    const item=[...oldCatalog.routes,...oldCatalog.trains].find(item=>item.id===variantId);
    if(item?.manifestUrl&&existsSync(path.join(finalRoot,item.manifestUrl))){const owner=JSON.parse(readFileSync(path.join(finalRoot,item.manifestUrl),'utf8'));existingUrl=owner.variants?.[variantId]?.evidence?.[name]??fileUrl;}
   }
   if(existsSync(path.join(finalRoot,existingUrl)))bytes=readFileSync(path.join(finalRoot,existingUrl));
  }
  writeFileSync(path.join(destinationRoot,fileUrl),bytes);
  const manifest=JSON.parse(readFileSync(path.join(destinationRoot,manifestUrl),'utf8')) as {files:{url:string;sha256:string;bytes:number}[];buildId:string};
  manifest.files=manifest.files.filter(file=>file.url!==fileUrl);
  manifest.files.push({url:fileUrl,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});
  manifest.files.sort((a,b)=>a.url.localeCompare(b.url));
  manifest.buildId=createHash('sha256').update(JSON.stringify(manifest.files)).digest('hex').slice(0,24);
  writeFileSync(path.join(destinationRoot,manifestUrl),JSON.stringify(manifest,null,2)+'\n');
 };
 // Preview artwork belongs to its route package as well.
 const defaults:Record<string,string>={'island-line':'library-island-original.png','island-line-remastered':'library-island.png','tsuen-wan':'library-tsuen.png','nyc-f':'library-nyc-f.png','nyc-f-remastered':'library-nyc-f-remastered.png'};
 for(const route of catalog.routes) {
  const manifestUrl=routeManifests.get(route.id);if(!manifestUrl)continue;
  Object.assign(route,{manifestUrl});
  const source=route.presentation?.previewImage??(defaults[route.id]?'/content/ui/'+defaults[route.id]:undefined);
  if(source&&existsSync(path.join(publicRoot,source))) {
   const url=`/content/routes/${route.id}/preview${path.extname(source)}`;
   addOwnedFile(manifestUrl,path.posix.basename(url),readFileSync(path.join(publicRoot,source)));
   route.presentation={...route.presentation,previewImage:url};
  } else if(route.presentation?.previewImage){
   delete route.presentation.previewImage;
  }
 }
 for(const train of catalog.trains) {const manifestUrl=trainManifests.get(train.id);if(manifestUrl)Object.assign(train,{manifestUrl});}
 for(const [id,facts] of remasterFacts){
  const manifestUrl=routeManifests.get(id)??trainManifests.get(id)!;
  const sibling=id.replace(/-remastered$/,'');
  const originalManifestUrl=(id.startsWith('a246')?trainManifests:routeManifests).get(sibling);
  const originalBytes=originalManifestUrl?readFileSync(path.join(destinationRoot,originalManifestUrl)):undefined;
  const originalBuild=originalBytes?JSON.parse(originalBytes.toString()).buildId:'not published';
  const originalHash=originalBytes?createHash('sha256').update(originalBytes).digest('hex'):'not published';
  const scope=id==='island-line-remastered'?'Saved Island Line scenery, Sheung Wan → Central → Admiralty. See delivery.json for exact chunks, ranges and source-layout bindings.':id==='nyc-f-remastered'?'Stillwell and forward departure toward West 8th Street, approximately 1145–1723 m. Later scenery remains original. Original R46 cab and sound are retained in the separate r46 train package.':'Saved dimensional A246 cab. Train physics and source recordings are inherited.';
  const note=`# ${id}\n\nThis package is a distinct sibling of its original. Packaging copies saved assets and does not generate or approve artwork.\n\n## Source and scope\n\nOriginal sibling ID: ${sibling}\nOriginal package: ${originalManifestUrl??'not published'}\nOriginal build: ${originalBuild}\nOriginal manifest SHA-256: ${originalHash}\n\nSaved candidate migration input: ${facts.sourceManifest}\nSaved candidate build: ${facts.sourceBuildId}\n\n${scope}\n\n${facts.description}\n\n## Review status\n\n${facts.notes}\n\nPreserve candidate status and existing approval evidence; successful hash checks do not establish visual approval. Saved delivery provenance and approval records remain authoritative.\n\n## Future work\n\nReview matching cab viewpoints and motion through the changed ranges before further authoring. Preserve source geometry, railway identity, original handling and recordings. Extend saved assets only after the requested review. Repackage deterministically after edits; do not regenerate saved art during normal packaging.\n`;
  addOwnedFile(manifestUrl,'REMASTER.md',Buffer.from(note));
 }
 const before=librarySnapshot(finalRoot);
 const destinationCatalog=path.join(finalRoot,'content/catalog.json');
 if(existsSync(destinationCatalog)){
  const previous=JSON.parse(readFileSync(destinationCatalog,'utf8')) as ContentLibrary;
  const merge=<T extends {id:string}>(before:T[],after:T[])=>{const incoming=new Set(after.map(item=>item.id));return [...before.filter(item=>!incoming.has(item.id)),...after];};
  catalog.routes=merge(previous.routes,catalog.routes);catalog.trains=merge(previous.trains,catalog.trains);catalog.launches=merge(previous.launches,catalog.launches);
  if(catalog.launches.some(launch=>launch.id===previous.defaultLaunchId))catalog.defaultLaunchId=previous.defaultLaunchId;
 }
 mkdirSync(path.join(destinationRoot,'content'),{recursive:true});writeFileSync(path.join(destinationRoot,'content/catalog.json'),JSON.stringify(catalog,null,2)+'\n');
 if(options.prepareOwners)options.prepareOwners(destinationRoot);
 else if(existsSync(path.join(destinationRoot,'content/routes/island-line-remastered/manifest.json'))&&existsSync(path.join(destinationRoot,'content/trains/a246-remastered/manifest.json')))standardizeIslandOwners(destinationRoot);
 publishFamilyOverlay(finalRoot,destinationRoot,catalog,{before});
 return JSON.parse(readFileSync(path.join(finalRoot,'content/catalog.json'),'utf8')) as ContentLibrary;
 } finally {rmSync(scratch,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
 const catalog=migrateCurrentContent(undefined,undefined,undefined,{updateRemasterNotes:process.argv.includes('--update-remaster-notes')});console.log(`Migrated ${catalog.launches.length} launch pairs to owner packages.`);
}
