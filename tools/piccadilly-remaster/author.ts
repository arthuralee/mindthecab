/** Explicit offline authoring. Packaging consumes its saved outputs and never runs this file. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sharp} from '../f-remaster/surfaces';
import {sha256,localRead} from '../content/saved-inputs';
import {accessor} from '../remaster/railProfiles';
import {repairCrossedQuads} from '../remaster/crossedQuads';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const noise=(x:number,y:number,seed=1)=>{let n=Math.imul(x+seed*937,374761393)^Math.imul(y+seed*233,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
const clamp=(n:number)=>Math.max(0,Math.min(255,Math.round(n)));
async function material(recipe:string){
 const w=recipe==='iron'?128:512,h=512,b=Buffer.alloc(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let rgb:number[];
  if(recipe==='brick'){
   const row=Math.floor(y/64),u=(x+(row%2)*32)%64,v=y%64,joint=u<2||v<3;
   const variation=noise(Math.floor((x+(row%2)*32)/64),row,4)*14-7,grain=(noise(x,y,9)-.5)*7;
   rgb=(joint?[65,62,55]:[78,70,57]).map((v,c)=>v+variation+grain+(joint?0:Math.sin(y/16+x/29)*2));
  }else if(recipe==='iron'){
   const v=y/h,rib=v>.955||Math.abs(v-.265)<.008||Math.abs(v-.405)<.008||Math.abs(v-.545)<.008||Math.abs(v-.685)<.008||Math.abs(v-.825)<.008;
   const val=(rib?35:25)+(noise(x,y,3)-.5)*2+Math.sin(x/w*Math.PI)*3;
   rgb=[val+1,val,val-1];
  }else if(recipe==='ballast'){
   const u=x/16,v=y/16,cx=Math.floor(u),cy=Math.floor(v);let first=Infinity,second=Infinity,rock=0,shade=0;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const sx=cx+i,sy=cy+j,wx=(sx+32)%32,wy=(sy+32)%32,dx=u-sx-noise(wx,wy,9),dy=v-sy-noise(wx,wy,17),d=dx*dx+dy*dy;
    if(d<first){second=first;first=d;rock=noise(wx,wy,27);shade=(dx-dy)*7;}else if(d<second)second=d;
   }
   const edge=second-first<.055,val=(edge?34:58+rock*34)+(noise(x,y,20)-.5)*10+shade;
   rgb=[val+4,val+2,val];
  }else throw Error('Unknown recipe '+recipe);
  for(let c=0;c<3;c++)b[(y*w+x)*3+c]=clamp(rgb[c]);
 }
 return {bytes:await sharp(b,{raw:{width:w,height:h,channels:3}}).png().toBuffer() as Buffer,width:w,height:h};
}
const [input='public',destination,savedSky]=process.argv.slice(2);assert(destination,'Use <public-root> <fresh-candidate> <saved-sky.png>');
const root=path.resolve(input),out=path.resolve(destination);assert(!existsSync(out),'Use a fresh candidate');mkdirSync(out,{recursive:true});
const planBytes=readFileSync(new URL('./material-plan.json',import.meta.url)),plan=JSON.parse(planBytes.toString());
const sourcePrefix=`/content/routes/${plan.family}/`,prefix=`/content/routes/${plan.targetFamily}/`;
const sourceBytes=readFileSync(path.join(root,sourcePrefix,'manifest.json')),source=JSON.parse(sourceBytes.toString()),pins=new Map<string,any>(source.files.map((p:any)=>[p.url,p]));
const read=(url:string)=>{assert(url.startsWith(sourcePrefix));const b=localRead(path.join(root,sourcePrefix),url.slice(sourcePrefix.length)),p=pins.get(url);assert(p&&p.sha256===sha256(b)&&p.bytes===b.length,'Changed source '+url);return b;};
const outputs=new Map<string,any>(),mappings:any[]=[];
const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(out,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
const asset=(ext:string,b:Buffer)=>put(prefix+'assets/'+sha256(b)+ext,b),images=new Map<string,any>();
for(const treatment of plan.textures){
 const original=read(treatment.sourceUrl);assert.equal(sha256(original),treatment.sourceSha256);
 const saved=treatment.recipe==='sky'?(assert(savedSky,'A saved sky image is required'),readFileSync(savedSky)):undefined;
 const output=saved?{bytes:await sharp(saved).resize(1024,512,{fit:'fill'}).png().toBuffer() as Buffer,width:1024,height:512}:await material(treatment.recipe),url=asset('.png',output.bytes);images.set(treatment.sourceUrl,{...treatment,...output,url});
 mappings.push({...treatment,...(saved?{savedInputPath:path.resolve(savedSky!),savedInputSha256:sha256(saved)}:{}),outputUrl:url,outputSha256:sha256(output.bytes),outputBytes:output.bytes.length,dimensions:[output.width,output.height],originalBytes:original.length});
}
const sourceAssets=new Map<string,any>();for(const v of Object.values(source.variants)as any[])for(const a of Object.values(JSON.parse(read(v.serviceUrl).toString()).assets)as any[])sourceAssets.set(a.url,a);
const copied=new Map<string,string>(),meshMappings:any[]=[];
function copy(url:string):string {
 if(copied.has(url))return copied.get(url)!;
 if(images.has(url)){const result=images.get(url).url;copied.set(url,result);return result;}
 const b=read(url);let bytes=b;
 if(url.endsWith('.gltf')){
  const g=JSON.parse(b.toString()),meta=sourceAssets.get(url),buffers=g.buffers.map((r:any)=>Buffer.from(read(path.posix.resolve(path.posix.dirname(url),r.uri))));
  const repairs=meta?.sourcePath.startsWith(plan.quadRepairSourcePrefix)?repairCrossedQuads(g,buffers):0;
  let uvPrimitives=0;
  for(const mesh of g.meshes??[])for(const p of mesh.primitives){
   const t=g.materials[p.material]?.pbrMetallicRoughness?.baseColorTexture;if(t===undefined)continue;
   const imageUrl=path.posix.resolve(path.posix.dirname(url),g.images[g.textures[t.index].source].uri),treatment=images.get(imageUrl);if(!treatment?.uvMeters)continue;
   const pos=accessor(g,buffers,p.attributes.POSITION),uv=g.accessors[p.attributes.TEXCOORD_0],view=g.bufferViews[uv.bufferView];assert.equal(uv.componentType,5126);
   // Planar local metre mapping: vertical retaining walls and horizontal ground.
   const vertical=treatment.recipe==='brick';
   for(let i=0;i<pos.length;i++){const at=(view.byteOffset??0)+(uv.byteOffset??0)+i*(view.byteStride??8);buffers[view.buffer].writeFloatLE(pos[i][2]/treatment.uvMeters[0],at);buffers[view.buffer].writeFloatLE((vertical?-pos[i][1]:pos[i][0])/treatment.uvMeters[1],at+4);}
   uvPrimitives++;
  }
  const modified=repairs||uvPrimitives;
  for(const [i,r]of g.buffers.entries())r.uri=modified?asset('.bin',buffers[i]):copy(path.posix.resolve(path.posix.dirname(url),r.uri));
  for(const r of g.images??[])r.uri=copy(path.posix.resolve(path.posix.dirname(url),r.uri));
  bytes=json(g);
  if(modified||(g.images??[]).some((r:any)=>[...images.values()].some(v=>v.url===r.uri)))meshMappings.push({sourceUrl:url,sourceSha256:sha256(b),sourcePath:meta?.sourcePath,repairedQuads:repairs,uvPrimitives,outputSha256:sha256(bytes),outputBytes:bytes.length});
 }else if(url.endsWith('.json')&&!url.endsWith('IMPORT-REPORT.json'))bytes=json(rewrite(JSON.parse(b.toString()),url));
 const result=asset(path.extname(url),bytes);copied.set(url,result);return result;
}
function rewrite(value:any,base?:string,key?:string):any {
 if(typeof value==='string'){if(value.startsWith(sourcePrefix))return copy(value);if(key==='uri'&&base&&!value.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),value));return value;}
 if(Array.isArray(value))return value.map(v=>rewrite(v,base));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance'].includes(k)?v:rewrite(v,base,k)]));return value;
}
const variants:Record<string,any>={},coverage:any[]=[];
for(const [id,v]of Object.entries(source.variants)as [string,any][]){
 const original=JSON.parse(read(v.serviceUrl).toString()),service=rewrite(original),target=id+'-remastered';
 service.id=target;service.title=original.title+' [Remastered]';service.route.id=target;service.scenario.id=target;service.scenario.routeId=target;
 for(const [key,a]of Object.entries(service.assets)as [string,any][]){const p=outputs.get(a.url);Object.assign(a,{sha256:p.sha256,bytes:p.bytes});const image=images.get(original.assets[key].url);if(image){a.width=image.width;a.height=image.height;}}
 assert.deepEqual(service.placements,original.placements);for(const k of Object.keys(original).filter(k=>!['id','title','route','scenario','assets'].includes(k)))assert.deepEqual(service[k],original[k]);
 assert.deepEqual({...service.route,id},original.route);assert.deepEqual({...service.scenario,id:original.scenario.id,routeId:id},original.scenario);
 const local=prefix+`variants/${target}/`,evidence:Record<string,string>={};
 for(const [name,url]of Object.entries(v.evidence??{})as [string,string][])evidence[name]=put(local+name,read(url));
 const changed=new Set(meshMappings.map(m=>m.sourceUrl));const changedPlacements=original.placements.filter((p:any)=>changed.has(original.assets[p.assetId].url)).length;
 const summary={sourceId:id,id:target,sourceServiceSha256:sha256(read(v.serviceUrl)),placements:original.placements.length,changedPlacements,stops:original.serviceStops.length};coverage.push(summary);
 evidence['REMASTER.md']=put(local+'REMASTER.md',Buffer.from(`# ${service.title}\n\nSaved content-only pass: corrected crossed station-wall quads, restrained cast-iron tunnel lining, metre-scaled retaining brickwork and track ballast, and a saved generated London suburban sky. The sky is an atmospheric approximation, not a surveyed panorama; authored black/tunnel background events remain. Source corner positions, placement poses, station artwork/signs, train/cab, operations and all audio remain unchanged. Full source extent and all ${summary.stops} service stops retained; ${changedPlacements}/${summary.placements} placements use treated meshes. This is selective material/mesh work, not a bespoke rebuild of every texture. Original low-resolution station artwork, scenery and flat passengers remain. Inherited import limitations are retained in IMPORT-REPORT.\n\nStatus: awaiting runtime and user visual review. Saved mappings and source/output hashes: MATERIALS.json evidence; approval: approval.json evidence.\n`));
 evidence['MATERIALS.json']=prefix+'material-evidence/mappings.json';evidence['approval.json']=prefix+'material-evidence/approval.json';
 variants[target]={...v,id:target,title:service.title,serviceUrl:put(local+'service.json',json(service)),evidence,provenance:{...v.provenance,sourceVariantId:id,sourceServiceSha256:summary.sourceServiceSha256}};
}
const generation=savedSky?JSON.parse(readFileSync(path.join(path.dirname(savedSky),'generation.json'),'utf8')):undefined;
const record={schemaVersion:1,sourceFamily:plan.family,targetFamily:plan.targetFamily,sourceManifestSha256:sha256(sourceBytes),planSha256:sha256(planBytes),toolVersion:'piccadilly-material-1',authorToolSha256:sha256(readFileSync(new URL('./author.ts',import.meta.url))),quadRepairToolSha256:sha256(readFileSync(new URL('../remaster/crossedQuads.ts',import.meta.url))),sharpVersion:sharp.versions.sharp,generation,textures:mappings,meshes:meshMappings,coverage};
put(prefix+'material-evidence/mappings.json',json({schemaVersion:1,provenance:record}));
put(prefix+'material-evidence/approval.json',json({status:'awaiting-runtime-and-user-review',mappingsSha256:sha256(json(record)),sourceStudyApproval:null,note:'No visual acceptance inferred from generation or verification.'}));
put(prefix+'REMASTER.md',Buffer.from('# Piccadilly Line material pass\n\nAll three playable source services are retained as sibling remasters, paired with the existing accepted 1973 Stock cab. Selective materials and crossed station-wall quad repairs; no runtime changes. Per-variant REMASTER.md defines scope and inherited limitations. Awaiting user visual acceptance. Saved outputs are authoritative; packaging never regenerates art.\n'));
const manifest={...source,id:plan.targetFamily,title:'Piccadilly Line [Remastered]',edition:'remastered',variants,files:[...outputs.values()].sort((a,b)=>a.url.localeCompare(b.url)),buildId:''};manifest.buildId=sha256(json({variants,files:manifest.files})).slice(0,24);
put(prefix+'manifest.json',json(manifest));
writeFileSync(path.join(out,'candidate.json'),json({...record,manifestSha256:sha256(json(manifest)),sourcePublicRoot:root,outputs:[...outputs.values()]}));
assert.equal(sha256(readFileSync(path.join(root,sourcePrefix,'manifest.json'))),record.sourceManifestSha256,'Source changed during authoring');
console.log(JSON.stringify({candidate:out,coverage,textures:mappings.length,meshes:meshMappings.length,repairedQuads:meshMappings.reduce((n,m)=>n+m.repairedQuads,0)}));
