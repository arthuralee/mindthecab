/** Offline saved-asset authoring. Never invoked by packaging or application builds. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const family='a279-remastered';
export const prefix=`/content/trains/${family}/`;
export const configurations={'a279':'a279-remastered','train-kwun-tong-line-a279-a262':'train-kwun-tong-line-a279-a262-remastered'};
export const sha=(b:string|Uint8Array)=>createHash('sha256').update(b).digest('hex');
export const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export const savedRoot=path.resolve('reference-content/remaster/candidates/a279-framing-v2');
// Source glTF coordinates reflect X when attached by Babylon; part positions are native train coordinates.
const consoleScale=.38,consoleCenter=[1.175,1.95,12.55],consoleTarget=[1.175,2.075,12.62];
const sourceCabHash='d3be2b2805dee57ed84ed288476fe600170f3418acee951bc37d07c912556dea';
export function authorA279(publicRoot=path.resolve('public'),destination=savedRoot){
 if(existsSync(destination))throw Error('Saved candidate already exists; author a new version instead of replacing reviewed bytes');
 const sourceBytes=readFileSync(path.join(publicRoot,'content/trains/a279/manifest.json')),source=JSON.parse(sourceBytes.toString());
 const pins=new Map<string,any>(source.files.map((f:any)=>[f.url,f]));
 const checked=(url:string)=>{const b=readFileSync(path.join(publicRoot,url)),pin=pins.get(url);if(!pin||sha(b)!==pin.sha256||b.length!==pin.bytes)throw Error('Changed source pin '+url);return b;};
 const output=new Map<string,Buffer>(),memo=new Map<string,string>(),active=new Set<string>();
 const put=(url:string,b:Buffer)=>{output.set(url,b);return url;};
 const asset=(b:Buffer,extension:string)=>put(prefix+'assets/'+sha(b)+extension,b);
 const transformMesh=(g:any,url:string)=>{
  const main=sha(checked(url))===sourceCabHash;
  if(main){
   if(g.meshes.length!==1||g.meshes[0].primitives.length!==29||g.nodes.length!==1)throw Error('Cab geometry mapping conflict');
   const original=g.nodes[0],primitives=g.meshes[0].primitives;
   g.meshes=primitives.map((p:any)=>({primitives:[p]}));
   g.nodes=[{...original,mesh:undefined,children:primitives.map((_:any,i:number)=>i+1)},...primitives.map((_:any,i:number)=>({mesh:i,...(i>=19&&i<=26?{scale:[consoleScale,consoleScale,consoleScale],translation:[-consoleCenter[0]*(1-consoleScale),consoleTarget[1]-consoleCenter[1]*consoleScale,consoleTarget[2]-consoleCenter[2]*consoleScale]}:{})}))];
   // The closer eye can see past the original short floor. Close that lower shell
   // behind the console, so track cannot leak through beneath the dashboard.
   const vertices=[-3,0,12.72,3,0,12.72,-3,2.025,12.72,-3,2.025,12.72,3,0,12.72,3,2.025,12.72];
   const data=Buffer.alloc(vertices.length*4);vertices.forEach((v,i)=>data.writeFloatLE(v,i*4));
   const buffer=g.buffers.length,view=g.bufferViews.length,accessor=g.accessors.length,mesh=g.meshes.length,node=g.nodes.length,material=g.materials.length;
   g.buffers.push({uri:'data:application/octet-stream;base64,'+data.toString('base64'),byteLength:data.length});
   g.bufferViews.push({buffer,byteOffset:0,byteLength:data.length,target:34962});
   g.accessors.push({bufferView:view,byteOffset:0,componentType:5126,count:6,type:'VEC3',min:[-3,0,12.72],max:[3,2.025,12.72]});
   g.materials.push({name:'A279 lower cab closure',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.40,.38,.38,1],metallicFactor:0,roughnessFactor:1}});
   g.meshes.push({primitives:[{attributes:{POSITION:accessor},material}]});g.nodes.push({mesh});g.nodes[0].children.push(node);
  }
  const sourceAsset=Object.values(source.variants['train-kwun-tong-line-a279-a262'].assets).find((a:any)=>a.url===url) as any;
  if(!sourceAsset)throw Error('Unmapped cab mesh');
  const name=sourceAsset.sourcePath.split('/').at(-1).toLowerCase();
  if(['powerlever.csv','cabseat.csv','brakelever.csv','speedometer.csv','greenlight.csv','yellowlight.csv','brakeneedle.csv'].includes(name)){
   for(const n of g.nodes.filter((_:any,i:number)=>g.scenes[g.scene??0].nodes.includes(i)))n.scale=[consoleScale,consoleScale,consoleScale];
  }
  const protectedLamp=['greenlight.csv','yellowlight.csv','headlight.csv'].includes(name);
  for(const [i,m]of g.materials.entries()){
   if(protectedLamp||m.extras?.sourceBlendMode==='additive')continue;
   const exposure=main?([11,12,13,14,15,16].includes(i)?.62:.42):/needle|speedometer/.test(name)?.85:.62;
   const p=m.pbrMetallicRoughness??={};const color=p.baseColorFactor??[1,1,1,1];
   p.baseColorFactor=color.map((v:number,k:number)=>k<3?v*exposure**2.2:v);
  }
  return g;
 };
 const copy=(url:string,cab=false):string=>{
  const key=(cab?'cab:':'')+url;if(memo.has(key))return memo.get(key)!;
  if(active.has(key)||!url.startsWith('/content/trains/a279/'))throw Error('Invalid dependency '+url);active.add(key);
  const b=checked(url);let next=b;
  if(/\.(json|gltf)$/.test(url)){let document=JSON.parse(b.toString());if(cab&&url.endsWith('.gltf'))document=transformMesh(document,url);next=json(rewrite(document,url));}
  const target=asset(next,path.posix.extname(url));memo.set(key,target);active.delete(key);return target;
 };
 const rewrite=(v:any,base?:string,key?:string):any=>{
  if(typeof v==='string'){if(v.startsWith('/content/'))return copy(v);if(key==='uri'&&base&&!v.startsWith('data:'))return copy(path.posix.resolve(path.posix.dirname(base),v));return v;}
  if(Array.isArray(v))return v.map(x=>rewrite(x,base));
  if(v&&typeof v==='object'){const o=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,['sources','provenance'].includes(k)?x:rewrite(x,base,k)]));if(o.url&&output.has(o.url)&&'sha256'in o){const b=output.get(o.url)!;o.sha256=sha(b);o.bytes=b.length;}return o;}return v;
 };
 const variants:Record<string,any>={};const mappings=[];
 for(const [sourceId,id]of Object.entries(configurations)){
  const input=source.variants[sourceId];if(!input)throw Error('Missing source configuration '+sourceId);
  const panel=JSON.parse(checked(input.panelUrl).toString()),train=JSON.parse(checked(input.trainUrl).toString());
  const cab=panel.animatedCab;if(!cab||cab.parts.length!==15)throw Error('Source cab mapping conflict');
  if(sha(checked(input.assets[cab.parts[0].states[0]].url))!==sourceCabHash)throw Error('Changed source shell');
  const cabIds=new Set<string>(cab.parts.flatMap((p:any)=>p.states.filter(Boolean)));
  const assets:Record<string,any>={};
  for(const [key,value]of Object.entries(input.assets) as [string,any][]){const url=copy(value.url,cabIds.has(key)),b=output.get(url)!;assets[key]={...value,url,bytes:b.length,...('sha256'in value?{sha256:sha(b)}:{})};}
  cab.driverEye={xMeters:1.10,yMeters:2.2,zMeters:1.12};cab.carLengthMeters=22.5;
  for(const p of cab.parts.slice(5,14))p.position=p.position.map((v:number,k:number)=>consoleTarget[k]+(v-consoleCenter[k])*consoleScale);
  train.definition.id=id;train.definition.name=(sourceId==='a279'?'MTR A279–A262':'Kwun Tong Line A279–A262')+' · Remastered cab';
  const vp=prefix+'variants/'+id+'/',trainUrl=put(vp+'train.json',json(train)),panelUrl=put(vp+'panel.json',json(panel));
  const evidence:Record<string,string>={};
  for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json']){const old=input.evidence?.[name]??`/content/trains/a279/variants/${sourceId}/${name}`;if(pins.has(old))evidence[name]=put(vp+name,checked(old));}
  variants[id]={...input,id,title:train.definition.name,trainUrl,panelUrl,assets,evidence,provenance:{...input.provenance,sourceFamily:'a279',sourceVariant:sourceId,sourceManifestSha256:sha(sourceBytes)}};
  mappings.push({sourceId,id,panelSha256:sha(checked(input.panelUrl)),trainSha256:sha(checked(input.trainUrl))});
 }
 const candidate={schemaVersion:1,sourceManifestSha256:sha(sourceBytes),mappings,reviewStatus:'awaiting-runtime-and-user-review',tool:'tools/a279-remaster/author.ts',sourceCabHash,consoleScale,consoleCenter,consoleTarget,driverEye:{xMeters:1.10,yMeters:2.2,zMeters:1.12},exposure:{shell:.42,console:.62,needles:.85,lamps:'unchanged'},method:'Saved glTF transforms and linear material factors; no texture generation, runtime changes or route edits.'};
 put(prefix+'candidate.json',json(candidate));put(prefix+'approval.json',json({schemaVersion:1,candidateSha256:sha(json(candidate)),reviewStatus:'awaiting-user-review'}));
 const note=Buffer.from(`# A279 cab framing and material candidate\n\nSource family: a279. Separate family: a279-remastered. Configurations: ${JSON.stringify(configurations)}. Each remastered configuration inherits only its exact source configuration's route pairings.\n\nThe saved cab eye moves 0.50 m forward and 0.07 m across toward the windscreen centre. The front opening grows to about 75% of a 16:9 driving frame, from about 33%. The console and all its typed moving controls share a 0.38 uniform scale and a matching rigid placement so both gauges remain readable. Source UVs, labels, dial sweeps, geometry buffers, lamp states and transparency are retained. This is an interpreted driving composition, not a surveyed cab.\n\nStatic material exposure: shell 42%, console 62%, needles 85%, with alpha/emission and bound lamps unchanged. Original routes have neither native brightness nor ambient ranges; this saved base shading does not invent tunnel detection. Existing runtime route exposure still applies if cues are present. Island/A246 additionally has authored route lighting and different dimensional materials.\n\nHandling, formation, train recordings and exterior geometry are preserved for each source configuration. Routes, stops, signals, announcements and original owners are unchanged. Native plugins, motion damping and inherited low-resolution artwork remain limited as recorded in source import reports.\n\nSource manifest SHA-256: ${sha(sourceBytes)}. Exact saved mappings and parameters: candidate.json. Review status: awaiting-user-review. Runtime evidence: reference-content/evidence/a279-framing/. No approval of the original or another cab promotes this candidate.\n`);
 put(prefix+'REMASTER.md',note);for(const v of Object.values(variants)){v.evidence['REMASTER.md']=put(path.posix.dirname(v.panelUrl)+'/REMASTER.md',note);v.evidence['approval.json']=prefix+'approval.json';}
 const files=[...output].map(([url,b])=>({url,bytes:b.length,sha256:sha(b)})).sort((a,b)=>a.url.localeCompare(b.url));
 const manifest={...source,id:family,title:'MTR A279–A262 · Remastered cab',baseFamilyId:'a279',edition:'remastered',variants,files,buildId:sha(json({variants,files})).slice(0,24)};
 for(const [url,b]of output){const file=path.join(destination,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);}
 writeFileSync(path.join(destination,prefix,'manifest.json'),json(manifest));
 return {destination,buildId:manifest.buildId,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(authorA279(),null,2));
