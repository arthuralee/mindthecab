/** Package the saved C341 photo cab; no runtime changes, source reimport or art generation. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,existsSync,cpSync,renameSync,rmSync,readdirSync,statSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {withCompatibleRemasteredTrains,compatibleLaunchId,type ContentLibrary} from '../../src/content/library';
import type {ImportedAsset} from '../../src/content/imported';
import type {NormalizedCab,CabImage,CabPrimitive} from '../../src/content/cab';
import {decodePng} from '../../src/import/png';
import {verifyCanonicalContent} from '../content/verify';
import {dialFace,needleImage,speedDigits,doorLamp,screenFace} from './art';
import {applyC341Handling,type C341HandlingProfile} from './handling';
export const SOURCE_ID='train-trt-c341',FAMILY='trt-c341-remastered',VARIANT='train-trt-c341-remastered';
// User-requested visual correction: move 40 cm right from the source's -0.85 m.
export const C341_DRIVER_X_METERS=-.45;
const sourcePrefix=`/content/trains/${SOURCE_ID}/`,prefix=`/content/trains/${FAMILY}/`;
export const sha=(value:Uint8Array|string)=>createHash('sha256').update(value).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
export interface PhotoCandidate {
 schemaVersion:1;source:{manifestSha256:string;panelSha256:string;trainSha256:string};
 image:{name:string;sha256:string;bytes:number;width:number;height:number};
 pressure:{center:[number,number];radius:number};speed:{center:[number,number];radius:number};
 door:{position:[number,number];size:[number,number]};screen:{position:[number,number]};
 principalPoint:[number,number];reviewStatus:'awaiting-user-review';provenance:Record<string,unknown>;
 handlingProfile?:{name:string;sha256:string};
}
export function liveSnapshot(root:string){
 const result:Record<string,string>={};
 for(const kind of ['routes','trains'])for(const entry of readdirSync(path.join(root,'content',kind),{withFileTypes:true}).filter(e=>e.isDirectory()).sort((a,b)=>a.name<b.name?-1:1)){
  const url=`/content/${kind}/${entry.name}/manifest.json`;if(existsSync(path.join(root,url)))result[url]=sha(readFileSync(path.join(root,url)));
 }
 result['/content/catalog.json']=sha(readFileSync(path.join(root,'content/catalog.json')));return result;
}
/** Inspect actual alpha, including the top crop used in widescreen game frames. */
export function artworkVisibility(bytes:Uint8Array){
 const image=decodePng(bytes),fractions:Record<string,number>={};
 for(const aspect of [4/3,16/9]){
  const top=Math.max(0,Math.ceil(image.height-image.width/aspect));let transparent=0,total=0;
  for(let y=top;y<image.height;y++)for(let x=0;x<image.width;x++){total++;if(image.pixels[(y*image.width+x)*4+3]===0)transparent++;}
  fractions[aspect===4/3?'4:3':'16:9']=transparent/total;
 }
 // Retain the generated matte: permit one alpha quantization step, at least 99.6% transmission.
 let maximumViewingCorridorAlpha=0;
 for(let y=Math.ceil(image.height*.05);y<image.height*.60;y++)for(let x=Math.ceil(image.width*.2);x<image.width*.8;x++){const alpha=image.pixels[(y*image.width+x)*4+3];maximumViewingCorridorAlpha=Math.max(maximumViewingCorridorAlpha,alpha);if(alpha>1)throw Error('Saved windshield viewing corridor is not transparent');}
 if(Object.values(fractions).some(value=>value<.42))throw Error('Insufficient clear exterior area in a supported frame');
 return {width:image.width,height:image.height,fullyTransparentFractions:fractions,maximumViewingCorridorAlpha};
}
/** Retired source packages remain private authoring inputs, never player choices. */
export function c341SourceRoot(publicRoot=path.resolve('public')){
 if(existsSync(path.join(publicRoot,sourcePrefix+'manifest.json')))return publicRoot;
 const archives=path.resolve('reference-content/train-retirements');
 if(path.resolve(publicRoot)===path.resolve('public')&&existsSync(archives)){
  const candidates=readdirSync(archives).filter(id=>id.startsWith(SOURCE_ID+'-')).map(id=>path.join(archives,id)).filter(root=>existsSync(path.join(root,sourcePrefix+'manifest.json'))&&existsSync(path.join(root,'content/catalog.json'))).sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs);
  if(candidates.length)return candidates[0];
 }
 throw Error('Missing C341 source package; restore its private retirement archive');
}
export function buildC341Overlay(publicRoot=path.resolve('public'),directory=path.resolve('reference-content/remaster/candidates/c341-photo-cab-v1'),stageParent=path.resolve('reference-content/c341-publication'),sourceRoot=c341SourceRoot(publicRoot)){
 const snapshot=liveSnapshot(publicRoot),read=(url:string)=>readFileSync(path.join(sourceRoot,url));
 const sourceBytes=read(sourcePrefix+'manifest.json'),source=JSON.parse(sourceBytes.toString()),input=source.variants?.[SOURCE_ID];
 if(source.kind!=='train'||source.schemaVersion!==2||!input)throw Error('Missing original C341 family/variant');
 const candidate=JSON.parse(readFileSync(path.join(directory,'candidate.json'),'utf8')) as PhotoCandidate;
 const currentOwner=path.join(publicRoot,prefix+'manifest.json');
 if(existsSync(currentOwner)&&JSON.parse(readFileSync(currentOwner,'utf8')).variants?.[VARIANT]?.evidence?.['handling-profile.json']&&!candidate.handlingProfile)throw Error('Saved C341 handling profile missing; refuse to reset authored physics');
 if(candidate.schemaVersion!==1||candidate.reviewStatus!=='awaiting-user-review'||sha(sourceBytes)!==candidate.source.manifestSha256||sha(read(input.panelUrl))!==candidate.source.panelSha256||sha(read(input.trainUrl))!==candidate.source.trainSha256)throw Error('C341 source lock or review-status conflict');
 if(path.basename(candidate.image.name)!==candidate.image.name)throw Error('Unsafe saved artwork path');
 const image=readFileSync(path.join(directory,candidate.image.name));
 if(sha(image)!==candidate.image.sha256||image.length!==candidate.image.bytes)throw Error('Saved artwork hash conflict');
 const visibility=artworkVisibility(image),{width,height}=candidate.image;
 if(width!==visibility.width||height!==visibility.height||Math.abs(width/height-4/3)>.001)throw Error('Saved artwork dimensions/aspect conflict');
 for(const dial of [candidate.pressure,candidate.speed])if(![...dial.center,dial.radius].every(Number.isFinite)||dial.radius<=0||dial.center[0]-dial.radius<0||dial.center[0]+dial.radius>width||dial.center[1]-dial.radius<height*.65||dial.center[1]+dial.radius>height)throw Error('Invalid saved dial registration');
 if(![...candidate.principalPoint,...candidate.door.position,...candidate.door.size,...candidate.screen.position].every(Number.isFinite)||candidate.door.size.some(n=>n<=0))throw Error('Invalid saved display registration');
 const pins=new Map<string,any>(source.files.map((file:any)=>[file.url,file])),output=new Map<string,Buffer>(),memo=new Map<string,string>(),active=new Set<string>();
 const put=(url:string,bytes:Buffer)=>{output.set(url,bytes);return url;},asset=(bytes:Buffer,ext:string)=>put(prefix+'assets/'+sha(bytes)+ext,bytes);
 const checked=(url:string)=>{const bytes=read(url),pin=pins.get(url);if(!pin||pin.sha256!==sha(bytes)||pin.bytes!==bytes.length)throw Error('Changed source dependency '+url);return bytes;};
 const copy=(url:string):string=>{
  if(memo.has(url))return memo.get(url)!;
  if(active.has(url)||!url.startsWith(sourcePrefix)||path.posix.normalize(url)!==url)throw Error('Invalid source closure '+url);
  active.add(url);const bytes=checked(url),next=/\.(json|gltf)$/.test(url)?json(rewrite(JSON.parse(bytes.toString()),url)):bytes,target=asset(next,path.posix.extname(url));memo.set(url,target);active.delete(url);return target;
 };
 const rewrite=(value:any,base?:string,key?:string):any=>{
  if(typeof value==='string'){if(value.startsWith('/content/'))return copy(value);if(key==='uri'&&base&&!value.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),value));return value;}
  if(Array.isArray(value))return value.map(v=>rewrite(v,base));
  if(value&&typeof value==='object'){const result=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance'].includes(k)?v:rewrite(v,base,k)]));if(result.url&&output.has(result.url)&&'sha256'in result){const b=output.get(result.url)!;result.sha256=sha(b);result.bytes=b.length;}return result;}return value;
 };
 const assets:Record<string,ImportedAsset>=rewrite(input.assets),panel=JSON.parse(checked(input.panelUrl).toString());let train=JSON.parse(checked(input.trainUrl).toString());
 let handling:C341HandlingProfile|undefined,handlingBytes:Buffer|undefined;
 if(candidate.handlingProfile){
  const lock=candidate.handlingProfile;if(path.basename(lock.name)!==lock.name)throw Error('Unsafe handling profile path');
  handlingBytes=readFileSync(path.join(directory,lock.name));if(sha(handlingBytes)!==lock.sha256)throw Error('Saved handling profile hash conflict');
  handling=JSON.parse(handlingBytes.toString());train=applyC341Handling(train,handling!,candidate.source.trainSha256);
 }
 const sourceSpeed=panel.elements.find((e:any)=>e.type==='speedometer')?.properties,sourcePressure=panel.elements.find((e:any)=>e.type==='pressuremeter')?.properties,sourceDoor=panel.elements.find((e:any)=>e.type==='pilotlamp')?.properties;
 if(Number(sourceSpeed?.maximum)!==87||Number(sourceSpeed?.angle)!==55||Number(sourcePressure?.maximum)!==1200||Number(sourcePressure?.angle)!==50||sourcePressure?.lowerhand!=='MR:255,255,40'||sourcePressure?.upperhand!=='BC:224,80,64'||sourceDoor?.turnon!=='Dooropn'||sourceDoor?.turnoff!=='Doorcls')throw Error('Source instrument binding conflict');
 const add=(id:string,bytes:Buffer,ext:string):CabImage=>{assets[id]={id,kind:'texture',url:asset(bytes,ext),sourcePath:'Remaster/C341/photo-cab-v1/'+id+ext,sourceSha256:sha(bytes),bytes:bytes.length,dependencies:[]};return {assetId:id,transparentColor:[0,0,255]};};
 const background=add('c341-photo-background',image,'.png'),needle=add('c341-exact-needle',needleImage(),'.svg');
 const speed=add('c341-speed-dial',dialFace(candidate.speed.radius,87,55,5,'km/h'),'.svg'),pressure=add('c341-pressure-dial',dialFace(candidate.pressure.radius,1200,50,100,'bar',100),'.svg');
 const digits=add('c341-speed-digits',speedDigits(),'.svg'),screen=add('c341-speed-screen',screenFace(),'.svg');
 const closed=add('c341-doors-closed',doorLamp(...candidate.door.size,true),'.svg'),open=add('c341-doors-open',doorLamp(...candidate.door.size,false),'.svg');
 const elements:CabPrimitive[]=[{type:'image',id:'background',image:background,position:[0,0],layer:-1000}];
 for(const [id,dial,face]of [['pressure',candidate.pressure,pressure],['speed',candidate.speed,speed]] as const)elements.push({type:'image',id:id+'-face',image:face,position:[dial.center[0]-dial.radius,dial.center[1]-dial.radius],layer:0});
 elements.push({type:'image',id:'speed-screen',image:screen,position:candidate.screen.position,layer:0});
 for(const digit of [2,1,0])elements.push({type:'number-strip',id:'speed-digit-'+digit,image:digits,position:[candidate.screen.position[0]+20+(2-digit)*25,candidate.screen.position[1]+24],layer:1,frameHeight:34,subject:{kind:'speed',unit:'km/h',digit}});
 elements.push({type:'lamp',id:'doors-closed',image:closed,position:candidate.door.position,layer:2,subject:{kind:'doors',state:'closed'}},{type:'lamp',id:'doors-left-open',image:open,position:candidate.door.position,layer:2,subject:{kind:'doors',state:'left-open'}},{type:'lamp',id:'doors-right-open',image:open,position:candidate.door.position,layer:2,subject:{kind:'doors',state:'right-open'}});
 for(const [id,dial,subject,maximum,angle,color]of [
  ['speed-needle',candidate.speed,{kind:'speed',unit:'km/h'},87,55,[245,239,212]],
  ['reservoir-needle',candidate.pressure,{kind:'pressure',circuit:'main-reservoir'},1200,50,[255,235,70]],
  ['brake-cylinder-needle',candidate.pressure,{kind:'pressure',circuit:'brake-cylinder'},1200,50,[224,80,64]],
 ] as const)elements.push({type:'needle',id,image:needle,position:[...dial.center],layer:5,subject,origin:[8,80],radius:dial.radius*.86,minimum:0,maximum,initialRadians:(angle-180)*Math.PI/180,finalRadians:(180-angle)*Math.PI/180,color:[...color]});
 const cab:NormalizedCab={schemaVersion:1,viewport:{width,height},projection:'width-bottom',fit:'width-bottom',sourcePanel:{resolution:width,center:candidate.principalPoint,origin:candidate.principalPoint,bounds:{left:0,right:width,top:0,bottom:height}},elements,limitations:['Photorealistic interpreted cab, not a measured C341 reconstruction.','Physical handle/switch artwork is static; live speed, both source pressure subjects and door status use existing typed bindings.','Original native ATC/plugin, source cab damping and lighting limitations remain inherited.']};
 panel.cab=cab;train.definition.id=VARIANT;train.definition.name='TRT C341 · Photoreal cab';
 const vp=prefix+'variants/'+VARIANT+'/',trainUrl=put(vp+'train.json',json(rewrite(train))),panelUrl=put(vp+'panel.json',json(panel));
 const evidence:Record<string,string>={};for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url=input.evidence?.[name];if(url)evidence[name]=put(vp+name,checked(url));}
 const catalog=JSON.parse(readFileSync(path.join(publicRoot,'content/catalog.json'),'utf8')) as ContentLibrary,sourceCatalog=JSON.parse(read('/content/catalog.json').toString()) as ContentLibrary,original=sourceCatalog.trains.find(item=>item.id===SOURCE_ID);if(!original)throw Error('Missing original C341 catalog entry');
 const item={...original,id:VARIANT,title:train.definition.name,manifestUrl:prefix+'manifest.json',familyId:FAMILY,familyTitle:'TRT C341',baseFamilyId:SOURCE_ID,edition:'remastered' as const,remasterOfTrainIds:[SOURCE_ID],presentation:{...original.presentation,remasterNote:handling?'Photoreal cab with transparent windshield; authored realistic acceleration; original recordings':'Photoreal cab with transparent windshield; original handling and recordings'}};
 catalog.trains=[...catalog.trains.filter(item=>item.id!==VARIANT),item];
 const sourcePairings=sourceCatalog.launches.filter(launch=>launch.trainId===SOURCE_ID),expanded=withCompatibleRemasteredTrains(catalog),inherited=expanded.launches.filter(launch=>launch.trainId===VARIANT);
 for(const sourceLaunch of sourcePairings)if(!inherited.some(launch=>launch.routeId===sourceLaunch.routeId&&launch.trainManifestUrl===item.manifestUrl))throw Error('Lost C341 route compatibility');
 const note=`# C341 photoreal cab remaster\n\nSource: ${SOURCE_ID}. Separate family/variant: ${FAMILY} / ${VARIANT}.\n\nSaved ${width} × ${height} RGBA photography replaces only the cab presentation. The lowered desk and genuinely transparent windshield expose the live route. Exact speed (0–87 km/h, ±125°) and pressure (0–1200 kPa, ±130°; bar face labels) scales, three needles, digital speed and source door-closed semantics use existing normalized bindings. The two pressure pointers retain the source's MR and BC roles. All handling, formation, acceleration recovery, original recordings and exterior assets are retained in this self-contained owner. Original train and all routes remain available and unchanged.\n\nExact source compatibility: remasterOfTrainIds = [${SOURCE_ID}]; ${sourcePairings.length} source pairings / ${inherited.length} inherited pairings.\n\nSource and saved-output hashes, image-generation prompt/reference provenance, mappings and review records: candidate.json. Approval: awaiting-user-review; no acceptance is inferred from verification. The image is a photorealistic interpretation informed by the source cab and an official Taipei Metro material reference; the reference photo does not establish exact C341 hardware. Physical controller artwork is static. Existing native plugin/ATC, damping and optional missing-media limitations remain. Audio is unchanged; hash checks do not establish listening approval.\n\nEvidence: reference-content/c341-publication/evidence/. Next step: user driving/visual review of this saved candidate.\n`;
 evidence['REMASTER.md']=put(vp+'REMASTER.md',Buffer.from(note));put(prefix+'REMASTER.md',Buffer.from(note));
 put(prefix+'candidate.json',json(candidate));const approval={schemaVersion:1,reviewStatus:candidate.reviewStatus,candidateSha256:sha(json(candidate)),sourceManifestSha256:candidate.source.manifestSha256};put(prefix+'approval.json',json(approval));evidence['approval.json']=prefix+'approval.json';
 const cameraEye={...train.cockpit,xMeters:C341_DRIVER_X_METERS};
 const viewpointNote=`\n## Driver viewpoint correction\n\nUser feedback requested a small move right because the track appeared too far right through the cab. Presentation eye x is ${C341_DRIVER_X_METERS} m (40 cm right of the source -0.85 m); source eye height/depth, pitch, lens, artwork, instruments, handling and recordings are retained. This approximate visual adjustment awaits user driving review.\n`;
 for(const url of [evidence['REMASTER.md'],prefix+'REMASTER.md'])put(url,Buffer.concat([output.get(url)!,Buffer.from(viewpointNote)]));
 if(!catalog.trains.some(item=>item.id===SOURCE_ID))for(const url of [evidence['REMASTER.md'],prefix+'REMASTER.md'])put(url,Buffer.concat([output.get(url)!,Buffer.from('\n## Original retirement\n\nArthur requested the remastered C341 as the sole player choice on 26 October 2026. Earlier original-availability text describes the authoring checkpoint. Source package and catalog remain privately archived; publishing reads them without restoring the retired selection. This records selection preference; saved artwork review evidence is retained.\n')]));
 if(handling){
  evidence['handling-profile.json']=put(prefix+candidate.handlingProfile!.name,handlingBytes!);
  const note=`\n## Authored realistic acceleration\n\nProfile: ${handling.id}. ${handling.rationale}\n\nThis supersedes earlier unchanged-handling statements. The user authorized this remastered-only correction after the source acceleration audit. All four curves and derived maximum traction force are replaced; raw source and native-recovered intermediate remain archived unchanged. Source formation, mass, brakes, delays, motor tables, recordings, cab and route are retained. The native motor-brake blend derives its ceiling from the lower maximum acceleration, so intermediate brake notches also need driving review. The 40 km/h constant-power transition and exponent-2 tail beyond 90 km/h are authored approximations, not a measured C341 traction trace. Runtime/native jerk and ATC limitations remain. Review status: ${handling.reviewStatus}.\n`;
  for(const url of [evidence['REMASTER.md'],prefix+'REMASTER.md'])put(url,Buffer.concat([output.get(url)!,Buffer.from(note)]));
 }
 const variants={[VARIANT]:{...input,id:VARIANT,title:train.definition.name,trainUrl,panelUrl,assets,evidence,presentation:{...input.presentation,cameraEye},provenance:{...input.provenance,sourceFamily:SOURCE_ID,sourceVariant:SOURCE_ID,sourcePanelSha256:candidate.source.panelSha256,sourceTrainSha256:candidate.source.trainSha256}}};
 const files=[...output].map(([url,bytes])=>({url,bytes:bytes.length,sha256:sha(bytes)})).sort((a,b)=>a.url.localeCompare(b.url)),manifest={...source,id:FAMILY,title:train.definition.name,baseFamilyId:SOURCE_ID,edition:'remastered',variants,files,buildId:sha(json({variants,files})).slice(0,24)};
 mkdirSync(stageParent,{recursive:true});const overlay=mkdtempSync(path.join(stageParent,'overlay-'));
 for(const [url,bytes]of output){const file=path.join(overlay,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);}writeFileSync(path.join(overlay,prefix+'manifest.json'),json(manifest));writeFileSync(path.join(overlay,'content/catalog.json'),json(catalog));
 return {overlay,catalog,manifest,snapshot,report:{family:FAMILY,variant:VARIANT,buildId:manifest.buildId,sourcePairings:sourcePairings.length,inheritedLaunches:inherited.map(launch=>launch.id),selectedLaunch:sourcePairings[0]?compatibleLaunchId(sourcePairings[0].routeId,VARIANT):null,visibility,familyBytes:files.reduce((n,file)=>n+file.bytes,0),reviewStatus:candidate.reviewStatus}};
}
export function verifyC341Overlay(built:ReturnType<typeof buildC341Overlay>){
 if(sha(readFileSync(path.join(built.overlay,prefix+'manifest.json')))!==sha(json(built.manifest)))throw Error('Saved C341 manifest changed');
 const file=path.join(built.overlay,'content/catalog.json'),saved=readFileSync(file),item=built.catalog.trains.find(train=>train.id===VARIANT)!;
 try{writeFileSync(file,json({schemaVersion:1,defaultLaunchId:'',routes:[],trains:[item],launches:[]}));return verifyCanonicalContent(built.overlay);}finally{writeFileSync(file,saved);}
}
export function activateC341Overlay(built:ReturnType<typeof buildC341Overlay>,publicRoot=path.resolve('public'),backupParent=path.resolve('reference-content/c341-publication')){
 verifyC341Overlay(built);if(JSON.stringify(liveSnapshot(publicRoot))!==JSON.stringify(built.snapshot))throw Error('Live content changed; reconcile C341 candidate again');
 mkdirSync(backupParent,{recursive:true});const backup=mkdtempSync(path.join(backupParent,'backup-')),destination=path.join(publicRoot,prefix),staged=destination.replace(/\/$/,'')+'.next';
 cpSync(path.join(publicRoot,'content/catalog.json'),path.join(backup,'catalog.json'));if(existsSync(destination))cpSync(destination,path.join(backup,FAMILY),{recursive:true});
 if(existsSync(staged))throw Error('C341 activation stage already exists');cpSync(path.join(built.overlay,prefix),staged,{recursive:true});
 const afterCopy=liveSnapshot(publicRoot);delete afterCopy[`/content/trains/${FAMILY}.next/manifest.json`];
 if(JSON.stringify(afterCopy)!==JSON.stringify(built.snapshot)){rmSync(staged,{recursive:true});throw Error('Live content changed before C341 activation');}
 try{if(existsSync(destination))rmSync(destination,{recursive:true});renameSync(staged,destination);const temporary=path.join(publicRoot,'content/catalog-c341-pending.json');writeFileSync(temporary,json(built.catalog));renameSync(temporary,path.join(publicRoot,'content/catalog.json'));}
 catch(error){rmSync(destination,{recursive:true,force:true});if(existsSync(path.join(backup,FAMILY)))cpSync(path.join(backup,FAMILY),destination,{recursive:true});cpSync(path.join(backup,'catalog.json'),path.join(publicRoot,'content/catalog.json'));throw error;}
 writeFileSync(path.join(backup,'activation.json'),json({snapshot:built.snapshot,...built.report}));return {backup,...built.report};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const built=buildC341Overlay();const verification=verifyC341Overlay(built);console.log(JSON.stringify(process.argv.includes('--activate')?{...activateC341Overlay(built),verification}:{overlay:built.overlay,...built.report,verification},null,2));}
