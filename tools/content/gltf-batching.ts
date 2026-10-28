/** Lossless offline primitive batching. Node boundaries and transparent sorting stay intact. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {accessor} from '../remaster/railProfiles';

const components:Record<string,number>={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const sizes:Record<number,number>={5121:1,5123:2,5125:4,5126:4};
const json=(value:unknown)=>JSON.stringify(value);

/** Read exact attribute bytes, respecting accessor offsets and interleaved strides. */
function packed(g:any,buffers:readonly Buffer[],index:number):Buffer {
 const a=g.accessors?.[index],v=g.bufferViews?.[a?.bufferView];
 if(!a||!v||a.sparse||a.extensions||v.extensions||!components[a.type]||!sizes[a.componentType])throw Error('Unsupported accessor layout');
 const size=components[a.type]*sizes[a.componentType],stride=v.byteStride??size,offset=a.byteOffset??0,start=(v.byteOffset??0)+offset,b=buffers[v.buffer];
 if(!Number.isSafeInteger(a.count)||a.count<1||!Number.isSafeInteger(stride)||stride<size||!Number.isSafeInteger(start)||start<0||!b||offset+(a.count-1)*stride+size>v.byteLength||start+(a.count-1)*stride+size>b.length)throw Error('Invalid accessor bounds');
 const result=Buffer.alloc(a.count*size);
 for(let i=0;i<a.count;i++)b.copy(result,i*size,start+i*stride,start+i*stride+size);
 return result;
}
function description(a:any){const {bufferView,byteOffset,count,min,max,...rest}=a;return rest;}
function batchKey(g:any,p:any):string|undefined {
 const material=g.materials?.[p.material];
 if((p.mode??4)!==4||p.targets||p.extensions||p.extras||Object.keys(p).some(k=>!['attributes','indices','material','mode'].includes(k)))return;
 if(material?.alphaMode==='BLEND'||material?.extras?.sourceGlow||material?.extras?.sourceBlendMode)return;
 const attributes=Object.keys(p.attributes).sort();
 return json([p.material??null,attributes.map(name=>[name,description(g.accessors[p.attributes[name]])])]);
}
function indices(g:any,buffers:readonly Buffer[],p:any):number[]{
 const count=g.accessors[p.attributes.POSITION].count;
 const result=p.indices===undefined?Array.from({length:count},(_,i)=>i):accessor(g,buffers,p.indices).flat();
 if(result.some(i=>!Number.isSafeInteger(i)||i<0||i>=count))throw Error('Invalid primitive index');
 return result;
}
/** Per-mesh/material stream of indexed vertex bytes: detects UV, normal and winding changes. */
export function geometryFingerprint(g:any,buffers:readonly Buffer[]){
 const groups=new Map<string,{hash:ReturnType<typeof createHash>;vertices:number}>();
 for(const [meshIndex,mesh]of (g.meshes??[]).entries())for(const p of mesh.primitives){
  const names=Object.keys(p.attributes).sort(),key=json([meshIndex,p.material??null,p.mode??4,names.map(name=>[name,description(g.accessors[p.attributes[name]])])]);
  const group=groups.get(key)??{hash:createHash('sha256'),vertices:0};groups.set(key,group);
  const data=names.map(name=>({bytes:packed(g,buffers,p.attributes[name]),size:components[g.accessors[p.attributes[name]].type]*sizes[g.accessors[p.attributes[name]].componentType]}));
  for(const index of indices(g,buffers,p)){for(const a of data)group.hash.update(a.bytes.subarray(index*a.size,(index+1)*a.size));group.vertices++;}
 }
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,g])=>({key,vertices:g.vertices,sha256:g.hash.digest('hex')}));
}

export function batchGltfPrimitives(document:any,buffers:readonly Buffer[]){
 const before=(document.meshes??[]).reduce((n:number,m:any)=>n+m.primitives.length,0);
 const unchanged=(reason:string)=>({changed:false,document,binary:Buffer.alloc(0),before,after:before,reason});
 // Unknown accessor consumers and compressed/sparse layouts remain byte-exact.
 if(document.animations?.length||document.skins?.length||document.images?.some((i:any)=>i.bufferView!==undefined)||document.meshes?.some((m:any)=>m.weights||m.primitives.some((p:any)=>p.targets)))return unchanged('animated, skinned, morph or embedded-image document');
 if((document.extensionsUsed??[]).some((e:string)=>!/^KHR_materials_|^KHR_texture_transform$|^KHR_lights_punctual$/.test(e)))return unchanged('extension with potentially external accessor references');
 if((document.buffers??[]).some((b:any)=>Object.keys(b).some(k=>!['uri','byteLength'].includes(k))))return unchanged('buffer metadata');
 try{
  for(const mesh of document.meshes??[])for(const p of mesh.primitives){
   if(p.extensions)return unchanged('primitive extension');
   const count=document.accessors?.[p.attributes?.POSITION]?.count;if(!count)return unchanged('missing positions');
   for(const index of Object.values(p.attributes) as number[]){packed(document,buffers,index);if(document.accessors[index].count!==count)throw Error('Mismatched attribute counts');}
   if(p.indices!==undefined){packed(document,buffers,p.indices);const a=document.accessors[p.indices];if(a.type!=='SCALAR'||![5121,5123,5125].includes(a.componentType))return unchanged('unsupported indices');}
  }
 }catch(error){if(String(error).includes('Unsupported accessor layout'))return unchanged('unsupported accessor layout');throw error;}
 const g=structuredClone(document),workingBuffers=[...buffers],chunks:Buffer[]=[];let offset=0;
 const append=(bytes:Buffer,template:any,count:number,target:number)=>{
  const padding=(4-offset%4)%4;if(padding){chunks.push(Buffer.alloc(padding));offset+=padding;}
  const bufferView=g.bufferViews.length;g.bufferViews.push({buffer:workingBuffers.length,byteOffset:offset,byteLength:bytes.length,target});chunks.push(bytes);offset+=bytes.length;
  const index=g.accessors.length;g.accessors.push({...template,bufferView,byteOffset:0,count});return index;
 };
 let merged=0;
 for(const mesh of g.meshes??[]){
  const groups=new Map<string,any[]>();
  for(const p of mesh.primitives){const key=batchKey(g,p);if(key!==undefined){const group=groups.get(key)??[];group.push(p);groups.set(key,group);}}
  const replacements=new Map<any,any>(),removed=new Set<any>();
  for(const group of groups.values()){
   if(group.length<2)continue;
   const first=group[0],attributes:Record<string,number>={};
   for(const name of Object.keys(first.attributes)){
    const source=first.attributes[name],template={...g.accessors[source]},bytes=Buffer.concat(group.map(p=>packed(g,workingBuffers,p.attributes[name]))),count=group.reduce((n,p)=>n+g.accessors[p.attributes[name]].count,0);
    if(template.min||template.max||name==='POSITION'){
     const rows=group.flatMap(p=>accessor(g,workingBuffers,p.attributes[name])),size=components[template.type];
     template.min=Array(size).fill(Infinity);template.max=Array(size).fill(-Infinity);
     for(const row of rows)for(let i=0;i<size;i++){if(!Number.isFinite(row[i]))throw Error('Non-finite geometry');template.min[i]=Math.min(template.min[i],row[i]);template.max[i]=Math.max(template.max[i],row[i]);}
    }
    attributes[name]=append(bytes,template,count,34962);
   }
   const values:number[]=[];let base=0;
   for(const p of group){const input=indices(g,workingBuffers,p);if(input.length%3)throw Error('Incomplete triangle primitive');for(const i of input){if(i+base>0xffffffff)throw Error('Batched index exceeds uint32');values.push(i+base);}base+=g.accessors[p.attributes.POSITION].count;}
   const bytes=Buffer.alloc(values.length*4);values.forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
   replacements.set(first,{...first,attributes,indices:append(bytes,{componentType:5125,type:'SCALAR'},values.length,34963)});
   group.slice(1).forEach(p=>removed.add(p));merged+=group.length-1;
  }
  mesh.primitives=mesh.primitives.filter((p:any)=>!removed.has(p)).map((p:any)=>replacements.get(p)??p);
 }
 if(!merged)return unchanged('already batched or no compatible static primitives');
 workingBuffers.push(Buffer.concat(chunks));
 // Compact all referenced accessors into one buffer; do not ship obsolete geometry copies.
 const outputChunks:Buffer[]=[],views:any[]=[],accessors:any[]=[],memo=new Map<number,number>();let length=0;
 const copy=(index:number,target:number)=>{
  if(memo.has(index))return memo.get(index)!;
  const bytes=packed(g,workingBuffers,index),padding=(4-length%4)%4;if(padding){outputChunks.push(Buffer.alloc(padding));length+=padding;}
  const next=accessors.length;memo.set(index,next);views.push({buffer:0,byteOffset:length,byteLength:bytes.length,target});outputChunks.push(bytes);length+=bytes.length;
  accessors.push({...g.accessors[index],bufferView:views.length-1,byteOffset:0});return next;
 };
 for(const mesh of g.meshes)for(const p of mesh.primitives){for(const name of Object.keys(p.attributes))p.attributes[name]=copy(p.attributes[name],34962);if(p.indices!==undefined)p.indices=copy(p.indices,34963);}
 g.accessors=accessors;g.bufferViews=views;g.buffers=[{uri:'geometry.bin',byteLength:length}];
 const binary=Buffer.concat(outputChunks);
 assert.deepEqual(g.nodes,document.nodes);assert.deepEqual(g.materials,document.materials);assert.deepEqual(g.scenes,document.scenes);
 assert.deepEqual(geometryFingerprint(g,[binary]),geometryFingerprint(document,buffers),'Batching changed indexed vertex attributes or triangle winding');
 return {changed:true,document:g,binary,before,after:before-merged,reason:'compatible static triangle primitives'};
}
