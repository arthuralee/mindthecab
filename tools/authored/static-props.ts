/** Prepare pinned static GLBs once; assemble saved, shared PBR prototypes without codecs. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {pinnedRead,localRead,sha256,savedName,type Pin} from '../content/saved-inputs';
import {sharp} from '../f-remaster/surfaces';
import {RGBE_ReadHeader,RGBE_ReadPixels} from '@babylonjs/core/Misc/HighDynamicRange/hdr.js';
import {encodeEnvironment,cubeDirection} from '../remaster/encode-environment';
interface ModelSource extends Pin {id:string;file:string;url:string;author:string;license:string;sourcePage:string;lod:number;sourceTriangles:number;paintNames:string[];paintColor:number[];codec?:'plain-glb';scale?:number;rotationYRadians?:number;textureEncoding?:'png8';textureMaxSize?:number;preparation?:Pin&{file:string};licenseFile?:Pin&{file:string}}
interface PropPlan {schemaVersion:1;models:ModelSource[];glass:{names:string[];color:number[];metallic:number;roughness:number;treatment:string};environment:Pin&{file:string;size:number;samples:number;exposure:number;author:string;sourcePage:string;url:string;license:string}}
export interface PreparedProp {id:string;document:string;source:ModelSource;triangles:number;primitives:number;bounds:{min:number[];max:number[]};files:({name:string}&Pin)[]}
export interface PropReport {schemaVersion:1;models:PreparedProp[];environment:{name:string}&Pin;files:({name:string}&Pin)[];[key:string]:unknown}
const json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
export async function prepareStaticProps(inputRoot:string,planFile:string,output:string,runtime:string,ktxDirectory:string){
 const planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()) as PropPlan;
 assert(plan.schemaVersion===1&&plan.models.length&&new Set(plan.models.map(m=>m.id)).size===plan.models.length,'Invalid static prop plan');
 for(const m of plan.models){assert(/^[a-z][a-z0-9-]*$/.test(m.id),'Invalid prop id');pinnedRead(inputRoot,m.file,m);assert(m.paintColor.length===4&&m.paintColor.every(v=>Number.isFinite(v)&&v>=0&&v<=1),'Invalid prop paint');}
 const skyBytes=pinnedRead(inputRoot,plan.environment.file,plan.environment);
 const require=createRequire(path.resolve(runtime,'package.json')),sdk=await import(pathToFileURL(require.resolve('@gltf-transform/core')).href),ext=await import(pathToFileURL(require.resolve('@gltf-transform/extensions')).href),fn=await import(pathToFileURL(require.resolve('@gltf-transform/functions')).href),meshopt=await import(pathToFileURL(require.resolve('meshoptimizer')).href);
 const io=new sdk.NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':meshopt.MeshoptDecoder});
 mkdirSync(output);const files:({name:string}&Pin)[]=[],models:PreparedProp[]=[],pin=(name:string)=>{const bytes=localRead(output,name),row={name,sha256:sha256(bytes),bytes:bytes.length};files.push(row);return row;};
 for(const source of plan.models){
  const folder=path.join(output,source.id);mkdirSync(folder);const decoded=path.join(folder,'decoded.glb');
  for(const [key,name] of [['preparation','SOURCE-PREPARATION.json'],['licenseFile','SOURCE-LICENSE.txt']] as const){const input=source[key];if(input){writeFileSync(path.join(folder,name),pinnedRead(inputRoot,input.file,input));}}
  if(source.codec==='plain-glb')writeFileSync(decoded,pinnedRead(inputRoot,source.file,source));else execFileSync(path.join(runtime,'node_modules/.bin/gltf-transform'),['ktxdecompress',path.resolve(inputRoot,source.file),path.resolve(decoded)],{env:{...process.env,PATH:path.resolve(ktxDirectory)+path.delimiter+process.env.PATH},stdio:'pipe',timeout:120000});
  const doc=await io.read(decoded),root=doc.getRoot();assert(!root.listAnimations().length&&!root.listSkins().length,'Review animated source before static preparation');
  if(source.rotationYRadians!==undefined){const a=source.rotationYRadians;assert(Number.isFinite(a),'Invalid source orientation');for(const scene of root.listScenes()){const children=scene.listChildren(),wrapper=doc.createNode('authored source orientation').setRotation([0,Math.sin(a/2),0,Math.cos(a/2)]);for(const node of children){scene.removeChild(node);wrapper.addChild(node);}scene.addChild(wrapper);}}
  if(source.textureEncoding==='png8')for(const [index,texture] of root.listTextures().entries()){const bytes=texture.getImage();if(bytes&&['image/png','image/jpeg'].includes(texture.getMimeType())){const image=sharp(bytes);if(source.textureMaxSize){assert(Number.isInteger(source.textureMaxSize)&&source.textureMaxSize>=256&&source.textureMaxSize<=4096,'Invalid saved texture budget');image.resize(source.textureMaxSize,source.textureMaxSize,{fit:'inside',withoutEnlargement:true});}texture.setImage(await image.png().toBuffer()).setMimeType('image/png').setURI('image-'+index+'.png');}}
  if(source.scale!==undefined){const scale=source.scale;assert(Number.isFinite(scale)&&scale>0,'Invalid prop scale');for(const scene of root.listScenes())for(const node of scene.listChildren())node.setScale(node.getScale().map((v:number)=>v*scale));}
  for(const material of root.listMaterials()){
   if(source.paintNames.includes(material.getName()))material.setBaseColorFactor(source.paintColor).setMetallicFactor(.35).setRoughnessFactor(.27);
   if(plan.glass.names.includes(material.getName())){material.getExtension('KHR_materials_transmission')?.dispose();material.setBaseColorFactor(plan.glass.color).setAlphaMode('OPAQUE').setMetallicFactor(plan.glass.metallic).setRoughnessFactor(plan.glass.roughness);}
   material.setEmissiveFactor([0,0,0]);material.getExtension('KHR_materials_emissive_strength')?.dispose();
  }
  await doc.transform(fn.dequantize(),fn.center({pivot:'below'}),fn.flatten(),fn.join({keepNamed:false}),fn.weld(),fn.prune());
  const bounds=sdk.getBounds(root.listScenes()[0]),size=bounds.max.map((v:number,i:number)=>v-bounds.min[i]);assert(size[0]>1.5&&size[0]<3&&size[1]>1&&size[1]<2.7&&size[2]>3&&size[2]<6.5,'Review source units/orientation');
  let triangles=0,primitives=0;for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()){triangles+=(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3;primitives++;}
  assert(triangles===source.sourceTriangles,'Unexpected source triangle change');
  await io.write(path.join(folder,'model.gltf'),doc);
  const modelFiles=readdirSync(folder).filter(n=>n!=='decoded.glb').map(n=>pin(source.id+'/'+n));pin(source.id+'/decoded.glb');
  models.push({id:source.id,document:source.id+'/model.gltf',source,triangles,primitives,bounds,files:modelFiles});
 }
 // Saved overcast reflection radiance. It supplies glossy shape cues without live probes.
 const size=plan.environment.size;assert(size>=16&&size<=256&&Number.isInteger(Math.log2(size)),'Invalid reflection size');
 const skyInfo=RGBE_ReadHeader(skyBytes),sky=RGBE_ReadPixels(skyBytes,skyInfo),radiance=path.join(output,'radiance');mkdirSync(radiance);
 assert(Number.isFinite(plan.environment.exposure)&&plan.environment.exposure>0,'Invalid reflection exposure');
 for(let face=0;face<6;face++){const bytes=Buffer.alloc(size*size*16);for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const d=cubeDirection(face,(x+.5)/size*2-1,(y+.5)/size*2-1),u=(Math.atan2(d[0],d[2])/(Math.PI*2)+1)%1,v=Math.min(.999999,Math.max(0,.5-Math.asin(d[1])/Math.PI));
  const at=(Math.min(skyInfo.height-1,Math.floor(v*skyInfo.height))*skyInfo.width+Math.floor(u*skyInfo.width))*3;
  for(let k=0;k<3;k++)bytes.writeFloatLE(sky[at+k]*plan.environment.exposure,(y*size+x)*16+k*4);bytes.writeFloatLE(1,(y*size+x)*16+12);
 }writeFileSync(path.join(radiance,`probe-${face}.rgba32f`),bytes);pin(`radiance/probe-${face}.rgba32f`);}
 writeFileSync(path.join(output,'overcast.env'),await encodeEnvironment(radiance,size,plan.environment.samples));const environment=pin('overcast.env');
 const credits=plan.models.map(m=>`${m.id}: ${m.author}, ${m.sourcePage}, ${m.license}; source ${m.url}. Static derivative: decoded, ground-centered, material-adjusted and batched; prepared geometry retained; any earlier scan reduction is recorded separately.`).join('\n');writeFileSync(path.join(output,'CREDITS.txt'),credits+`\nReflection: ${plan.environment.author}, ${plan.environment.sourcePage}, ${plan.environment.license}; source ${plan.environment.url}. Exposure-adjusted and convolved offline.\n`);pin('CREDITS.txt');
 const report:PropReport={schemaVersion:1,models,environment,files,planSha256:sha256(planBytes),toolSha256:sha256(readFileSync(new URL(import.meta.url))),node:process.version,gltfTransform:JSON.parse(readFileSync(path.join(runtime,'node_modules/@gltf-transform/cli/package.json'),'utf8')).version,ktx:execFileSync(path.join(ktxDirectory,'ktx'),['--version'],{encoding:'utf8'}).trim(),materialTreatment:plan.glass.treatment,environmentSource:plan.environment,environmentTreatment:'Pinned photographic urban HDR radiance, exposure-adjusted, resampled to a static cube and GGX-convolved offline. Generic London street reflection, not an SF capture or live reflection. Diffuse irradiance suppressed.',status:'awaiting-user-visual-review'};
 for(const source of plan.models)pinnedRead(inputRoot,source.file,source);
 writeFileSync(path.join(output,'prepared.json'),json(report));return {output,preparedSha256:sha256(readFileSync(path.join(output,'prepared.json'))),models:models.map(m=>({id:m.id,triangles:m.triangles,primitives:m.primitives,bounds:m.bounds}))};
}
export function loadStaticProps(directory:string,policyBytes:Buffer){
 const policy=JSON.parse(policyBytes.toString()),reportBytes=localRead(directory,'prepared.json');assert(policy.schemaVersion===1&&policy.preparedSha256===sha256(reportBytes),'Changed prepared prop report');const report=JSON.parse(reportBytes.toString()) as PropReport;
 assert(report.schemaVersion===1&&Array.isArray(report.models)&&report.models.length&&Array.isArray(policy.mix)&&policy.mix.length,'Invalid prepared prop bundle');
 const pins=new Map<string,Pin>();for(const p of report.files){savedName(p.name);assert(!pins.has(p.name),'Duplicate prop file');pinnedRead(directory,p.name,p);pins.set(p.name,p);}
 const ids=new Set(report.models.map(m=>m.id));assert(ids.size===report.models.length&&[...policy.mix,...Object.values(policy.placementOverrides??{})].every(id=>typeof id==='string'&&ids.has(id)),'Invalid prop selection');
 for(const id of Object.keys(policy.placementOverrides??{}))assert(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(id),'Invalid prop placement override');
 for(const model of report.models){assert(/^[a-z][a-z0-9-]*$/.test(model.id),'Unsafe prop identity');const g=JSON.parse(pinnedRead(directory,model.document,pins.get(model.document)).toString());assert(!g.animations?.length&&!g.skins?.length,'Unexpected dynamic prop');for(const resource of [...g.buffers??[],...g.images??[]]){savedName(resource.uri);const name=path.posix.join(path.posix.dirname(model.document),resource.uri);assert(model.files.some(p=>p.name===name),'Unowned prop dependency');pinnedRead(directory,name,pins.get(name));}}
 return {policy,report,reportBytes,pins,read:(name:string)=>pinnedRead(directory,name,pins.get(name))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [input,plan,output,runtime,ktx]=process.argv.slice(2);if(!input||!plan||!output||!runtime||!ktx)throw Error('Usage: static-props.ts <source-root> <plan.json> <fresh-output> <gltf-transform-runtime> <KTX-bin-directory>');console.log(json(await prepareStaticProps(input,plan,output,runtime,ktx)));}
