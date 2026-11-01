import {parseAnimatedParts,compileAnimatedSignalModel} from './animated';
import {nativeSignalAspects} from './nativeSignals';
import {csvExpressions,csvCommand} from './csvSyntax';
import {importRouteCommands,type RouteImportOptions,type NormalizedRoute} from './route';
import type {RouteCommand,RouteDeclaration} from './text';
import {parseVb6Number} from './text';
import type {ImportDiagnostic} from '../content/imported';
export interface CsvSourceOperation {
 name:string;args:string[];distanceMeters:number;line:number;
}
export interface CsvSignalSource {path:string;glowPath?:string;line:number}
export interface CsvNormalizedRoute extends NormalizedRoute {
 sourceOperations: {
  sections:{positionMeters:number;aspects:number[];sourceLine:number}[];
  signals:{positionMeters:number;modelIndex:number;sectionOffset:number;xMeters:number;yMeters:number;sourceLine:number;objectPath:string;placementId:string}[];
  stationSounds:{stopId:string;arrivalPath?:string;departurePath?:string;sourceLine:number}[];
  ambientSounds?: {id:string;positionMeters:number;xMeters:number;yMeters:number;radiusMeters:number;path:string;sourceLine:number}[];
 };
}
/** CSV is a source syntax adapter only; geometry and placements use the same IR as RW. */
export function tokenizeCsvRoute(text:string) {
 const operations:CsvSourceOperation[]=[],declarations:RouteDeclaration[]=[],metadata:RouteDeclaration[]=[],signals:Record<number,CsvSignalSource>={};
 let section='',distance=0;
 const diagnostics:{line:number;message:string;code?:string}[]=[];
 for(const [lineIndex,raw]of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()) {
  const line=lineIndex+1;
  if(raw.trim().startsWith(';')||!raw.trim())continue;
  if(/^\s*\$/.test(raw))throw new Error(`CSV line ${line}: unsupported macro; expand and review source before import`);
  let expressions:string[];
  try{expressions=csvExpressions(raw,line,section);}catch(error){
   if(!/^\s*Track\./i.test(raw)&&(['structure','texture'].includes(section)||/^\s*(?:Structure|Texture)\./i.test(raw))){
    diagnostics.push({line,code:'SOURCE_OPTIONAL_DECLARATION_OMITTED',message:`Malformed optional source declaration omitted without reconstructing values: ${raw}`});continue;
   }throw error;
  }
  for(const expression of expressions) {
   const token=expression.trim();if(!token||token.startsWith(';'))continue;
   const withSection=/^with\s+(\w+)$/i.exec(token);if(withSection){section=withSection[1].toLowerCase();continue;}
   const chainage=/^([+-]?(?:\d+\.?\d*|\.\d+))(?:\s*;.*)?$/.exec(token);
   if(chainage) {const next=Number(chainage[1]);if(next<0)throw new Error(`CSV line ${line}: negative chainage`);if(next<distance&&raw.indexOf(expression)>0)diagnostics.push({line,message:`Inline chainage ${distance}→${next} preserved using native expression semantics; source contains a backwards position token.`});distance=next;continue;}
   const match=csvCommand(token,section,line);
   if(!match) {if(section==='track')throw new Error(`CSV line ${line}: malformed expression ${token}`);continue;}
   const {namespace,name,index,value,indices}=match;
   if(indices.includes(';')&&(namespace!=='structure'||name!=='pole'))throw new Error(`CSV line ${line}: unsupported multi-index declaration ${token}`);
   if(namespace==='structure'&&name==='pole')declarations.push({section:'object',name:`pole:${index}`,index:Number(indices.split(';')[1]??0),value:value.split(';')[0],line});
   else if(namespace==='track')operations.push({name,args:value.split(';').map(x=>x.trim()),distanceMeters:distance,line});
   else if((name==='signal'&&(namespace!=='route'||/^signal\s*\(/i.test(token)))||namespace==='signal'){const [path,glowPath]=value.split(';').map(v=>v.trim());signals[index]={path,...(glowPath?{glowPath}:{}),line};}
   else if(namespace==='texture'&&(name==='background'||name==='back'))declarations.push({section:'object',name:'back',index,value:value.split(';')[0],line});
   else if(namespace==='structure')declarations.push({section:'object',name,index,value:value.split(';')[0],line});
   else metadata.push({section:namespace,name,index,value:value.split(';')[0],line});
  }
 }
 return {operations,declarations,metadata,signals,diagnostics};
}
const NUMERIC_NAMES=new Set(['curve','pitch','height','rail','railstart','railend','railtype','wall','wallend','dike','dikeend','adhesion','ground','back','freeobj','stop','marker','announce']);
export function importCsvRoute(text:string,options:RouteImportOptions & {readSignalSource?:(path:string)=>string;readSignalModel?:(source:CsvSignalSource)=>ReturnType<typeof compileAnimatedSignalModel>}):CsvNormalizedRoute {
 const parsed=tokenizeCsvRoute(text),end=options.endMeters??Math.max(...tokenizeCsvRoute(text).operations.map(o=>o.distanceMeters),0)+25;
 const extra:ImportDiagnostic[]=[];
 const note=(operation:CsvSourceOperation,code:string,message:string,severity:ImportDiagnostic['severity']='warning')=>extra.push({file:options.sourceFile,line:operation.line,scope:operation.distanceMeters<=end?'service':'outside-service',severity,code,message});
 const commands:RouteCommand[]=[],stationData=new Map<number,CsvSourceOperation>(),signalData:CsvSourceOperation[]=[],nativeSignalData:CsvSourceOperation[]=[],sections:CsvNormalizedRoute['sourceOperations']['sections']=[],ambientSounds:NonNullable<CsvNormalizedRoute['sourceOperations']['ambientSounds']>=[];
 const bufferStops:NonNullable<CsvNormalizedRoute['bufferStops']>=[],destinationEvents:NonNullable<CsvNormalizedRoute['destinationEvents']>=[];
 const objectKinds=new Set(['rail','walll','wallr','dikel','diker','ground','back','freeobj','forml','formr','formcl','formcr','roofl','roofr','roofcl','roofcr','crackl','crackr']);
 const declarations=parsed.declarations.filter(d=>objectKinds.has(d.name)||/^pole:\d+$/.test(d.name));
 const exactSource=options.sourceSha256==='fd4c76b49dde06c079c646c4a5b79d5a213d7fc4e695ed8941c2f7e6313cc3a2';
 const aliases:Record<string,string>={
  '6thave/nothing.b3d':'LefShut1/Nothing.b3d',
  'lefshut1/null.b3d':'LefShut1/Nothing.b3d',
  'lisaraye2/trescrgr2.b3d':'IND Valley Stream1/TresCrGr2.b3d',
  'lisaraye2/elevated curves/el705l3l.csv':'IND Valley Stream1/EL705L3L.csv',
  'lisaraye2/elevated curves/el705l3r.csv':'IND Valley Stream1/El705L3R.csv',
  'lisaraye2/eltiegre4.b3d':'Octavia1/ElTieGre4.b3d',
  'nyctcommon/dne.b3d':'LefShut1/DNE.b3d',
  'nyctcommon/dnebk.b3d':'LefShut1/DNEBK.b3d',
  'lisaraye2/sea beach/conductorsboard.b3d':'LefShut1/conductorsboard.b3d',
 };
 const decorativeOmissions=new Set(['8thave/elsignpole3.b3d','6thave/garbage can/garbage_can.csv','8thave/railing03s.b3d']);
 const compatibilityChanges:{key:string;line:number;original:string;replacement:string}[]=[];
 const normalizePath=(value:string)=>value.replace(/\\/g,'/').toLowerCase();
 if(exactSource)for(const declaration of declarations){const replacement=aliases[normalizePath(declaration.value)];if(replacement){compatibilityChanges.push({key:`${declaration.name}:${declaration.index}`,line:declaration.line,original:declaration.value,replacement});declaration.value=replacement;}}
 let unitOfSpeed=1/3.6;
 const unit=parsed.metadata.find(d=>d.section==='options'&&d.name==='unitofspeed');if(unit){unitOfSpeed=Number(unit.value);if(!Number.isFinite(unitOfSpeed)||unitOfSpeed<=0)throw new Error('Invalid CSV Options.UnitOfSpeed');}
 const runMap=new Map(parsed.metadata.filter(d=>d.section==='train'&&d.name==='run').map(d=>[d.index,Number(d.value)]));
 const speedLimitEvents:{positionMeters:number;speedMps:number}[]=[],runSoundEvents:{positionMeters:number;runIndex:number}[]=[];
 for(const operation of parsed.operations) {
  const {name,args,distanceMeters,line}=operation;
  if(name==='buffer'){if(distanceMeters<=end)bufferStops.push({positionMeters:distanceMeters,sourceLine:line});continue;}
  if(['tr','transponder','pattern'].includes(name)){
   const numbers=args.map(value=>Number(value||0));
   if(numbers.some(value=>!Number.isFinite(value))||!Number.isInteger(numbers[0]??0))throw new Error(`CSV line ${line}: invalid native plugin ${name}`);
   if(distanceMeters<=end)note(operation,'SOURCE_NATIVE_PLUGIN_BEACON',`Native ${name} ${args.join(';')} retained in source IR; native ATS behavior is unimplemented and the existing training safety system applies.`);
   continue;
  }
  if(name==='destination'){
   const values=args.map(value=>Number(value||0));
   const [type=0,structure=0,forwardCode=0,backwardCode=0,once=0]=values;
   if(values.some(value=>!Number.isFinite(value))||![type,structure,forwardCode,backwardCode,once].every(Number.isSafeInteger)||![-1,0,1].includes(type)||![0,1].includes(once))throw new Error(`CSV line ${line}: invalid destination event`);
   if(distanceMeters<=end){
    destinationEvents.push({id:`destination-${line}-${destinationEvents.length}`,positionMeters:distanceMeters,appliesTo:type===-1?'ai':type===1?'player':'all',forwardCode,backwardCode,triggerOnce:once===1,sourceLine:line});
    const declaration=parsed.declarations.find(d=>d.name==='beacon'&&d.index===structure);
    if(declaration){const key=200000000+structure;if(!declarations.some(d=>d.name==='freeobj'&&d.index===key))declarations.push({section:'object',name:'freeobj',index:key,value:declaration.value,line:declaration.line});commands.push({name:'freeobj',args:['0',String(key),...args.slice(5)],distanceMeters,line});}
   }continue;
  }
  if(name==='sta') {stationData.set(line,operation);commands.push({name:'sta',args,distanceMeters,line});continue;}
  if(name==='doppler'){
   const xMeters=Number(args[1]||0),yMeters=Number(args[2]||0);
   if(!args[0]||![xMeters,yMeters].every(Number.isFinite))throw new Error(`CSV line ${line}: invalid Doppler sound position or path`);
   if(distanceMeters<=end)ambientSounds.push({id:`ambient-${line}`,positionMeters:distanceMeters,xMeters,yMeters,radiusMeters:15,path:args[0].replace(/^[/\\]+/,''),sourceLine:line});
   continue;
  }
  if(name==='beacon') {
   const values=args.map(value=>Number(value||0));
   if(values.some(value=>!Number.isFinite(value))||!values.slice(0,3).every(Number.isInteger))throw new Error(`CSV line ${line}: invalid plugin beacon`);
   const declaration=parsed.declarations.find(d=>d.name==='beacon'&&d.index===values[1]);
   if(declaration){const key=200000000+declaration.index;if(!declarations.some(d=>d.name==='freeobj'&&d.index===key))declarations.push({section:'object',name:'freeobj',index:key,value:declaration.value,line:declaration.line});commands.push({name:'freeobj',args:['0',String(key)],distanceMeters,line});}
   note(operation,'SOURCE_NATIVE_PLUGIN_BEACON',`Native plugin beacon ${args.join(';')} retained in source IR${declaration?' with its source trackside mesh':''}; plugin behavior is unimplemented and the existing training safety system applies.`);
   continue;
  }
  if(name==='limit') {if(distanceMeters<=end){const speed=Number(args[0]);if(!Number.isFinite(speed)||speed<0)throw new Error(`CSV line ${line}: invalid speed limit`);speedLimitEvents.push({positionMeters:distanceMeters,speedMps:speed===0?120/3.6:speed*unitOfSpeed});if(speed===0)note(operation,'UNLIMITED_SPEED_BOUNDARY','Source unlimited speed uses authored finite120km/h simulation boundary.','info');}continue;}
  if(name==='section') {if(distanceMeters<=end){const aspects=args.map(Number);if(!aspects.length||!aspects.every(Number.isFinite))throw new Error(`CSV line ${line}: invalid section aspects`);sections.push({positionMeters:distanceMeters,aspects,sourceLine:line});}continue;}
  if(name==='signal'||name==='sig'){if(distanceMeters<=end)sections.push({positionMeters:distanceMeters,aspects:nativeSignalAspects(Number(args[0]||-2)),sourceLine:line});commands.push(operation);continue;}
  if(name==='sigf') {
   if(distanceMeters<=end){const model=Number(args[0]),sectionOffset=Number(args[1]||0);if(!Number.isInteger(model)||model<0||!Number.isInteger(sectionOffset)||!args.slice(2).every(value=>Number.isFinite(Number(value||0))))throw new Error(`CSV line ${line}: invalid signal index, section offset or coordinates`);const definition=parsed.signals[model];
    if(!definition){
     if(model<=8){nativeSignalData.push(operation);note(operation,'SOURCE_NATIVE_SIGNAL_PRESENTATION',`Undeclared SigF model ${model} uses the native built-in compatibility head; source section binding and pose retained with disclosed generic artwork.`);}
     else note(operation,'SOURCE_NATIVE_INVALID_SIGNAL_REFERENCE',`Native OpenBVE rejects undeclared signal model ${model}; this head creates no signal binding. Separate source sections remain intact.`);
     continue;
    }
    const key=100000000+model;declarations.push({section:'object',name:'freeobj',index:key,value:definition.path,line:definition.line});
    commands.push({name:'freeobj',args:['0',String(key),args[2]||'0',args[3]||'0',args[4]||'0',args[5]||'0',args[6]||'0'],distanceMeters,line});signalData.push(operation);
   }continue;
  }
  if(name==='brightness'){commands.push(operation);continue;}
  if(name==='accuracy'){if(distanceMeters<=end)note(operation,'SOURCE_PRESENTATION_APPROXIMATION',`${name} ${args.join(';')} retained as source evidence; browser lighting/track irregularity is an explicit visual approximation.`,'info');continue;}
  if(NUMERIC_NAMES.has(name)) {
   if(['rail','railstart','railend'].includes(name)){
    const coordinates=[...args];
    for(const index of [1,2])if(args[index]&&!Number.isFinite(Number(args[index]))){
     // Native Track.cs parses these length coordinates with TryParseDoubleVb6.
     // Keep integer indices and all other operating fields on their existing strict path.
     if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(args[index]))throw new Error(`CSV line ${line}: non-finite rail coordinate`);
     const value=parseVb6Number(args[index]);coordinates[index]=String(value);
     note(operation,'SOURCE_NATIVE_RAIL_COORDINATE',`Native numeric prefix for ${name} coordinate ${index}: ${JSON.stringify(args[index])} → ${value}; original expression retained in source IR.`,'info');
    }
    commands.push({...operation,args:coordinates});
   }else if(name==='curve' && Number(args[1]||0)!==0) {
    commands.push({...operation,args:[args[0],'0']});
    if(distanceMeters<=end)note(operation,'SOURCE_CANT_METADATA',`Source cant ${args[1]}mm retained as normalized track metadata; lateral suspension/cant forces remain an explicit simulation approximation.`,'info');
   } else commands.push(operation);
   if(name==='railtype'&&Number(args[0])===0&&runMap.has(Number(args[1])))runSoundEvents.push({positionMeters:distanceMeters,runIndex:runMap.get(Number(args[1]))!});
   continue;
  }
  commands.push(operation);
 }
 const normalized=importRouteCommands({commands,declarations},options) as CsvNormalizedRoute;
 const curves=parsed.operations.filter(operation=>operation.name==='curve').sort((a,b)=>a.distanceMeters-b.distanceMeters);
 for(const block of normalized.geometry){let cant=0;for(const curve of curves)if(curve.distanceMeters<=block.startMeters) cant=Math.abs(Number(curve.args[1]||0))*.001*Math.sign(Number(curve.args[0]||0));if(cant!==0)block.cantMeters=cant;}
 const signalOperations:CsvNormalizedRoute['sourceOperations']['signals']=[];
 normalized.routeSignals??=[];
 for(const signal of nativeSignalData){
  const order=parsed.operations.indexOf(signal),sectionOffset=Number(signal.args[1]||0);
  const sectionIndex=parsed.operations.slice(0,order).filter(operation=>['section','signal','sig'].includes(operation.name)).length+sectionOffset;
  const section=sections[sectionIndex-1],clearAspect=section?Math.max(...section.aspects):sectionIndex===0?4:0;
  const y=Number(signal.args[3]||0);
  normalized.routeSignals.push({id:`source-native-sigf-${signal.line}-${signal.args[0]}`,positionMeters:signal.distanceMeters,clearAspect,sectionIndex,sectionOffset,modelIndex:Number(signal.args[0]),sourceLine:signal.line,
   genericPosition:{xMeters:Number(signal.args[2]||0),yMeters:y<0?4.8:y,yawRadians:Number(signal.args[4]||0)*Math.PI/180,pitchRadians:Number(signal.args[5]||0)*Math.PI/180,rollRadians:Number(signal.args[6]||0)*Math.PI/180}});
 }
 for(const signal of signalData){
  const modelIndex=Number(signal.args[0]),assetId=`freeobj:${100000000+modelIndex}`;
  const placement=normalized.placements.find(p=>p.assetId===assetId&&p.sourceLine===signal.line&&p.positionMeters===signal.distanceMeters);
  if(!placement)throw new Error(`CSV signal at line ${signal.line} has no normalized placement`);
  const objectPath=parsed.signals[modelIndex].path;
  const id=`source-signal-${signal.line}-${modelIndex}`;
 const modelParts=options.readSignalModel?options.readSignalModel(parsed.signals[modelIndex]):options.readSignalSource?compileAnimatedSignalModel(parseAnimatedParts(options.readSignalSource(objectPath),objectPath)):undefined;
  const timed=modelParts?.flatMap(part=>part.rule.kind==='approach'?[part.rule]:[])??[];
  const approachTimer=timed.length?{distanceMeters:Math.max(...timed.map(rule=>rule.distanceMeters)),secondsToClear:Math.max(...timed.map(rule=>(rule.maximum-.5)/rule.ratePerSecond))}:undefined;
  const sectionOffset=Number(signal.args[1]||0);
  // OpenBVE Track.cs binds CurrentSection + offset, in expression order.
  // Section zero is implicit; each preceding .Section increments CurrentSection.
  const signalOrder=parsed.operations.indexOf(signal);
  const currentSection=parsed.operations.slice(0,signalOrder).filter(operation=>['section','signal','sig'].includes(operation.name)).length;
  const sectionIndex=currentSection+sectionOffset;
  const boundSection=sections[sectionIndex-1];
  const clearAspect=boundSection?Math.max(...boundSection.aspects):sectionIndex===0?4:0;
  normalized.routeSignals.push({id,positionMeters:signal.distanceMeters,clearAspect,sectionIndex,sectionOffset:Number(signal.args[1]||0),...(modelParts?{modelParts}:{}),...(approachTimer?{approachTimer}:{}),sourceLine:signal.line,modelIndex,placementId:placement.id});
  signalOperations.push({positionMeters:signal.distanceMeters,modelIndex,sectionOffset:Number(signal.args[1]||0),xMeters:Number(signal.args[2]||0),yMeters:Number(signal.args[3]||0),sourceLine:signal.line,objectPath,placementId:placement.id});
 }
 const stationSounds:CsvNormalizedRoute['sourceOperations']['stationSounds']=[];
 for(const stop of normalized.serviceStops){
  const data=stationData.get(stop.sourceLine);if(!data)continue;
  let departurePath=data.args[10]?.replace(/^[/\\]+/,'');
  if(exactSource&&departurePath?.toLowerCase()==='culvers\\f6\\ci_dep.wav'){
   departurePath='CulverS/F6/Coney Island_dep.wav';
   normalized.report.overrides.push({id:'nyc-f-coney-departure-sound-alias',reason:'Missing CulverS/F6/CI_dep.wav explicitly mapped to bundled same-station Coney Island_dep.wav. Compatibility substitute, not verified byte-identical to missing source.',source:{file:options.sourceFile,line:data.line}});
  }
  stationSounds.push({stopId:stop.id,...(data.args[7]?{arrivalPath:data.args[7].replace(/^[/\\]+/,'')} :{}),...(departurePath?{departurePath}:{}),sourceLine:data.line});
 }
 for(const stop of normalized.serviceStops){
  const data=stationData.get(stop.sourceLine);if(Number(data?.args[5]||0)!==1)continue;
  const stationOrder=parsed.operations.findIndex(operation=>operation.line===stop.sourceLine&&operation.name==='sta');
  const stopOrder=parsed.operations.findIndex((operation,index)=>index>stationOrder&&operation.name==='stop'&&operation.distanceMeters===stop.positionMeters);
  const sectionOrder=parsed.operations.findIndex((operation,index)=>index>stopOrder&&['section','signal','sig'].includes(operation.name));
  if(stopOrder<0||sectionOrder<0)continue;
  const sectionIndex=parsed.operations.slice(0,sectionOrder+1).filter(operation=>['section','signal','sig'].includes(operation.name)).length;
  for(const signal of normalized.routeSignals??[])if(signal.sectionIndex===sectionIndex)signal.departureStopId=stop.id;
 }

 normalized.pendingAnnouncements=normalized.pendingAnnouncements.map(a=>({...a,path:a.path.replace(/^[/\\]+/,'')}));
 normalized.speedLimitEvents=speedLimitEvents.sort((a,b)=>a.positionMeters-b.positionMeters);
 normalized.runSoundEvents=runSoundEvents.filter(e=>e.positionMeters<=end).sort((a,b)=>a.positionMeters-b.positionMeters);
 normalized.sourceOperations={sections,signals:signalOperations,stationSounds,...(ambientSounds.length?{ambientSounds}:{})};
 if(bufferStops.length)normalized.bufferStops=bufferStops.sort((a,b)=>a.positionMeters-b.positionMeters);
 if(destinationEvents.length)normalized.destinationEvents=destinationEvents.sort((a,b)=>a.positionMeters-b.positionMeters);
 if(exactSource){
  for(const change of compatibilityChanges){const count=normalized.placements.filter(p=>p.assetId===change.key).length;if(!count)continue;const empty=normalizePath(change.original).endsWith('/nothing.b3d')||normalizePath(change.original).endsWith('/null.b3d');normalized.report.overrides.push({id:empty&&change.key==='rail:0'?'nyc-f-missing-null-rail':`nyc-f-compatibility-${change.key}`,reason:`${count} placements: missing ${change.original} → ${change.replacement}. ${empty?'Verified bundled empty geometry, four coincident vertices and no faces.':'Bundled same-name compatibility substitute of inspected intended object type; not verified identical to missing original.'}`,source:{file:options.sourceFile,line:change.line}});}
  const omitted=new Map<string,number>();
  normalized.placements=normalized.placements.filter(placement=>{const definition=normalized.objectDefinitions[placement.assetId];if(!definition||!decorativeOmissions.has(normalizePath(definition.path)))return true;omitted.set(definition.path,(omitted.get(definition.path)??0)+1);return false;});
  for(const [objectPath,count]of omitted){const definition=Object.values(normalized.objectDefinitions).find(d=>d.path===objectPath)!;normalized.report.diagnostics.push({file:options.sourceFile,line:definition.line,severity:'warning',scope:'service',code:'MISSING_DECORATIVE_OBJECT',message:`Explicit compatibility omission: ${objectPath}, ${count} placements. Missing decorative pole, railing or garbage-can geometry; operational signal heads, track and station geometry are retained.`});}
 }
 normalized.report.importerVersion='csv-adapter-2/shared-route-ir-2';
 normalized.report.diagnostics.push(...extra,...parsed.diagnostics.map(d=>({file:options.sourceFile,line:d.line,scope:'source' as const,severity:'warning' as const,code:d.code??'SOURCE_INLINE_CHAINAGE_RESET',message:d.message})));
 normalized.report.overrides.push({id:'single-player-source-section-scope',reason:'Source sections/aspects and timed signal visuals normalized. Ahead sections are clear in this single-player compatibility service; preceding AI train and native train plugins are not executed. Blank later source station times retain explicitly authored target arrivals.',source:{file:options.sourceFile,line:0}});
 return normalized;
}
