/** Deterministically publish saved R46 assets. Never generates images or exports geometry. */
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { localRead, savedName, pinnedRead, pinIndex, validateControls } from '../content/saved-inputs';
import { publishFamilyOverlay } from '../content/families';
import { withCompatibleRemasteredTrains, type ContentLibrary } from '../../src/content/library';
import type { SavedCabControl } from '../../src/content/delivery';
import {canonicalR46TrainId,consolidateR46Configurations} from '../content/r46Configurations';
import {publishR46Photo} from './photo';
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const FAMILY='r46-remastered',prefix='/content/trains/'+FAMILY+'/';
export const candidateRoot=path.resolve('reference-content/remaster/candidates/r46-cab-v1');

export function buildR46Overlay(publicRoot=path.resolve('public'),directory=candidateRoot,options:{stageParent?:string}={}) {
 const sourcePrefix='/content/trains/r46/';
 const sourceUrl=(url:unknown)=>{if(typeof url!=='string'||!url.startsWith(sourcePrefix))throw Error('External source dependency '+url);savedName(url.slice(1));};
 const readMetadata=(url:string)=>localRead(publicRoot,url.slice(1));
 const source=JSON.parse(readMetadata(sourcePrefix+'manifest.json').toString());
 if(source.schemaVersion!==2||source.kind!=='train'||source.id!=='r46')throw Error('Invalid R46 source family');
 const candidate=JSON.parse(localRead(directory,'candidate.json').toString());
 if(candidate.schemaVersion!==1||candidate.sourceFamily!=='r46'||!candidate.variants||typeof candidate.variants!=='object'||Array.isArray(candidate.variants)||!Array.isArray(candidate.controls))throw Error('Invalid saved R46 candidate');
 const pins=pinIndex(source.files,'url',sourceUrl);
 const read=(url:string)=>{sourceUrl(url);return pinnedRead(publicRoot,url.slice(1),pins.get(url));};
 const approvalBytes=localRead(directory,'approval.json'),approval=JSON.parse(approvalBytes.toString());
 const provenanceBytes=localRead(directory,'provenance.json');JSON.parse(provenanceBytes.toString());
 if(typeof approval.exportedCandidate?.status!=='string'||!approval.exportedCandidate.status)throw Error('Missing candidate review status');
 const catalog=consolidateR46Configurations(JSON.parse(readMetadata('/content/catalog.json').toString()) as ContentLibrary);
 const candidateIds=Object.keys(candidate.variants).sort();
 const consolidated=(id:string)=>canonicalR46TrainId(id)!==id&&catalog.trains.some(t=>t.id===canonicalR46TrainId(id));
 const sourceIds=candidateIds.filter(id=>!consolidated(id));
 if(!sourceIds.length||Object.keys(source.variants).some(id=>!candidate.variants[id])||candidateIds.some(id=>!source.variants[id]&&!consolidated(id)))throw Error('Incomplete R46 source configuration mapping');
 const remasterIds=new Set<string>();
 for(const sourceId of candidateIds){const lock=candidate.variants[sourceId];if(!lock||typeof lock.remasteredId!=='string'||!/^[a-z0-9][a-z0-9-]*$/.test(lock.remasteredId)||lock.remasteredId!==(sourceId==='r46'?'r46-remastered':sourceId+'-remastered')||remasterIds.has(lock.remasteredId)||source.variants[lock.remasteredId])throw Error('Invalid or duplicate remastered configuration '+sourceId);remasterIds.add(lock.remasteredId);}

 const output=new Map<string,Buffer>(),memo=new Map<string,string>(),copying=new Set<string>();
 const put=(url:string,b:Buffer)=>{if(output.has(url)&&!output.get(url)!.equals(b))throw Error('Conflicting output '+url);output.set(url,b);return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+hash(b)+ext,b);
 const copy=(url:string):string=>{
  if(memo.has(url))return memo.get(url)!;
  if(copying.has(url))throw Error('Cyclic source dependency '+url);copying.add(url);
  const b=read(url);
  const transformed=/\.(json|gltf)$/.test(url)?json(rewrite(JSON.parse(b.toString()),url)):b;
  const target=asset(transformed,path.posix.extname(url));memo.set(url,target);copying.delete(url);return target;
 };
 const rewrite=(v:any,base?:string,key?:string):any=>{
  if(typeof v==='string') {if(v.startsWith('/content/'))return copy(v);if(key==='uri'&&base&&!v.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),v));return v;}
  if(Array.isArray(v))return v.map(x=>rewrite(x,base));
  if(v&&typeof v==='object'){const out=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['sources','provenance'].includes(k)?x:rewrite(x,base,k)]));if(out.url&&output.has(out.url)&&'sha256' in out){const b=output.get(out.url)!;out.sha256=hash(b);out.bytes=b.length;}return out;}
  return v;
 };
 const savedPins=pinIndex(candidate.files,'name',savedName);
 // Verify every declared saved file, including unused pins, before building output.
 const savedBytes=new Map([...savedPins].map(([name,pin])=>[name,pinnedRead(directory,name,pin)]));
 const savedMemo=new Map<string,string>(),saving=new Set<string>();
 const dependencies=new Map<string,string[]>();
 const saved=(name:string):string=>{
  if(savedMemo.has(name))return savedMemo.get(name)!;
  savedName(name);
  if(!savedPins.has(name))throw Error('Unpinned saved dependency '+name);
  if(saving.has(name))throw Error('Cyclic saved dependency '+name);saving.add(name);
  let b=savedBytes.get(name)!;
  const deps:string[]=[];
  if(name.endsWith('.gltf')){const g=JSON.parse(b.toString());for(const d of [...g.images??[],...g.buffers??[]])if(d.uri!==undefined){if(typeof d.uri!=='string')throw Error('Invalid saved glTF URI');if(d.uri.startsWith('data:'))continue;savedName(d.uri);const dependency=path.posix.join(path.posix.dirname(name),d.uri);deps.push(dependency);d.uri=saved(dependency);}b=json(g);}
  dependencies.set(name,[...new Set(deps)].sort());
  const target=asset(b,path.posix.extname(name));savedMemo.set(name,target);saving.delete(name);return target;
 };
 saved('cab.gltf');
 if(savedMemo.size!==savedPins.size)throw Error('Unused saved candidate pins');
 const cabGeometry=JSON.parse(savedBytes.get('cab.gltf')!.toString());
 const variants:any={},coverage:any[]=[];
 const items:ContentLibrary['trains']=[];
 for(const [sourceId,lock] of sourceIds.map(id=>[id,candidate.variants[id]]) as [string,any][]) {
  const input=source.variants[sourceId];if(!input)throw Error('Missing source configuration '+sourceId);
  const panelBytes=read(input.panelUrl),trainBytes=read(input.trainUrl);
  if(hash(panelBytes)!==lock.panelSha256||hash(trainBytes)!==lock.trainSha256)throw Error('Stale R46 source mapping '+sourceId);
  const panel=JSON.parse(panelBytes.toString()),train=JSON.parse(trainBytes.toString());
  const controls:SavedCabControl[]=structuredClone(candidate.controls);
  for(const [sourceId,node]of [['display-1','r46/straight-air'],['display-2','r46/brake-pipe']]){
   const matches=panel.cab.elements.filter((e:any)=>e.id===sourceId),instrument=matches[0];if(matches.length!==1||instrument?.type!=='needle')throw Error('Missing source pressure binding '+sourceId);
   controls.push({kind:'rotation',node,subject:instrument.subject,axis:'z',minimum:instrument.minimum,maximum:instrument.maximum,initialRadians:-instrument.initialRadians,finalRadians:-instrument.finalRadians});
  }
  validateControls(controls,cabGeometry);
  const controller=controls.find(control=>'subject' in control&&control.subject.kind==='controller');
  if(controller?.kind!=='rotation'||controller.minimum!==-train.definition.maxBrakeNotch-1||controller.maximum!==train.definition.maxPowerNotch)throw Error('Source controller range mismatch '+sourceId);
  const id=lock.remasteredId,originalItem=catalog.trains.find(t=>t.id===sourceId);if(!originalItem||originalItem.manifestUrl!==sourcePrefix+'manifest.json'||(originalItem.familyId&&originalItem.familyId!=='r46'))throw Error('Missing or conflicting source catalog configuration '+sourceId);
  train.definition.id=id;train.definition.name=originalItem.title.replace(' · source cab','')+' · Remastered cab';
  const assets=rewrite(input.assets);
  for(const a of Object.values(assets) as any[])a.bytes=output.get(a.url)?.length??a.bytes;
  const resources:any={};
  for(const [name,url]of savedMemo){const b=output.get(url)!;resources[name]={id:name,url,bytes:b.length,sha256:hash(b),kind:name.endsWith('.gltf')?'gltf':name.endsWith('.bin')?'buffer':'texture',dependencies:dependencies.get(name)??[]};}
  const delivery={schemaVersion:3,id,buildId:hash(json({files:candidate.files,controls})).slice(0,24),resources,cab:{resourceId:'cab.gltf',bindings:{},controls,maxBrakeNotch:train.definition.maxBrakeNotch},provenance:{sourceBuildId:source.buildId,tool:'tools/r46-remaster/publish.ts',approvedStudy:'New candidate; user visual review pending. Source-inspired dimensional interpretation.',sourceHashes:{panel:lock.panelSha256,train:lock.trainSha256}}};
  const variantPrefix=prefix+'variants/'+id+'/';
  // The flat source panel remains in the independent owner as provenance/fallback data.
  const trainUrl=put(variantPrefix+'train.json',json(rewrite(train))),panelUrl=put(variantPrefix+'panel.json',json(panel));
  const cabDeliveryManifestUrl=put(variantPrefix+'cab.json',json(delivery));
  const note=`# ${train.definition.name}\n\nSource family: r46. Source configuration: ${sourceId}. New variant: ${id}.\n\nComplete driving cab replaced with saved dimensional olive framing, sloped console, switches, pressure dial, controller, seven-segment MPH display and live left/right/closed door indications. All ${sourceIds.length} variants share the same cab mesh; each retains its exact source needle subjects, units, ranges and sweeps, sound assets, motor tables, notches and formation. Original exterior geometry and texture bytes are retained; glTF dependency URLs are rewritten within the independent family. No scenery changes are included.\n\nReview: ${approval.exportedCandidate.status}. Packaging retains the saved review status and adds no approval. This mechanical build adds no runtime/user review evidence; consult the saved approval record and separate review reports. Source references and generated enamel provenance are saved alongside candidate assets.\n\nLimitations: dimensions are source-inspired rather than measured; cab illumination is fixed daylight. Native ATS/rain/wipers retain their previously disclosed limitations. Full exterior remaster and source photographic train textures remain outside this cab candidate.\n\nCompatibility inherits exactly [${sourceId}] through remasterOfTrainIds. The deterministic publisher verifies every inherited pairing and preserves original and remastered routes. Rebuild with node --import tsx tools/r46-remaster/publish.ts; this consumes saved files and never generates art. Next step: user driving/visual review.\n`;
  put(variantPrefix+'REMASTER.md',Buffer.from(note));
  for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){
   const url=prefix.replace(FAMILY,'r46')+'variants/'+sourceId+'/'+name;
   if(pins.has(url))put(variantPrefix+name,read(url));
  }
  variants[id]={...input,id,title:train.definition.name,trainUrl,panelUrl,assets,cabDeliveryManifestUrl,provenance:{...input.provenance,sourceFamily:'r46',sourceVariant:sourceId,sourcePanelSha256:lock.panelSha256,sourceTrainSha256:lock.trainSha256}};
  items.push({...originalItem,id,title:train.definition.name,manifestUrl:prefix+'manifest.json',familyId:FAMILY,baseFamilyId:'r46',edition:'remastered' as const,remasterOfTrainIds:[sourceId],sourcePath:originalItem.sourcePath,presentation:{...originalItem.presentation,remasterNote:'Dimensional R46 cab · source handling and recordings',badge:'Cab remaster · candidate'}});
  coverage.push({sourceId,id,formation:train.formation,controls:controls.length});
 }
 put(prefix+'approval.json',approvalBytes);put(prefix+'provenance.json',provenanceBytes);
 put(prefix+'REMASTER.md',Buffer.from(`# NYCT R46 dimensional cab remaster\n\nOriginal family: r46. Separate self-contained family: r46-remastered.\n\n${sourceIds.length} source configurations receive the same saved dimensional cab with individual source-calibrated live instruments. Source IDs and remastered IDs:\n\n${coverage.map(v=>'- '+v.sourceId+' → '+v.id).join('\n')}\n\nAll source formations, operating interfaces, motor tables and recordings are preserved. Exterior meshes and source photographic textures are retained. No route assets are changed. Fixed daytime cab lighting and source ATS/rain/wiper limitations remain. Source cab dimensions are interpreted from the original Panel2 image, not surveyed.\n\nReview status: ${approval.exportedCandidate.status}; user approval pending. Per-variant REMASTER.md and original IMPORT-REPORT evidence remain authoritative. This mechanical build adds no runtime/user review evidence; see tools/r46-remaster/README.md for reproducible checks and review limits. Provenance includes generated olive enamel and direct-authored geometry/instruments. Next step: user visual and driving review.\n`));
 put(prefix+'IMPORT-REPORT.json',json({sourceFamily:'r46',variants:coverage.map(v=>({sourceId:v.sourceId,id:v.id})),notes:'Original import reports retained per configuration; no new source conversion.'}));
 put(prefix+'IMPORT-REPORT.md',Buffer.from('# R46 remastered family import evidence\n\nOriginal import evidence is retained in each variant. Remaster changes presentation only; previously disclosed limitations remain.\n'));
 const files=[...output].map(([url,b])=>({url,bytes:b.length,sha256:hash(b)})).sort((a,b)=>a.url.localeCompare(b.url));
 const manifest={...source,id:FAMILY,baseFamilyId:'r46',edition:'remastered',title:'NYCT R46 · Remastered cab',variants,files,buildId:hash(json({variants,files})).slice(0,24)};
 for(const item of items)catalog.trains=[...catalog.trains.filter(t=>t.id!==item.id),item];
 // Derived launches remain stable and are selected through the normal route/train library.
 const expanded=withCompatibleRemasteredTrains(catalog);
 const inherited=expanded.launches.filter(l=>items.some(t=>t.id===l.trainId));
 const expected=catalog.launches.filter(l=>candidate.variants[l.trainId]&&l.routeManifestUrl&&l.trainManifestUrl&&catalog.trains.find(t=>t.id===l.trainId)?.availability!=='unsupported');
 for(const l of expected){const id=candidate.variants[l.trainId].remasteredId;if(!inherited.some(v=>v.routeId===l.routeId&&v.trainId===id&&v.trainManifestUrl===prefix+'manifest.json'))throw Error('Lost R46 route pairing '+l.id);}
 for(const l of inherited){const sourceId=sourceIds.find(id=>candidate.variants[id].remasteredId===l.trainId)!;if(!expected.some(v=>v.routeId===l.routeId&&v.trainId===sourceId)||l.trainManifestUrl!==prefix+'manifest.json'||l.trainFamilyId!==FAMILY)throw Error('Unexpected R46 route pairing '+l.id);}
 const stageParent=path.resolve(options.stageParent??'reference-content/r46-publication');mkdirSync(stageParent,{recursive:true});
 const overlay=mkdtempSync(path.join(stageParent,'overlay-'));
 for(const [url,b]of output){const file=path.join(overlay,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);}
 writeFileSync(path.join(overlay,prefix,'manifest.json'),json(manifest));
 return {overlay,catalog,manifest,report:{buildId:manifest.buildId,variants:coverage,compatiblePairings:inherited.length,originalPairings:expected.length,cabBytes:[...savedMemo.values()].reduce((n,url)=>n+output.get(url)!.length,0),familyBytes:files.reduce((n,f)=>n+f.bytes,0)}};
}

export function publishDimensionalR46(publicRoot=path.resolve('public')) {
 const built=buildR46Overlay(publicRoot);
 const published=publishFamilyOverlay(publicRoot,built.overlay,built.catalog,{preserveUnchangedFamilies:true});
 const result={...built.report,...published};
 writeFileSync('reference-content/r46-publication/report.json',json(result));return result;
}
/** Current saved treatment: original photographic cab with its upper extension. */
export function publishR46(publicRoot=path.resolve('public')) {return publishR46Photo(publicRoot);}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(publishR46(),null,2));
