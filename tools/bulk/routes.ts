import {loadBve4Signal,type Bve4Signal} from './bve4Signals';
import {expandRouteSource,type SourceExpansion} from './expand-source';
import {correctSourceText,type SourceCorrectionPlan,type SourceCorrectionEvidence} from './source-corrections';
import {parseDirectX} from '../../src/import/directX';
import {compileAnimatedSignalModel} from '../../src/import/animated';
import {transformStructure,mirrorStructure,type LateralTransform} from '../../src/import/structureTransform';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {decodeLegacy,tokenizeRw} from '../../src/import/text';
import {tokenizeCsvRoute,importCsvRoute,type CsvSignalSource} from '../../src/import/csvRoute';
import {importRwRoute,type NormalizedRoute} from '../../src/import/route';
import {createSourceDependencyResolver,sourcePathRecoveries,railwayRoot,dependencyBlocker,type SourcePathRecovery,type DependencyFinding,type DependencyAudit} from './dependencies';
import {parseAnimatedParts,transformAnimatedPart} from '../../src/import/animated';
import type {LegacyMesh} from '../../src/import/b3d';
import {parseB3dRecovering} from '../../src/import/b3d';
import {toGltf} from '../../src/import/gltf';
import {decodePng} from '../../src/import/png';
import {decodeBmp,encodePng} from '../../src/import/image';
import {normalizeBrowserWav,browserAudioDurationSeconds} from '../../src/import/audio';
import {recoveredSourceMedia,sourceMediaRecoveries} from './source-media-recoveries';

export interface RouteVariant {id:string;sourceFile:string;railwayRoot?:string;title?:string}
export interface BulkRouteDiagnostic {file:string;line:number;severity:'error'|'warning'|'info';code:string;message:string}
export interface BulkRouteAsset {id:string;kind:'mesh'|'texture'|'audio';sourceFile:string;sourceSha256:string;files:{path:string;sha256:string;bytes:number}[];dependencies:string[]}
export interface BulkRouteResult {id:string;sourceFile:string;sourceSha256?:string;sourceExpansion?:SourceExpansion;sourceCorrection?:SourceCorrectionEvidence;requiredTrainFolder?:string;status:'converted'|'partial'|'blocked';playable:false;normalizedPath?:string;sourceIrPath?:string;dependencyAudit?:DependencyAudit;extent?:{startMeters:number;endMeters:number;lastStopMeters:number};assets:BulkRouteAsset[];diagnostics:BulkRouteDiagnostic[];sourceCoverage?:{commandCount:number;stopCommandCount:number;maxChainageMeters:number};normalizedCoverage?:{geometryBlockCount:number;geometryEndMeters:number;stopCount:number;placementCount:number}}
const hash=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');

interface RejectedExpression {line:number;expression:string;reason:string;phase:'tokenization'|'normalization'}
/** Omit only an expression which the strict adapter rejected. Never repair its values. */
function omitRejectedExpression(text:string,csv:boolean,message:string):{text:string;line:number;expression:string}|undefined {
 const line=Number(/(?:line |:)(\d+)(?::|\b)/i.exec(message)?.[1]??0),lines=text.split(/\r?\n/),raw=lines[line-1];
 if(!line||raw===undefined)return undefined;
 let expression:string|undefined;
 if(csv){
  const malformed=/malformed expression (.*)$/.exec(message)?.[1],command=/@(\w+) argument/.exec(message)?.[1],value=/not finite: (.*)$/.exec(message)?.[1];
  const tokens=raw.split(',');
  const tokenIndex=tokens.findIndex(token=>malformed!==undefined?token.trim()===malformed:command?(/^(?:track\.)?\.?(\w+)/i.exec(token.trim())?.[1].toLowerCase()===command)&&(!value||token.split(';').some(arg=>arg.trim()===value)||token.includes(value)):message.includes('unsupported macro')&&token.includes('$'));
  if(tokenIndex<0)return undefined;expression=tokens[tokenIndex];
  const index=tokens.slice(0,tokenIndex).join(',').length+(tokenIndex?1:0);lines[line-1]=raw.slice(0,index)+' '.repeat(expression.length)+raw.slice(index+expression.length);
 }else{
  const command=/@(\w+) argument/.exec(message)?.[1],value=/not finite: (.*)$/.exec(message)?.[1];
  const parts=[...raw.matchAll(/@[^@]*/g)];
  if(message.includes('malformed command at')){
   const suffix=message.split('malformed command at ')[1],index=raw.indexOf(suffix);if(index<0)return undefined;
   const next=raw.indexOf('@',index+1),finish=next<0?raw.length:next;expression=raw.slice(index,finish);lines[line-1]=raw.slice(0,index)+' '.repeat(expression.length)+raw.slice(finish);
  }else{
   const part=parts.find(part=>command?(/^@(\w+)\s*\(/i.exec(part[0])?.[1].toLowerCase()===command)&&(!value||part[0].includes(value)):message.includes('unmatched parentheses')&&((part[0].replace(/;.*/,'').match(/\(/g)?.length??0)!==(part[0].replace(/;.*/,'').match(/\)/g)?.length??0)));
   if(!part)return undefined;expression=part[0];lines[line-1]=raw.slice(0,part.index)+' '.repeat(expression.length)+raw.slice(part.index!+expression.length);
  }
 }
 const changed=lines.join('\n');return changed===text?undefined:{text:changed,line,expression:expression!};
}

function sourceChainages(text:string,csv:boolean):{positionMeters:number;line:number}[]{
 const chainages:{positionMeters:number;line:number}[]=[];let section='';
 for(const [index,raw]of text.split(/\r?\n/).entries()){
  if(csv){if(raw.trim().startsWith(';'))continue;for(const token of raw.split(','))if(/^[+]?(?:\d+\.?\d*|\.\d+)$/.test(token.trim()))chainages.push({positionMeters:Number(token.trim()),line:index+1});}
  else{const header=/^\s*\[([^\]]+)\]/.exec(raw);if(header)section=header[1].toLowerCase();if(section==='railway'){const position=/^\s*(\d+(?:\.\d+)?)/.exec(raw);if(position)chainages.push({positionMeters:Number(position[1]),line:index+1});}}
 }return chainages;
}
/** Offline source-only conversion. Outputs are deliberately not launchable services. */
export async function convertRoutes(options:{library:string;output:string;variants:RouteVariant[];pathRecoveries?:SourcePathRecovery[];sourceCorrections?:SourceCorrectionPlan}):Promise<BulkRouteResult[]> {
 const library=path.resolve(options.library),output=path.resolve(options.output);
 const relative=(file:string)=>path.relative(library,file).split(path.sep).join('/');
 const save=(name:string,bytes:Uint8Array|string)=>{const target=path.join(output,name);mkdirSync(path.dirname(target),{recursive:true});if(!existsSync(target)||!name.startsWith('assets/'))writeFileSync(target,bytes);return {path:name,sha256:hash(bytes),bytes:typeof bytes==='string'?Buffer.byteLength(bytes):bytes.length};};
 const resolvers=new Map<string,ReturnType<typeof createSourceDependencyResolver>>();
 const cachedFindings=new Map<string,DependencyFinding[]>();
 const cache=new Map<string,BulkRouteAsset>();
 const failures=new Map<string,string>();
 const byId=new Map<string,BulkRouteAsset>();
 const alpha=new Map<string,'MASK'|'BLEND'|undefined>();
 const results:BulkRouteResult[]=[];
 for(const variant of [...options.variants].sort((a,b)=>a.sourceFile.localeCompare(b.sourceFile,'en'))){
  const source=path.resolve(library,variant.sourceFile),result:BulkRouteResult={id:variant.id,sourceFile:relative(source),status:'blocked',playable:false,assets:[],diagnostics:[]};results.push(result);
  const note=(file:string,line:number,code:string,message:string,severity:BulkRouteDiagnostic['severity']='error')=>result.diagnostics.push({file:relative(file),line,code,message,severity});
  const used=new Map<string,BulkRouteAsset>();
  const nightTextureNotes=new Set<string>();
  try {
   if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(variant.id))throw new Error('Unsafe route output id');
   if(relative(source).startsWith('../')||path.isAbsolute(relative(source)))throw new Error('Route source escapes library');
   const bytes=readFileSync(source);result.sourceSha256=hash(bytes);const decoded=decodeLegacy(bytes);
   const root=variant.railwayRoot?path.resolve(library,variant.railwayRoot):railwayRoot(library,source);
   // A changed saved recovery is a route blocker, never a neutral-texture fallback.
   for(const recovery of sourceMediaRecoveries.filter(r=>r.sourcePath.startsWith(relative(root)+'/')))recoveredSourceMedia(recovery.sourcePath,readFileSync(path.join(library,recovery.sourcePath)));
   let resolver=resolvers.get(root);if(!resolver){resolver=createSourceDependencyResolver(root,(options.pathRecoveries??sourcePathRecoveries).filter(r=>r.packageRoot===relative(root)));resolvers.set(root,resolver);}
   result.dependencyAudit={schemaVersion:1,packageRoot:relative(root),findings:[]};
   const observed=new Map<string,DependencyFinding>(),observers=new Set<Set<DependencyFinding>>();let dependencyRequired=true;
   const recordFinding=(finding:DependencyFinding)=>{
    for(const observer of observers)observer.add(finding);
    let owned=observed.get(finding.requestedPath);if(owned&&(owned.required||!dependencyRequired))return;
    if(owned)owned.required=true;else{owned={...finding,required:dependencyRequired};observed.set(finding.requestedPath,owned);result.dependencyAudit!.findings.push(owned);}
    note(source,0,'SOURCE_DEPENDENCY_'+owned.status.replaceAll('-','_').toUpperCase(),JSON.stringify(owned),dependencyBlocker(owned)?'error':'info');
   };
   const resolve=(base:string,value:string)=>{const resolution=resolver!(base,value);if(resolution.finding)recordFinding(resolution.finding);return resolution.file;};
   const required=(base:string,value:string)=>{const found=resolve!(base,value);if(!found)throw new Error(`Missing source dependency ${value} relative to ${relative(base)}`);return found;};
   const bve4Signals=new Map<string,Bve4Signal>();
   const signalSources=new Map<string,CsvSignalSource>();
   const signalFor=(source:CsvSignalSource)=>{const key=JSON.stringify(source);let signal=bve4Signals.get(key);if(!signal){signal=loadBve4Signal(source,path.join(root,'Object'),resolve!);bve4Signals.set(key,signal);}return signal;};
   const signalFile=(value:string)=>{const declaration=signalSources.get(value);return declaration&&!/\.animated$/i.test(value)?signalFor(declaration).file:required(path.join(root,'Object'),value);};
   const convert=(file:string,kind:BulkRouteAsset['kind'],key?:readonly number[],lateralTransform?:LateralTransform,signalSource?:CsvSignalSource,mirrorX=false):BulkRouteAsset=>{
    const original=readFileSync(file),sourceHash=hash(original),cacheKey=kind+':'+relative(file)+':'+sourceHash+':'+JSON.stringify(key??null)+':'+JSON.stringify(lateralTransform??null)+':'+JSON.stringify(signalSource??null)+(mirrorX?':mirror-x':'');
    cachedFindings.get(cacheKey)?.forEach(recordFinding);
    if(failures.has(cacheKey))throw new Error(failures.get(cacheKey));
    const cached=cache.get(cacheKey);if(cached){used.set(cached.id,cached);for(const id of cached.dependencies){const dep=byId.get(id);if(dep)used.set(id,dep);}return cached;}
    const findings=new Set<DependencyFinding>();observers.add(findings);
    try{
     const asset:BulkRouteAsset={id:`${kind}-${hash(cacheKey).slice(0,24)}`,kind,sourceFile:relative(file),sourceSha256:sourceHash,files:[],dependencies:[]};
     if(kind==='texture'){const recovered=recoveredSourceMedia(relative(file),original),input=recovered??original,image=input[0]===137&&input[1]===80?decodePng(input):decodeBmp(input),png=encodePng(image,key);asset.files.push(save(`assets/textures/${hash(png)}.png`,png));const pixels=decodePng(png).pixels;alpha.set(asset.id,pixels.some((v,i)=>i%4===3&&v<255)?pixels.some((v,i)=>i%4===3&&v>0&&v<255)?'BLEND':'MASK':undefined);if(recovered)note(file,0,'SOURCE_MEDIA_RECOVERED','Source-bound saved PNG decode retained; see tools/bulk/source-media-recoveries.json.','info');}
     else if(kind==='audio'){const recovered=recoveredSourceMedia(relative(file),original),audio=normalizeBrowserWav(recovered??original);browserAudioDurationSeconds(audio.bytes);const signature=Buffer.from(audio.bytes).toString('ascii',0,4),extension=signature==='fLaC'?'flac':signature==='RIFF'?'wav':'mp3';asset.files.push(save(`assets/audio/${hash(audio.bytes)}.${extension}`,audio.bytes));if(recovered)note(file,0,'SOURCE_MEDIA_RECOVERED','Complete source-bound saved PCM decode retained; see tools/bulk/source-media-recoveries.json.','info');}
     else {
      const loadMeshes=(objectFile:string,states?:readonly number[],depth=0):LegacyMesh[]=>{
       if(depth>16)throw new Error('Animated object nesting exceeds 16 levels');
       if(!/\.animated$/i.test(objectFile)){
        const meshes=/\.x$/i.test(objectFile)?parseDirectX(readFileSync(objectFile),relative(objectFile)):parseB3dRecovering(decodeLegacy(readFileSync(objectFile)).text,relative(objectFile),message=>note(objectFile,Number(/:(\d+):/.exec(message)?.[1]??0),message.includes('invalid vertex component')?'OBJECT_VERTEX_DEFAULTED':message.includes('empty CSV command ignored')?'OBJECT_EMPTY_COMMAND_IGNORED':'OBJECT_FACE_OMITTED',message,'warning'));
        for(const mesh of meshes)for(const face of mesh.faces){const material=face.material;if(material.nightTexture&&material.nightTexture.replace(/\\/g,'/').toLowerCase()!==material.texture?.replace(/\\/g,'/').toLowerCase()){const key=objectFile+':'+material.texture+':'+material.nightTexture;if(!nightTextureNotes.has(key)){nightTextureNotes.add(key);note(objectFile,0,'NIGHT_TEXTURE_DAYTIME_FALLBACK',`Source day/night pair ${material.texture} / ${material.nightTexture}: daytime texture retained in current lighting; native brightness blending is a visual approximation.`,'warning');}}}
        const resolvedMaterials=new Set<object>();
        for(const mesh of meshes)for(const face of mesh.faces)if(face.material.texture&&!resolvedMaterials.has(face.material)){try{face.material.texture=required(path.dirname(objectFile),face.material.texture);}catch(error){note(objectFile,0,'TEXTURE_FALLBACK',`${face.material.texture}: ${String(error)}; geometry retained with neutral material.`,'warning');delete face.material.texture;face.material.color=[0.65,0.65,0.65,1];}resolvedMaterials.add(face.material);}
        return meshes;
       }
       const parts=parseAnimatedParts(decodeLegacy(readFileSync(objectFile)).text,relative(objectFile));
       return parts.flatMap((part,index)=>{
        const state=states?.[index]??0,value=part.states[state];if(!value)return [];
        const meshes=loadMeshes(required(path.dirname(objectFile),value),undefined,depth+1);
        transformAnimatedPart(meshes,part);
        return meshes;
       });
      };
      const meshes=signalSource?signalFor(signalSource).meshes(key?.[0]??0):loadMeshes(file,key);if(lateralTransform)transformStructure(meshes,lateralTransform);if(mirrorX)mirrorStructure(meshes);if(!meshes.some(m=>m.faces.length))throw new Error('Source object has no renderable faces');
      let quadRepairs=0;
      const gltf=toGltf(meshes,material=>{if(!material.texture)return undefined;let texture:BulkRouteAsset;try{texture=convert(path.isAbsolute(material.texture)?material.texture:required(path.dirname(file),material.texture),'texture',material.transparent)}catch(error){note(file,0,'TEXTURE_FALLBACK',`${material.texture}: ${String(error)}; geometry retained with neutral material.`,'warning');material.color=[0.65,0.65,0.65,1];return undefined;}asset.dependencies.push(texture.id);if(alpha.get(texture.id))material.alphaMode=alpha.get(texture.id);return `converted:/${texture.files[0].path}`;},()=>quadRepairs++);
      if(quadRepairs)note(file,0,'CROSSED_QUAD_RECOVERY',`${quadRepairs} coplanar crossed four-corner faces reordered; corner positions, UV bindings and triangle counts retained.`,'warning');
      const binary=save(`assets/meshes/${hash(gltf.binary)}.bin`,gltf.binary);(gltf.json.buffers as {uri:string}[])[0].uri=path.basename(binary.path);const json=JSON.stringify(gltf.json);asset.files.push(binary,save(`assets/meshes/${hash(json)}.gltf`,json));
     }
     asset.dependencies=[...new Set(asset.dependencies)].sort();cache.set(cacheKey,asset);byId.set(asset.id,asset);used.set(asset.id,asset);return asset;
    }catch(error){failures.set(cacheKey,String(error));throw error;}
    finally{observers.delete(findings);cachedFindings.set(cacheKey,[...findings]);}
   };
   const csv=/\.csv$/i.test(source);
   let parsed:ReturnType<typeof tokenizeRw>|undefined;
   let operations:{name:string;args:string[];distanceMeters:number;line:number}[]=[];
   const corrected=correctSourceText(bytes,relative(source),options.sourceCorrections);
   if(corrected.correction)result.sourceCorrection=corrected.correction;
   const prepared=csv?expandRouteSource(library,root,source,result.sourceSha256!,corrected.correction?{text:corrected.text,sourceSha256:result.sourceSha256!}:undefined):{text:corrected.text};
   if(prepared.expansion)result.sourceExpansion=prepared.expansion;
   let conversionText=prepared.text;const chainages=sourceChainages(prepared.text,csv);
   result.sourceIrPath=`routes/${variant.id}/source-ir.json`;
   const rejected:RejectedExpression[]=[];
   let sourceIr:Record<string,unknown>|undefined;
   const omit=(error:unknown,phase:RejectedExpression['phase'])=>{const omitted=omitRejectedExpression(conversionText,csv,String(error));if(!omitted)return false;conversionText=omitted.text;rejected.push({line:omitted.line,expression:omitted.expression,reason:String(error),phase});note(source,omitted.line,'SOURCE_EXPRESSION_OMITTED',`${phase}: ${String(error)}; rejected expression retained in source IR and omitted from partial normalization: ${omitted.expression}`);return true;};
   for(let attempt=0;attempt<1000;attempt++){
    try{
     if(csv){const csvParsed=tokenizeCsvRoute(conversionText);operations=csvParsed.operations;parsed={commands:operations,declarations:[...csvParsed.declarations,...Object.entries(csvParsed.signals).map(([index,value])=>({section:'object',name:'signal',index:Number(index),value:value.path,line:value.line}))]};sourceIr={...csvParsed};for(const definition of Object.values(csvParsed.signals))signalSources.set(definition.path,definition);const folder=csvParsed.metadata.find(d=>d.section==='train'&&d.name==='folder')?.value;if(folder)result.requiredTrainFolder=folder;}
     else{parsed=tokenizeRw(conversionText);operations=parsed.commands;sourceIr={...parsed};}
     result.sourceIrPath=`routes/${variant.id}/source-ir.json`;break;
    }catch(error){if(omit(error,'tokenization'))continue;note(source,Number(/line (\d+)/i.exec(String(error))?.[1]??0),'ROUTE_TOKENIZATION_FAILED',String(error));break;}
   }
   if(!parsed&&!result.diagnostics.some(d=>d.code==='ROUTE_TOKENIZATION_FAILED'))note(source,0,'TOKENIZATION_RETRY_LIMIT','Stopped after 1000 rejected expressions; source retained without further normalization.');
   if(parsed){
    const end=Math.max(0,...operations.map(c=>c.distanceMeters),...chainages.map(c=>c.positionMeters)),stops=operations.filter(c=>c.name==='stop').map(c=>c.distanceMeters),extent={startMeters:0,endMeters:end,lastStopMeters:Math.max(0,...stops)};result.extent=extent;result.sourceCoverage={commandCount:operations.length,stopCommandCount:stops.length,maxChainageMeters:end};
    let normalized:NormalizedRoute|undefined;
    for(let attempt=0;attempt<1000;attempt++)try{
     if(end<=0)throw new Error('Source has no positive route extent');
     if(!stops.length)throw new Error('Source has no stop commands; cannot construct source-derived destination');
     normalized=(csv?importCsvRoute:importRwRoute)(conversionText,{sourceFile:relative(source),sourceSha256:result.sourceSha256,encoding:decoded.encoding,endMeters:end,...(csv?{readSignalModel:(definition:CsvSignalSource)=>/\.animated$/i.test(definition.path)?compileAnimatedSignalModel(parseAnimatedParts(decodeLegacy(readFileSync(signalFile(definition.path))).text,definition.path)):[{rule:{kind:'aspect' as const,aspects:signalFor(definition).aspects},stateCount:signalFor(definition).aspects.length}]}:{}),service:{id:variant.id,title:variant.title??path.basename(source),routeId:variant.id,routeName:variant.title??path.basename(source),trainId:'unbound',startMeters:0,lastStopMeters:end}});
     result.diagnostics.push(...normalized.report.diagnostics.map(d=>({file:d.file,line:d.line,code:d.code,message:d.message,severity:d.severity})));

     break;
    }catch(error){if(omit(error,'normalization'))continue;note(source,Number(/(?:line |:)(\d+)/i.exec(String(error))?.[1]??0),'ROUTE_NORMALIZATION_FAILED',String(error));break;}
    if(!normalized&&!result.diagnostics.some(d=>d.code==='ROUTE_NORMALIZATION_FAILED'))note(source,0,'NORMALIZATION_RETRY_LIMIT','Stopped after 1000 rejected expressions; source retained without further normalization.');
    const bindings:Record<string,string>={};
    const objectDeclarations=normalized?Object.entries(normalized.objectDefinitions).map(([key,value])=>({section:'object',name:key.split(':')[0],index:Number(key.split(':')[1]),value:value.path,line:value.line,bindingKey:key,lateralTransform:value.lateralTransform,mirrorX:value.mirrorX})):parsed.declarations.filter(d=>d.section==='object').map(d=>({...d,bindingKey:`${d.name}:${d.index}`,lateralTransform:undefined as LateralTransform|undefined,mirrorX:undefined as boolean|undefined}));
    for(const declaration of objectDeclarations.sort((a,b)=>a.line-b.line)){
     dependencyRequired=!normalized||declaration.name==='back'||normalized.placements.some(p=>p.assetId===declaration.bindingKey);
     let objectFile:string|undefined;
     try{const file=signalFile(declaration.value);objectFile=file;const kind=declaration.name==='back'?'texture':'mesh';const signalSource=signalSources.get(declaration.value);bindings[declaration.bindingKey]=convert(file,kind,undefined,declaration.lateralTransform,signalSource&&!/\.animated$/i.test(declaration.value)?signalSource:undefined,declaration.mirrorX).id;}
     catch(error){const line=Number(/:(\d+):/.exec(String(error))?.[1]??0),operationalModel=normalized?.routeSignals?.some(signal=>normalized!.placements.some(placement=>placement.id===signal.placementId&&placement.assetId===declaration.bindingKey)),code=declaration.name==='freeobj'&&!operationalModel?'DECORATIVE_OBJECT_CONVERSION_FAILED':'OBJECT_CONVERSION_FAILED';note(objectFile&&line?objectFile:source,objectFile&&line?line:declaration.line,code,`${relative(source)}:${declaration.line} declares ${declaration.value}: ${String(error)}`);}
     finally{dependencyRequired=true;}
    }
    if(normalized){
     normalized.signalVisualBindings=[];
     for(const signal of normalized.routeSignals??[]){
      if(!signal.modelParts||!signal.placementId)continue;
      const originalPlacement=normalized.placements.find(item=>item.id===signal.placementId);if(!originalPlacement)continue;
      const definition=normalized.objectDefinitions[originalPlacement.assetId];if(!definition)continue;
      const states:{visualState:number;placementIds:string[]}[]=[];
      const combinations=signal.modelParts.reduce((count,part)=>count*part.stateCount,1);
      if(combinations>4096){note(source,signal.sourceLine??0,'SIGNAL_STATE_LIMIT',`Signal ${signal.id} declares ${combinations} combinations`);continue;}
      for(let visualState=0;visualState<combinations;visualState++){
       let remaining=visualState;const selected=signal.modelParts.map(part=>{const value=remaining%part.stateCount;remaining=Math.floor(remaining/part.stateCount);return value;});
       try{
        const sourceSignal=signalSources.get(definition.path),bve4Source=sourceSignal&&!/\.animated$/i.test(definition.path)?sourceSignal:undefined;
        if(bve4Source&&!signalFor(bve4Source).meshes(selected[0]).some(mesh=>mesh.faces.length)){states.push({visualState,placementIds:[]});continue;}
        const asset=convert(signalFile(definition.path),'mesh',selected,undefined,bve4Source);
        const assetId=`${originalPlacement.assetId}:state:${visualState}`,placementId=`${originalPlacement.id}:state:${visualState}`;
        bindings[assetId]=asset.id;normalized.placements.push({...originalPlacement,id:placementId,assetId});states.push({visualState,placementIds:[placementId]});
       }catch(error){note(source,signal.sourceLine??0,'SIGNAL_STATE_CONVERSION_FAILED',String(error));}
      }
      normalized.placements=normalized.placements.filter(item=>item.id!==originalPlacement.id);
      normalized.signalVisualBindings.push({signalId:signal.id,states});
     }
    }
    for(const command of operations.filter(c=>c.name==='sta'))for(const sound of [command.args[7],command.args[10]].filter(Boolean)){try{convert(required(path.join(root,'Sound'),sound.replace(/^[/\\]+/,'')),'audio');}catch(error){note(source,command.line,'STATION_AUDIO_CONVERSION_FAILED',String(error));}}
    for(const command of operations.filter(c=>c.name==='marker')){try{convert(required(path.join(root,'Object'),command.args[0]),'texture');}catch(error){note(source,command.line,'MARKER_CONVERSION_FAILED',String(error));}}
    for(const command of operations.filter(c=>c.name==='announce'||c.name==='doppler')){try{convert(required(path.join(root,'Sound'),command.args[0]),'audio');}catch(error){note(source,command.line,'AUDIO_CONVERSION_FAILED',String(error));}}
    if(normalized){result.normalizedCoverage={geometryBlockCount:normalized.geometry.length,geometryEndMeters:normalized.geometry.at(-1)?normalized.geometry.at(-1)!.startMeters+normalized.geometry.at(-1)!.lengthMeters:0,stopCount:normalized.serviceStops.length,placementCount:normalized.placements.length};result.normalizedPath=`routes/${variant.id}/route.json`;const {scenario,...route}=normalized;save(result.normalizedPath,JSON.stringify({schemaVersion:1,kind:'bulk-normalized-route',playable:false,sourceFile:relative(source),sourceSha256:result.sourceSha256,extent,normalized:route,assetBindings:bindings,unboundScenario:scenario,diagnostics:result.diagnostics},null,2));result.status=result.diagnostics.some(d=>d.severity==='error')?'partial':'converted';}
    else if(used.size)result.status='partial';
   }
   save(result.sourceIrPath!,JSON.stringify({schemaVersion:1,format:csv?'csv':'rw',sourceFile:relative(source),sourceSha256:result.sourceSha256,...sourceIr,chainages,rejectedExpressions:rejected,...(result.sourceExpansion?{sourceExpansion:result.sourceExpansion,expandedSourceText:prepared.text}:{}),...(result.sourceCorrection?{sourceCorrection:result.sourceCorrection,preparedSourceText:corrected.text}:{}),...(rejected.length||!parsed||result.sourceCorrection?{originalSourceText:decoded.text}:{})},null,2));
  }catch(error){note(source,0,'ROUTE_CONVERSION_FAILED',String(error));}
  result.assets=[...used.values()].sort((a,b)=>a.id.localeCompare(b.id,'en'));
  if(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(variant.id))save(`routes/${variant.id}/result.json`,JSON.stringify(result,null,2));
 }
 return results;
}
