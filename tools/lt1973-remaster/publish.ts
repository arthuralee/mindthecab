/** Saved-asset LT1973 cab publisher. Packaging never invokes creative generation. */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, cpSync, renameSync, rmSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { withCompatibleRemasteredTrains, type ContentLibrary } from '../../src/content/library';
import { verifyCanonicalContent } from '../content/verify';
import type { ImportedAsset } from '../../src/content/imported';
import type { CabImage, SourcePanelProjection } from '../../src/content/cab';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const family='lt1973-remastered', variant='train-lt1973-remastered', prefix=`/content/trains/${family}/`;
export interface WideCabCandidate {
 schemaVersion:1; source:{manifestSha256:string;panelSha256:string;trainSha256:string};
 image:{name:string;sha256:string;bytes:number;width:number;height:number};
 dial:{center:[number,number];radius:number}; doorLamp:{position:[number,number];size:[number,number]};
 sourcePanel:SourcePanelProjection; fit?:'width-bottom'; reviewStatus:'awaiting-user-review'; provenance:Record<string,unknown>;
}
export function dialFace(radius:number) {
 const size=radius*2,c=radius,marks=[];
 for(let speed=0;speed<=100;speed+=5){const angle=(-130+speed*2.5)*Math.PI/180;const point=(r:number)=>[c+Math.sin(angle)*r,c-Math.cos(angle)*r];const a=point(radius*.82),b=point(radius*(speed%10? .88:.94));marks.push(`<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#eee" stroke-width="${speed%10?1:2}"/>`);if(speed%10===0){const p=point(radius*.67);marks.push(`<text x="${p[0]}" y="${p[1]}" dominant-baseline="middle" text-anchor="middle">${speed}</text>`);}}
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${radius}" fill="#111718" stroke="#89908b" stroke-width="3"/><g fill="#eee" font-family="Arial,sans-serif" font-size="${radius*.12}">${marks.join('')}<text x="${c}" y="${c+radius*.36}" text-anchor="middle">km/h</text></g></svg>`);
}
function liveSnapshot(root:string){const result:Record<string,string>={};for(const plural of ['routes','trains'])for(const id of readdirSync(path.join(root,'content',plural))){const url=`/content/${plural}/${id}/manifest.json`;if(existsSync(path.join(root,url)))result[url]=sha(readFileSync(path.join(root,url)));}result['/content/catalog.json']=sha(readFileSync(path.join(root,'content/catalog.json')));return result;}
/** Authoring may read the retired source privately without restoring its player offering. */
export function lt1973SourceRoot(publicRoot=path.resolve('public')) {
 if(existsSync(path.join(publicRoot,'content/trains/lt1973/manifest.json')))return publicRoot;
 const archives=path.resolve('reference-content/train-retirements');
 if(path.resolve(publicRoot)===path.resolve('public')&&existsSync(archives)){
  const candidates=readdirSync(archives).filter(id=>id.startsWith('lt1973-')).map(id=>path.join(archives,id)).filter(root=>existsSync(path.join(root,'content/trains/lt1973/manifest.json'))&&existsSync(path.join(root,'content/catalog.json'))).sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs);
  if(candidates.length)return candidates[0];
 }
 throw Error('Missing LT1973 source package; restore its private retirement archive');
}
export function buildLT1973Overlay(publicRoot=path.resolve('public'),directory=path.resolve('reference-content/remaster/candidates/lt1973-wide-cab-v1')) {
 const snapshot=liveSnapshot(publicRoot),sourceRoot=lt1973SourceRoot(publicRoot),read=(url:string)=>readFileSync(path.join(sourceRoot,url));
 const sourceBytes=read('/content/trains/lt1973/manifest.json'),source=JSON.parse(sourceBytes.toString()),input=source.variants['train-lt1973'];
 const candidate=JSON.parse(readFileSync(path.join(directory,'candidate.json'),'utf8')) as WideCabCandidate;
 if(candidate.schemaVersion!==1||candidate.reviewStatus!=='awaiting-user-review'||sha(sourceBytes)!==candidate.source.manifestSha256||sha(read(input.panelUrl))!==candidate.source.panelSha256||sha(read(input.trainUrl))!==candidate.source.trainSha256)throw Error('LT1973 source mapping conflict or unsupported review status');
 const imageName=candidate.image.name;if(path.basename(imageName)!==imageName)throw Error('Unsafe saved image path');
 const image=readFileSync(path.join(directory,imageName));
 if(sha(image)!==candidate.image.sha256||image.length!==candidate.image.bytes||image.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||image.readUInt32BE(16)!==candidate.image.width||image.readUInt32BE(20)!==candidate.image.height)throw Error('Saved image hash/dimension conflict');
 const {width,height}=candidate.image,{center,radius}=candidate.dial;
 if(candidate.fit!==undefined&&candidate.fit!=='width-bottom')throw Error('Unsupported cab fit');
 if(![width,height,...center,radius,...candidate.doorLamp.position,...candidate.doorLamp.size].every(Number.isFinite)||width/height<(candidate.fit==='width-bottom'?4/3-0.001:1.7)||width/height>16/9+0.001||radius<=0||center[0]-radius<0||center[0]+radius>width||center[1]-radius<0||center[1]+radius>height)throw Error('Invalid widescreen dial mapping');
 if(![...candidate.sourcePanel.center,...candidate.sourcePanel.origin].every(Number.isFinite)||candidate.sourcePanel.resolution!==width||candidate.sourcePanel.bounds.left!==0||candidate.sourcePanel.bounds.right!==width||candidate.sourcePanel.bounds.top!==0||candidate.sourcePanel.bounds.bottom!==height)throw Error('Source projection must describe saved image bounds');
 const pins=new Map<string,any>(source.files.map((f:any)=>[f.url,f])),output=new Map<string,Buffer>(),memo=new Map<string,string>(),active=new Set<string>();
 const put=(url:string,b:Buffer)=>{output.set(url,b);return url;},asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha(b)+ext,b);
 const checked=(url:string)=>{const b=read(url),pin=pins.get(url);if(!pin||pin.sha256!==sha(b)||pin.bytes!==b.length)throw Error('Source dependency conflict '+url);return b;};
 const copy=(url:string):string=>{if(memo.has(url))return memo.get(url)!;if(active.has(url)||!url.startsWith('/content/trains/lt1973/'))throw Error('Invalid source dependency '+url);active.add(url);const b=checked(url),next=/\.(json|gltf)$/.test(url)?json(rewrite(JSON.parse(b.toString()),url)):b,target=asset(next,path.posix.extname(url));memo.set(url,target);active.delete(url);return target;};
 const rewrite=(v:any,base?:string,key?:string):any=>{if(typeof v==='string'){if(v.startsWith('/content/'))return copy(v);if(key==='uri'&&base&&!v.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),v));return v;}if(Array.isArray(v))return v.map(x=>rewrite(x,base));if(v&&typeof v==='object'){const o=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['sources','provenance'].includes(k)?x:rewrite(x,base,k)]));if(o.url&&output.has(o.url)&&'sha256'in o){const b=output.get(o.url)!;o.sha256=sha(b);o.bytes=b.length;}return o;}return v;};
 const assets:Record<string,ImportedAsset>=rewrite(input.assets),panel=JSON.parse(checked(input.panelUrl).toString()),train=JSON.parse(checked(input.trainUrl).toString());
 const needle=structuredClone(panel.cab.elements.find((e:any)=>e.id==='display-1')),lamp=structuredClone(panel.cab.elements.find((e:any)=>e.id==='display-6'));
 if(needle?.type!=='needle'||needle.minimum!==0||needle.maximum!==100||Math.abs(needle.initialRadians-(-130*Math.PI/180))>1e-12||Math.abs(needle.finalRadians-120*Math.PI/180)>1e-12||needle.image.assetId!=='texture-f68ef9da9fa72a680a8e'||JSON.stringify(needle.subject)!==JSON.stringify({kind:'speed',unit:'km/h'})||lamp?.type!=='lamp'||lamp.subject.kind!=='doors'||lamp.subject.state!=='closed')throw Error('Source operational bindings changed');
 const add=(id:string,b:Buffer,ext:string):CabImage=>{const sourceName=id==='lt1973-wide-background'?candidate.image.name:id==='lt1973-exact-dial'?'exact-dial.svg':'door-closed.svg';assets[id]={id,kind:'texture',sourcePath:'Remaster/LT1973/wide-cab-v1/'+sourceName,sourceSha256:sha(b),url:asset(b,ext),bytes:b.length,dependencies:[]};return {assetId:id,transparentColor:[0,0,255]};};
 const background=add('lt1973-wide-background',image,'.png'),dial=add('lt1973-exact-dial',dialFace(radius),'.svg');
 const [lw,lh]=candidate.doorLamp.size;
 const door=add('lt1973-door-closed',Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lw}" height="${lh}"><rect x="1" y="1" width="${lw-2}" height="${lh-2}" rx="4" fill="#9ff888" stroke="#c9ffb5"/><text x="${lw/2}" y="${lh/2}" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="${Math.min(lh*.32,lw*.12)}" fill="#102011">DOORS CLOSED</text></svg>`),'.svg');
 needle.position=center;needle.radius=radius*.88;needle.layer=9;lamp.position=candidate.doorLamp.position;lamp.image=door;
 panel.cab={...panel.cab,limitations:panel.cab.limitations.filter((s:string)=>!s.startsWith('Source panel artwork uses a browser width-fit')),viewport:{width,height},...(candidate.fit?{fit:candidate.fit}:{}),sourcePanel:candidate.sourcePanel,elements:[{type:'image',id:'background',image:background,position:[0,0],layer:-1000},{type:'image',id:'exact-dial-face',image:dial,position:[center[0]-radius,center[1]-radius],layer:0},lamp,needle]};
 train.definition.id=variant;train.definition.name='London Underground 1973 Stock · Remastered cab';
 const vp=prefix+'variants/'+variant+'/',trainUrl=put(vp+'train.json',json(rewrite(train))),panelUrl=put(vp+'panel.json',json(panel));
 for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url=`/content/trains/lt1973/variants/train-lt1973/${name}`;if(pins.has(url))put(vp+name,checked(url));}
 const catalog=JSON.parse(readFileSync(path.join(publicRoot,'content/catalog.json'),'utf8')) as ContentLibrary,original=catalog.trains.find(t=>t.id==='train-lt1973')??(JSON.parse(read('/content/catalog.json').toString()) as ContentLibrary).trains.find(t=>t.id==='train-lt1973');if(!original)throw Error('Missing LT1973 source catalog entry');
 let accepted:Buffer|undefined;const approvalPath=path.join(publicRoot,prefix,'approval.json');
 if(existsSync(approvalPath)){const b=readFileSync(approvalPath),live=JSON.parse(readFileSync(path.join(publicRoot,prefix,'manifest.json'),'utf8')),pin=live.files.find((p:any)=>p.url===prefix+'approval.json');if(!pin||pin.sha256!==sha(b)||pin.bytes!==b.length)throw Error('Changed LT1973 acceptance evidence');const a=JSON.parse(b.toString());if(a.reviewStatus==='accepted'&&a.candidateSha256===sha(json(candidate)))accepted=b;}
 const item={...original,id:variant,title:train.definition.name,manifestUrl:prefix+'manifest.json',familyId:family,baseFamilyId:'lt1973',edition:'remastered' as const,remasterOfTrainIds:['train-lt1973'],presentation:{...original.presentation,badge:accepted?'Cab remaster':'Cab remaster · candidate',remasterNote:'Widescreen lowered console · source handling and recordings'}};
 catalog.trains=[...catalog.trains.filter(t=>t.id!==variant),item];
 const expanded=withCompatibleRemasteredTrains(catalog),inherited=expanded.launches.filter(l=>l.trainId===variant),expected=catalog.launches.filter(l=>l.trainId==='train-lt1973'||l.trainId===variant);
 for(const launch of expected)if(!inherited.some(l=>l.routeId===launch.routeId&&l.trainManifestUrl===item.manifestUrl))throw Error('Lost inherited route pairing '+launch.id);
 const note=`# LT1973 widescreen cab candidate\n\nOriginal family/configuration: lt1973 / train-lt1973. Separate family/configuration: ${family} / ${variant}.\n\nOnly the panel presentation changes: saved transparent ${width} × ${height} cab artwork with lowered console, directly authored exact 0–100 km/h dial, original live speed needle texture/origin and original door-closed subject. Source sweep −130° to 120°. Generated art is not trusted for instrument markings. All original handling, formation, motor tables, recordings and exterior dependencies are retained in this self-contained family. All route data and original family remain unchanged.\n\nCompatibility: remasterOfTrainIds = [train-lt1973]; ${expected.length} inherited original pairings resolve through standard derived library launch IDs.\n\nSource manifest SHA-256: ${candidate.source.manifestSha256}\nSource panel SHA-256: ${candidate.source.panelSha256}\nSource train SHA-256: ${candidate.source.trainSha256}\nSaved artwork SHA-256: ${candidate.image.sha256}\n\nReview status: awaiting-user-review. Source references, tool/prompt provenance and candidate mapping are retained in candidate.json. ${candidate.provenance.runtimeReview?'Runtime visual/driving review recorded in candidate provenance; user review pending.':'Browser review and user approval remain pending.'} Evidence: reference-content/evidence/lt1973-remaster/. Native ATS/rain/wiper, fixed daytime artwork and source needle damping limitations remain inherited; the cab is an interpreted remaster, not surveyed hardware. Next step: matched original/remastered browser driving and visual review.\n`;
 const acceptedNote=accepted?'\n## Accepted replacement and original retirement\n\nReview status: accepted for this exact saved candidate. Arthur accepted its appearance and requested the remastered 1973 Stock as the sole player offering on 25 October 2026. Earlier pending-review text describes the preceding checkpoint. Original package/source evidence is privately archived; later changed candidates require their own review.\n':'';
 put(prefix+'REMASTER.md',Buffer.from(note+acceptedNote));put(vp+'REMASTER.md',Buffer.from(note+acceptedNote));put(prefix+'candidate.json',json(candidate));if(accepted)put(prefix+'approval.json',accepted);
 for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const url='/content/trains/lt1973/'+name;if(pins.has(url))put(prefix+name,checked(url));}
 const evidence=Object.fromEntries(['IMPORT-REPORT.md','IMPORT-REPORT.json','REMASTER.md'].filter(name=>output.has(vp+name)).map(name=>[name,vp+name]));if(accepted)evidence['approval.json']=prefix+'approval.json';
 const variants={[variant]:{...input,id:variant,title:train.definition.name,trainUrl,panelUrl,assets,evidence,provenance:{...input.provenance,sourceFamily:'lt1973',sourceVariant:'train-lt1973',sourcePanelSha256:candidate.source.panelSha256,sourceTrainSha256:candidate.source.trainSha256}}};
 const files=[...output].map(([url,b])=>({url,bytes:b.length,sha256:sha(b)})).sort((a,b)=>a.url.localeCompare(b.url)),manifest={...source,id:family,title:train.definition.name,baseFamilyId:'lt1973',edition:'remastered',variants,files,buildId:sha(json({variants,files})).slice(0,24)};
 const parent=path.resolve('reference-content/lt1973-publication');mkdirSync(parent,{recursive:true});const overlay=mkdtempSync(path.join(parent,'overlay-'));
 for(const [url,b]of output){const file=path.join(overlay,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);}writeFileSync(path.join(overlay,prefix,'manifest.json'),json(manifest));
 return {overlay,catalog,manifest,snapshot,report:{buildId:manifest.buildId,originalPairings:expected.length,compatiblePairings:inherited.length,familyBytes:files.reduce((n,f)=>n+f.bytes,0),reviewStatus:accepted?'accepted':candidate.reviewStatus}};
}
/** Validate the saved bytes and runtime closure, not merely the in-memory build result. */
export function verifyLT1973Overlay(built:ReturnType<typeof buildLT1973Overlay>) {
 const saved=readFileSync(path.join(built.overlay,prefix,'manifest.json'));
 if(sha(saved)!==sha(json(built.manifest)))throw Error('Saved LT1973 manifest changed after build');
 const catalogPath=path.join(built.overlay,'content/catalog.json'),previous=existsSync(catalogPath)?readFileSync(catalogPath):undefined;
 const item=built.catalog.trains.find(t=>t.id===variant);if(!item||item.manifestUrl!==prefix+'manifest.json')throw Error('Missing remastered catalog owner');
 try{writeFileSync(catalogPath,json({...built.catalog,routes:[],trains:[item],launches:[]}));return verifyCanonicalContent(built.overlay);}
 finally{if(previous)writeFileSync(catalogPath,previous);else rmSync(catalogPath,{force:true});}
}
/** Explicit activation only; merge the current catalog and reject concurrent owner/catalog changes. */
export function activateLT1973Overlay(built:ReturnType<typeof buildLT1973Overlay>,publicRoot=path.resolve('public')) {
 verifyLT1973Overlay(built);
 if(JSON.stringify(liveSnapshot(publicRoot))!==JSON.stringify(built.snapshot))throw Error('Live content changed; rebuild/reconcile LT1973 overlay before activation');
 const destination=path.join(publicRoot,prefix.replace(/\/$/,'')),source=path.join(built.overlay,prefix),parent=path.resolve('reference-content/lt1973-publication');
 const backup=mkdtempSync(path.join(parent,'backup-'));cpSync(path.join(publicRoot,'content/catalog.json'),path.join(backup,'catalog.json'));
 if(existsSync(destination))cpSync(destination,path.join(backup,family),{recursive:true});
 const staged=destination+'.next';if(existsSync(staged))throw Error('Existing LT1973 staged activation');cpSync(source,staged,{recursive:true});
 try{if(existsSync(destination))rmSync(destination,{recursive:true});renameSync(staged,destination);writeFileSync(path.join(publicRoot,'content/catalog.json'),json(built.catalog));}catch(error){rmSync(destination,{recursive:true,force:true});if(existsSync(path.join(backup,family)))cpSync(path.join(backup,family),destination,{recursive:true});cpSync(path.join(backup,'catalog.json'),path.join(publicRoot,'content/catalog.json'));throw error;}
 writeFileSync(path.join(backup,'activation.json'),json({family,sourceSnapshot:built.snapshot,report:built.report}));return {backup,...built.report};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const built=buildLT1973Overlay();console.log(JSON.stringify(process.argv.includes('--activate')?activateLT1973Overlay(built):{overlay:built.overlay,...built.report},null,2));}
