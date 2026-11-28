import {librarySnapshot} from '../content/activate-owners';
import {recoverPreparedSourceCab} from '../content/recoverSourceCab';
/** Package saved deterministic conversions into the standard loader contract. No generation. */
import {readFileSync,readdirSync,mkdirSync,writeFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {ImportedAsset,ImportedService,ContentManifest} from '../../src/content/imported';
import type {ContentLibrary} from '../../src/content/library';
import type {NormalizedRoute} from '../../src/import/route';
import type {BulkRouteResult} from './routes';
import type {BulkTrainResult} from './trains';
import type {ImportedTrain,ImportedPanel} from '../../src/import/train';
import {hasSourceCab} from '../../src/import/legacyPanel';
import {browserAudioDurationSeconds} from '../../src/import/audio';
import type {CsvNormalizedRoute} from '../../src/import/csvRoute';
import {mergeBulkCatalog} from './catalog';
import {convertedRelative} from './paths';
import {tmpdir} from 'node:os';
import {publishFamilyOverlay} from '../content/families';
import {exportCanonicalPair,exportCanonicalTrain} from '../content/package';
import {dependencyBlocker} from './dependencies';
import {validatePublicationPlan,assertPublicationSource,assertPublicationFolder,type BulkPublicationPlan} from './publication-plan';
const hash=(value:string|Uint8Array)=>createHash('sha256').update(value).digest('hex');
export interface CompatibilityDecision {featureId:string;decision:'accept-limitation';reason:string;userEvidence:string;scopeSha256:string}
export interface PendingFeature {featureId:string;sourceId:string;message:string;resolution:string;accepted:boolean;scopeSha256:string;canAcceptLimitation:boolean}
export interface PublishReport {schemaVersion:1;launches:string[];pending:PendingFeature[];dryRun:boolean;summary:{runnableServices:number;pendingSources:number;requiredConverterOrCoreRepairs:number}}
/** User authorization: optional scenery/media recovery, generic cab and native ATS disclosure. */
export function acceptedRecoveryCategory(message:string):string|undefined {
 if(/^SOURCE_DEPENDENCY_(?:RELOCATED|AMBIGUOUS|RECOVERY_CONFLICT|AUDIT_REQUIRED):/.test(message))return undefined;
 if(/^SOURCE_OPTIONAL_DECLARATION_OMITTED:/.test(message))return 'scenery';
 if(/^DECORATIVE_OBJECT_CONVERSION_FAILED:/.test(message))return 'scenery';
 if (/^ACCELERATION_RECOVERY:/.test(message))return 'native-acceleration-recovery';
 if (/:(\d+): empty CSV command ignored:/.test(message))return 'scenery';
 if (/:\d+: invalid vertex component [1-6] .* defaulted to zero, matching native object parsing$/.test(message))return 'scenery';
 if (/^SOURCE_EXPRESSION_OMITTED:/.test(message)&&/unmatched parentheses.*omitted from partial normalization: @(?:freeobj\(0,76|fog\(100,200,0,0,00)\s*$/.test(message))return 'source-syntax-defects';
 if (/^SOURCE_EXPRESSION_OMITTED:/.test(message)&&(/malformed expression (?:\.|[+\-\d.; ]+); rejected expression/.test(message)||/malformed command at @@\w+.*omitted from partial normalization: @$/.test(message)))return 'source-syntax-defects';
 if (/^SOURCE_NATIVE_SIGNAL_PRESENTATION:/i.test(message))return 'generic-native-signal-heads';
 if (/^SOURCE_NATIVE_INVALID_SIGNAL_REFERENCE:/i.test(message))return 'native-invalid-source-rejection';
 if (/^SOURCE_NATIVE_PLUGIN_BEACON:/i.test(message))return 'cab-and-native-plugins';
 if (/^SOURCE_STRUCTURE_RAIL_MISSING:.*(?:crack|form) references inactive rail/i.test(message))return 'scenery';
 if (/^(?:Formation geometry fallback:|Extensions formation unsupported:)/i.test(message))return 'formation-geometry';
 if (/^UNDEFINED_OBJECT:.*@(?:freeobj|crack|wall|rail|ground|pole) references undeclared (?:freeobj|crackl|crackr|walll|wallr|rail|ground|pole):/i.test(message))return 'scenery';
 if (/^(?:TEXTURE_FALLBACK|NIGHT_TEXTURE_DAYTIME_FALLBACK|OBJECT_FACE_OMITTED|OBJECT_VERTEX_DEFAULTED|MARKER_CONVERSION_FAILED):/i.test(message))return 'scenery';
 if (/^(?:AUDIO_CONVERSION_FAILED|STATION_AUDIO_CONVERSION_FAILED):/i.test(message))return 'audio';
 if (/^SOURCE_FOG_APPROXIMATION:|^SOURCE_INLINE_CHAINAGE_RESET:/i.test(message))return 'source-presentation-and-order';
 if (/^(?:TIMETABLE_REPAIR|INVALID_SOURCE_TIME):/i.test(message))return 'estimated-timetable';
 if (/^SOURCE_EXPRESSION_OMITTED:.*@freeobj argument \d+ is not finite:/i.test(message))return 'scenery';
 if (/^MISSING_DECORATIVE_OBJECT:/i.test(message)||/^UNDEFINED_OBJECT:.*@freeobj references undeclared freeobj:/i.test(message))return 'scenery';
 if (/signal|critical|timetable|SOURCE_EXPRESSION_OMITTED|ROUTE_(?:TOKENIZATION|NORMALIZATION|CONVERSION)_FAILED/i.test(message)) return undefined;
 if (/^(?:OBJECT_CONVERSION_FAILED|OBJECT_FACE_OMITTED|TEXTURE_FALLBACK|MARKER_CONVERSION_FAILED):|texture|Asset conversion failed.*\.(?:bmp|png)|Exterior conversion failed|malformed face omitted/i.test(message)) return 'scenery';
 if (/^(?:AUDIO_CONVERSION_FAILED|STATION_AUDIO_CONVERSION_FAILED):|sound|audio|Asset conversion failed.*\.(?:wav|mp3|flac)/i.test(message)) return 'audio';
 if (/panel|cab|animated\/native|Partial conversion: authored/i.test(message)) return 'cab-and-native-plugins';
 return undefined;
}
/** Prefer source railway families; configuration variants remain selectable within that family. */
export function trainMatchesRoute(sourcePath:string,trainId:string,requiredFolder?:string,assetRoot?:string):boolean {
 if(requiredFolder)return path.posix.basename((assetRoot??'').replaceAll('\\','/')).toLowerCase()===requiredFolder.replaceAll('\\','/').replace(/\/$/,'').toLowerCase();
 const source=sourcePath.toLowerCase();
 if(source.includes('nyc subway'))return trainId.startsWith('train-r46-');
 if(source.includes('tsuen wan'))return trainId.includes('kwun-tong');
 if(source.includes('kwun tong'))return trainId.includes('kwun-tong');
 if(source.includes('island line'))return trainId.includes('island-line');
 if(source.includes('tseung kwan'))return trainId.includes('tseung-kwan');
 if(source.includes('tung chung'))return trainId.includes('tung-chung');
 return true;
}
export function flangeCompatibilityMessage(declarations:{section:string;name:string}[]=[]):string|undefined {
 const count=declarations.filter(declaration=>declaration.section==='train'&&declaration.name==='flange').length;
 return count?`OPTIONAL_FLANGE_AUDIO: ${count} source flange-index declarations retained in source IR; runtime uses the selected train recordings without dedicated route-index flange switching.`:undefined;
}
function backgroundPathMissing(p:string|undefined,match:(p:string,k:string)=>string|undefined){return !!p&&!match(p,'texture');}
export function publishBulk(options:{publicRoot?:string;dryRun?:boolean;decisions?:CompatibilityDecision[];reportDirectory?:string;convertedRoot?:string;incremental?:boolean;plan?:BulkPublicationPlan}={}):PublishReport {
 const root=path.resolve(options.publicRoot??'public'),bulk=path.resolve(options.convertedRoot??'reference-content/converted');
 if(options.plan)validatePublicationPlan(options.plan);
 const seenPlanRoutes=new Set<string>(),seenPlanTrains=new Set<string>();
 const scratch=options.dryRun?null:mkdtempSync(path.join(tmpdir(),'mindthecab-bulk-overlay-')),outputRoot=scratch??root;
 try {
 const read=<T>(file:string):T=>JSON.parse(readFileSync(file,'utf8'));
 const inputUrl=(url:string)=>path.join(bulk,convertedRelative(url));
 const writtenRoutes=new Set<string>(),writtenTrains=new Set<string>(),verifiedFiles=new Set<string>(),writtenReports=new Set<string>();
 const pending:PendingFeature[]=[],launches:ContentLibrary['launches']=[],routes:ContentLibrary['routes']=[],trains:ContentLibrary['trains']=[];
 const converterScope=hash(['publish.ts','routes.ts','trains.ts','expand-source.ts','source-corrections.ts','publication-plan.ts','dependencies.ts','source-path-recoveries.json','source-media-recoveries.ts','source-media-recoveries.json'].map(name=>readFileSync(new URL(name,import.meta.url),'utf8')).join('\n')+JSON.stringify(options.plan??null));
 const scopes=new Map<string,string>();
 const accepted=new Map((options.decisions??[]).filter(d=>d.decision==='accept-limitation'&&d.reason?.trim()&&d.userEvidence?.trim()).map(d=>[d.featureId,d.scopeSha256]));
 function feature(sourceId:string,message:string,resolution='Implement core support or explicitly accept this exact limitation in the saved compatibility decisions.',hard=false){const scopeSha256=scopes.get(sourceId)!,featureId=`${sourceId}:${hash(message).slice(0,20)}`,ok=!hard&&(accepted.get(featureId)===scopeSha256||!!acceptedRecoveryCategory(message));pending.push({featureId,sourceId,message,resolution,accepted:ok,scopeSha256,canAcceptLimitation:!hard});return ok;}
 function blockingReason(sourceId:string){
  const items=pending.filter(f=>f.sourceId===sourceId&&!f.accepted);
  const priority=(f:PendingFeature)=>/signal model .*explicit state semantics/i.test(f.message)?0:!f.canAcceptLimitation?1:/native|panel|cab|missing sound/i.test(f.message)?2:3;
  const messages=[...items].sort((a,b)=>priority(a)-priority(b)).map(f=>f.message.replace(/^[A-Z_]+: .*?:\d+: /,''));
  return [...new Set(messages)].slice(0,3).map(m=>m.length>240?m.slice(0,237)+'...':m).join(' ');
 }
 const trainTitle=(r:BulkTrainResult)=>{const folder=path.posix.basename(r.assetRoot),configuration=path.posix.dirname(path.posix.relative(r.assetRoot,r.sourcePath));return configuration==='.'?folder:`${folder} · ${configuration}`;};
 const routeTitle=(source:string)=>{const folder=source.split('/')[1]??'Imported route',file=path.posix.basename(source).replace(/\.(?:rw|csv)$/i,'');return `${folder} · ${file}`;};
 const trainResults=read<{trains:BulkTrainResult[]}>(path.join(bulk,'trains/index.json')).trains;
 const usable=new Map<string,{result:BulkTrainResult;train:ImportedTrain;panel:ImportedPanel;assets:Record<string,ImportedAsset>;files:ContentManifest['files'];sources:ContentManifest['sources']}>();
 for(const result of trainResults){
  const authored=options.plan?.trains[result.id];if(options.plan&&!authored)continue;
  if(authored){const manifest=read<{dependencyClosure:{sourceFiles:ContentManifest['sources']}}>(inputUrl(result.manifestUrl!));assertPublicationSource(authored,result.sourcePath,manifest.dependencyClosure.sourceFiles.find(source=>source.path===result.sourcePath)?.sha256);seenPlanTrains.add(result.id);}
  scopes.set(result.id,hash(converterScope+JSON.stringify(result)+(result.manifestUrl&&existsSync(inputUrl(result.manifestUrl))?readFileSync(inputUrl(result.manifestUrl),'utf8'):'')));let ok=true;for(const d of result.diagnostics)if(!feature(result.id,d))ok=false;
  if(!result.trainUrl||!result.panelUrl||!result.manifestUrl){feature(result.id,'Conversion has no complete train/panel manifest.','Repair deterministic train conversion.',true);ok=false;}
  if(ok){const train=read<ImportedTrain>(inputUrl(result.trainUrl!)),panel=read<ImportedPanel>(inputUrl(result.panelUrl!)),assets=read<{assets:Record<string,ImportedAsset>}>(path.join(bulk,'trains',result.id,'assets.json')).assets,manifest=read<{files:ContentManifest['files'];dependencyClosure:{sourceFiles:ContentManifest['sources']}}>(inputUrl(result.manifestUrl!));
   if(Object.values(train.definition).some(v=>typeof v==='number'&&!Number.isFinite(v))||train.definition.massKg<=0){feature(result.id,'Train physics is non-finite or has no positive mass.','Repair train conversion.',true);ok=false;}
   if(!hasSourceCab(panel)&&!feature(result.id,'Source cab has no normalized implementation; use the runtime generic cab.'))ok=false;
   if(ok)usable.set(result.id,{result,train,panel,assets,files:manifest.files,sources:manifest.dependencyClosure.sourceFiles});
  }
  trains.push({id:result.id,title:trainTitle(result),...(authored?.metadata??{}),sourcePath:result.sourcePath,availability:ok?(pending.some(f=>f.sourceId===result.id&&f.accepted)?'experimental':'supported'):'unsupported',...(!ok?{reason:blockingReason(result.id)}:{})});
 }
 const write=(file:string,value:unknown)=>{const bytes=JSON.stringify(value,null,2)+'\n';if(!options.dryRun){mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);}return {url:'/'+path.relative(root,file).split(path.sep).join('/'),sha256:hash(bytes),bytes:Buffer.byteLength(bytes)};};
 for(const dir of readdirSync(path.join(bulk,'routes')).sort()){
  const result=read<BulkRouteResult>(path.join(bulk,'routes',dir,'result.json'));
  const authored=options.plan?.routes[result.id];if(options.plan&&!authored)continue;
  if(authored){assertPublicationSource(authored,result.sourceFile,result.sourceSha256);seenPlanRoutes.add(result.id);}
  if(!result.sourceFile.startsWith('Routes/')||/\/object\/|back.?up/i.test(result.sourceFile))continue;
  scopes.set(result.id,hash(converterScope+JSON.stringify(result)+(result.normalizedPath?readFileSync(path.join(bulk,result.normalizedPath),'utf8'):'')));
  let ok=true;for(const d of result.diagnostics)if(d.severity!=='info'&&!feature(result.id,`${d.code}: ${d.file}:${d.line}: ${d.message}`))ok=false;
  for(const finding of result.dependencyAudit?.findings??[])if(dependencyBlocker(finding)){
   feature(result.id,`SOURCE_DEPENDENCY_${finding.status.replaceAll('-','_').toUpperCase()}: ${JSON.stringify(finding)}`,'Review a package-scoped path mapping with the exact target hash and rerun conversion; existing scenery-omission approval does not cover files present elsewhere.',true);ok=false;
  }
  if(!result.dependencyAudit&&result.diagnostics.some(d=>d.message.includes('Missing source dependency '))){feature(result.id,'SOURCE_DEPENDENCY_AUDIT_REQUIRED: saved conversion predates stale-folder checks.','Run bulk:check-dependencies, then reconvert the affected source with reviewed mappings before publication.',true);ok=false;}
  if(!result.normalizedPath){feature(result.id,'Route has no normalized service geometry.','Implement the reported required route features and rerun conversion.',true);ok=false;}
  let saved:{normalized:NormalizedRoute;unboundScenario:ImportedService['scenario'];assetBindings:Record<string,string>}|undefined;
  if(result.normalizedPath){saved=read(path.join(bulk,result.normalizedPath));const n=saved!.normalized;
   if(n.serviceStops.length<2||n.serviceStops.some((s,i,a)=>!Number.isFinite(s.arrivalSeconds)||!Number.isFinite(s.departureSeconds)||!Number.isFinite(s.positionMeters)||!Number.isFinite(s.dwellSeconds)||s.departureSeconds<s.arrivalSeconds||(i>0&&(s.arrivalSeconds<=a[i-1].departureSeconds||s.positionMeters<=a[i-1].positionMeters)))){feature(result.id,'Saved timetable is not a finite, strictly monotonic operational schedule; RW adapter baseline/zero defaults require a core conversion decision.','Implement source timetable semantics or explicitly author and review a separate service timetable before packaging.',true);ok=false;}
   
   const available=new Set(result.assets.map(a=>a.id));const missing=n.placements.filter(p=>!available.has(saved!.assetBindings[p.assetId]));if(missing.length){feature(result.id,`OBJECT_CONVERSION_FAILED: ${missing.length} scenery placements omitted because asset bindings are unavailable.`, 'User authorized optional scenery omissions; source identities retained in import report.');}
   if(!n.geometry.length||JSON.stringify(n.geometry).includes('null')){feature(result.id,'Route geometry is absent or contains invalid numeric values.','Repair route geometry conversion.',true);ok=false;}
  }
  if(result.sourceIrPath){const sourceIr=read<{declarations?:{section:string;name:string}[]}>(path.join(bulk,result.sourceIrPath)),message=flangeCompatibilityMessage(sourceIr.declarations);if(message)feature(result.id,message,'User authorized optional source sound approximation; source alignment remains normalized.');}
  if(authored)for(const pair of authored.trains){const train=usable.get(pair.trainId);if(train)assertPublicationFolder(pair,result.requiredTrainFolder,train.result.assetRoot);}
  const pairings=[...usable].filter(([trainId,t])=>authored?authored.trains.some(pair=>pair.trainId===trainId):trainMatchesRoute(result.sourceFile,trainId,result.requiredTrainFolder,t.result.assetRoot));
  if(authored&&!pairings.length){feature(result.id,'No authored compatible train is available.','Repair the selected source train conversion.',true);ok=false;}
  if(!authored&&result.requiredTrainFolder&&!pairings.length){feature(result.id,`Missing required source train folder ${result.requiredTrainFolder}; no compatible train is installed.`,'Download the declared source train and convert it; no substitute pairing is inferred.',true);ok=false;}
  routes.push({id:result.id,title:routeTitle(result.sourceFile),...(authored?.metadata??{}),sourcePath:result.sourceFile,availability:ok?(pending.some(f=>f.sourceId===result.id&&f.accepted)?'experimental':'supported'):'unsupported',...(!ok?{reason:blockingReason(result.id)}:{})});
  if(!ok||!saved)continue;
  const n=saved.normalized,assets:Record<string,ImportedAsset>={},assetFiles:ContentManifest['files']=[];
  for(const a of result.assets){const file=a.files.find(f=>a.kind!=='mesh'||f.path.endsWith('.gltf'))!;assets[a.id]={id:a.id,kind:a.kind,url:'converted:/'+file.path,sourcePath:a.sourceFile,sourceSha256:a.sourceSha256,bytes:file.bytes,dependencies:a.dependencies};for(const f of a.files)assetFiles.push({url:'converted:/'+f.path,sha256:f.sha256,bytes:f.bytes});}
  const match=(p:string,kind:string)=>Object.values(assets).find(a=>a.kind===kind&&a.sourcePath.replaceAll('\\','/').toLowerCase().endsWith('/'+p.replaceAll('\\','/').replace(/^\//,'').toLowerCase()))?.id;
  const sourceOperations=(n as Partial<CsvNormalizedRoute>).sourceOperations;
  if(sourceOperations?.signals.length&&!n.routeSignals?.length){feature(result.id,'Source signal operations have no normalized core signal definitions.','Implement and verify source signal semantics before packaging.',true);routes.at(-1)!.availability='unsupported';routes.at(-1)!.reason=blockingReason(result.id);continue;}
  const unresolved=[...n.pendingAnnouncements.filter(a=>!match(a.path,'audio')),...n.pendingMarkers.filter(a=>!match(a.path,'texture'))];
  if(backgroundPathMissing(n.backgroundPath,match))feature(result.id,'TEXTURE_FALLBACK: missing background; runtime background retained.');
  for(const cue of sourceOperations?.stationSounds??[])for(const resource of [cue.arrivalPath,cue.departurePath])if(resource&&!match(resource,'audio'))feature(result.id,`Missing station audio: ${cue.stopId}: ${resource}; cue muted.`);
  if(unresolved.length)feature(result.id,`audio/marker fallback: ${unresolved.length} unresolved resources omitted.`);
  for(const sound of sourceOperations?.ambientSounds??[])if(!match(sound.path,'audio'))feature(result.id,`Missing ambient audio: ${sound.path}; cue muted.`);
  for(const [trainId,t]of pairings.sort(([a],[b])=>Number(!a.startsWith('train-r46-2014-8-car'))-Number(!b.startsWith('train-r46-2014-8-car'))||a.length-b.length||a.localeCompare(b))){const id=`bulk-${result.id}-${trainId}`,prefix=`converted:/services/${id}/`;
   const {objectDefinitions,pendingAnnouncements,pendingMarkers,pendingBackgrounds,backgroundPath,...base}=n;
   if('sourceOperations' in base)delete base.sourceOperations;
   const serviceStops=n.serviceStops.map(stop=>{
    const cue=sourceOperations?.stationSounds.find(c=>c.stopId===stop.id);
    const arrivalAssetId=cue?.arrivalPath?match(cue.arrivalPath,'audio'):undefined;
    const departureAssetId=cue?.departurePath?match(cue.departurePath,'audio'):undefined;
    return {...stop,...(arrivalAssetId?{arrivalAssetId}:{}),...(departureAssetId?{departureAssetId,departureSoundDurationSeconds:browserAudioDurationSeconds(readFileSync(inputUrl(assets[departureAssetId].url)))}:{})};
   });
   const service:ImportedService={...base,schemaVersion:2,id,serviceStops,...(sourceOperations?.ambientSounds?.length?{ambientSounds:sourceOperations.ambientSounds.filter(sound=>!!match(sound.path,'audio')).map(({path:p,...sound})=>({...sound,assetId:match(p,'audio')!}))}:{}),scenario:{...saved.unboundScenario,id,routeId:result.id,trainId,startPositionMeters:n.serviceStops[0].positionMeters},route:{...n.route,id:result.id},assets:{...assets,...t.assets},trainUrl:t.result.trainUrl!,panelUrl:prefix+'panel.json',placements:n.placements.filter(p=>!!saved!.assetBindings[p.assetId]).map(p=>({...p,assetId:saved!.assetBindings[p.assetId]})),announcements:pendingAnnouncements.filter(a=>!!match(a.path,'audio')).map(({path:p,...a})=>({...a,assetId:match(p,'audio')!})),markers:pendingMarkers.filter(a=>!!match(a.path,'texture')).map(({path:p,...a})=>({...a,assetId:match(p,'texture')!})),...(backgroundPath&&match(backgroundPath,'texture')?{backgroundAssetId:match(backgroundPath,'texture')}:{}),...(pendingBackgrounds?.length?{backgroundEvents:pendingBackgrounds.filter(event=>!!match(event.path,'texture')).map(({path:p,...event})=>({...event,assetId:match(p,'texture')!}))}:{})};
   const files=[...assetFiles,...t.files];
   const listed=new Set(files.map(f=>f.url));
   for(const asset of Object.values(service.assets)){if(!listed.has(asset.url)||asset.dependencies.some(id=>!service.assets[id]))throw new Error(`Incomplete saved asset closure ${asset.id}`);}
   // Verify closure before publishing metadata; shared assets stay in their existing tree.
   for(const file of files){const pin=file.url+':'+file.sha256;if(verifiedFiles.has(pin))continue;const bytes=readFileSync(inputUrl(file.url));if(hash(bytes)!==file.sha256)throw new Error(`Saved asset hash mismatch ${file.url}`);verifiedFiles.add(pin);}
   const manifest:ContentManifest={schemaVersion:2,id,buildId:hash(JSON.stringify(files)),serviceUrl:prefix+'service.json',trainUrl:t.result.trainUrl!,files,sources:[{path:result.sourceFile,sha256:result.sourceSha256!},...(result.sourceExpansion?.sources??[]).filter(source=>source.path!==result.sourceFile),...t.sources],referenceCommit:'saved-bulk-conversion',presentation:{cabKind:hasSourceCab(t.panel)?'source':'generic',assetSourcePrefix:t.result.assetRoot+'/',...((service.backgroundAssetId||service.backgroundEvents?.length)?{sourceBackground:{repeatX:6,keepAspectRatio:true}}:{})}};
   const canonical=exportCanonicalPair({publicRoot:outputRoot,routeId:result.id,trainId,manifest,service,train:t.train,panel:t.panel,resolveInputUrl:inputUrl,dryRun:!!options.dryRun,writeRoute:!writtenRoutes.has(result.id),writeTrain:!writtenTrains.has(trainId)});writtenRoutes.add(result.id);writtenTrains.add(trainId);
   if(!options.dryRun)for(const [kind,sourceId]of [['routes',result.id],['trains',trainId]] as const){
    if(writtenReports.has(kind+'/'+sourceId))continue;writtenReports.add(kind+'/'+sourceId);const target=path.join(outputRoot,'content',kind,sourceId),report={schemaVersion:1,sourceId,sourcePath:kind==='routes'?result.sourceFile:t.result.sourcePath,recoveryPolicy:'User authorized optional scenery/media omissions and generic cab; native plugins never executed.',items:pending.filter(f=>f.sourceId===sourceId),futureRemaster:pending.filter(f=>f.sourceId===sourceId&&f.accepted).map(f=>f.message)};
    mkdirSync(target,{recursive:true});writeFileSync(path.join(target,'IMPORT-REPORT.json'),JSON.stringify({...report,...(kind==='routes'?{sourceDependencyAudit:result.dependencyAudit,...(authored?{publicationSelection:authored,publicationScope:options.plan!.scope}:{}),...(result.sourceCorrection?{sourceCorrection:result.sourceCorrection}:{}),...(result.sourceExpansion?{sourceExpansion:result.sourceExpansion}:{})}:{})},null,2)+'\n');
    const categories=new Map<string,{count:number;examples:string[]}>();for(const item of report.items){const category=acceptedRecoveryCategory(item.message)??item.message.split(':')[0];const group=categories.get(category)??{count:0,examples:[]};group.count++;if(group.examples.length<8&&!group.examples.includes(item.message))group.examples.push(item.message);categories.set(category,group);}
    const summary=[...categories].map(([category,group])=>`## ${category}: ${group.count} records\n\n`+group.examples.map(message=>'- '+message).join('\n')).join('\n\n');
    writeFileSync(path.join(target,'IMPORT-REPORT.md'),`# Import report: ${sourceId}\n\nSource: ${report.sourcePath}\n\n${report.recoveryPolicy}\n\n${kind==='routes'&&result.sourceCorrection?'Approved local source correction: '+result.sourceCorrection.userEvidence+' '+result.sourceCorrection.limitations.join(' ')+'\n\n':''}Missing or invalid schedule times use explicit deterministic estimates; valid authored times are retained. These estimates are experimental service targets, not faithful source times.\n\nThis report groups recovery categories with representative source examples. IMPORT-REPORT.json retains every source recovery record and future remaster item.\n\n`+summary+'\n');
   }
   launches.push({id,title:`${authored?.metadata.title??n.route.name} · ${options.plan?.trains[trainId].metadata.title??t.train.definition.name}`,routeId:result.id,trainId,manifestUrl:canonical.routeManifestUrl,scenarioOverride:canonical.scenarioOverride,routeManifestUrl:canonical.routeManifestUrl,trainManifestUrl:canonical.trainManifestUrl,description:pending.some(f=>f.accepted&&(f.sourceId===result.id||f.sourceId===trainId))?'Experimental import with explicitly accepted limitations.':'Deterministically converted source content.',notes:[...new Set(pending.filter(f=>f.accepted&&(f.sourceId===result.id||f.sourceId===trainId)).map(f=>acceptedRecoveryCategory(f.message)??'reviewed limitation'))].map(category=>`${category}: accepted import limitations; see owner IMPORT-REPORT.md for source details.`).join('\n'),stops:n.serviceStops.map(s=>s.name)});
  }
 }
 // Train owners are useful inventory independently of route availability or family matching.
 for(const [trainId,t]of usable)if(!writtenTrains.has(trainId)){
  const manifest:ContentManifest={schemaVersion:2,id:trainId,buildId:hash(JSON.stringify(t.files)),serviceUrl:'',trainUrl:t.result.trainUrl!,files:t.files,sources:t.sources,referenceCommit:'saved-bulk-conversion',presentation:{cabKind:hasSourceCab(t.panel)?'source':'generic',assetSourcePrefix:t.result.assetRoot+'/'}};
  exportCanonicalTrain({publicRoot:outputRoot,trainId,manifest,train:t.train,panel:t.panel,assets:t.assets,resolveInputUrl:inputUrl,dryRun:!!options.dryRun});
  if(!options.dryRun){const target=path.join(outputRoot,'content/trains',trainId),items=pending.filter(item=>item.sourceId===trainId);writeFileSync(path.join(target,'IMPORT-REPORT.json'),JSON.stringify({schemaVersion:1,sourceId:trainId,sourcePath:t.result.sourcePath,items,futureRemaster:items.map(item=>item.message)},null,2)+'\n');writeFileSync(path.join(target,'IMPORT-REPORT.md'),`# Import report: ${trainId}\n\nSource: ${t.result.sourcePath}\n\nTrain owner exported independently; a compatible route is required for driving. Native ATS plugins are not executed. See IMPORT-REPORT.json for complete recovery and future remaster records.\n\n`+[...new Set(items.map(item=>acceptedRecoveryCategory(item.message)??'reviewed limitation'))].map(category=>'- '+category).join('\n')+'\n');}
 }
 if(options.plan&&(seenPlanRoutes.size!==Object.keys(options.plan.routes).length||seenPlanTrains.size!==Object.keys(options.plan.trains).length))throw Error('Publication plan references an unavailable conversion identity');
 const report:PublishReport={schemaVersion:1,launches:launches.map(l=>l.id),pending,dryRun:!!options.dryRun,summary:{runnableServices:launches.length,pendingSources:new Set(pending.filter(f=>!f.accepted).map(f=>f.sourceId)).size,requiredConverterOrCoreRepairs:pending.filter(f=>!f.canAcceptLimitation).length}};
 if(!options.dryRun){mkdirSync(path.join(root,'content'),{recursive:true});const catalogFile=path.join(root,'content/catalog.json');const before=librarySnapshot(root);const existing=existsSync(catalogFile)?read<ContentLibrary>(catalogFile):{schemaVersion:1 as const,defaultLaunchId:'',routes:[],trains:[],launches:[]};write(path.join(outputRoot,'content/catalog.json'),mergeBulkCatalog(existing,{routes,trains,launches},options.incremental));publishFamilyOverlay(root,outputRoot,read<ContentLibrary>(path.join(outputRoot,'content/catalog.json')),{before});const a279File=path.join(root,'content/trains/a279/manifest.json');if(!options.incremental&&existsSync(a279File)){const a279=read<any>(a279File);if(a279.variants?.a279&&a279.variants?.['train-kwun-tong-line-a279-a262']&&read<any>(path.join(root,a279.variants['train-kwun-tong-line-a279-a262'].panelUrl)).animatedCab)recoverPreparedSourceCab(root);}}
 const reportDirectory=path.resolve(options.reportDirectory??(options.publicRoot?path.join(root,'reports'):'reference-content/bulk-conversion'));mkdirSync(reportDirectory,{recursive:true});writeFileSync(path.join(reportDirectory,'publish-report.json'),JSON.stringify(report,null,2)+'\n');
 return report;
 } finally {if(scratch)rmSync(scratch,{recursive:true,force:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const argument=(flag:string)=>{const index=process.argv.indexOf(flag);if(index<0)return undefined;const value=process.argv[index+1];if(!value||value.startsWith('--'))throw Error('Missing argument '+flag);return value;},decisionFile=argument('--decisions'),planFile=argument('--plan'),decisions=decisionFile?JSON.parse(readFileSync(decisionFile,'utf8')):[];const report=publishBulk({dryRun:process.argv.includes('--dry-run')||process.argv.includes('--check'),decisions,publicRoot:argument('--public-root'),convertedRoot:argument('--converted-root'),reportDirectory:argument('--report-directory'),incremental:process.argv.includes('--incremental'),...(planFile?{plan:JSON.parse(readFileSync(planFile,'utf8'))}:{})});const groups=new Map<string,number>();for(const f of report.pending.filter(f=>!f.accepted)){const key=f.message.split(':')[0];groups.set(key,(groups.get(key)??0)+1);}console.log(`Runnable services: ${report.launches.length}; pending feature/repair records: ${report.pending.filter(f=>!f.accepted).length}. Full scoped decisions: reference-content/bulk-conversion/publish-report.json`);for(const [key,count]of [...groups].sort((a,b)=>b[1]-a[1]).slice(0,12))console.log(`  ${count} × ${key}`);if(report.pending.some(f=>!f.accepted))process.exitCode=2;}
