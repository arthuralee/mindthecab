/** Refresh legacy cab image bindings from saved source without reimporting train geometry/audio. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createPathResolver} from '../../src/import/files';
import {decodeLegacy} from '../../src/import/text';
import {decodeBmp,encodePng} from '../../src/import/image';
import {decodePng} from '../../src/import/png';
import {parsePanelCfg} from '../../src/import/train';
import {bindLegacyPanelImages} from '../../src/import/legacyPanel';
import {snapshot} from './inventory';
import {verifyBulk} from './verify';
import type {BulkTrainResult} from './trains';
const hash=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
export function refreshLegacyPanels(libraryRoot='reference-content/library',convertedRoot='reference-content/converted'){
 const indexPath=path.join(convertedRoot,'trains/index.json'),index=JSON.parse(readFileSync(indexPath,'utf8')) as {trains:BulkTrainResult[]};
 const encoded=new Map<string,Uint8Array>();let refreshed=0;
 for(const result of index.trains){
  const root=path.resolve(libraryRoot,result.assetRoot),resolve=createPathResolver(root),panelSource=resolve(root,'panel.cfg');if(!panelSource||resolve(root,'panel2.cfg')||!result.manifestUrl)continue;
  const directory=path.join(convertedRoot,'trains',result.id),prefix=`converted:/trains/${result.id}/`,assetsFile=path.join(directory,'assets.json'),bundle=JSON.parse(readFileSync(assetsFile,'utf8')),manifestFile=path.join(directory,'manifest.json'),manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  const files=new Map<string,any>(manifest.files.map((entry:any)=>[entry.url,entry]));
  const save=(relative:string,bytes:Uint8Array|string)=>{const file=path.join(directory,relative);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);files.set(prefix+relative,{url:prefix+relative,sha256:hash(bytes),bytes:typeof bytes==='string'?Buffer.byteLength(bytes):bytes.length});};
  const panel=bindLegacyPanelImages(parsePanelCfg(decodeLegacy(readFileSync(panelSource)).text),name=>{
   const source=resolve(root,name)??resolve(root,name+'.bmp')??resolve(root,name+'.png');if(!source)return undefined;
   try{const original=readFileSync(source),sourceHash=hash(original),key=sourceHash+':blue',cached=encoded.get(key),png=cached??encodePng(original[0]===137?decodePng(original):decodeBmp(original),[0,0,255]);if(!cached)encoded.set(key,png);
    const sourceRelative=path.relative(root,source).split(path.sep).join('/'),id='texture-'+hash(sourceRelative+JSON.stringify([0,0,255])).slice(0,20),relative=`texture/${hash(png)}.png`;save(relative,png);
    bundle.assets[id]={id,kind:'texture',url:prefix+relative,sourcePath:path.relative(path.resolve(libraryRoot),source).split(path.sep).join('/'),sourceSha256:sourceHash,bytes:png.length,dependencies:[]};return id;
   }catch(error){result.diagnostics.push(`Panel image omitted ${name}: ${String(error)}`);return undefined;}
  });
  save('panel.json',JSON.stringify(panel,null,2)+'\n');save('assets.json',JSON.stringify(bundle,null,2)+'\n');manifest.files=[...files.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.dependencyClosure.assets=bundle.assets;writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n');result.assetCount=Object.keys(bundle.assets).length;refreshed++;
 }
 writeFileSync(indexPath,JSON.stringify(index,null,2)+'\n');return {refreshed,encodedImages:encoded.size};
}
/** Refresh the saved output audit only after all conversions/panel updates have finished. */
export function auditRefreshedPanels(library='reference-content/library',output='reference-content/converted',reportDirectory='reference-content/bulk-conversion'){
 const reportFile=path.join(reportDirectory,'report.json'),report=JSON.parse(readFileSync(reportFile,'utf8'));
 report.trains=JSON.parse(readFileSync(path.join(output,'trains/index.json'),'utf8')).trains;
 writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');
 writeFileSync(path.join(reportDirectory,'output-files.json'),JSON.stringify(snapshot(output),null,2)+'\n');
 const verification=verifyBulk({library,output,reportDirectory});writeFileSync(path.join(reportDirectory,'verification.json'),JSON.stringify(verification,null,2)+'\n');
 if(!verification.passed)throw Error(`Refreshed panel output audit failed: ${verification.errors.join('; ')}`);return verification;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--audit-only'))console.log(auditRefreshedPanels());
 else{const positional=process.argv.slice(2).filter(argument=>!argument.startsWith('--'));console.log(refreshLegacyPanels(positional[0],positional[1]));if(process.argv.includes('--audit'))console.log(auditRefreshedPanels());}
}
