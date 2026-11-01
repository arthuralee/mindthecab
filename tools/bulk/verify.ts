import {readFileSync,existsSync,statSync} from 'node:fs';
import path from 'node:path';
import {convertedRelative} from './paths';
import {snapshot,sha256,inventory,walk} from './inventory';
import {correctSourceText} from './source-corrections';
export function verifyBulk({library,output,reportDirectory}:{library:string;output:string;reportDirectory:string}){
 const read=(name:string)=>JSON.parse(readFileSync(path.join(reportDirectory,name),'utf8'));
 const report=read('report.json'),before=read('source-before.json'),after=snapshot(library),errors:string[]=[];
 if(JSON.stringify(before)!==JSON.stringify(after))errors.push('Source library changed since pre-conversion snapshot');
 const sourceHashes=new Map(after.map((f:any)=>[f.path,f.sha256]));
 const current=inventory(library);
 if(JSON.stringify(current)!==JSON.stringify(read('inventory.json')))errors.push('Inventory does not match source definitions');
 if(report.routes.length!==current.routes.length)errors.push('Not every discovered route has a result');
 if(report.trains.length!==current.trains.length)errors.push('Not every discovered train configuration has a result');
 if(new Set(report.routes.map((r:any)=>r.id)).size!==current.routes.length||current.routes.some(r=>!report.routes.some((v:any)=>v.id===r.id)))errors.push('Route result IDs do not exactly cover discovered variants');
 const outputFiles=read('output-files.json');const outputHashes=new Map<string,string>();
 if(JSON.stringify(walk(output))!==JSON.stringify(outputFiles.map((f:any)=>f.path)))errors.push('Generated output file set differs from audit manifest');
 for(const file of outputFiles){const target=path.resolve(output,file.path);if(!target.startsWith(path.resolve(output)+path.sep)){errors.push(`Unsafe output path ${file.path}`);continue;}if(existsSync(target))outputHashes.set(file.path,sha256(readFileSync(target)));if(!existsSync(target)||outputHashes.get(file.path)!==file.sha256)errors.push(`Output missing or hash mismatch: ${file.path}`);}
 const assetIds=new Set<string>();
 for(const result of report.routes){
  const variant=current.routes.find(r=>r.id===result.id);if(!variant){errors.push(`Unknown route ${result.id}`);continue;}
  if(result.sourceSha256!==sourceHashes.get(variant.sourceFile))errors.push(`Route source hash mismatch ${result.id}`);
  for(const source of result.sourceExpansion?.sources??[])if(sourceHashes.get(source.path)!==source.sha256)errors.push(`Included source hash mismatch ${source.path}`);
  if(result.sourceCorrection){
   try{
    const evidence=result.sourceCorrection,replayed=correctSourceText(readFileSync(path.join(library,variant.sourceFile)),variant.sourceFile,evidence.plan);
    const ir=result.sourceIrPath?JSON.parse(readFileSync(path.join(output,result.sourceIrPath),'utf8')):undefined;
    if(JSON.stringify(replayed.correction)!==JSON.stringify(evidence)||ir?.preparedSourceText!==replayed.text||ir?.originalSourceText!==correctSourceText(readFileSync(path.join(library,variant.sourceFile)),variant.sourceFile).text||JSON.stringify(ir?.sourceCorrection)!==JSON.stringify(evidence))throw Error('Evidence or prepared text differs');
   }catch(error){errors.push(`Source correction verification failed ${result.id}: ${String(error)}`);}
  }
  for(const asset of result.assets){assetIds.add(asset.id);if(asset.sourceSha256!==sourceHashes.get(asset.sourceFile))errors.push(`Asset source mismatch ${asset.sourceFile}`);for(const file of asset.files){const target=path.join(output,file.path);if(!existsSync(target)||statSync(target).size!==file.bytes||outputHashes.get(file.path)!==file.sha256)errors.push(`Asset output mismatch ${file.path}`);}}
  for(const key of ['normalizedPath','sourceIrPath'])if(result[key]&&!existsSync(path.join(output,result[key])))errors.push(`Missing ${key} ${result.id}`);
  if(result.sourceIrPath){const ir=JSON.parse(readFileSync(path.join(output,result.sourceIrPath),'utf8'));const commands=ir.operations??ir.commands??[];const maximum=Math.max(0,...commands.map((c:any)=>c.distanceMeters),...(ir.chainages??[]).map((c:any)=>c.positionMeters));if(result.extent&&result.extent.endMeters!==maximum)errors.push(`Source IR range differs ${result.id}`);if(!result.extent&&result.normalizedPath)errors.push(`Normalized route has no source extent ${result.id}`);}
  if(result.normalizedPath){const normalized=JSON.parse(readFileSync(path.join(output,result.normalizedPath),'utf8'));if(JSON.stringify(normalized.extent)!==JSON.stringify(result.extent))errors.push(`Extent differs ${result.id}`);const geometry=normalized.normalized.geometry;const end=Math.max(0,...geometry.map((b:any)=>b.startMeters+b.lengthMeters));if(result.normalizedCoverage&&(geometry.length!==result.normalizedCoverage.geometryBlockCount||end!==result.normalizedCoverage.geometryEndMeters||normalized.normalized.serviceStops.length!==result.normalizedCoverage.stopCount))errors.push(`Normalized coverage differs ${result.id}`);if(end<result.extent.endMeters)errors.push(`Normalized geometry cropped ${result.id}`);}
 }
 for(const result of report.routes)for(const asset of result.assets)for(const dep of asset.dependencies)if(!assetIds.has(dep))errors.push(`Unbound asset dependency ${dep}`);
 const trainSources=new Set(report.trains.map((t:any)=>t.sourcePath));if(trainSources.size!==current.trains.length)errors.push('Duplicate or missing train configuration results');for(const variant of current.trains)if(!trainSources.has(variant.sourceFile))errors.push(`Train configuration unattempted ${variant.sourceFile}`);
 const fromUrl=convertedRelative;
 for(const file of outputFiles.filter((f:any)=>f.path.endsWith('.gltf'))){const gltf=JSON.parse(readFileSync(path.join(output,file.path),'utf8'));for(const dependency of [...(gltf.buffers??[]),...(gltf.images??[])]){if(!dependency.uri||dependency.uri.startsWith('data:'))continue;const relative=(dependency.uri.startsWith('/content/bulk/')||dependency.uri.startsWith('converted:/'))?fromUrl(dependency.uri):path.posix.normalize(path.posix.join(path.posix.dirname(file.path),dependency.uri));if(!outputHashes.has(relative))errors.push(`Broken glTF reference ${file.path} -> ${dependency.uri}`);}}
 for(const train of report.trains){
  for(const key of ['trainUrl','panelUrl','manifestUrl'])if(train[key]&&!outputHashes.has(fromUrl(train[key])))errors.push(`Missing train ${key}: ${train.id}`);
  if(!train.manifestUrl)continue;
  const manifest=JSON.parse(readFileSync(path.join(output,fromUrl(train.manifestUrl)),'utf8'));
  for(const file of manifest.files)if(outputHashes.get(fromUrl(file.url))!==file.sha256||statSync(path.join(output,fromUrl(file.url))).size!==file.bytes)errors.push(`Train output mismatch ${file.url}`);
  for(const source of manifest.dependencyClosure.sourceFiles)if(sourceHashes.get(source.path)!==source.sha256)errors.push(`Train source mismatch ${source.path}`);
  const assets=manifest.dependencyClosure.assets;
  for(const asset of Object.values(assets) as any[]){if(!outputHashes.has(fromUrl(asset.url)))errors.push(`Missing train asset ${asset.url}`);for(const id of asset.dependencies)if(!assets[id])errors.push(`Missing train asset binding ${id}`);}
 }
 return {schemaVersion:1,passed:errors.length===0,sourceFilesChecked:after.length,outputFilesChecked:outputFiles.length,routeResultsChecked:report.routes.length,trainResultsChecked:report.trains.length,errors};
}
if(process.argv[1]?.endsWith('/verify.ts')){const result=verifyBulk({library:path.resolve('reference-content/library'),output:path.resolve('reference-content/converted'),reportDirectory:path.resolve('reference-content/bulk-conversion')});console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;}
