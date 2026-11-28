import {recoverSourceImage} from '../../src/import/sourceImageRecovery';
import {normalizeAnimatedCab} from '../../src/import/animatedCab';
/** Deterministic, offline train packaging. Never executes native content or generates assets. */
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {parseTrainDat,parsePanelCfg,type ImportedPanel} from '../../src/import/train';
import {parsePanel2Cfg,panelImagePaths,bindPanelImages} from '../../src/import/panel2';
import {bindLegacyPanelImages} from '../../src/import/legacyPanel';
import {parseSoundCfg} from '../../src/import/trainSounds';
import {applyExtensionsFormation} from '../../src/import/formation';
import {createPathResolver} from '../../src/import/files';
import {decodeLegacy} from '../../src/import/text';
import {decodeBmp,encodePng} from '../../src/import/image';
import {decodePng} from '../../src/import/png';
import {normalizeBrowserWav} from '../../src/import/audio';
import {recoveredSourceMedia,sourceMediaRecoveries} from './source-media-recoveries';
import {parseB3dRecovering} from '../../src/import/b3d';
import {toGltf} from '../../src/import/gltf';
export const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const slash=(s:string)=>s.split(path.sep).join('/');
export interface TrainVariant {id:string;sourcePath:string;assetRoot:string;kind:'train-folder'|'configuration-variant';parentId?:string}
export interface BulkTrainResult extends TrainVariant {status:'partial'|'failed';diagnostics:string[];trainUrl?:string;panelUrl?:string;manifestUrl?:string;assetCount:number;physicalCarCount?:number;physicsUnitCount?:number;massKg?:number}
function walk(root:string):string[]{return readdirSync(root,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(e=>e.isDirectory()?walk(path.join(root,e.name)):e.isFile()?[path.join(root,e.name)]:[])}
export function discoverTrainVariants(libraryRoot:string):TrainVariant[]{
 const base=path.join(libraryRoot,'Trains');const results:TrainVariant[]=[];
 for(const folder of readdirSync(base,{withFileTypes:true}).filter(e=>e.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const root=path.join(base,folder.name); const id='train-'+folder.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  for(const f of walk(root).filter(f=>path.basename(f).toLowerCase()==='train.dat')){const variant=path.dirname(f)!==root;results.push({id:variant?id+'-'+hash(slash(path.relative(root,f))).slice(0,10):id,sourcePath:slash(path.relative(libraryRoot,f)),assetRoot:slash(path.relative(libraryRoot,root)),kind:variant?'configuration-variant':'train-folder',...(variant?{parentId:id}:{})})}
 }return results.sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
export function convertAllTrains(options:{libraryRoot:string;outputRoot:string}):BulkTrainResult[]{
 const library=path.resolve(options.libraryRoot),out=path.resolve(options.outputRoot);mkdirSync(out,{recursive:true});
 const results=discoverTrainVariants(library).map(v=>convertTrain(library,out,v));
 writeFileSync(path.join(out,'index.json'),JSON.stringify({schemaVersion:1,trains:results},null,2)+'\n');return results;
}
export function convertTrain(library:string,out:string,v:TrainVariant):BulkTrainResult{
 const diagnostics:string[]=[];const result:BulkTrainResult={...v,status:'partial',diagnostics,assetCount:0};
 const root=path.join(library,v.assetRoot),dest=path.join(out,v.id),prefix=`converted:/trains/${v.id}/`;
 const sources=new Map<string,string>(),outputs=new Map<string,{sha256:string;bytes:number}>();const assets:Record<string,any>={};
 const read=(f:string)=>{const b=readFileSync(f);sources.set(slash(path.relative(library,f)),hash(b));return b};
 const write=(f:string,b:Uint8Array|string)=>{mkdirSync(path.dirname(path.join(dest,f)),{recursive:true});writeFileSync(path.join(dest,f),b);outputs.set(f,{sha256:hash(b),bytes:typeof b==='string'?Buffer.byteLength(b):b.length})};
 const json=(f:string,b:unknown)=>write(f,JSON.stringify(b,null,2)+'\n');
 try{
 for(const recovery of sourceMediaRecoveries.filter(r=>r.sourcePath.startsWith(v.assetRoot+'/')))recoveredSourceMedia(recovery.sourcePath,readFileSync(path.join(library,recovery.sourcePath)));
 const resolve=createPathResolver(root);const text=(f:string)=>{const b=read(f);try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{try{return decodeLegacy(b).text}catch{return new TextDecoder('windows-1252').decode(b)}}};
 const lookup=(p:string)=>resolve(root,p); const cache=new Map<string,string>();
 const asset=(f:string,key?:readonly number[]):string=>{const cacheKey=f+JSON.stringify(key??null);if(cache.has(cacheKey))return cache.get(cacheKey)!;const b=read(f),ext=path.extname(f).toLowerCase();let converted:Uint8Array=b,kind='texture',suffix=ext;
 if(['.wav','.mp3','.flac'].includes(ext)){const recovered=recoveredSourceMedia(slash(path.relative(library,f)),b);converted=ext==='.wav'?normalizeBrowserWav(recovered??b).bytes:b;kind='audio'}else if(ext==='.bmp'||ext==='.png'){const recovered=recoverSourceImage(ext==='.bmp'?decodeBmp(b):decodePng(b),slash(f),b);if(recovered.diagnostic){const message='Source cab: '+recovered.diagnostic;if(!diagnostics.includes(message))diagnostics.push(message);}converted=encodePng(recovered.image,key);suffix='.png'}else throw new Error('Unsupported asset '+f);
 const id=kind+'-'+hash(slash(path.relative(root,f))+JSON.stringify(key??null)).slice(0,20),relative=`${kind}/${hash(converted)}${suffix}`;write(relative,converted);assets[id]={id,kind,url:prefix+relative,sourcePath:slash(path.relative(library,f)),sourceSha256:hash(b),bytes:converted.length,dependencies:[]};cache.set(cacheKey,id);return id};
 // Hash every source, including unsupported plugin/cab dependencies, without executing any.
 const files=walk(root);for(const f of files)read(f);
 for(const f of files.filter(f=>/\.(wav|mp3|flac|bmp|png)$/i.test(f)))try{asset(f)}catch(e){diagnostics.push(`Asset conversion failed ${slash(path.relative(root,f))}: ${String(e)}`)}
 let train=parseTrainDat(text(path.join(library,v.sourcePath)),v.sourcePath,{id:v.id,name:path.basename(root)},{cabSectionAlias:true,nativeAccelerationRecovery:true});
 diagnostics.push(...train.diagnostics.filter(message=>message.startsWith('ACCELERATION_RECOVERY:')));
 const extFile=resolve(path.dirname(path.join(library,v.sourcePath)),'extensions.cfg')??lookup('extensions.cfg');
 const units=train.car.motorCars+train.car.trailerCars;const set=/Car Lengths\/(4|8) Car Set\//i.exec(v.sourcePath),folderCount=/R46 2014 \((4|8) Car\)/i.exec(v.assetRoot);
 const physical=set?Number(set[1]):folderCount?Number(folderCount[1]):units;
 if(extFile)try{train=applyExtensionsFormation(train,text(extFile),physical,message=>diagnostics.push(`Formation geometry fallback: ${message}`))}catch(e){diagnostics.push(`Extensions formation unsupported: ${String(e)}; declared Train.dat physics retained.`)}
 result.physicalCarCount=physical;result.physicsUnitCount=units;result.massKg=train.definition.massKg;
 const soundFile=lookup('sound.cfg');let sounds=train.sounds;if(soundFile)try{sounds={...sounds,...parseSoundCfg(text(soundFile),message=>diagnostics.push(`Sound role omitted: ${message}`))}}catch(e){diagnostics.push(`Sound configuration malformed: ${String(e)}; valid Train.dat roles retained.`)}train.sounds={};
 for(const [role,p]of Object.entries(sounds)){const f=lookup(p);if(f)try{train.sounds[role]=asset(f)}catch(e){diagnostics.push(`Sound ${role}: ${String(e)}`)}else diagnostics.push(`Missing sound ${role}: ${p}`)}
 for(const f of files){const m=/^(motor|run)(\d+)\.wav$/i.exec(path.basename(f));if(m&&cache.has(f+JSON.stringify(null)))train.sounds[m[1].toLowerCase()+m[2]]??=cache.get(f+JSON.stringify(null))!}
 let panel:ImportedPanel={schemaVersion:1,elements:[]};const p2=lookup('panel2.cfg'),p1=lookup('panel.cfg');
 if(p2)try{panel=parsePanel2Cfg(text(p2));panel=bindPanelImages(panel,p=>{const f=lookup(p);if(!f)throw new Error('Missing panel image '+p);return asset(f)});diagnostics.push('Panel2 typed subset converted; native ATS, rain, wiper, night transitions and damping unsupported.')}catch(e){diagnostics.push(`Panel2 conversion failed: ${String(e)}`);panel={schemaVersion:1,elements:[]}}
 else if(p1){panel=bindLegacyPanelImages(parsePanelCfg(text(p1)),name=>{const f=lookup(name)??lookup(name+'.bmp')??lookup(name+'.png');if(!f){diagnostics.push('Missing panel image '+name);return undefined;}try{return asset(f,[0,0,255])}catch(e){diagnostics.push('Panel image omitted '+name+': '+String(e));return undefined;}});diagnostics.push('Legacy Panel.cfg elements and source images preserved; typed source cab conversion remains partial.')}else if(!lookup('panel.animated'))diagnostics.push('No supported source panel; runtime generic cab is not a fully converted source cab.');
 const exteriors:Record<string,string>={};
 for(const f of files.filter(f=>/\.(b3d|csv)$/i.test(f)))try{
 const meshes=parseB3dRecovering(text(f),slash(path.relative(root,f)),message=>diagnostics.push(message));if(!meshes.some(m=>m.faces.length))continue;const deps:string[]=[];
 const nightPairs=new Set<string>();for(const mesh of meshes)for(const face of mesh.faces){const m=face.material;if(m.nightTexture&&m.nightTexture.replace(/\\/g,'/').toLowerCase()!==m.texture?.replace(/\\/g,'/').toLowerCase()){const pair=m.texture+' / '+m.nightTexture;if(!nightPairs.has(pair)){nightPairs.add(pair);diagnostics.push(`Source day/night pair ${slash(path.relative(root,f))}: ${pair}; daytime texture retained in current lighting; native brightness blending is a visual approximation.`);}}}
 let quadRepairs=0;
 const gltf=toGltf(meshes,m=>{if(!m.texture)return undefined;const p=resolve(path.dirname(f),m.texture);if(!p){diagnostics.push('Missing texture '+m.texture+'; neutral material retained.');m.color=[0.65,0.65,0.65,1];return undefined;}let id:string;try{id=asset(p,m.transparent)}catch(e){diagnostics.push('Malformed texture '+m.texture+'; neutral material retained.');m.color=[0.65,0.65,0.65,1];return undefined;}const pixels=decodePng(readFileSync(path.join(dest,assets[id].url.slice(prefix.length)))).pixels;if(pixels.some((n,i)=>i%4===3&&n<255))m.alphaMode=pixels.some((n,i)=>i%4===3&&n>0&&n<255)?'BLEND':'MASK';deps.push(id);return assets[id].url},()=>quadRepairs++);
 if(quadRepairs)diagnostics.push(`CROSSED_QUAD_RECOVERY ${slash(path.relative(root,f))}: ${quadRepairs} coplanar crossed four-corner faces reordered; original corners, UV bindings and triangle counts retained.`);
 const bin=`mesh/${hash(gltf.binary)}.bin`;(gltf.json.buffers as {uri:string}[])[0].uri=path.basename(bin);const data=JSON.stringify(gltf.json),rel=`mesh/${hash(data)}.gltf`,id='mesh-'+hash(slash(path.relative(root,f))).slice(0,20);write(bin,gltf.binary);write(rel,data);assets[id]={id,kind:'mesh',url:prefix+rel,sourcePath:slash(path.relative(library,f)),sourceSha256:sources.get(slash(path.relative(library,f))),bytes:Buffer.byteLength(data)+gltf.binary.length,dependencies:[...new Set(deps)].sort()};exteriors[slash(path.relative(root,f))]=id;
 }catch(e){diagnostics.push(`Exterior conversion failed ${slash(path.relative(root,f))}: ${String(e)}`)}
 const animatedPanel=lookup('panel.animated');
 if(animatedPanel&&!p1&&!p2)try{panel.animatedCab=normalizeAnimatedCab(text(animatedPanel),source=>{const found=lookup(source);return found?(exteriors[slash(path.relative(root,found))]??(!text(found).trim()?null:undefined)):undefined;});diagnostics.push('Source animated cab meshes and typed speed/pressure/handle/door bindings recovered; source scripts are not executed.');diagnostics.push(...panel.animatedCab.limitations);}catch(e){diagnostics.push('Source animated cab recovery failed: '+String(e));}
 const unsupported=files.filter(f=>/\.(animated|dll|exe|so|dylib|a)$/i.test(f)).map(f=>slash(path.relative(root,f)));
 if(unsupported.length)diagnostics.push(`${unsupported.length} animated/native files inventoried; native code is not executed. Only the typed cab subset is recovered; other exterior animation/assemblies remain unsupported.`);
 diagnostics.push('Partial conversion: authored 120 km/h simulation ceiling and parser geometric defaults retained where absent; no generation/remastering.');
 train.diagnostics.push(...diagnostics.filter(message=>!train.diagnostics.includes(message)));json('train.json',train);json('panel.json',panel);json('assets.json',{assets,exteriors,unsupported});
 result.assetCount=Object.keys(assets).length;result.trainUrl=prefix+'train.json';result.panelUrl=prefix+'panel.json';result.manifestUrl=prefix+'manifest.json';
 const manifest={schemaVersion:1,id:v.id,source:v,conversion:'deterministic-offline-no-generation',status:'partial',dependencyClosure:{sourceFiles:[...sources].sort(([a],[b])=>a.localeCompare(b,'en')).map(([path,sha256])=>({path,sha256})),assets},files:[...outputs].sort(([a],[b])=>a.localeCompare(b,'en')).map(([file,info])=>({url:prefix+file,...info})),diagnostics};json('manifest.json',manifest);
 }catch(e){result.status='failed';diagnostics.push(String(e));json('failure.json',result)}return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const results=convertAllTrains({libraryRoot:process.argv[2]??'reference-content/library',outputRoot:process.argv[3]??'reference-content/converted/trains'});console.log(JSON.stringify(results,null,2))}
