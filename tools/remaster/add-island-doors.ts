/** Explicit content authoring: append screen doors to the six saved open-platform stations. */
import {readFileSync,writeFileSync,readdirSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import path from 'node:path';
import {sha256} from './package';
import {platformScreenModule,missingScreenDoorPlacements,type ScreenPrimitive} from './platformScreen';
import {remasterSourceMaterial} from './islandSource';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type {ImportedService} from '../../src/content/imported';
const repair=process.env.REMASTER_REPAIR_SHEUNG_WAN==='1';
const input=process.env.REMASTER_SOURCE_DIRECTORY??`reference-content/remaster/candidates/${repair?'island-full-screendoors-v1':'island-full-softened-v1'}`;
const output=process.env.REMASTER_EXPORT_DIRECTORY??`reference-content/remaster/candidates/${repair?'island-full-screendoors-v2':'island-full-screendoors-v1'}`;
if(path.resolve(input)===path.resolve(output)||existsSync(output))throw Error('Select a fresh candidate directory; preserve existing saved art');
const read=(directory:string,file:string)=>readFileSync(path.join(directory,file));
const parse=(directory:string,file:string)=>JSON.parse(read(directory,file).toString());
const approval=parse(input,'approval.json'),provenance=parse(input,'provenance.json');
for(const pin of approval.outputs){const bytes=read(input,pin.path);if(bytes.length!==pin.bytes||sha256(bytes)!==pin.sha256)throw Error(`Changed saved base ${pin.path}`);}
const sourceManifest=parse('public','content/routes/island-line/manifest.json'),variant=sourceManifest.variants[provenance.sourceVariantId];
if(provenance.sourceVariantId!=='route-1d9108616e2c03da'||!variant)throw Error('Expected saved full Island source');
const serviceBytes=read('public',variant.serviceUrl);if(sha256(serviceBytes)!==provenance.sourceServiceSha256)throw Error('Source service changed; review the saved mappings');
const source:ImportedService=JSON.parse(serviceBytes.toString()),route=parse(input,'route.json'),bindings=parse(input,'world-bindings.json'),ranges=parse(input,'ranges.json');
const existingStops=new Set(bindings.platformDoors.map((d:any)=>d.stopMeters));
if(repair?(existingStops.size!==9||bindings.platformDoors.length!==330):(existingStops.size!==3||![445,1420,2270].every(stop=>existingStops.has(stop))))throw Error('Base screen-door coverage changed; review before extending it');
const stations=route.stations.filter((s:any)=>repair?s.stopMeters===445:!existingStops.has(s.stopMeters));
if(stations.length!==(repair?1:6))throw Error('Expected six open passenger stations');
const imageAsset=Object.values(source.assets).find(a=>a.sourcePath.endsWith('/psd_001.bmp'))!;
const image=read('public',imageAsset.url),imagePin=sourceManifest.files.find((p:any)=>p.url===imageAsset.url);
if(!imagePin||sha256(image)!==imagePin.sha256)throw Error('Source screen-door artwork changed');
const imageName=sha256(image)+'.png';
const sourceStationPlacements=source.placements.filter(p=>/\/shw_00[1-5]\.b3d$/.test(source.assets[p.assetId].sourcePath));
const missing=repair?missingScreenDoorPlacements(sourceStationPlacements,bindings.platformDoors):[];
if(repair&&JSON.stringify(missing.map(p=>p.positionMeters))!==JSON.stringify([225,325,350,450]))throw Error('Sheung Wan source gaps changed; review exact targets');
const changes:any[]=[],coverage:any[]=[],added:any[]=[];
cpSync(input,output,{recursive:true});
const templateMaterial={pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:0}},doubleSided:true,alphaMode:'MASK',alphaCutoff:.5};
for(const range of ranges){
 const model=range.resourceId,g=parse(output,model),directory=path.join(output,path.dirname(model));
 const targets=source.placements.filter(p=>p.positionMeters>=range.startMeters&&p.positionMeters<range.endMeters&&(repair?missing.some(target=>target.id===p.id):/\/(wac|cab|tih|foh|nop|qub)_00[1-5]\.b3d$/.test(source.assets[p.assetId].sourcePath)));
 if(!targets.length)continue;
 const before={nodes:g.nodes.length,meshes:g.meshes.length,buffers:g.buffers.length,materials:g.materials.length,images:g.images.length};
 const segments:Uint8Array[]=[];let byteLength=0;
 const accessor=(values:number[],size:number,index=false)=>{
  const data=index?new Uint32Array(values):new Float32Array(values),bytes=new Uint8Array(data.buffer),offset=byteLength;segments.push(bytes);byteLength+=bytes.length;
  const view=g.bufferViews.push({buffer:before.buffers,byteOffset:offset,byteLength:bytes.length,target:index?34963:34962})-1;
  const item:any={bufferView:view,componentType:index?5125:5126,count:values.length/size,type:size===1?'SCALAR':`VEC${size}`};
  if(!index&&size===3){item.min=[0,1,2].map(i=>Math.min(...values.filter((_,j)=>j%3===i)));item.max=[0,1,2].map(i=>Math.max(...values.filter((_,j)=>j%3===i)));}
  return g.accessors.push(item)-1;
 };
 const imageIndex=g.images.findIndex((i:any)=>i.uri===imageName);const sourceImage=imageIndex===-1?g.images.push({uri:imageName})-1:imageIndex;
 writeFileSync(path.join(directory,imageName),image);
 const sampler=g.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497})-1;
 const texture=g.textures.push({source:sourceImage,sampler})-1;
 const screen=remasterSourceMaterial(templateMaterial,'psd_001.bmp','authored platform screen doors');screen.pbrMetallicRoughness.baseColorTexture.index=texture;screen.emissiveTexture.index=texture;
 const materialIds={screen:g.materials.push(screen)-1,frame:g.materials.push({name:'Island / added PSD framing',pbrMetallicRoughness:{baseColorFactor:[.19,.21,.22,1],metallicFactor:.45,roughnessFactor:.4},emissiveFactor:[.0228,.0252,.0264]})-1};
 const primitive=(p:ScreenPrimitive)=>({attributes:{POSITION:accessor(p.positions,3),NORMAL:accessor(p.normals,3),TEXCOORD_0:accessor(p.uvs,2)},indices:accessor(p.indices,1,true),material:materialIds[p.material]});
 const modules=new Map<number,any>();
 for(const target of targets){
  const station=stations.find((s:any)=>target.positionMeters>=s.startMeters&&target.positionMeters<s.endMeters);
  if(!station)throw Error(`Missing source station envelope ${target.id}`);
  const parents=g.nodes.map((node:any,i:number)=>({node,i})).filter(({node}:any)=>node.name===target.id);
  if(parents.length!==1)throw Error(`Missing or ambiguous source parent ${target.id}`);
  let module=modules.get(station.side);
  if(!module){
   const geometry=platformScreenModule(station.side);
   // Batch the fixed surfaces; moving leaf meshes remain individually bound to their stop.
   const fixed=[...new Set(geometry.fixed.map(p=>p.material))].map(material=>{
    const combined:ScreenPrimitive={positions:[],normals:[],uvs:[],indices:[],material};
    for(const p of geometry.fixed.filter(p=>p.material===material)){const offset=combined.positions.length/3;combined.positions.push(...p.positions);combined.normals.push(...p.normals);combined.uvs.push(...p.uvs);combined.indices.push(...p.indices.map(i=>i+offset));}return primitive(combined);
   });
   module={fixed:g.meshes.push({name:'added PSD fixed framing',primitives:fixed})-1,leaves:geometry.leaves.map(leaf=>({...leaf,mesh:g.meshes.push({name:`added PSD ${leaf.bay} ${leaf.side}`,primitives:[primitive(leaf.geometry)]})-1})),travelMeters:geometry.travelMeters};modules.set(station.side,module);
  }
  const parent=parents[0].node;
  parent.children.push(g.nodes.push({name:`island/psd-added/${target.id}/fixed`,mesh:module.fixed})-1);
  for(const leaf of module.leaves){const name=`island/psd-added/${target.id}/${leaf.bay}/${leaf.side}`;parent.children.push(g.nodes.push({name,mesh:leaf.mesh})-1);if(leaf.side==='left')added.push({bayMeters:target.positionMeters+leaf.bay,leftNode:name,rightNode:name.replace(/left$/,'right'),slideVector:[0,0,1],travelMeters:module.travelMeters,stopMeters:station.stopMeters});}
  if(repair&&target.positionMeters===450){
   // The source end mesh continues for another 5 m at X=2.2. Seal that tail
   // with fixed panes and a short metal corner return, beyond the boarding run.
   const tail=platformScreenModule(station.side,5),parts=[...tail.fixed,...tail.leaves.map(leaf=>leaf.geometry)].map(p=>({...p,positions:p.positions.map((v,i)=>v+(i%3===0?.2:i%3===2?25:0))}));
   const corner=CreateBoxVertexData({width:.2,height:3,depth:.05});
   parts.push({positions:Array.from(corner.positions!).map((v,i)=>v+[2.1,2.5,25][i%3]),normals:Array.from(corner.normals!),uvs:Array.from(corner.uvs!),indices:Array.from(corner.indices!).map((_,i,a)=>a[i%3===1?i+1:i%3===2?i-1:i]),material:'frame'});
   parent.children.push(g.nodes.push({name:`island/psd-added/${target.id}/fixed-tail`,mesh:g.meshes.push({name:'Sheung Wan fixed end return',primitives:parts.map(primitive)})-1})-1);
  }
  coverage.push({placementId:target.id,sourcePath:source.assets[target.assetId].sourcePath,positionMeters:target.positionMeters,endMeters:target.positionMeters+25,stationId:station.id,platformSide:station.side,screenLocalX:-station.side*2,chunk:model});
 }
 const bytes=Buffer.concat(segments.map(s=>Buffer.from(s))),name=sha256(bytes)+'.bin';writeFileSync(path.join(directory,name),bytes);g.buffers.push({uri:name,byteLength});
 writeFileSync(path.join(output,model),JSON.stringify(g));
 changes.push({path:model,inputSha256:sha256(read(input,model)),outputSha256:sha256(read(output,model)),addedNodes:g.nodes.length-before.nodes,addedGeometryBytes:bytes.length});
}
for(const station of stations){
 const placements=(repair?sourceStationPlacements.map(p=>({positionMeters:p.positionMeters,endMeters:p.positionMeters+25})):coverage.filter(p=>p.stationId===station.id)).sort((a,b)=>a.positionMeters-b.positionMeters);
 if(!placements.length||placements[0].positionMeters!==station.startMeters||placements.at(-1).endMeters!==station.endMeters||placements.some((p,i)=>i>0&&placements[i-1].endMeters!==p.positionMeters))throw Error(`Noncontiguous screen-door coverage ${station.id}`);
}
bindings.platformDoors.push(...added);writeFileSync(path.join(output,'world-bindings.json'),JSON.stringify(bindings));
const record={schemaVersion:1,...(repair?{repair:'Sheung Wan missing source sections',previousPass:parse(input,'screendoors.json'),fixedTail:{startMeters:475,endMeters:480,sourceLocalX:2.2,stationId:'sheung-wan'}}:{}),baseCandidate:input,baseApprovalSha256:sha256(read(input,'approval.json')),request:'User requested screen doors at all stations',sourceImage:{sourcePath:imageAsset.sourcePath,sha256:sha256(image)},stations,coverage,changes,addedPairs:added.length,totalPairs:bindings.platformDoors.length,recipe:{screenHeightMeters:3,platformHeightMeters:1,bayPitchMeters:5,travelMeters:1.175,sourcePattern:'Existing psd_001.bmp; MASK alpha preserved',layout:'Source-local platform side and placement transform retained'},limitations:['Six station retrofits are authored extensions, not original source hardware','Door spacing and travel follow the existing approximate source artwork, not surveyed train-door alignment']};
writeFileSync(path.join(output,'screendoors.json'),JSON.stringify(record,null,2));
provenance.description=repair?'Full Island screen doors with the missing Sheung Wan stair/end sections filled and fixed platform-tail closure; source layout, cab, handling and audio retained':'Full Island scenery with source-style screen doors added to the six remaining passenger stations; existing source geometry, cab, handling and audio retained';provenance.screenDoors={...(repair?{previous:provenance.screenDoors}:{}),baseApprovalSha256:record.baseApprovalSha256,sourceImageSha256:record.sourceImage.sha256,addedPairs:added.length};
for(const file of ['tools/remaster/add-island-doors.ts','tools/remaster/platformScreen.ts'])provenance[file]=sha256(readFileSync(file));
writeFileSync(path.join(output,'provenance.json'),JSON.stringify(provenance,null,2));
const outputs=readdirSync(output,{recursive:true}).filter((name):name is string=>typeof name==='string'&&/\.(gltf|bin|png|json)$/.test(name)&&!['approval.json','runtime-review.json'].includes(name)).sort().map(file=>{const bytes=read(output,file);return {path:file,sha256:sha256(bytes),bytes:bytes.length,...(file.endsWith('.png')?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:{})};});
writeFileSync(path.join(output,'approval.json'),JSON.stringify({...approval,exportedCandidate:{status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false,description:provenance.description},tools:{...approval.tools,node:process.version,babylonCore:parse('node_modules/@babylonjs/core','package.json').version,screenDoors:'Direct-authored geometry using existing source artwork and shared platform-door bindings'},outputs,evidence:{report:'docs/reports/island-screen-doors.md',directory:'reference-content/evidence/island-screen-doors/'},limitations:[...approval.limitations,...record.limitations]},null,2));
console.log(JSON.stringify({output,stations:stations.length,placements:coverage.length,addedPairs:added.length,totalPairs:bindings.platformDoors.length,changedChunks:changes.length,addedGeometryBytes:changes.reduce((n,c)=>n+c.addedGeometryBytes,0)},null,2));
