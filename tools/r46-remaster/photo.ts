/** Package saved photographic artwork into the existing sibling family; never generate art. */
import{readFileSync,writeFileSync,mkdirSync,mkdtempSync,readdirSync,symlinkSync,renameSync,cpSync,existsSync,rmSync,statSync}from'node:fs';
import path from'node:path';import{isDeepStrictEqual}from'node:util';import{pathToFileURL}from'node:url';
import{sha256,localRead,pinIndex,pinnedRead,savedName}from'../content/saved-inputs';
import{extendSourcePanel,PHOTO_EXTENSION}from'./photo-art';
import{decodePng}from'../../src/import/png';
import{consolidateR46Configurations}from'../content/r46Configurations';
import{applyApprovedTrainRetirements}from'../content/trainRetirements';
import{withCompatibleRemasteredTrains,type ContentLibrary}from'../../src/content/library';
import{verifyCanonicalContent}from'../content/verify';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const FAMILY='r46-remastered',prefix='/content/trains/'+FAMILY+'/',sourcePrefix='/content/trains/r46/';
export const photoCandidateRoot=path.resolve('reference-content/remaster/candidates/r46-photo-v4');
// F Line viewpoint feedback: raise the first trial and aim gently down the track.
export const R46_DRIVER_EYE_METERS=2.50;
export const R46_DRIVER_PITCH_RADIANS=5*Math.PI/180;
/** Read the retired original as private authoring evidence without restoring its selection. */
export function r46PhotoSourceRoot(publicRoot=path.resolve('public'),archives=path.resolve('reference-content/train-retirements')){
 if(existsSync(path.join(publicRoot,sourcePrefix,'manifest.json')))return publicRoot;
 if(existsSync(archives)){
  const candidates=readdirSync(archives).filter(id=>id.startsWith('r46-')).map(id=>path.join(archives,id)).filter(root=>existsSync(path.join(root,sourcePrefix,'manifest.json'))&&existsSync(path.join(root,'content/catalog.json'))).sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs);
  if(candidates.length)return candidates[0];
 }
 throw Error('Missing R46 source package; restore its private retirement archive');
}
export function buildR46Photo(publicRoot=path.resolve('public'),directory=photoCandidateRoot){
 const metadata=(url:string)=>JSON.parse(localRead(publicRoot,url.slice(1)).toString());
 const sourceRoot=r46PhotoSourceRoot(publicRoot),sourceMetadata=(url:string)=>JSON.parse(localRead(sourceRoot,url.slice(1)).toString());
 const source=sourceMetadata(sourcePrefix+'manifest.json'),catalog=consolidateR46Configurations(metadata('/content/catalog.json') as ContentLibrary);
 const sourceCatalog=consolidateR46Configurations(sourceMetadata('/content/catalog.json') as ContentLibrary);
 if(source.schemaVersion!==2||source.id!=='r46'||source.kind!=='train')throw Error('Invalid R46 source owner');
 const candidate=JSON.parse(localRead(directory,'candidate.json').toString());
 if(candidate.schemaVersion!==1||candidate.sourceFamily!=='r46'||candidate.extensionPixels!==PHOTO_EXTENSION)throw Error('Invalid photographic candidate');
 const sourceIds=['train-r46-2014-4-car','train-r46-2014-8-car'];
 if(!isDeepStrictEqual(Object.keys(candidate.variants).sort(),sourceIds))throw Error('Photo candidate must cover both retained formations');
 const background=pinnedRead(directory,candidate.background.file,candidate.background),image=decodePng(background);
 if(image.width!==1280||image.height!==960)throw Error('Unexpected photo outpaint dimensions');
 const pins=pinIndex(source.files,'url',url=>{if(typeof url!=='string'||!url.startsWith(sourcePrefix))throw Error('External R46 source');savedName(url.slice(1));});
 const read=(url:string)=>{if(!url.startsWith(sourcePrefix))throw Error('External R46 dependency');return pinnedRead(sourceRoot,url.slice(1),pins.get(url));};
 const output=new Map<string,Buffer>(),memo=new Map<string,string>(),active=new Set<string>();
 const put=(url:string,b:Buffer)=>{if(output.has(url)&&!output.get(url)!.equals(b))throw Error('Conflicting photographic package output');output.set(url,b);return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const copy=(url:string):string=>{if(memo.has(url))return memo.get(url)!;if(active.has(url))throw Error('Cyclic R46 source');active.add(url);const b=read(url),bytes=/\.(json|gltf)$/.test(url)?json(rewrite(JSON.parse(b.toString()),url)):b;const target=asset(bytes,path.posix.extname(url));memo.set(url,target);active.delete(url);return target;};
 const rewrite=(v:any,base?:string,key?:string):any=>{
  if(typeof v==='string'){if(v.startsWith('/content/'))return copy(v);if(key==='uri'&&base&&!v.startsWith('data:')){if(/^[a-z]+:/i.test(v))throw Error('External R46 URI');return copy(path.posix.resolve(path.posix.dirname(base),v));}return v;}
  if(Array.isArray(v))return v.map(x=>rewrite(x,base));
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['sources','provenance'].includes(k)?x:rewrite(x,base,k)]));return v;
 };
 const variants:Record<string,any>={},coverage:any[]=[];
 for(const sourceId of sourceIds){
  const input=source.variants[sourceId],lock=candidate.variants[sourceId],item=sourceCatalog.trains.find(t=>t.id===sourceId);if(!input||!item)throw Error('Missing source formation '+sourceId);
  const trainBytes=read(input.trainUrl),panelBytes=read(input.panelUrl);
  if(sha256(trainBytes)!==lock.trainSha256||sha256(panelBytes)!==lock.panelSha256)throw Error('Stale photo source mapping '+sourceId);
  const originalPanel=JSON.parse(panelBytes.toString()),backgroundElement=originalPanel.cab.elements.find((e:any)=>e.id==='background');
  const originalImage=decodePng(read(input.assets[backgroundElement.image.assetId].url));
  if(sha256(read(input.assets[backgroundElement.image.assetId].url))!==candidate.sourceBackgroundSha256||originalImage.width!==1280||originalImage.height!==720)throw Error('Changed source photograph');
  if(!Buffer.from(image.pixels.subarray(PHOTO_EXTENSION*1280*4)).equals(Buffer.from(originalImage.pixels)))throw Error('Photo candidate altered the original lower image');
  const id=sourceId+'-remastered',photoId='texture-r46-photo-upper-v1',train=JSON.parse(trainBytes.toString());train.definition.id=id;train.definition.name=item.title+' · Photographic cab';
  const panel=extendSourcePanel(originalPanel,photoId),assets=rewrite(input.assets);
  assets[photoId]={id:photoId,kind:'texture',url:asset(background,'.png'),sourcePath:'Trains/R46/Remastered/photographic-cab-upper-extension.png',sourceSha256:candidate.background.sha256,bytes:background.length,width:1280,height:960,dependencies:[]};
  const vp=prefix+'variants/'+id+'/';
  const note=`# ${item.title} — photographic cab\n\nSource configuration: ${sourceId}. Replacement configuration: ${id}.\n\nThe original 1280×720 photographic cab and its console, labels, live pressure needles, controller sprites, door lamps and MPH digits are retained. Only 240 pixels above the source image are added. Saved ImageGen art continues the existing olive pillars and window gaskets; its upper strip is registered offline to source window edges. Every lower source RGBA pixel is mechanically verified unchanged. Transparent windows show the live route. Width-fit, bottom-aligned artwork fills supported 4:3–16:9 game frames without shrinking the console.\n\nThis replaces the rejected simplified dimensional cab. The old dimensional candidate remains privately recoverable. Two retained formations inherit exactly [${sourceId}] through remasterOfTrainIds. Physics, formation, motor tables, source recordings and route data are unchanged. Source exterior assets remain unchanged apart from owner-local dependency URLs.\n\nStatus: awaiting user visual review. The upper extension is a plausible photographic outpaint, not recovered source photography. Original source resolution and inherited native ATS/rain/wiper/night/damping limitations remain. No runtime changes or new appearance controls. Review normal driving views and motion before approval.\n`;
  const cameraEye={...train.cockpit,yMeters:R46_DRIVER_EYE_METERS};
  const viewpointNote=`\nDriver viewpoint correction (26 October 2026): following feedback that the first 2.25 m trial felt too low, saved train presentation uses a ${R46_DRIVER_EYE_METERS.toFixed(2)} m eye with a 5-degree downward camera pitch for both formations. This aims toward the track while restoring 25 cm of height. Source lateral/longitudinal offsets, lens, photographic panel, source #CAB, physics, exterior assets and recordings remain unchanged. This approximate viewpoint awaits user driving review. Train presentation overrides historical route camera settings across compatible services.\n`;
  const evidence:Record<string,string>={'REMASTER.md':put(vp+'REMASTER.md',Buffer.from(note+viewpointNote))};
  for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url=input.evidence?.[name];if(url)evidence[name]=put(vp+name,read(url));}
  variants[id]={id,title:item.title,trainUrl:put(vp+'train.json',json(rewrite(train))),panelUrl:put(vp+'panel.json',json(panel)),assets,presentation:{...input.presentation,cabKind:'source',cameraEye,cameraPitchRadians:R46_DRIVER_PITCH_RADIANS},evidence,provenance:{...input.provenance,sourceVariant:sourceId,sourceTrainSha256:lock.trainSha256,sourcePanelSha256:lock.panelSha256,sourceBackgroundSha256:candidate.sourceBackgroundSha256,tool:'tools/r46-remaster/photo.ts'}};
  const entry={...item,id,edition:'remastered' as const,familyId:FAMILY,baseFamilyId:'r46',manifestUrl:prefix+'manifest.json',remasterOfTrainIds:[sourceId],presentation:{...item.presentation,remasterNote:'Original photographic cab with upper extension',badge:'Photographic cab · candidate'}};
  const existing=catalog.trains.findIndex(t=>t.id===id);
  if(existing<0)catalog.trains.push(entry);else catalog.trains[existing]=entry;
  coverage.push({id,sourceId,sourceTrainSha256:lock.trainSha256,sourcePanelSha256:lock.panelSha256});
 }
 // Drop obsolete dimensional catalog entries if publishing against an older inventory.
 catalog.trains=catalog.trains.filter(t=>t.familyId!==FAMILY||variants[t.id]);
 for(const name of ['candidate.json','approval.json','provenance.json'])put(prefix+name,localRead(directory,name));
 put(prefix+'REMASTER.md',Buffer.from('# R46 photographic cab\n\nThe original source photograph with a 240-pixel upward extension replaces the simplified dimensional preview. Both 4-car and 8-car formations retain their source handling, instruments, recordings and route pairings. The generated upper framing is inferred. Awaiting user visual review; see per-variant notes and saved provenance. Following F Line height/perspective feedback, both formations use a 2.50 m driver eye and 5-degree downward pitch (superseding the 2.25 m trial); source train data and route geometry are retained.\n'));
 put(prefix+'IMPORT-REPORT.md',Buffer.from('# R46 photographic family\n\nOriginal import reports are retained per formation. Only cab presentation is changed; all original compatibility limitations remain.\n'));
 put(prefix+'IMPORT-REPORT.json',json({sourceFamily:'r46',variants:coverage,notes:'Source photograph retained unchanged below a new upper strip; no source reimport.'}));
 const files=[...output].map(([url,b])=>({url,bytes:b.length,sha256:sha256(b)})).sort((a,b)=>a.url.localeCompare(b.url));
 const manifest={schemaVersion:2,kind:'train',id:FAMILY,title:'NYCT R46',baseFamilyId:'r46',edition:'remastered',referenceCommit:source.referenceCommit,sources:source.sources,variants,files,buildId:sha256(json({variants,files})).slice(0,24)};
 const retiredCatalog=applyApprovedTrainRetirements(catalog),expanded=withCompatibleRemasteredTrains(retiredCatalog),pairings=expanded.launches.filter(l=>variants[l.trainId]);
 for(const sourceId of sourceIds)for(const launch of catalog.launches.filter(l=>[sourceId,sourceId+'-remastered'].includes(l.trainId)))if(!pairings.some(l=>l.routeId===launch.routeId&&l.trainId===sourceId+'-remastered'))throw Error('Lost photographic route pairing');
 return{catalog:retiredCatalog,manifest,output,report:{variants:coverage,pairings:pairings.length,backgroundBytes:background.length,buildId:manifest.buildId}};
}
export function stageR46Photo(publicRoot=path.resolve('public'),directory=photoCandidateRoot){
 const snapshot=()=>Object.fromEntries(['/content/catalog.json',...['routes','trains'].flatMap(kind=>readdirSync(path.join(publicRoot,'content',kind)).map(id=>`/content/${kind}/${id}/manifest.json`))].map(url=>[url,sha256(readFileSync(path.join(publicRoot,url)))]));
 const sourceSnapshot=snapshot(),built=buildR46Photo(publicRoot,directory),parent=path.resolve('reference-content/r46-photo-publication');mkdirSync(parent,{recursive:true});const work=mkdtempSync(path.join(parent,'publication-')),stage=path.join(work,'public');
 for(const kind of ['routes','trains']){mkdirSync(path.join(stage,'content',kind),{recursive:true});for(const id of readdirSync(path.join(publicRoot,'content',kind)))if(!(kind==='trains'&&id===FAMILY))symlinkSync(path.resolve(publicRoot,'content',kind,id),path.join(stage,'content',kind,id),'dir');}
 for(const[url,b]of built.output){mkdirSync(path.dirname(path.join(stage,url)),{recursive:true});writeFileSync(path.join(stage,url),b);}
 writeFileSync(path.join(stage,prefix,'manifest.json'),json(built.manifest));writeFileSync(path.join(stage,'content/catalog.json'),json(built.catalog));
 const verification=verifyCanonicalContent(stage),report={...built.report,work,stage,sourceSnapshot,verification,activated:false};writeFileSync(path.join(work,'stage.json'),json(report));
 return{...report,activate(){
  if(!isDeepStrictEqual(snapshot(),sourceSnapshot))throw Error('Live library changed during photo review; restage and review again');
  const owner=path.join(publicRoot,prefix),backup=path.join(work,'previous-r46-remastered'),catalogFile=path.join(publicRoot,'content/catalog.json'),catalogBefore=readFileSync(catalogFile);writeFileSync(path.join(work,'catalog.before.json'),catalogBefore);
  if(existsSync(owner))renameSync(owner,backup);let installed=false;
  try{renameSync(path.join(stage,prefix),owner);installed=true;const temp=catalogFile+'.r46-photo.tmp';writeFileSync(temp,json(built.catalog));renameSync(temp,catalogFile);}catch(error){if(installed)rmSync(owner,{recursive:true});if(existsSync(backup))renameSync(backup,owner);writeFileSync(catalogFile,catalogBefore);throw error;}
  report.activated=true;writeFileSync(path.join(work,'activation.json'),json(report));return report;
 }};
}
export function publishR46Photo(publicRoot=path.resolve('public')){return stageR46Photo(publicRoot).activate();}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const staged=stageR46Photo();console.log(JSON.stringify(process.argv.includes('--activate')?staged.activate():staged,null,2));}
