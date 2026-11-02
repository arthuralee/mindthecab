/** Explicit, source-pinned offline material authoring. Publication only consumes saved outputs. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sharp} from '../f-remaster/surfaces';
import {sha256,localRead,pinnedRead} from '../content/saved-inputs';
import {withAtlasAlpha} from './textureAlpha';

const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
/** Keep inherited JSON evidence exact/recoverable without presenting old owner URLs as runtime dependencies. */
export function archiveInheritedEvidence(bytes:Buffer,targetPrefix:string){
 const document=JSON.parse(bytes.toString());
 const external=(v:any):boolean=>typeof v==='string'?v.startsWith('/content/')&&!v.startsWith(targetPrefix):Array.isArray(v)?v.some(external):v&&typeof v==='object'?Object.entries(v).some(([k,x])=>!['sources','provenance'].includes(k)&&external(x)):false;
 return external(document)?json({schemaVersion:1,provenance:{inheritedEvidenceSha256:sha256(bytes),originalBytesBase64:bytes.toString('base64'),document}}):bytes;
}
export interface MaterialTreatment {
 sourceUrl:string;sourceSha256:string;recipe:'concrete'|'aggregate'|'ribs'|'mosaic'|'perforated';
 color:[number,number,number];width:number;height:number;columns?:number;rows?:number;
 preserveBorders?:number;preserveDarkPixels?:number;orientation?:'vertical'|'horizontal';reason:string;
}
export interface RouteMaterialPlan {
 schemaVersion:1;sourceFamily:string;targetFamily:string;sourceManifestSha256:string;
 title:string;description:string;limitations:string;dependencyPreflight:{file:string;sha256:string};
 textures:MaterialTreatment[];
 variantIdSuffix?:string;variantTitleSuffix?:string;
}
const noise=(x:number,y:number,seed=0)=>{let n=Math.imul(x+seed*937,374761393)^Math.imul(y+seed*233,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
const clamp=(v:number)=>Math.max(0,Math.min(255,Math.round(v)));
export function materialCacheKey(t:MaterialTreatment,version='source-materials-v1'){
 const keys=['sourceSha256','recipe','color','width','height','columns','rows','preserveBorders','preserveDarkPixels','orientation'];
 return sha256(json({version,recipe:Object.fromEntries(keys.map(k=>[k,(t as any)[k]]))}));
}
export async function authorMaterial(source:Buffer,t:MaterialTreatment){
 assert(['concrete','aggregate','ribs','mosaic','perforated'].includes(t.recipe),'Unknown material recipe');
 assert([t.width,t.height].every(n=>Number.isSafeInteger(n)&&n>=16&&n<=1024),'Invalid material dimensions');
 assert(t.color.length===3&&t.color.every(n=>Number.isFinite(n)&&n>=0&&n<=255),'Invalid color');
 const w=t.width,h=t.height,raw=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const sw=raw.info.width,sh=raw.info.height,alpha=Buffer.alloc(sw*sh);
 for(let i=0;i<alpha.length;i++)alpha[i]=raw.data[i*4+3];
 const rgb=Buffer.alloc(w*h*3),border=t.preserveBorders??0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,grain=(noise(x,y,9)-.5),broad=Math.sin(u*2*Math.PI)*Math.sin(v*2*Math.PI);
  let light=0;
  if(t.recipe==='concrete')light=grain*5+broad*3+(noise(Math.floor(x/8),Math.floor(y/8),4)-.5)*3;
  if(t.recipe==='aggregate'){
   const size=10,cx=Math.floor(x/size),cy=Math.floor(y/size);let first=Infinity,second=Infinity,stone=0;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const xx=cx+i,yy=cy+j,wx=(xx+256)%256,wy=(yy+256)%256;
    const dx=x/size-xx-noise(wx,wy,3),dy=y/size-yy-noise(wx,wy,7),d=dx*dx+dy*dy;
    if(d<first){second=first;first=d;stone=noise(wx,wy,5)*18-9+(dx-dy)*4;}else if(d<second)second=d;
   }
   light=second-first<.055?-17:stone+grain*5;
  }
  if(t.recipe==='ribs'){
   const phase=((t.orientation==='vertical'?u:v)*(t.rows??8))%1;
   light=phase<.08?-20:phase<.13?12:Math.sin(phase*Math.PI)*5+grain*2;
  }
  if(t.recipe==='mosaic'){
   const xx=u*(t.columns??16),yy=v*(t.rows??16),edge=Math.min(xx%1,1-xx%1,yy%1,1-yy%1);
   light=edge<.035?-20:edge<.07?6:(noise(Math.floor(xx),Math.floor(yy),13)-.5)*5+grain*1.5;
  }
  if(t.recipe==='perforated'){
   const dx=(u*(t.columns??64))%1-.5,dy=(v*(t.rows??16))%1-.5,d=Math.hypot(dx,dy);
   light=d<.18?-85:d<.24?7:grain*2;
  }
  const si=(Math.min(sh-1,Math.floor(v*sh))*sw+Math.min(sw-1,Math.floor(u*sw)))*4;
  const protectedPixel=!!(border&&(v<border||v>1-border))||t.preserveDarkPixels!==undefined&&Math.max(raw.data[si],raw.data[si+1],raw.data[si+2])<=t.preserveDarkPixels;
  for(let c=0;c<3;c++)rgb[(y*w+x)*3+c]=protectedPixel?raw.data[si+c]:clamp(t.color[c]+light);
 }
 return sharp(withAtlasAlpha(rgb,w,h,alpha,sw,sh),{raw:{width:w,height:h,channels:4}}).png().toBuffer() as Promise<Buffer>;
}

export async function authorRouteMaterials(publicRoot:string,planFile:string,destination:string,textureCache?:string){
 const root=path.resolve(publicRoot),out=path.resolve(destination),planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString()) as RouteMaterialPlan;
 assert(!existsSync(out),'Use a fresh candidate directory');assert.equal(p.schemaVersion,1);
 for(const f of [p.sourceFamily,p.targetFamily])assert(/^[a-z0-9][a-z0-9_-]*$/.test(f),'Unsafe family');
 assert.notEqual(p.sourceFamily,p.targetFamily);
 assert(p.variantIdSuffix===undefined||/^-[a-z0-9][a-z0-9_-]*$/.test(p.variantIdSuffix),'Unsafe variant suffix');
 const auditBytes=readFileSync(p.dependencyPreflight.file);assert.equal(sha256(auditBytes),p.dependencyPreflight.sha256,'Changed dependency preflight');
 const audit=JSON.parse(auditBytes.toString());
 const sourcePrefix=`/content/routes/${p.sourceFamily}/`,prefix=`/content/routes/${p.targetFamily}/`;
 const sourceBytes=readFileSync(path.join(root,sourcePrefix,'manifest.json'));assert.equal(sha256(sourceBytes),p.sourceManifestSha256,'Changed source owner');
 const source=JSON.parse(sourceBytes.toString()),pins=new Map<string,any>(source.files.map((f:any)=>[f.url,f]));
 for(const id of Object.keys(source.variants))assert(!audit.findings.some((r:any)=>r.routeId===id&&r.reconversionRequired),'Resolve source dependency blockers before authoring '+id);
 const read=(url:string)=>{assert(url.startsWith(sourcePrefix),'Source dependency escaped owner');const b=localRead(path.join(root,sourcePrefix),url.slice(sourcePrefix.length)),pin=pins.get(url);assert(pin&&sha256(b)===pin.sha256&&b.length===pin.bytes,'Changed source pin '+url);return b;};
 const outputs=new Map<string,any>();
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(out,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const images=new Map<string,string>(),mappings:any[]=[];
 const cached=textureCache?JSON.parse(readFileSync(path.join(textureCache,'candidate.json'),'utf8')):undefined;
 if(cached){assert.equal(cached.toolVersion,'source-materials-v1','Changed material recipe version');assert(Array.isArray(cached.textures),'Missing cached material mappings');}
 for(const t of p.textures){assert(!images.has(t.sourceUrl),'Duplicate material target');const b=read(t.sourceUrl);assert.equal(sha256(b),t.sourceSha256);
  const cacheKey=materialCacheKey(t),matches=cached?.textures.filter((x:any)=>materialCacheKey(x)===cacheKey)??[];assert(new Set(matches.map((x:any)=>x.outputSha256)).size<=1,'Ambiguous saved material cache');const prior=matches[0];
  const next=prior?pinnedRead(path.join(textureCache!,'public'),prior.outputUrl.slice(1),{sha256:prior.outputSha256,bytes:prior.outputBytes}):await authorMaterial(b,t),url=asset(next,'.png');images.set(t.sourceUrl,url);mappings.push({...t,cacheKey,outputUrl:url,outputSha256:sha256(next),outputBytes:next.length,alpha:'Entire normalized source envelope retained',...(prior?{cachedFrom:path.resolve(textureCache!)}:{})});}
 const memo=new Map<string,string>(),active=new Set<string>(),meshMappings:any[]=[];
 function copy(url:string):string{
  if(memo.has(url))return memo.get(url)!;assert(!active.has(url),'Cyclic source resource');active.add(url);
  let b=read(url);
  if(images.has(url)){active.delete(url);memo.set(url,images.get(url)!);return images.get(url)!;}
  if(url.endsWith('.gltf')){
   const g=JSON.parse(b.toString()),affected=(g.images??[]).some((i:any)=>images.has(path.posix.resolve(path.posix.dirname(url),i.uri)));
   for(const r of [...(g.buffers??[]),...(g.images??[])])if(!r.uri.startsWith('data:'))r.uri=copy(path.posix.resolve(path.posix.dirname(url),r.uri));
   b=json(g);if(affected)meshMappings.push({sourceUrl:url,sourceSha256:sha256(read(url)),outputSha256:sha256(b)});
  }else if(url.endsWith('.json'))b=json(rewrite(JSON.parse(b.toString()),url));
  const next=asset(b,path.posix.extname(url));memo.set(url,next);active.delete(url);return next;
 }
 function rewrite(value:any,base?:string,key?:string):any{
  if(typeof value==='string'){if(value.startsWith(sourcePrefix))return copy(value);if(key==='uri'&&base&&!value.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),value));return value;}
  if(Array.isArray(value))return value.map(v=>rewrite(v,base));
  if(value&&typeof value==='object'){
   const o=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance'].includes(k)?v:rewrite(v,base,k)]));
   if(typeof o.url==='string'&&outputs.has(o.url)&&'sha256'in o)Object.assign(o,{sha256:outputs.get(o.url).sha256,bytes:outputs.get(o.url).bytes});return o;
  }return value;
 }
 const variants:Record<string,any>={},coverage:any[]=[];
 for(const [sourceId,v]of Object.entries(source.variants)as [string,any][]){
  const original=JSON.parse(read(v.serviceUrl).toString()),service=rewrite(original),id=sourceId+(p.variantIdSuffix??'-remastered');
  service.id=id;service.title=original.title+(p.variantTitleSuffix??' [Remastered]');service.route.id=id;service.scenario.id=id;service.scenario.routeId=id;
  for(const [key,a]of Object.entries(service.assets)as [string,any][]){const t=p.textures.find(t=>t.sourceUrl===original.assets[key].url);if(t){a.width=t.width;a.height=t.height;}const pin=outputs.get(a.url);if(pin){a.bytes=pin.bytes;if('sha256'in a)a.sha256=pin.sha256;}}
  assert.deepEqual(service.placements,original.placements);for(const key of Object.keys(original).filter(k=>!['id','title','route','scenario','assets'].includes(k)))assert.deepEqual(service[key],original[key]);
  const vp=prefix+`variants/${id}/`,evidence:Record<string,string>={};for(const [name,url]of Object.entries(v.evidence??{})as [string,string][]){const original=read(url);evidence[name]=put(vp+name,name.endsWith('.json')&&!name.startsWith('IMPORT-REPORT')?archiveInheritedEvidence(original,prefix):original);}
  const changed=new Set(meshMappings.map(m=>m.sourceUrl)),summary={sourceId,id,sourceServiceSha256:sha256(read(v.serviceUrl)),placements:original.placements.length,changedPlacements:original.placements.filter((x:any)=>changed.has(original.assets[x.assetId].url)).length,stops:original.serviceStops.length};coverage.push(summary);
  evidence['REMASTER.md']=put(vp+'REMASTER.md',Buffer.from(`# ${p.title}\n\nSource: ${p.sourceFamily}/${sourceId}. Sibling: ${p.targetFamily}/${id}.\n\n${p.description}\n\nFull original extent and ${summary.stops} service stops retained. ${summary.changedPlacements}/${summary.placements} placements use treated mesh materials. Source geometry buffers, UVs, poses, signs, station artwork, train, handling, operations and recordings are unchanged. Material alpha envelopes are retained.\n\nLimitations: ${p.limitations}\n\nStatus: awaiting runtime and user visual review. Exact source/output mappings: MATERIALS.json. Source dependencies: DEPENDENCY-PREFLIGHT.json. Saved output bytes are authoritative; publication does not generate art.\n`));
  evidence['MATERIALS.json']=prefix+'material-evidence/mappings.json';evidence['DEPENDENCY-PREFLIGHT.json']=prefix+'material-evidence/dependencies.json';evidence['approval.json']=prefix+'material-evidence/approval.json';
  variants[id]={...v,id,title:service.title,serviceUrl:put(vp+'service.json',json(service)),evidence,provenance:{...v.provenance,sourceVariantId:sourceId,sourceServiceSha256:summary.sourceServiceSha256}};
 }
 const record={schemaVersion:1,sourceFamily:p.sourceFamily,targetFamily:p.targetFamily,sourceManifestSha256:sha256(sourceBytes),planSha256:sha256(planBytes),toolVersion:'source-materials-v1',authorToolSha256:sha256(readFileSync(new URL('./author-route-materials.ts',import.meta.url))),sharpVersion:sharp.versions.sharp,textures:mappings,meshes:meshMappings,coverage};
 put(prefix+'material-evidence/mappings.json',json({schemaVersion:1,provenance:record}));put(prefix+'material-evidence/dependencies.json',auditBytes);
 put(prefix+'material-evidence/approval.json',json({status:'awaiting-runtime-and-user-review',mappingsSha256:sha256(json(record)),sourceStudyApproval:null}));
 put(prefix+'REMASTER.md',Buffer.from(`# ${p.title}\n\n${p.description}\n\n${p.limitations}\n\nPer-variant REMASTER.md records coverage, source identity and review status. Originals retained. Awaiting user visual acceptance.\n`));
 const files=[...outputs.values()].sort((a,b)=>a.url.localeCompare(b.url)),manifest={...source,id:p.targetFamily,title:p.title,baseFamilyId:source.baseFamilyId??source.id,edition:'remastered',variants,files,buildId:sha256(json({variants,files})).slice(0,24)};
 put(prefix+'manifest.json',json(manifest));writeFileSync(path.join(out,'candidate.json'),json({...record,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]}));
 assert.equal(sha256(readFileSync(path.join(root,sourcePrefix,'manifest.json'))),p.sourceManifestSha256,'Source changed during authoring');
 return {candidate:out,coverage,textures:mappings.length,meshes:meshMappings.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [root,plan,out,cache]=process.argv.slice(2);assert(root&&plan&&out,'Use <public-root> <source-pinned-plan.json> <fresh-candidate> [verified-texture-cache]');console.log(JSON.stringify(await authorRouteMaterials(root,plan,out,cache)));}
