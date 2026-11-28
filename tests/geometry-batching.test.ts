import {describe,it,expect,afterEach} from 'vitest';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {toGltf} from '../src/import/gltf';
import type {LegacyMesh,MeshMaterial} from '../src/import/b3d';
import {batchGltfPrimitives,geometryFingerprint} from '../tools/content/gltf-batching';
import {buildGeometryDelivery} from '../tools/content/geometry-delivery';
import {sha256} from '../tools/content/saved-inputs';
import {verifyCanonicalContent} from '../tools/content/verify';
import {pruneFamilyOwner} from '../tools/content/pruneFamily';
import {AbstractMesh,NullEngine,Scene,TransformNode} from '@babylonjs/core';
import {loadGltfContainer} from '../src/client/gltfLoader';
import {freezeSceneryPlacement} from '../src/client/sceneryPlacement';
const roots:string[]=[];afterEach(()=>roots.splice(0).forEach(r=>rmSync(r,{recursive:true,force:true})));
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function shape(offset:number,material:MeshMaterial):LegacyMesh{return {vertices:[{position:[offset+.1,0,0],uv:[-.1,0],normal:[0,0,1]},{position:[offset+1,0,0],uv:[1,0],normal:[0,0,1]},{position:[offset,1,0],uv:[0,1],normal:[0,0,1]}],faces:[{indices:[0,1,2],material,doubleSided:false}]};}
function geometry(){const opaque:MeshMaterial={color:[1,1,1,1]},mask:MeshMaterial={color:[1,0,0,1],alphaMode:'MASK'},blend:MeshMaterial={color:[1,1,1,.5]},glow:MeshMaterial={color:[1,1,1,1],blendMode:'additive',glow:{halfDistanceMeters:10,exponent:2}};return toGltf([shape(0,opaque),shape(2,blend),shape(4,opaque),shape(6,mask),shape(8,glow),shape(10,mask),shape(12,blend),shape(14,glow)],()=>undefined);}

describe('lossless static glTF batching',()=>{
 it('keeps a bound moving door independent after Babylon changes a multi-primitive node into one mesh',async()=>{
  const material:MeshMaterial={color:[1,1,1,1]},source=toGltf([shape(0,material),shape(2,material)],()=>undefined),g=source.json as any;
  g.nodes=[{name:'left door',mesh:0,translation:[-1,0,0]},{name:'right door',mesh:0,translation:[1,0,0]}];g.scenes[0].nodes=[0,1];
  const result=batchGltfPrimitives(g,[Buffer.from(source.binary)]);expect(result.after).toBe(1);result.document.buffers[0].uri='data:application/octet-stream;base64,'+result.binary.toString('base64');
  const engine=new NullEngine(),scene=new Scene(engine);
  try{
   const container=await loadGltfContainer(result.document,scene),instance=container.instantiateModelsToScene(name=>name,false),all=instance.rootNodes.flatMap(root=>[root,...root.getDescendants()]);
   const left=all.find(n=>n.name==='left door') as TransformNode,right=all.find(n=>n.name==='right door') as TransformNode;expect(left).toBeInstanceOf(TransformNode);expect(right).toBeInstanceOf(TransformNode);
   const pane=left instanceof AbstractMesh?left:left.getChildMeshes()[0],before=pane.computeWorldMatrix(true).getTranslation().clone();
   instance.rootNodes.forEach(root=>{if(root instanceof TransformNode)freezeSceneryPlacement(root,new Set([left]));});const held=right.computeWorldMatrix(true).clone();left.position.x+=.5;
   expect(pane.computeWorldMatrix(true).getTranslation().subtract(before).length()).toBeCloseTo(.5);expect(right.getWorldMatrix().equals(held)).toBe(true);
  }finally{engine.dispose();}
 });
 it('preserves indexed position/UV/normal bytes and winding, materials, nodes and independently moving mesh boundaries',()=>{
  const source=geometry(),g=source.json as any;g.meshes.push(structuredClone(g.meshes[0]));g.nodes=[{name:'left door',mesh:0,translation:[-1,0,0]},{name:'right door',mesh:1,translation:[1,0,0]}];g.scenes[0].nodes=[0,1];
  const original=structuredClone(g),binary=Buffer.from(source.binary),result=batchGltfPrimitives(g,[binary]);
  expect(result.changed).toBe(true);expect(result.before).toBe(16);expect(result.after).toBe(12);
  expect(result.document.nodes).toEqual(original.nodes);expect(result.document.materials).toEqual(original.materials);
  expect(result.document.meshes).toHaveLength(2);expect(result.document.meshes[0].primitives).toHaveLength(6);
  expect(geometryFingerprint(result.document,[result.binary])).toEqual(geometryFingerprint(g,[binary]));
  expect(g).toEqual(original);expect(source.binary).toEqual(binary);
  expect(batchGltfPrimitives(result.document,[result.binary]).changed).toBe(false);
 });
 it('supports interleaved attribute strides, accessor offsets, normalized bytes, non-indexed triangles and multiple buffers',()=>{
  const data=Buffer.alloc(3*20+4);for(let i=0;i<3;i++){data.writeFloatLE(i,i*20+4);data.writeFloatLE(i%2,i*20+8);data.writeFloatLE(0,i*20+12);data.set([i,128,255,255],i*20+16);}
  const g:any={asset:{version:'2.0'},buffers:[{byteLength:data.length},{byteLength:data.length}],bufferViews:[{buffer:0,byteLength:data.length,byteStride:20},{buffer:1,byteLength:data.length,byteStride:20}],accessors:[0,1].flatMap(buffer=>[{bufferView:buffer,byteOffset:4,componentType:5126,count:3,type:'VEC3'},{bufferView:buffer,byteOffset:16,componentType:5121,normalized:true,count:3,type:'VEC4'}]),meshes:[{primitives:[{attributes:{POSITION:0,COLOR_0:1}},{attributes:{POSITION:2,COLOR_0:3}}]}]};
  const result=batchGltfPrimitives(g,[data,data]);expect(result.after).toBe(1);expect(geometryFingerprint(result.document,[result.binary])).toEqual(geometryFingerprint(g,[data,data]));
 });
 it('leaves sparse, morph, skin and unknown extension documents untouched and rejects corrupt index/buffer ranges',()=>{
  for(const edit of [(g:any)=>{g.skins=[{}];},(g:any)=>{g.accessors[0].sparse={};},(g:any)=>{g.extensionsUsed=['EXT_mesh_gpu_instancing'];},(g:any)=>{g.meshes[0].primitives[0].targets=[{}];}]){const s=geometry(),g=s.json as any;edit(g);expect(batchGltfPrimitives(g,[Buffer.from(s.binary)]).changed).toBe(false);}
  const s=geometry(),g=s.json as any;g.accessors[0].count=99999;expect(()=>batchGltfPrimitives(g,[Buffer.from(s.binary)])).toThrow('bounds');
  const bad=geometry(),b=Buffer.from(bad.binary),a=(bad.json as any).accessors[3],v=(bad.json as any).bufferViews[a.bufferView];b.writeUInt32LE(99999,v.byteOffset);expect(()=>batchGltfPrimitives(bad.json,[b])).toThrow('index');
 });
});
function inventory(root:string,prefix=''):Record<string,string>{return Object.fromEntries(readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?Object.entries(inventory(path.join(root,e.name),prefix+e.name+'/')):[[prefix+e.name,sha256(readFileSync(path.join(root,e.name)))]]));}
function fixture(){
 const parent=mkdtempSync(path.join(tmpdir(),'geometry-delivery-'));roots.push(parent);const source=path.join(parent,'source');cpSync('fixtures/development',source,{recursive:true});
 const prefix='/content/routes/harbour-test/',manifestUrl=prefix+'manifest.json',file=path.join(source,manifestUrl),manifest=JSON.parse(readFileSync(file,'utf8')),meshUrl=prefix+'platform.gltf',g=JSON.parse(readFileSync(path.join(source,meshUrl),'utf8'));g.meshes[0].primitives.push(structuredClone(g.meshes[0].primitives[0]));writeFileSync(path.join(source,meshUrl),json(g));
 const serviceUrl=manifest.variants['harbour-test'].serviceUrl,service=JSON.parse(readFileSync(path.join(source,serviceUrl),'utf8'));
 for(const a of Object.values(service.assets) as any[])if(a.url===meshUrl){a.bytes=json(g).length;a.sha256=sha256(json(g));}
 writeFileSync(path.join(source,serviceUrl),json(service));
 for(const p of manifest.files){const b=readFileSync(path.join(source,p.url));p.bytes=b.length;p.sha256=sha256(b);}writeFileSync(file,json(manifest));
 return {parent,source,prefix,manifestUrl,serviceUrl,service,manifest};
}
it('builds a complete, source-pinned package with unchanged operations, catalog, train and exact evidence; is deterministic and idempotent',()=>{
 const f=fixture(),before=inventory(f.source),out=path.join(f.parent,'optimized');
 const report=buildGeometryDelivery(f.source,out,[f.manifestUrl]);expect(report.owners[0].changedAssets).toBeGreaterThan(0);expect(inventory(f.source)).toEqual(before);expect(verifyCanonicalContent(out).launches).toBe(1);
 const service=JSON.parse(readFileSync(path.join(out,f.serviceUrl),'utf8'));expect({...service,assets:null}).toEqual({...f.service,assets:null});
 const oldAsset=Object.values(f.service.assets).find((a:any)=>a.url===f.prefix+'platform.gltf') as any,newAsset=service.assets[oldAsset.id];expect(newAsset.url).not.toBe(oldAsset.url);expect({...newAsset,url:null,bytes:0,sha256:null}).toEqual({...oldAsset,url:null,bytes:0,sha256:null});
 const m=JSON.parse(readFileSync(path.join(out,f.manifestUrl),'utf8'));expect({...m.variants['harbour-test'],evidence:undefined}).toEqual({...f.manifest.variants['harbour-test'],evidence:undefined});expect(m.geometryDelivery.profile).toBe('static-primitives-v1');
 expect(readFileSync(path.join(out,'content/catalog.json'))).toEqual(readFileSync(path.join(f.source,'content/catalog.json')));
 expect(inventory(path.join(out,'content/trains'))).toEqual(inventory(path.join(f.source,'content/trains')));
 for(const pin of f.manifest.files)if(!/\.(gltf|bin)$/.test(pin.url)&&pin.url!==f.serviceUrl)expect(readFileSync(path.join(out,pin.url))).toEqual(readFileSync(path.join(f.source,pin.url)));
 const again=path.join(f.parent,'again');buildGeometryDelivery(f.source,again,[f.manifestUrl]);expect(inventory(path.join(out,'content'))).toEqual(inventory(path.join(again,'content')));
 const idempotent=path.join(f.parent,'idempotent');buildGeometryDelivery(out,idempotent,[f.manifestUrl]);expect(inventory(path.join(out,'content'))).toEqual(inventory(path.join(idempotent,'content')));
 const catalog=JSON.parse(readFileSync(path.join(out,'content/catalog.json'),'utf8'));pruneFamilyOwner(out,'routes','harbour-test',['harbour-test'],catalog);expect(verifyCanonicalContent(out).packages).toBe(2);expect(JSON.parse(readFileSync(path.join(out,m.geometryDelivery.reportUrl),'utf8')).profile).toBe('static-primitives-v1');
});
it('refuses in-place/existing destinations, changed pins and symlink dependencies',()=>{
 const f=fixture();expect(()=>buildGeometryDelivery(f.source,f.source,[f.manifestUrl])).toThrow('separate');
 writeFileSync(path.join(f.source,f.prefix+'platform.gltf'),'changed');expect(()=>buildGeometryDelivery(f.source,path.join(f.parent,'bad'),[f.manifestUrl])).toThrow('hash mismatch');
 const clean=fixture(),mesh=path.join(clean.source,clean.prefix+'platform.gltf'),saved=readFileSync(mesh),outside=path.join(clean.parent,'outside.gltf');writeFileSync(outside,saved);rmSync(mesh);symlinkSync(outside,mesh);expect(()=>buildGeometryDelivery(clean.source,path.join(clean.parent,'linked'),[clean.manifestUrl])).toThrow('Symlink');
});
it('rewrites nested hashed JSON resource pins and retains original geometry required by exact evidence',()=>{
 const f=fixture(),meshUrl=f.prefix+'platform.gltf',mesh=readFileSync(path.join(f.source,meshUrl)),manifest=JSON.parse(readFileSync(path.join(f.source,f.manifestUrl),'utf8'));
 const resourceBytes=json({resource:{url:meshUrl,sha256:sha256(mesh),bytes:mesh.length}}),resourceUrl=f.prefix+'assets/'+sha256(resourceBytes)+'.json';
 const evidenceUrl=f.prefix+'evidence.json',evidence=json({reviewedMesh:meshUrl});
 const put=(url:string,b:Buffer)=>{const file=path.join(f.source,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);manifest.files.push({url,sha256:sha256(b),bytes:b.length});};
 put(resourceUrl,resourceBytes);put(evidenceUrl,evidence);manifest.variants['harbour-test'].evidence={review:evidenceUrl};
 const serviceFile=path.join(f.source,f.serviceUrl),service=JSON.parse(readFileSync(serviceFile,'utf8'));
 const updatedService=json({...service,resourceUrl});writeFileSync(serviceFile,updatedService);
 Object.assign(manifest.files.find((pin:any)=>pin.url===f.serviceUrl),{sha256:sha256(updatedService),bytes:updatedService.length});
 writeFileSync(path.join(f.source,f.manifestUrl),json(manifest));
 const out=path.join(f.parent,'nested');buildGeometryDelivery(f.source,out,[f.manifestUrl]);const next=JSON.parse(readFileSync(path.join(out,f.manifestUrl),'utf8')),url=JSON.parse(readFileSync(path.join(out,next.variants['harbour-test'].serviceUrl),'utf8')).resourceUrl;
 expect(url).not.toBe(resourceUrl);expect(path.basename(url,'.json')).toBe(sha256(readFileSync(path.join(out,url))));
 const resource=JSON.parse(readFileSync(path.join(out,url),'utf8')).resource,b=readFileSync(path.join(out,resource.url));expect(resource).toMatchObject({sha256:sha256(b),bytes:b.length});expect(resource.url).not.toBe(meshUrl);
 expect(readFileSync(path.join(out,evidenceUrl))).toEqual(evidence);expect(readFileSync(path.join(out,meshUrl))).toEqual(mesh);expect(verifyCanonicalContent(out).packages).toBe(2);
});
