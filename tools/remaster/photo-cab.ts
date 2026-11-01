/** Source-pinned photographic cab authoring and saved-only sibling publication. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,symlinkSync,cpSync,renameSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,localRead,pinnedRead} from '../content/saved-inputs';
import {sharp} from '../f-remaster/surfaces';
import {dialFace,needleImage,doorLamp} from '../c341-remaster/art';
import {verifyCanonicalContent} from '../content/verify';
import {withCompatibleRemasteredTrains} from '../../src/content/library';
import type {CabPrimitive,CabImage,NormalizedCab} from '../../src/content/cab';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
export interface PhotoCabPlan {
 schemaVersion:1;sourceFamily:string;targetFamily:string;sourceManifestSha256:string;title:string;
 image:{file:string;sha256:string;width:number;height:number};generation:{file:string;sha256:string};
 variants:{sourceId:string;id:string;title:string}[];
 speed:{center:[number,number];radius:number;maximum:number;angleDegrees:number};
 pressure:{center:[number,number];radius:number;maximum:number;angleDegrees:number};
 doors:{position:[number,number];size:[number,number]};principalPoint:[number,number];limitations:string;
}
export async function authorPhotoCab(root:string,planFile:string,destination:string){
 root=path.resolve(root);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh candidate');
 const planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString())as PhotoCabPlan;
 for(const family of [p.sourceFamily,p.targetFamily])assert(/^[a-z0-9][a-z0-9_-]*$/.test(family));assert.notEqual(p.sourceFamily,p.targetFamily);
 const sp=`/content/trains/${p.sourceFamily}/`,prefix=`/content/trains/${p.targetFamily}/`,sb=readFileSync(path.join(root,sp,'manifest.json')),source=JSON.parse(sb.toString());assert.equal(sha256(sb),p.sourceManifestSha256);
 const image=readFileSync(p.image.file),generation=readFileSync(p.generation.file);assert.equal(sha256(image),p.image.sha256);assert.equal(sha256(generation),p.generation.sha256);
 const raw=await sharp(image).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert.equal(raw.info.width,p.image.width);assert.equal(raw.info.height,p.image.height);
 let transparent=0;for(let i=3;i<raw.data.length;i+=4)if(raw.data[i]<16)transparent++;assert(transparent/(p.image.width*p.image.height)>.5,'Cab windshield must be transparent');
 const pins=new Map<string,any>(source.files.map((f:any)=>[f.url,f])),outputs=new Map<string,Buffer>();
 const checked=(url:string)=>{assert(url.startsWith(sp));const b=localRead(path.join(root,sp),url.slice(sp.length)),pin=pins.get(url);assert(pin&&pin.sha256===sha256(b)&&pin.bytes===b.length,'Changed source resource '+url);return b;};
 const put=(url:string,b:Buffer)=>{outputs.set(url,b);return url;},asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b),memo=new Map<string,string>(),active=new Set<string>();
 function copy(url:string):string{if(memo.has(url))return memo.get(url)!;assert(!active.has(url),'Cyclic resource');active.add(url);let b=checked(url);if(/\.(json|gltf)$/.test(url))b=json(rewrite(JSON.parse(b.toString()),url));const next=asset(b,path.extname(url));memo.set(url,next);active.delete(url);return next;}
 function rewrite(v:any,base?:string,key?:string):any{
  if(typeof v==='string'){if(v.startsWith(sp))return copy(v);if(key==='uri'&&base&&!v.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),v));return v;}
  if(Array.isArray(v))return v.map(x=>rewrite(x,base));if(v&&typeof v==='object'){
   const o=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['sources','provenance'].includes(k)?x:rewrite(x,base,k)]));if(o.url&&outputs.has(o.url as string)&&'sha256'in o){const b=outputs.get(o.url as string)!;Object.assign(o,{sha256:sha256(b),bytes:b.length});}return o;
  }return v;
 }
 const variants:Record<string,any>={};
 for(const mapping of p.variants){
  const v=source.variants[mapping.sourceId];assert(v,'Missing source configuration');const train=JSON.parse(checked(v.trainUrl).toString()),panel=JSON.parse(checked(v.panelUrl).toString()),assets=rewrite(v.assets);
  const add=(id:string,b:Buffer,ext:string):CabImage=>{assets[id]={id,kind:'texture',url:asset(b,ext),sourcePath:`Remaster/${p.targetFamily}/${id}${ext}`,sourceSha256:sha256(b),bytes:b.length,dependencies:[]};return{assetId:id,transparentColor:[0,0,255]};};
  const bg=add('photo-background',image,'.png'),needle=add('exact-needle',needleImage(),'.svg');
  const elements:CabPrimitive[]=[{type:'image',id:'background',image:bg,position:[0,0],layer:-1000}];
  for(const [name,dial,step,unit,divisor]of [['speed',p.speed,10,'km/h',1],['pressure',p.pressure,100,'bar',100]]as const){
   const face=add(name+'-face',dialFace(dial.radius,dial.maximum,dial.angleDegrees,step,unit,divisor),'.svg');elements.push({type:'image',id:name+'-face',image:face,position:[dial.center[0]-dial.radius,dial.center[1]-dial.radius],layer:0});
  }
  for(const [id,dial,subject,color]of [['speed-needle',p.speed,{kind:'speed',unit:'km/h'},[240,237,218]],['reservoir-needle',p.pressure,{kind:'pressure',circuit:'main-reservoir'},[244,216,84]],['cylinder-needle',p.pressure,{kind:'pressure',circuit:'brake-cylinder'},[228,87,61]]]as const){elements.push({type:'needle',id,image:needle,position:[...dial.center],layer:3,subject,origin:[8,80],radius:dial.radius*.86,minimum:0,maximum:dial.maximum,initialRadians:(dial.angleDegrees-180)*Math.PI/180,finalRadians:(180-dial.angleDegrees)*Math.PI/180,color:[...color]});}
  const closed=add('doors-closed',doorLamp(...p.doors.size,true),'.svg'),open=add('doors-open',doorLamp(...p.doors.size,false),'.svg');
  elements.push({type:'lamp',id:'doors-closed',image:closed,position:p.doors.position,layer:3,subject:{kind:'doors',state:'closed'}},{type:'lamp',id:'doors-left-open',image:open,position:p.doors.position,layer:3,subject:{kind:'doors',state:'left-open'}},{type:'lamp',id:'doors-right-open',image:open,position:p.doors.position,layer:3,subject:{kind:'doors',state:'right-open'}});
  const {width,height}=p.image,cab:NormalizedCab={schemaVersion:1,viewport:{width,height},projection:'width-bottom',fit:'width-bottom',sourcePanel:{resolution:width,center:p.principalPoint,origin:p.principalPoint,bounds:{left:0,right:width,top:0,bottom:height}},elements,limitations:[p.limitations]};
  // The new normalized display replaces the source animated presentation only in this sibling.
  delete panel.animatedCab;panel.cab=cab;train.definition.id=mapping.id;train.definition.name=mapping.title;
  const vp=prefix+`variants/${mapping.id}/`,evidence:Record<string,string>={};for(const [name,url]of Object.entries(v.evidence??{})as [string,string][])evidence[name]=put(vp+name,checked(url));
  const note=`# ${mapping.title}\n\nSource: ${p.sourceFamily}/${mapping.sourceId}. Sibling: ${p.targetFamily}/${mapping.id}. Exact compatibility: remasterOfTrainIds = [${mapping.sourceId}].\n\nSaved photographic cab artwork with a transparent forward opening (${(transparent/(width*height)*100).toFixed(1)}% of the image), lower desk and exact separately authored speed, main-reservoir/brake-cylinder and door-state displays. Handling, formation, exterior assets, source recordings and route data remain unchanged. This is an interpreted cab composition, not a surveyed reconstruction. The original remains available.\n\n${p.limitations}\n\nStatus: awaiting runtime and user visual review. Candidate source/output pins and generation provenance: candidate.json and generation.json. Saved bytes are authoritative; packaging does not generate artwork.\n`;
  evidence['REMASTER.md']=put(vp+'REMASTER.md',Buffer.from(note));evidence['approval.json']=prefix+'approval.json';evidence['candidate.json']=prefix+'candidate.json';
  const {cabDeliveryManifestUrl:previousSavedCab,...sourceVariant}=v;
  variants[mapping.id]={...sourceVariant,id:mapping.id,title:mapping.title,trainUrl:put(vp+'train.json',json(train)),panelUrl:put(vp+'panel.json',json(panel)),assets,evidence,presentation:{...v.presentation,cabKind:'source',cameraPitchRadians:0},provenance:{...v.provenance,sourceVariantId:mapping.sourceId,sourceManifestSha256:sha256(sb)}};
 }
 const provenance={schemaVersion:1,sourceFamily:p.sourceFamily,targetFamily:p.targetFamily,sourceManifestSha256:sha256(sb),planSha256:sha256(planBytes),plan:p,toolSha256:sha256(readFileSync(new URL('./photo-cab.ts',import.meta.url))),sharpVersion:sharp.versions.sharp,transparentFraction:transparent/(p.image.width*p.image.height)};
 put(prefix+'candidate.json',json({schemaVersion:1,provenance}));put(prefix+'generation.json',json({schemaVersion:1,provenance:JSON.parse(generation.toString())}));put(prefix+'approval.json',json({schemaVersion:1,status:'awaiting-runtime-and-user-review',candidateSha256:sha256(json(provenance))}));
 put(prefix+'REMASTER.md',Buffer.from(`# ${p.title}\n\nSaved source-bound photographic cab siblings. Each variant retains its exact source configuration's route compatibility. See per-variant REMASTER.md. Awaiting user review.\n`));
 const files=[...outputs].map(([url,b])=>({url,sha256:sha256(b),bytes:b.length})).sort((a,b)=>a.url.localeCompare(b.url)),manifest={...source,id:p.targetFamily,title:p.title,baseFamilyId:source.baseFamilyId??source.id,edition:'remastered',variants,files,buildId:sha256(json({variants,files})).slice(0,24)};
 put(prefix+'manifest.json',json(manifest));for(const [url,b]of outputs){const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);}
 writeFileSync(path.join(destination,'candidate.json'),json({...provenance,mappings:p.variants,manifestSha256:sha256(json(manifest)),outputs:[...outputs].map(([url,b])=>({url,sha256:sha256(b),bytes:b.length}))}));
 assert.equal(sha256(readFileSync(path.join(root,sp,'manifest.json'))),sha256(sb),'Source changed during authoring');return{destination,family:p.targetFamily,variants:p.variants.length,files:files.length};
}
export function stagePhotoCab(candidate:string,work:string,root='public'){
 candidate=path.resolve(candidate);work=path.resolve(work);root=path.resolve(root);assert(!existsSync(work),'Use a fresh stage');const r=parse(path.join(candidate,'candidate.json')),prefix=`/content/trains/${r.targetFamily}/`,sp=`/content/trains/${r.sourceFamily}/`;
 for(const f of [r.sourceFamily,r.targetFamily])assert(/^[a-z0-9][a-z0-9_-]*$/.test(f),'Invalid family');
 const sb=readFileSync(path.join(root,sp,'manifest.json'));assert.equal(sha256(sb),r.sourceManifestSha256,'Source owner changed');const source=JSON.parse(sb.toString()),catalogBytes=readFileSync(path.join(root,'content/catalog.json')),catalog=JSON.parse(catalogBytes.toString()),stage=path.join(work,'public');
 mkdirSync(path.join(stage,'content/trains'),{recursive:true});for(const e of readdirSync(path.join(root,'content'),{withFileTypes:true}))if(!['trains','catalog.json'].includes(e.name))symlinkSync(path.join(root,'content',e.name),path.join(stage,'content',e.name));for(const e of readdirSync(path.join(root,'content/trains'),{withFileTypes:true}))if(e.name!==r.targetFamily)symlinkSync(path.join(root,'content/trains',e.name),path.join(stage,'content/trains',e.name));
 const urls=new Set<string>();for(const pin of r.outputs){assert(pin.url.startsWith(prefix)&&!urls.has(pin.url),'Unsafe or duplicate output');urls.add(pin.url);const b=pinnedRead(path.join(candidate,'public'),pin.url.slice(1),pin),f=path.join(stage,pin.url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);}
 const mb=readFileSync(path.join(stage,prefix,'manifest.json'));assert.equal(sha256(mb),r.manifestSha256);const m=JSON.parse(mb.toString());assert.equal(m.id,r.targetFamily);assert.equal(m.kind,'train');assert.equal(m.edition,'remastered');assert.equal(Object.keys(m.variants).length,r.mappings.length);
 for(const mapping of r.mappings){
  const a=source.variants[mapping.sourceId],b=m.variants[mapping.id];assert(a&&b,'Missing source or sibling');const original=parse(path.join(root,a.trainUrl)),next=parse(path.join(stage,b.trainUrl));next.definition.id=original.definition.id;next.definition.name=original.definition.name;assert.deepEqual(next,original,'Changed handling or recordings');
  for(const [id,asset]of Object.entries(a.assets)as [string,any][]){const na=b.assets[id];assert(na,'Lost source asset');assert.equal(na.sourceSha256,asset.sourceSha256);if(!['mesh'].includes(asset.kind))assert.equal(sha256(readFileSync(path.join(stage,na.url))),sha256(readFileSync(path.join(root,asset.url))),'Changed source media');}
  const item=catalog.trains.find((t:any)=>t.id===mapping.sourceId);assert(item,'Missing source selection');catalog.trains=catalog.trains.filter((t:any)=>t.id!==mapping.id);catalog.trains.push({...item,id:mapping.id,title:b.title,manifestUrl:prefix+'manifest.json',familyId:r.targetFamily,baseFamilyId:r.sourceFamily,edition:'remastered',remasterOfTrainIds:[mapping.sourceId],presentation:{...item.presentation,remasterNote:'Photographic cab; source handling and recordings'}});
 }
 const expanded=withCompatibleRemasteredTrains(catalog),pairings=[];for(const map of r.mappings)for(const l of catalog.launches.filter((l:any)=>l.trainId===map.sourceId)){assert(expanded.launches.some(l2=>l2.routeId===l.routeId&&l2.trainId===map.id),'Lost train pairing');pairings.push({sourceLaunch:l.id,routeId:l.routeId,trainId:map.id});}
 writeFileSync(path.join(stage,'content/catalog.json'),json(catalog));const target=path.join(root,prefix,'manifest.json'),record={candidate,root,stage,sourceFamily:r.sourceFamily,targetFamily:r.targetFamily,sourceManifestSha256:sha256(sb),catalogSha256:sha256(catalogBytes),targetManifestSha256:existsSync(target)?sha256(readFileSync(target)):null,stagedManifestSha256:sha256(mb),stagedCatalogSha256:sha256(json(catalog)),pairings,verification:verifyCanonicalContent(stage)};writeFileSync(path.join(work,'staging.json'),json(record));return record;
}
export function activatePhotoCab(work:string){
 work=path.resolve(work);const r=parse(path.join(work,'staging.json')),prefix=`/content/trains/${r.targetFamily}/`,target=path.join(r.root,prefix),manifest=path.join(target,'manifest.json');
 const guard=()=>{assert.equal(sha256(readFileSync(path.join(r.root,'content/catalog.json'))),r.catalogSha256,'Catalog changed; restage');assert.equal(sha256(readFileSync(path.join(r.root,`/content/trains/${r.sourceFamily}/manifest.json`))),r.sourceManifestSha256,'Source changed');assert.equal(existsSync(manifest)?sha256(readFileSync(manifest)):null,r.targetManifestSha256,'Target changed');assert.equal(sha256(readFileSync(path.join(r.stage,prefix,'manifest.json'))),r.stagedManifestSha256);assert.equal(sha256(readFileSync(path.join(r.stage,'content/catalog.json'))),r.stagedCatalogSha256);};
 guard();const verification=verifyCanonicalContent(r.stage),backup=path.join(work,'original-public/content');mkdirSync(path.join(backup,'trains'),{recursive:true});cpSync(path.join(r.root,'content/catalog.json'),path.join(backup,'catalog.json'));guard();const existed=existsSync(target);if(existed)renameSync(target,path.join(backup,'trains',r.targetFamily));
 try{renameSync(path.join(r.stage,prefix),target);const temp=path.join(r.root,'content/catalog.photo-cab.tmp');writeFileSync(temp,readFileSync(path.join(r.stage,'content/catalog.json')));renameSync(temp,path.join(r.root,'content/catalog.json'));}catch(e){if(existsSync(target))renameSync(target,path.join(work,'failed-target'));if(existed)renameSync(path.join(backup,'trains',r.targetFamily),target);throw e;}
 const result={status:'active-awaiting-user-review',family:r.targetFamily,verification,backup};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [cmd,a,b,c]=process.argv.slice(2);if(cmd==='author')console.log(JSON.stringify(await authorPhotoCab(a,b,c)));else if(cmd==='stage')console.log(JSON.stringify(stagePhotoCab(a,b,c)));else if(cmd==='activate')console.log(JSON.stringify(activatePhotoCab(a)));else throw Error('Use author <public-root> <plan> <fresh-candidate> | stage <candidate> <fresh-work> [public-root] | activate <work>');}
