import {it,expect} from 'vitest';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {assembleSavedLighting} from '../tools/remaster/savedLighting';
import {sha256} from '../tools/content/saved-inputs';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v));
function fixture(){
 const work=mkdtempSync(path.join(tmpdir(),'saved-lighting-')),positions=[[0,0,0],[1,0,0],[0,0,1]],data=Buffer.alloc(60);[...positions.flat(),0,0,1,0,0,1].forEach((v,i)=>data.writeFloatLE(v,i*4));
 const g:any={asset:{version:'2.0'},buffers:[{uri:'/geometry.bin',byteLength:60}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:24}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC2'}],materials:[{name:'Static wall',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1]}}],meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},material:0}]}],nodes:[{name:'source wall',mesh:0,translation:[0,0,4]}],scenes:[{nodes:[0]}],images:[],textures:[],samplers:[{}]};
 const result:{lightingMode?:string;size:number;radianceScale:number;meshes:any[]}={size:2,radianceScale:4,meshes:[{node:0,primitives:[{material:0,position:positions,normal:positions.map(()=>[0,1,0]),uv0:[[0,0],[1,0],[0,1]],uv1:[[0,0],[1,0],[0,1]],uv2:[[0,0],[1,0],[0,1]]}]}]};
 const save=()=>{writeFileSync(path.join(work,'mesh-10.json'),json(result));writeFileSync(path.join(work,'bake-report.json'),json({...(result.lightingMode?{lightingMode:result.lightingMode}:{})}));};save();writeFileSync(path.join(work,'diffuse-10.rgb'),Buffer.alloc(12,100));
 const outputs=new Map<string,Buffer>(),service={assets:{wall:{url:'/source.gltf',bytes:0}}};
 const read=(url:string)=>url==='/source.gltf'?json(g):url==='/geometry.bin'?data:outputs.get(url)!;
 const asset=(b:Buffer,ext:string)=>{const url='/saved/'+sha256(b)+ext;outputs.set(url,b);return url;};
 const scene={chunk:10,assetId:'wall',url:'/source.gltf',bake:true,bakeMaterials:[0],dynamicNodes:[] as number[]};return{work,result,save,outputs,service,read,asset,scene};
}
it('assembles saved radiance without moving the source node and rejects geometry drift',async()=>{
 const f=fixture();try{
  const mappings=await assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset),g=JSON.parse(f.outputs.get(f.service.assets.wall.url)!.toString());
  expect(mappings[0].bakedTriangles).toBe(1);expect(g.nodes[0].name).toBe('source wall');expect(g.nodes[0].translation).toEqual([0,0,4]);expect(g.materials.at(-1).extras.bakedDiffuse).toBe(true);expect(g.meshes[g.nodes[0].mesh].primitives[0].attributes.TEXCOORD_2).toBeDefined();
  f.result.meshes[0].primitives[0].position[1]=[2,0,0];f.save();await expect(assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset)).rejects.toThrow('Baked source positions changed');
 }finally{rmSync(f.work,{recursive:true,force:true});}
});
it('refuses to bake moving door nodes',async()=>{
 const f=fixture();try{f.scene.dynamicNodes=[0];await expect(assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset)).rejects.toThrow('Moving source leaf entered diffuse bake');}finally{rmSync(f.work,{recursive:true,force:true});}
});
it('applies an explicit material finish to the baked copy while preserving its source material and radiance binding',async()=>{
 const f=fixture();try{
  await assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset,(material,index)=>{expect(index).toBe(0);material.pbrMetallicRoughness.roughnessFactor=.78;});
  const g=JSON.parse(f.outputs.get(f.service.assets.wall.url)!.toString());expect(g.materials[0].pbrMetallicRoughness.roughnessFactor).toBeUndefined();expect(g.materials.at(-1).pbrMetallicRoughness.roughnessFactor).toBe(.78);expect(g.materials.at(-1).emissiveTexture.texCoord).toBe(2);
 }finally{rmSync(f.work,{recursive:true,force:true});}
});

it('keeps irradiance separate from original-UV base colour and rejects unknown bake modes',async()=>{
 const f=fixture();try{
  f.result.lightingMode='irradiance';f.save();await assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset);
  const g=JSON.parse(f.outputs.get(f.service.assets.wall.url)!.toString());expect(g.materials.at(-1).extras.bakedIrradiance).toBe(true);expect(g.materials.at(-1).extras.bakedDiffuse).toBeUndefined();expect(g.materials.at(-1).emissiveTexture.texCoord).toBe(2);expect(g.materials.at(-1).pbrMetallicRoughness.baseColorFactor).toEqual([1,1,1,1]);
  writeFileSync(path.join(f.work,'bake-report.json'),json({}));await expect(assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset)).rejects.toThrow('Lighting report/mesh mode mismatch');
  f.result.lightingMode='unknown';f.save();await expect(assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset)).rejects.toThrow('Invalid saved lighting mode');
 }finally{rmSync(f.work,{recursive:true,force:true});}
});

it('rejects changed colour UV associations even when saved positions remain identical',async()=>{
 const f=fixture();try{f.result.meshes[0].primitives[0].uv0[1]=[.5,0];f.save();await expect(assembleSavedLighting([f.scene],f.work,f.service,f.read,f.asset)).rejects.toThrow('Baked colour UV association changed');}finally{rmSync(f.work,{recursive:true,force:true});}
});
