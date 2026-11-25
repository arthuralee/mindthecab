/** Assemble source-verified offline lighting into saved glTFs; no runtime authoring. */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sharp} from '../f-remaster/surfaces';
import {SceneDetail} from './sceneDetail';
import {accessor} from './railProfiles';
import {sha256} from '../content/saved-inputs';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export async function assembleSavedLighting(scenes:any[],bake:string,service:any,read:(url:string)=>Buffer,asset:(b:Buffer,ext:string)=>string,finishMaterial?:(material:any,sourceIndex:number)=>void){
 const parse=(file:string)=>JSON.parse(readFileSync(file,'utf8')),mappings:any[]=[];
 for(const item of scenes){
  if(!item.bake)continue;
  const g=JSON.parse(read(item.url).toString()),oldNodes=structuredClone(g.nodes),result=parse(path.join(bake,`mesh-${item.chunk}.json`)),d=new SceneDetail(g),raw=readFileSync(path.join(bake,`diffuse-${item.chunk}.rgb`));
  assert.equal(raw.length,result.size*result.size*3);const atlas=asset(await sharp(raw,{raw:{width:result.size,height:result.size,channels:3}}).png().toBuffer(),'.png');
  const lightingMode=result.lightingMode??'diffuse';assert(['diffuse','irradiance'].includes(lightingMode),'Invalid saved lighting mode');assert.equal(lightingMode,parse(path.join(bake,'bake-report.json')).lightingMode??'diffuse','Lighting report/mesh mode mismatch');
  const image=g.images.length;g.images.push({uri:atlas});const texture=g.textures.length;g.textures.push({source:image,sampler:0});const materials=new Map<number,number>();
  for(const m of g.materials)if(/adv_00[1-9]\.bmp/.test(m.name??'')){m.extras={...m.extras,emissionOnly:true};m.emissiveFactor=[.5,.5,.5];}
  const bakedMaterial=(original:number)=>{
   if(materials.has(original))return materials.get(original)!;const next=g.materials.length,m=structuredClone(g.materials[original]);m.name+=' / saved '+lightingMode+' transport';m.emissiveTexture={index:texture,texCoord:2};m.emissiveFactor=[1,1,1];m.extensions={...m.extensions,KHR_materials_emissive_strength:{emissiveStrength:result.radianceScale}};m.extras={...m.extras};delete m.extras.bakedDiffuse;delete m.extras.bakedIrradiance;delete m.extras.emissionOnly;m.extras[lightingMode==='irradiance'?'bakedIrradiance':'bakedDiffuse']=true;finishMaterial?.(m,original);g.materials.push(m);materials.set(original,next);return next;
  };
  let triangles=0;
  for(const object of result.meshes){
   assert(!item.dynamicNodes.includes(object.node),'Moving source leaf entered diffuse bake');
   const node=g.nodes[object.node],original=g.meshes[node.mesh],replaced=new Set(object.primitives.map((v:any)=>v.material)),primitives=original.primitives.filter((q:any)=>!replaced.has(q.material));
   for(const q of object.primitives){
    assert(item.bakeMaterials.includes(q.material),'Unselected material entered bake');const length=q.position.length;assert(length>0&&length%3===0&&['normal','uv0','uv1','uv2'].every(k=>q[k].length===length),'Invalid baked mesh attributes');
    const buffers=g.buffers.map((v:any)=>read(v.uri)),source:number[][]=[];
    for(const primitive of original.primitives.filter((v:any)=>v.material===q.material)){
     const positions=accessor(g,buffers,primitive.attributes.POSITION),indices=primitive.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,primitive.indices).flat();
     source.push(...indices.map((i:number)=>positions[i]));
    }
    const order=(a:number[],b:number[])=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2],saved=[...q.position].sort(order);source.sort(order);
    assert.equal(saved.length,source.length,'Baked source vertex count changed');
    assert(saved.every((v:number[],i:number)=>v.every((n:number,k:number)=>Math.abs(n-source[i][k])<1e-4)),'Baked source positions changed');
    // Separate irradiance makes original colour-UV association visible again.
    // Match full position/UV corners, including coincident seam vertices.
    const originals=original.primitives.filter((v:any)=>v.material===q.material);
    if(originals.every((v:any)=>v.attributes.TEXCOORD_0!==undefined)){
     const corners:number[][]=[];
     for(const primitive of originals){
      const positions=accessor(g,buffers,primitive.attributes.POSITION),uv=accessor(g,buffers,primitive.attributes.TEXCOORD_0),indices=primitive.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,primitive.indices).flat();
      corners.push(...indices.map((i:number)=>[...positions[i],...uv[i]]));
     }
     const byCorner=(a:number[],b:number[])=>{for(let k=0;k<a.length;k++)if(Math.abs(a[k]-b[k])>1e-5)return a[k]-b[k];return 0;};
     corners.sort(byCorner);const restored=q.position.map((v:number[],i:number)=>[...v,...q.uv0[i]]).sort(byCorner);
     assert.equal(corners.length,restored.length);assert(restored.every((v:number[],i:number)=>v.every((n:number,k:number)=>Math.abs(n-corners[i][k])<1e-4)),'Baked colour UV association changed');
    }
    primitives.push({attributes:{POSITION:d.attribute(q.position),NORMAL:d.attribute(q.normal),TEXCOORD_0:d.attribute(q.uv0,'VEC2'),TEXCOORD_1:d.attribute(q.uv1,'VEC2'),TEXCOORD_2:d.attribute(q.uv2,'VEC2')},material:bakedMaterial(q.material),mode:4});triangles+=length/3;
   }
   node.mesh=g.meshes.length;g.meshes.push({...original,name:original.name+'/baked-node-'+object.node,primitives});
  }
  d.finish(b=>asset(b,'.bin'));
  for(let i=0;i<oldNodes.length;i++){const{mesh:a,...next}=g.nodes[i],{mesh:b,...old}=oldNodes[i];assert.equal(a===undefined,b===undefined);assert.deepEqual(next,old,'Source node pose/hierarchy changed during bake');}
  const b=json(g),url=asset(b,'.gltf'),a=service.assets[item.assetId];a.url=url;a.bytes=b.length;if('sha256'in a)a.sha256=sha256(b);
  mappings.push({chunk:item.chunk,sourcePreparedUrl:item.url,outputUrl:url,atlasUrl:atlas,atlasSize:result.size,lightingMode,bakedNodes:result.meshes.length,bakedNodeIds:result.meshes.map((v:any)=>v.node),bakedMaterials:materials.size,bakedTriangles:triangles});
 }
 return mappings;
}
