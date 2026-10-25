import {readFileSync,writeFileSync,readdirSync,existsSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {decodePng} from '../../src/import/png';
import {encodePng} from '../../src/import/image';
import {recoverSourceImage,KTRAIN_EMERGENCY_PANE_SHA256,KTRAIN_EMERGENCY_PANE_RECOVERY} from '../../src/import/sourceImageRecovery';
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const diagnostic='Source cab: '+KTRAIN_EMERGENCY_PANE_RECOVERY;
type Asset={id:string;kind:string;url:string;sourcePath:string;sourceSha256:string;bytes:number;dependencies:string[]};
/** Repair only matching saved derivatives, retaining original downloads and all operational data. */
export function repairSourcePane(stage:string,converted:string,library:string,write=false){
 if(path.resolve(stage)===path.resolve('public'))throw Error('Source pane repair requires a private staging tree');
 const source=path.join(library,'Trains/Tseung Kwan O Line K-Train 25m (A301-302)/exterior/cab/em1.png'),bytes=readFileSync(source);
 const recovery=recoverSourceImage(decodePng(bytes),source,bytes);if(!recovery.changedPixels)throw Error('Known source image no longer matches');
 const png=Buffer.from(encodePng(recovery.image)),report:any[]=[];
 function owner(manifestFile:string,base:string,convertedId?:string){
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8')),planned=new Map<string,Buffer>(),mapping=new Map<string,string>();
  const read=(url:string)=>{const file=local(url);return planned.get(file)??readFileSync(file);};
  const local=(url:string)=>convertedId?path.join(base,url.replace(`converted:/trains/${convertedId}/`,'')):path.join(base,url);
  const save=(url:string,data:Buffer)=>planned.set(local(url),data);
  let bundle:any;let lists:Record<string,Asset>[];
  if(convertedId){bundle=JSON.parse(readFileSync(path.join(base,'assets.json'),'utf8'));lists=[bundle.assets,manifest.dependencyClosure.assets];}
  else lists=Object.values(manifest.variants).map((v:any)=>v.assets);
  const assets=[...new Map(lists.flatMap(list=>Object.values(list)).map(a=>[a.url,a])).values()];
  const targets=assets.filter(a=>a.kind==='texture'&&a.sourceSha256===KTRAIN_EMERGENCY_PANE_SHA256&&a.sourcePath.replaceAll('\\','/').toLowerCase().endsWith('/exterior/cab/em1.png'));
  if(!targets.length)return;
  for(const asset of targets){const url=asset.url.replace(/[^/]+$/,sha(png)+'.png');mapping.set(asset.url,url);save(url,png);}
  let meshCount=0;
  for(const asset of assets.filter(a=>a.kind==='mesh')){
   const old=read(asset.url),document=JSON.parse(old.toString());let changed=false;
   for(const image of document.images??[]){const resolved=image.uri?.startsWith('converted:')?image.uri:new URL(image.uri,'http://saved'+asset.url).pathname;const replacement=mapping.get(resolved);if(replacement){image.uri=image.uri.startsWith('converted:')?replacement:path.basename(replacement);changed=true;}}
   if(!changed)continue;
   // Newly transparent texture requires alpha testing; retain source tint alpha.
   for(const material of document.materials??[]){const index=material.pbrMetallicRoughness?.baseColorTexture?.index;if(index===undefined)continue;const image=document.images?.[document.textures?.[index]?.source];if(image&&[...mapping.values()].some(url=>image.uri===url||image.uri===path.basename(url))){material.alphaMode=(material.pbrMetallicRoughness.baseColorFactor?.[3]??1)<1?'BLEND':'MASK';material.alphaCutoff=.5;}}
   const data=Buffer.from(JSON.stringify(document)),url=asset.url.replace(/[^/]+$/,sha(data)+'.gltf');mapping.set(asset.url,url);save(url,data);meshCount++;
  }
  for(const list of lists)for(const asset of Object.values(list)){const replacement=mapping.get(asset.url);if(replacement){const old=readFileSync(local(asset.url));asset.bytes+=read(replacement).length-old.length;asset.url=replacement;}}
  const notes=manifest.diagnostics??[];if(convertedId&&!notes.includes(diagnostic))notes.push(diagnostic);if(convertedId)manifest.diagnostics=notes;
  if(convertedId){save(`converted:/trains/${convertedId}/assets.json`,json(bundle));const trainUrl=`converted:/trains/${convertedId}/train.json`,train=JSON.parse(read(trainUrl).toString());if(!train.diagnostics.includes(diagnostic))train.diagnostics.push(diagnostic);save(trainUrl,json(train));
   const resultFile=path.join(base,'result.json');if(existsSync(resultFile)){const result=JSON.parse(readFileSync(resultFile,'utf8'));if(!result.diagnostics.includes(diagnostic))result.diagnostics.push(diagnostic);planned.set(resultFile,json(result));}
  }else{
   const noteUrl='/content/trains/tseung-kwan-o-k-train/SOURCE-IMAGE-RECOVERY.md';save(noteUrl,Buffer.from('# Source image recovery\n\n'+diagnostic+'\n\nOnly the reviewed upper emergency-door pane is masked: x16–497, y0–859, G≥100 and G−R/G−B≥40. RGB channels, neutral jambs and the lower door are unchanged. The original downloaded image remains immutable.\n'));
   if(!manifest.files.some((f:any)=>f.url===noteUrl))manifest.files.push({url:noteUrl});
   for(const variant of Object.values(manifest.variants) as any[])if(Object.values(variant.assets).some((a:any)=>a.sourceSha256===KTRAIN_EMERGENCY_PANE_SHA256)){variant.evidence={...variant.evidence,'SOURCE-IMAGE-RECOVERY.md':noteUrl};}
   manifest.sourceImageRecoveries=[{sourceSha256:KTRAIN_EMERGENCY_PANE_SHA256,changedPixels:recovery.changedPixels,diagnostic}];
  }
  for(const pin of manifest.files){pin.url=mapping.get(pin.url)??pin.url;const data=read(pin.url);pin.sha256=sha(data);pin.bytes=data.length;}
  manifest.files=[...new Map(manifest.files.map((pin:any)=>[pin.url,pin])).values()];manifest.buildId=sha(JSON.stringify({variants:manifest.variants,files:manifest.files})).slice(0,24);
  planned.set(manifestFile,json(manifest));
  report.push({owner:manifestFile,textures:targets.length,meshes:meshCount,changedPixels:recovery.changedPixels,files:[...planned.keys()]});
  if(write)for(const [file,data]of planned){mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,data);}
 }
 const trains=path.join(converted,'trains');for(const id of readdirSync(trains).filter(id=>id.startsWith('train-tseung-kwan-o-line-k-train-'))){const base=path.join(trains,id);if(existsSync(path.join(base,'manifest.json')))owner(path.join(base,'manifest.json'),base,id);}
 owner(path.join(stage,'content/trains/tseung-kwan-o-k-train/manifest.json'),stage);
 if(write){const indexFile=path.join(trains,'index.json');if(existsSync(indexFile)){const index=JSON.parse(readFileSync(indexFile,'utf8'));for(const row of index.trains??[])if(report.some(r=>r.owner===path.join(trains,row.id,'manifest.json'))&&!row.diagnostics.includes(diagnostic))row.diagnostics.push(diagnostic);writeFileSync(indexFile,json(index));}}
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){if(!process.argv[2])throw Error('Usage: repairSourcePane.ts <private staged public root> [--write]');console.log(JSON.stringify(repairSourcePane(path.resolve(process.argv[2]),path.resolve('reference-content/converted'),path.resolve('reference-content/library'),process.argv.includes('--write')),null,2));}
