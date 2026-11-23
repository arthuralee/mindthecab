/** Compact authored static glTF and bake optional linear illumination into RGBA8 vertices. */
import assert from 'node:assert/strict';
import {accessor} from '../remaster/railProfiles';
export type VertexShade=(position:number[],normal:number[],material:any)=>number[];
export function finishAuthoredGeometry(document:any,input:Buffer,shade?:VertexShade){
 assert(document.buffers.length===1&&!document.animations?.length&&!document.skins?.length,'Expected authored single-buffer static geometry');
 const source=structuredClone(document),g=structuredClone(document),chunks:Buffer[]=[],views:any[]=[],accessors:any[]=[];let bytes=0,beforeVertices=0,afterVertices=0;
 const append=(b:Buffer,template:any,count:number,target:number)=>{const pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}const bufferView=views.length;views.push({buffer:0,byteOffset:bytes,byteLength:b.length,target});chunks.push(b);bytes+=b.length;const index=accessors.length;accessors.push({...template,bufferView,byteOffset:0,count});return index;};
 for(const mesh of g.meshes)for(const p of mesh.primitives){
  assert(!p.targets&&(p.mode??4)===4,'Expected triangle geometry');
  const attrs=Object.entries(p.attributes).map(([name,index])=>({name,index:index as number,rows:accessor(source,[input],index as number),a:source.accessors[index as number]}));
  assert(attrs.every(a=>a.a.componentType===5126),'Expected authored floating attributes');
  const count=attrs[0].rows.length;assert(attrs.every(a=>a.rows.length===count),'Mismatched authored attributes');
  const names=attrs.map(a=>a.name),positions=attrs[names.indexOf('POSITION')].rows,normals=attrs[names.indexOf('NORMAL')].rows;
  const colors=shade?positions.map((v,i)=>{const c=shade([-v[0],v[1],v[2]],[-normals[i][0],normals[i][1],normals[i][2]],g.materials[p.material]);assert(c.length===3&&c.every(n=>Number.isFinite(n)&&n>=0&&n<=1),'Invalid saved illumination');return [...c.map(n=>Math.round(n*255)),255];}):undefined;
  const sizes=attrs.map(a=>a.rows[0].length*4),stride=sizes.reduce((a,b)=>a+b,0)+(colors?4:0),unique:Buffer[]=[],memo=new Map<string,number>(),remap:number[]=[];
  for(let i=0;i<count;i++){const row=Buffer.alloc(stride);let offset=0;for(const a of attrs)for(const value of a.rows[i]){assert(Number.isFinite(value),'Nonfinite authored geometry');row.writeFloatLE(value,offset);offset+=4;}if(colors)colors[i].forEach((v,j)=>row.writeUInt8(v,offset+j));const key=row.toString('hex');let index=memo.get(key);if(index===undefined){index=unique.length;memo.set(key,index);unique.push(row);}remap.push(index);}
  beforeVertices+=count;afterVertices+=unique.length;p.attributes={};let offset=0;
  for(let i=0;i<attrs.length;i++){const a=attrs[i],b=Buffer.alloc(unique.length*sizes[i]);unique.forEach((row,j)=>row.copy(b,j*sizes[i],offset,offset+sizes[i]));const {bufferView,byteOffset,count,min,max,...template}=a.a;const bounds=a.name==='POSITION'?{min:[0,1,2].map(k=>positions.reduce((v,p)=>Math.min(v,p[k]),Infinity)),max:[0,1,2].map(k=>positions.reduce((v,p)=>Math.max(v,p[k]),-Infinity))}:{};p.attributes[a.name]=append(b,{...template,...bounds},unique.length,34962);offset+=sizes[i];}
  if(colors){const b=Buffer.alloc(unique.length*4);unique.forEach((row,j)=>row.copy(b,j*4,offset,offset+4));p.attributes.COLOR_0=append(b,{componentType:5121,normalized:true,type:'VEC4'},unique.length,34962);}
  const indices=p.indices===undefined?Array.from({length:count},(_,i)=>i):accessor(source,[input],p.indices).flat(),small=unique.length<=65535,indexBytes=Buffer.alloc(indices.length*(small?2:4));indices.forEach((v,i)=>{assert(Number.isSafeInteger(v)&&v>=0&&v<count,'Invalid authored index');if(small)indexBytes.writeUInt16LE(remap[v],i*2);else indexBytes.writeUInt32LE(remap[v],i*4);});p.indices=append(indexBytes,{componentType:small?5123:5125,type:'SCALAR'},indices.length,34963);
 }
 g.accessors=accessors;g.bufferViews=views;g.buffers=[{...g.buffers[0],byteLength:bytes}];
 return {json:g,binary:Buffer.concat(chunks),report:{beforeVertices,afterVertices,inputBytes:input.length,outputBytes:bytes,bakedColor:!!shade}};
}
