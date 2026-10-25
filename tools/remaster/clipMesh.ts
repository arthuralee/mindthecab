import {readAccessor} from './islandSource';
/** Bake a former runtime clipping plane into saved source geometry, interpolating UVs/normals. */
export function clipSourceMesh(input:any,buffers:Uint8Array[],distance:(position:number[])=>number) {
 const gltf=structuredClone(input),parts:Uint8Array[]=[],primitives:any[]=[];let offset=0;
 gltf.buffers=[];gltf.bufferViews=[];gltf.accessors=[];
 const accessor=(values:number[],size:number,index=false)=>{
  const array=index?new Uint32Array(values):new Float32Array(values),bytes=new Uint8Array(array.buffer);parts.push(bytes);
  const view=gltf.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target:index?34963:34962})-1;offset+=bytes.length;
  const result:any={bufferView:view,componentType:index?5125:5126,count:values.length/size,type:size===1?'SCALAR':`VEC${size}`};
  if(size===3&&!index&&values.length){result.min=[0,1,2].map(i=>Math.min(...values.filter((_,j)=>j%3===i)));result.max=[0,1,2].map(i=>Math.max(...values.filter((_,j)=>j%3===i)));}
  return gltf.accessors.push(result)-1;
 };
 let changed=false;
 for(const primitive of input.meshes[0].primitives){
  if(primitive.mode!==undefined&&primitive.mode!==4||Object.keys(primitive.attributes).some(key=>!['POSITION','NORMAL','TEXCOORD_0'].includes(key)))throw Error('Boundary clipping needs a triangle mesh with position/normal/UV attributes');
  const positions=readAccessor(input,buffers,primitive.attributes.POSITION),normals=readAccessor(input,buffers,primitive.attributes.NORMAL),uvs=readAccessor(input,buffers,primitive.attributes.TEXCOORD_0),indices=readAccessor(input,buffers,primitive.indices);
  const out:number[][]=[];
  for(let i=0;i<indices.length;i+=3){let polygon=indices.slice(i,i+3).map(index=>[...positions.slice(index*3,index*3+3),...normals.slice(index*3,index*3+3),...uvs.slice(index*2,index*2+2)]);const next:number[][]=[];
   for(let j=0;j<polygon.length;j++){const a=polygon[j],b=polygon[(j+1)%polygon.length],da=distance(a.slice(0,3)),db=distance(b.slice(0,3));if(da<=0)next.push(a);else changed=true;if((da<0&&db>0)||(da>0&&db<0)){const t=da/(da-db);next.push(a.map((value,k)=>value+(b[k]-value)*t));}}
   polygon=next;for(let j=1;j+1<polygon.length;j++)out.push(polygon[0],polygon[j],polygon[j+1]);
  }
  if(out.length)primitives.push({...primitive,attributes:{POSITION:accessor(out.flatMap(vertex=>vertex.slice(0,3)),3),NORMAL:accessor(out.flatMap(vertex=>vertex.slice(3,6)),3),TEXCOORD_0:accessor(out.flatMap(vertex=>vertex.slice(6,8)),2)},indices:accessor(out.map((_,i)=>i),1,true)});
 }
 const bytes=new Uint8Array(offset);let cursor=0;for(const part of parts){bytes.set(part,cursor);cursor+=part.length;}
 gltf.meshes[0].primitives=primitives;gltf.buffers=[{uri:'clipped.bin',byteLength:bytes.length}];
 return {changed,gltf,bytes,empty:primitives.length===0};
}
