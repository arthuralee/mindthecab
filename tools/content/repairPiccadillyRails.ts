import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {convertRoutes} from '../bulk/routes';
const hash=(value:Uint8Array|string)=>createHash('sha256').update(value).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
/** Reconvert source meshes, then add only previously absent authored rail placements.
 * Existing family bytes and every operational field are retained in private staging. */
export async function repairPiccadillyRails(batch:string,stage:string,live='public') {
 batch=path.resolve(batch);stage=path.resolve(stage);live=path.resolve(live);
 if(stage===live||stage.startsWith(live+path.sep))throw Error('Private staging outside live public root required');
 const family='/content/routes/piccadilly-line/',manifestFile=path.join(live,family,'manifest.json');
 const original=readFileSync(manifestFile),manifest=JSON.parse(original.toString());
 if(existsSync(path.join(stage,family)))throw Error('Use a new private staging directory');
 const inventory=JSON.parse(readFileSync(path.join(batch,'reports/inventory.json'),'utf8'));
 const converted=path.join(stage,'rail-converted');
 const results=await convertRoutes({library:path.join(batch,'library'),output:converted,variants:inventory.routes});
 cpSync(path.join(live,family),path.join(stage,family),{recursive:true});
 const planned=new Map<string,Buffer>(),evidence:any[]=[];
 const put=(url:string,bytes:Buffer)=>{if(!url.startsWith(family))throw Error('Asset escaped Piccadilly family');planned.set(url,bytes);};
 for(const [id,variant] of Object.entries(manifest.variants) as [string,any][]) {
  const result=results.find(result=>result.id===id);if(!result?.normalizedPath)throw Error('Missing converted variant '+id);
  const fresh=JSON.parse(readFileSync(path.join(converted,result.normalizedPath),'utf8'));
  const oldIntermediate=JSON.parse(readFileSync(path.join(batch,'converted/routes',id,'route.json'),'utf8'));
  if(JSON.stringify(fresh.normalized)!==JSON.stringify(oldIntermediate.normalized))throw Error('Normalized source semantics changed '+id);
  const service=JSON.parse(readFileSync(path.join(live,variant.serviceUrl),'utf8'));
  const before=JSON.stringify({...service,placements:undefined,assets:undefined});
  const oldPlacements=new Map(service.placements.map((placement:any)=>[placement.id,placement]));
  const restored=fresh.normalized.placements.filter((placement:any)=>placement.kind==='rail'&&!oldPlacements.has(placement.id)&&fresh.assetBindings[placement.assetId]);
  const assetMap=new Map(result.assets.map(asset=>[asset.id,asset]));
  const urlMap=new Map<string,string>();
  const activeCopies=new Set<string>();
  const copy=(sourceUrl:string):string=>{
   if(urlMap.has(sourceUrl))return urlMap.get(sourceUrl)!;
   if(activeCopies.has(sourceUrl))throw Error('Cyclic source asset dependency '+sourceUrl);
   if(!sourceUrl.startsWith('converted:/'))throw Error('Unexpected source asset URI '+sourceUrl);
   activeCopies.add(sourceUrl);
   const relative=sourceUrl.slice('converted:/'.length),input=readFileSync(path.join(converted,relative));
   let output=input;
   if(relative.endsWith('.gltf')){const document=JSON.parse(input.toString());for(const resource of [...(document.buffers??[]),...(document.images??[])])if(resource.uri&&!resource.uri.startsWith('data:'))resource.uri=copy(resource.uri.startsWith('converted:')?resource.uri:'converted:/'+path.posix.join(path.posix.dirname(relative),resource.uri));output=json(document);}
   const url=family+'assets/'+hash(output)+path.extname(relative);urlMap.set(sourceUrl,url);activeCopies.delete(sourceUrl);
   put(url,output);return url;
  };
  const addAsset=(id:string)=>{
   if(service.assets[id])return;
   const asset=assetMap.get(id);if(!asset)throw Error('Missing mesh dependency '+id);
   for(const dependency of asset.dependencies)addAsset(dependency);
   const file=asset.files.find(file=>asset.kind!=='mesh'||file.path.endsWith('.gltf'))!;
   const url=copy('converted:/'+file.path);
   service.assets[id]={id,kind:asset.kind,url,sourcePath:asset.sourceFile,sourceSha256:asset.sourceSha256,bytes:planned.get(url)!.length,dependencies:asset.dependencies};
   const source={path:asset.sourceFile,sha256:asset.sourceSha256};if(!manifest.sources.some((item:any)=>item.path===source.path&&item.sha256===source.sha256))manifest.sources.push(source);
  };
  const newById=new Map(restored.map((placement:any)=>{const assetId=fresh.assetBindings[placement.assetId];addAsset(assetId);return [placement.id,{...placement,assetId}];}));
  const existingOrder=service.placements.map((placement:any)=>placement.id);
  service.placements=fresh.normalized.placements.flatMap((placement:any)=>oldPlacements.has(placement.id)?[oldPlacements.get(placement.id)]:newById.has(placement.id)?[newById.get(placement.id)]:[]);
  if(JSON.stringify(service.placements.filter((placement:any)=>oldPlacements.has(placement.id)).map((placement:any)=>placement.id))!==JSON.stringify(existingOrder))throw Error('Existing placement order changed '+id);
  if(before!==JSON.stringify({...service,placements:undefined,assets:undefined}))throw Error('Operational fields changed '+id);
  put(variant.serviceUrl,json(service));
  const bindings=[...new Set(restored.map((placement:any)=>placement.assetId))].map(binding=>({binding,source:assetMap.get(fresh.assetBindings[binding as string])!.sourceFile,positions:restored.filter((placement:any)=>placement.assetId===binding).map((placement:any)=>placement.positionMeters)}));
  const reportUrl=family+'variants/'+id+'/RAIL-RECOVERY.json';
  const report={sourceSha256:result.sourceSha256,restoredRailPlacements:restored.length,unchangedOperationalFields:true,unchangedExistingPlacementOrder:true,bindings};
  put(reportUrl,json(report));variant.evidence={...variant.evidence,'RAIL-RECOVERY.json':reportUrl};evidence.push({id,...report});
 }
 for(const [url,bytes] of planned){mkdirSync(path.dirname(path.join(stage,url)),{recursive:true});writeFileSync(path.join(stage,url),bytes);const pin={url,sha256:hash(bytes),bytes:bytes.length},index=manifest.files.findIndex((file:any)=>file.url===url);if(index<0)manifest.files.push(pin);else manifest.files[index]=pin;}
 manifest.files.sort((a:any,b:any)=>a.url.localeCompare(b.url));manifest.buildId=hash(json({variants:manifest.variants,files:manifest.files})).slice(0,24);
 writeFileSync(path.join(stage,family,'manifest.json'),json(manifest));
 for(const pin of manifest.files){const bytes=readFileSync(path.join(stage,pin.url));if(hash(bytes)!==pin.sha256||bytes.length!==pin.bytes)throw Error('Invalid staged pin '+pin.url);}
 if(hash(readFileSync(manifestFile))!==hash(original))throw Error('Live family changed during staging; reconcile again');
 const report={expectedLiveManifestSha256:hash(original),stagedManifestSha256:hash(readFileSync(path.join(stage,family,'manifest.json'))),family,stage,variants:evidence,results:results.map(result=>({id:result.id,diagnostics:result.diagnostics}))};
 writeFileSync(path.join(stage,'rail-recovery-report.json'),json(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){if(!process.argv[2])throw Error('Usage: repairPiccadillyRails.ts <new private stage> [batch root]');const report=await repairPiccadillyRails(process.argv[3]??'reference-content/piccadilly-import',process.argv[2]);console.log(JSON.stringify({expectedLiveManifestSha256:report.expectedLiveManifestSha256,stage:report.stage,variants:report.variants.map(variant=>({id:variant.id,restored:variant.restoredRailPlacements}))},null,2));}
