/** Catalog-only publication. Saved owners and source identities remain recovery inputs. */
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,symlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import type {ContentLibrary} from '../../src/content/library';
import {withCompatibleRemasteredTrains} from '../../src/content/library';
import {canonicalR46TrainId,consolidateR46Configurations} from './r46Configurations';
import {verifyCanonicalContent} from './verify';
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(o:unknown)=>JSON.stringify(o,null,2)+'\n';
export function publishR46Consolidation(root=path.resolve('public'),activate=false){
 const catalogFile=path.join(root,'content/catalog.json'),catalogBytes=readFileSync(catalogFile),before=JSON.parse(catalogBytes.toString()) as ContentLibrary;
 const after=consolidateR46Configurations(before),read=(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'));
 const snapshot=()=>Object.fromEntries(['routes','trains'].flatMap(plural=>readdirSync(path.join(root,'content',plural)).map(id=>{const file=`/content/${plural}/${id}/manifest.json`;return[file,hash(readFileSync(path.join(root,file)))];})));
 const owners=snapshot(),comparisons:string[]=[];
 const payload=(id:string)=>{
  const item=before.trains.find(t=>t.id===id)!;const owner=read(item.manifestUrl!),variant=owner.variants[id];
  const resolve=(o:any):any=>Array.isArray(o)?o.map(resolve):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,resolve(v)])):typeof o==='string'&&variant.assets[o]?variant.assets[o].url:o;
  const train=read(variant.trainUrl);delete train.definition.id;delete train.definition.name;delete train.diagnostics;
  const delivery=variant.cabDeliveryManifestUrl?read(variant.cabDeliveryManifestUrl):undefined;
  return resolve({train,panel:read(variant.panelUrl),...(delivery?{cab:delivery.cab,resources:delivery.resources}:{})});
 };
 for(const item of before.trains){const replacement=canonicalR46TrainId(item.id);if(replacement===item.id||!after.trains.some(t=>t.id===replacement)||after.trains.some(t=>t.id===item.id))continue;
  if(!isDeepStrictEqual(payload(item.id),payload(replacement)))throw Error(`R46 configurations differ: ${item.id} / ${replacement}`);
  comparisons.push(`${item.id} → ${replacement}`);
 }
 // Preserve every authored and inherited route/formation/cab pairing and launch URL.
 const pairs=(c:ContentLibrary,canonical=false)=>[...new Set(withCompatibleRemasteredTrains(c).launches.map(l=>JSON.stringify([l.routeId,canonical?canonicalR46TrainId(l.trainId):l.trainId])))].sort();
 if(!isDeepStrictEqual(pairs(before,true),pairs(after)))throw Error('R46 cleanup changes route compatibility');
 if(!isDeepStrictEqual(before.launches.map(l=>l.id),after.launches.map(l=>l.id)))throw Error('R46 cleanup changes legacy launch URLs');
 const parent=path.resolve('reference-content/r46-consolidation');mkdirSync(parent,{recursive:true});const work=mkdtempSync(path.join(parent,'publication-')),stage=path.join(work,'public');
 mkdirSync(path.join(stage,'content'),{recursive:true});for(const plural of ['routes','trains'])symlinkSync(path.join(root,'content',plural),path.join(stage,'content',plural),'dir');
 writeFileSync(path.join(stage,'content/catalog.json'),json(after));
 const verification=verifyCanonicalContent(stage);
 writeFileSync(path.join(work,'catalog.before.json'),catalogBytes);writeFileSync(path.join(work,'catalog.after.json'),json(after));
 const report={activated:false,work,comparisons,verification,ownersUnchanged:true,userEvidence:'Arthur: ok. can you just keep those two then? (25 October 2026)'};
 if(activate){
  if(!catalogBytes.equals(readFileSync(catalogFile))||!isDeepStrictEqual(owners,snapshot()))throw Error('Live library changed; reconcile and retry');
  const temporary=catalogFile+`.r46-${process.pid}.tmp`;writeFileSync(temporary,json(after));renameSync(temporary,catalogFile);report.activated=true;
 }
 writeFileSync(path.join(work,'report.json'),json(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(json(publishR46Consolidation(undefined,process.argv.includes('--activate'))));
