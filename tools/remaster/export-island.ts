import {islandScenery,islandAudioEnvironment} from './islandPresentation';
/** Explicit offline source-faithful authoring. Normal builds consume the saved result. */
import {mkdir,readFile,readdir,writeFile,copyFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {VertexData} from '@babylonjs/core';
import {sha256} from './package';
import {captureRangeOverride} from './overrides';
import {ISLAND_REMASTER as CHECKPOINT_ROUTE,ISLAND_CHUNKS as CHECKPOINT_CHUNKS,stationAt} from './islandLine';
import {fullIslandAppearance} from './islandFull';
import {readAccessor,mergeSourcePrimitives,remasterSourceMaterial,sourcePlacementMatrix,splitSourceDoor} from './islandSource';
import type {ImportedService} from '../../src/content/imported';
const full=process.env.REMASTER_FULL_LINE==='1';
const directory=process.env.REMASTER_EXPORT_DIRECTORY??`reference-content/remaster/candidates/${full?'island-full-source-v1':'island-source-v1'}`;
const manifestPath=process.env.REMASTER_SOURCE_MANIFEST??'public/content/routes/island-line/manifest.json';
const source=JSON.parse(await readFile(manifestPath,'utf8'));
const variantId=process.env.REMASTER_SOURCE_VARIANT??(full?'route-1d9108616e2c03da':'island-line');
const sourceVariant=source.variants?.[variantId]??source;
const service:ImportedService=JSON.parse(await readFile(`public${sourceVariant.serviceUrl}`,'utf8'));
if(service.id!==variantId)throw Error('Source variant identity mismatch');
const ISLAND_REMASTER=full?fullIslandAppearance(service):CHECKPOINT_ROUTE;
const ISLAND_CHUNKS=full?Array.from({length:Math.ceil(ISLAND_REMASTER.endMeters/150)},(_,i)=>({id:`remastered/island-full-${i}`,startMeters:i*150,endMeters:Math.min(ISLAND_REMASTER.endMeters,(i+1)*150),resourceId:`island-full-${i}/island-full-${i}.gltf`})):CHECKPOINT_CHUNKS;
try {const prior=JSON.parse(await readFile(`${directory}/approval.json`,'utf8'));if(prior.exportedCandidate.status==='approved')throw Error('Select a fresh output directory; approved art is immutable');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
for(const f of source.files)if(sha256(await readFile(`public${f.url}`))!==f.sha256)throw Error(`Source integrity changed ${f.url}`);
const textureNames=new Map(Object.values(service.assets).filter(a=>a.kind==='texture').map(a=>[a.url,path.basename(a.sourcePath)]));
const allBindings:any[]=[];
const sourceLocks=new Map<string,string>();
const lock=(id:string)=>{const a=service.assets[id];if(sourceLocks.has(a.sourcePath))return;sourceLocks.set(a.sourcePath,a.sourceSha256);a.dependencies.forEach(lock);};
for(const chunk of ISLAND_CHUNKS){
 const group=chunk.resourceId.split('/')[0],folder=`${directory}/${group}`;await rm(folder,{recursive:true,force:true});await mkdir(folder,{recursive:true});
 const files=new Map<string,Uint8Array>();
 const g:any={asset:{version:'2.0',generator:'Mind The Cab source-faithful Island remaster v1'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],images:[],textures:[],samplers:[],buffers:[],bufferViews:[],accessors:[],extensionsUsed:['KHR_materials_unlit']};
 const addBytes=(bytes:Uint8Array,ext:string)=>{const name=`${sha256(bytes)}.${ext}`;files.set(name,bytes);return name;};
 const accessor=(values:number[],size:number,index=false)=>{
  const array=index?new Uint32Array(values):new Float32Array(values),bytes=new Uint8Array(array.buffer),buffer=g.buffers.length;
  g.buffers.push({uri:addBytes(bytes,'bin'),byteLength:bytes.length});
  const view=g.bufferViews.length;g.bufferViews.push({buffer,byteOffset:0,byteLength:bytes.length,target:index?34963:34962});
  const a:any={bufferView:view,componentType:index?5125:5126,count:values.length/size,type:size===1?'SCALAR':`VEC${size}`};
  if(!index&&size===3){a.min=[0,1,2].map(i=>Math.min(...values.filter((_,j)=>j%3===i)));a.max=[0,1,2].map(i=>Math.max(...values.filter((_,j)=>j%3===i)));}
  return g.accessors.push(a)-1;
 };
 const primitive=(positions:number[],normals:number[],uvs:number[],indices:number[],material:number)=>({attributes:{POSITION:accessor(positions,3),NORMAL:accessor(normals,3),TEXCOORD_0:accessor(uvs,2)},indices:accessor(indices,1,true),material});
 const detailMaterial=(name:string,color:number[],roughness:number,metallic=0)=>g.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:metallic,roughnessFactor:roughness},emissiveFactor:color.map(v=>v*.12)})-1;
 const railMaterial=detailMaterial('Island / dimensional polished running rail',[.28,.32,.33],.3,.65);
 const sleeperMaterial=detailMaterial('Island / concrete sleeper',[.18,.18,.16],.95);
 const frameMaterial=detailMaterial('Island / source-aligned PSD framing',[.19,.21,.22],.4,.45);
 const tactileMaterial=detailMaterial('Island / raised source platform edge',[.54,.39,.055],.8);
 const box=(x:number,y:number,z:number,width:number,height:number,depth:number,material:number)=>{
  const b=VertexData.CreateBox({width,height,depth});
  return primitive(Array.from(b.positions!).map((v,i)=>v+[x,y,z][i%3]),Array.from(b.normals!),Array.from(b.uvs!),Array.from(b.indices!).map((_,i,a)=>a[i%3===1?i+1:i%3===2?i-1:i]),material);
 };
 const placements=service.placements.filter(p=>p.positionMeters>=chunk.startMeters&&p.positionMeters<chunk.endMeters);
 for(const id of [...new Set(placements.map(p=>p.assetId))]){
  const asset=service.assets[id];lock(id);
  const input:any=JSON.parse(await readFile(`public${asset.url}`,'utf8'));
  if(input.nodes.length!==1||input.nodes[0].mesh!==0)throw Error(`Review unsupported source hierarchy ${id}`);
  const buffers=await Promise.all(input.buffers.map((b:any)=>readFile('public'+new URL(b.uri,`http://local${asset.url}`).pathname)));
  const offsets={buffers:g.buffers.length,views:g.bufferViews.length,accessors:g.accessors.length,images:g.images.length,textures:g.textures.length,samplers:g.samplers.length,materials:g.materials.length};
  for(let i=0;i<input.buffers.length;i++)g.buffers.push({...input.buffers[i],uri:addBytes(buffers[i],'bin')});
  g.bufferViews.push(...input.bufferViews.map((v:any)=>({...v,buffer:v.buffer+offsets.buffers})));
  g.accessors.push(...input.accessors.map((a:any)=>({...a,bufferView:a.bufferView+offsets.views})));
  const imageUrls=input.images?.map((image:any)=>new URL(image.uri,`http://local${asset.url}`).pathname)??[];
  for(const url of imageUrls)g.images.push({uri:addBytes(await readFile('public'+url),'png')});
  g.samplers.push(...input.samplers??[]);
  g.textures.push(...(input.textures??[]).map((t:any)=>({...t,source:t.source+offsets.images,...(t.sampler===undefined?{}:{sampler:t.sampler+offsets.samplers})})));
  const materialNames=input.materials.map((m:any)=>textureNames.get(imageUrls[input.textures?.[m.pbrMetallicRoughness.baseColorTexture?.index]?.source])??'');
  for(let i=0;i<input.materials.length;i++){
   const m=remasterSourceMaterial(input.materials[i],materialNames[i],path.basename(asset.sourcePath));
   for(const tex of [m.pbrMetallicRoughness.baseColorTexture,m.emissiveTexture])if(tex)tex.index+=offsets.textures;
   g.materials.push(m);
  }
  const primitives:any[]=[],doors:any[]=[];
  for(const p of input.meshes[0].primitives){
   const translated={...p,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,Number(v)+offsets.accessors])),indices:p.indices+offsets.accessors,material:p.material+offsets.materials};
   if(materialNames[p.material]==='psd_001.bmp'){
    const split=splitSourceDoor(readAccessor(input,buffers,p.attributes.POSITION),readAccessor(input,buffers,p.attributes.TEXCOORD_0));
    for(const part of split.parts){
     const normal=readAccessor(input,buffers,p.attributes.NORMAL).slice(0,3);
     const geom=primitive(part.positions,Array.from({length:4},()=>normal).flat(),part.uvs,normal[0]<0?[0,2,1,0,3,2]:[0,1,2,0,2,3],translated.material);
     if(part.moving)doors.push({bay:part.bay,side:part.moving,mesh:g.meshes.push({name:`source PSD ${id}`,primitives:[geom]})-1,travelMeters:split.travelMeters});
     else primitives.push(geom);
    }
    // Give the existing screen-door plane physical posts/header without changing its position.
    const positions=readAccessor(input,buffers,p.attributes.POSITION),low=Math.min(...positions.filter((_,i)=>i%3===2)),high=Math.max(...positions.filter((_,i)=>i%3===2));
    const step=(high-low)/5;
    for(let z=low;z<high;z+=step){for(const u of [.25,.75])primitives.push(box(1.99,2.13,z+u*step,.09,2.26,.045,frameMaterial));}
    primitives.push(box(1.99,3.27,(low+high)/2,.13,.09,high-low,frameMaterial));
   }else primitives.push(translated);
  }
  if(asset.sourcePath.endsWith('/track_201.b3d')){
   for(const x of [-.75,.75])primitives.push(box(x,.025,12.5,.075,.05,25,railMaterial));
   for(let z=.33;z<25;z+=.66)primitives.push(box(0,-.3,z,2.25,.19,.24,sleeperMaterial));
  }
  if(/\/(shw|cen|adm|wac|cab|tih|foh|nop|qub)_00[1-5]\.b3d$/.test(asset.sourcePath)){
   const area=stationAt(ISLAND_REMASTER.stations,placements.find(p=>p.assetId===id)!.positionMeters);
   if(!area)throw Error(`Missing platform-side mapping ${asset.sourcePath}`);
   for(let z=.25;z<25;z+=.5)primitives.push(box(-(area.side??-1)*2.17,1.018,z,.18,.018,.055,tactileMaterial));
  }
  const batched=mergeSourcePrimitives(primitives,index=>readAccessor(g,g.buffers.map((b:any)=>files.get(b.uri)!),index));
  const mesh=g.meshes.push({name:`source ${asset.id}`,primitives:batched.map(b=>primitive(b.positions,b.normals,b.uvs,b.indices,b.material))})-1;
  for(const p of placements.filter(p=>p.assetId===id)){
   const parent=g.nodes.push({name:p.id,matrix:sourcePlacementMatrix(p),children:[]})-1;g.scenes[0].nodes.push(parent);
   g.nodes[parent].children.push(g.nodes.push({name:`${p.id}/source`,mesh})-1);
   const station=stationAt(ISLAND_REMASTER.stations,p.positionMeters);
   for(const door of doors){
    const name=`island/psd/${p.id}/${door.bay}/${door.side}`;
    g.nodes[parent].children.push(g.nodes.push({name,mesh:door.mesh})-1);
    if(door.side==='left'&&station)allBindings.push({bayMeters:p.positionMeters+door.bay,leftNode:name,rightNode:name.replace(/left$/,'right'),slideVector:[0,0,1],travelMeters:door.travelMeters,stopMeters:station.stopMeters});
   }
  }
 }
 // Keep only referenced geometry, then pack its views into one aligned buffer.
 const usedAccessors=new Set<number>();for(const mesh of g.meshes)for(const p of mesh.primitives){Object.values(p.attributes).forEach(i=>usedAccessors.add(Number(i)));usedAccessors.add(p.indices);}
 const accessorMap=new Map([...usedAccessors].map((i,n)=>[i,n]));
 const keptAccessors=[...usedAccessors].map(i=>g.accessors[i]);
 for(const mesh of g.meshes)for(const p of mesh.primitives){for(const key of Object.keys(p.attributes))p.attributes[key]=accessorMap.get(p.attributes[key]);p.indices=accessorMap.get(p.indices);}
 const usedViews=[...new Set<number>(keptAccessors.map(a=>a.bufferView))],viewMap=new Map(usedViews.map((i,n)=>[i,n]));
 const segments:Uint8Array[]=[];let total=0;
 const keptViews=usedViews.map(i=>{const v=g.bufferViews[i],bytes=files.get(g.buffers[v.buffer].uri)!.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);const offset=total;segments.push(bytes);total+=bytes.length;const padding=(4-total%4)%4;if(padding){segments.push(new Uint8Array(padding));total+=padding;}return {...v,buffer:0,byteOffset:offset};});
 const combined=new Uint8Array(total);let offset=0;for(const segment of segments){combined.set(segment,offset);offset+=segment.length;}
 for(const a of keptAccessors)a.bufferView=viewMap.get(a.bufferView);
 g.accessors=keptAccessors;g.bufferViews=keptViews;g.buffers=[{uri:addBytes(combined,'bin'),byteLength:total}];
 const usedFiles=new Set<string>([...g.buffers,...g.images].map(r=>r.uri));
 await writeFile(`${folder}/${group}.gltf`,JSON.stringify(g));for(const name of usedFiles)await writeFile(`${folder}/${name}`,files.get(name)!);
}
if(!full){await mkdir(`${directory}/cab`,{recursive:true});
for(const name of await readdir('reference-content/remaster/approved/cab'))await copyFile(`reference-content/remaster/approved/cab/${name}`,`${directory}/cab/${name}`);}
const worldBindings={platformDoors:allBindings,stations:[...ISLAND_REMASTER.stations]};
await writeFile(`${directory}/world-bindings.json`,JSON.stringify({...worldBindings,scenery:islandScenery({worldBindings,chunks:ISLAND_CHUNKS}),...(!full?{audioEnvironment:islandAudioEnvironment}:{})}));
await writeFile(`${directory}/route.json`,JSON.stringify(ISLAND_REMASTER));
await writeFile(`${directory}/ranges.json`,JSON.stringify(ISLAND_CHUNKS.map(c=>captureRangeOverride(service,c)),null,2));
const toolFiles=['tools/remaster/islandPresentation.ts','tools/remaster/export-island.ts','tools/remaster/islandSource.ts','tools/remaster/islandLine.ts','tools/remaster/islandFull.ts'];
const provenance={sourceBuildId:source.buildId,sourceVariantId:variantId,sourceServiceSha256:sha256(await readFile(`public${sourceVariant.serviceUrl}`)),description:`Source-faithful ${full?'full-line':'three-stop'} scenery remaster: exact imported placements and station artwork; dimensional rail/sleeper/PSD details, source-textured sliding panels; existing train unchanged`,dependencies:[...sourceLocks].map(([path,sha256])=>({path,sha256})),...Object.fromEntries(await Promise.all(toolFiles.map(async p=>[p,sha256(await readFile(p))])))};
await writeFile(`${directory}/provenance.json`,JSON.stringify(provenance,null,2));
const oldApproval=JSON.parse(await readFile('reference-content/remaster/approved/approval.json','utf8'));
const outputs=[];for(const file of (await readdir(directory,{recursive:true})).sort())if(/\.(gltf|bin|png|json)$/.test(file)&&!['approval.json','runtime-review.json'].includes(file)){const bytes=await readFile(`${directory}/${file}`);outputs.push({path:file,sha256:sha256(bytes),bytes:bytes.length,...(file.endsWith('.png')?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:{})});}
await writeFile(`${directory}/approval.json`,JSON.stringify({schemaVersion:1,sourceStudy:oldApproval.sourceStudy,exportedCandidate:{status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false,description:provenance.description},tools:{node:process.version,geometry:'Exact source glTF plus directly authored detail; no image generation'},outputs,limitations:['Source station artwork and advertising retained at their original resolution','Door movement inferred from repeating source PSD artwork; not a surveyed panel mechanism','Source decorative signal semantics and unchanged train handling/audio retained'],evidence:{report:full?'docs/reports/island-full-remaster.md':'docs/reports/island-complete-remaster.md',directory:full?'reference-content/evidence/island-full/':'reference-content/evidence/island-complete/'}},null,2));
console.log(`Saved ${ISLAND_CHUNKS.length} source-faithful chunks and ${allBindings.length} paired PSD bays to ${directory}`);
