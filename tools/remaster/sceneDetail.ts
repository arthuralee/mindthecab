/** Offline, right-handed glTF detail batching. Original nodes/accessors remain intact. */
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {accessor} from './railProfiles';
export type V=[number,number,number];
/** Replace explicitly reviewed legacy fixture faces, keeping original storage and node poses. */
export function replaceFixtureMaterials(g:any,materials:number[]){
 const selected=new Set(materials),changed:any[]=[];
 for(const[index,node]of g.nodes.entries()){
  if(node.mesh===undefined)continue;const original=g.meshes[node.mesh],removed=original.primitives.filter((p:any)=>selected.has(p.material));if(!removed.length)continue;
  const kept=original.primitives.filter((p:any)=>!selected.has(p.material));assert(kept.length,'Fixture selection would remove the whole station shell');
  const sourceMesh=node.mesh;node.mesh=g.meshes.length;g.meshes.push({...structuredClone(original),name:(original.name??'source')+'/fixture-replacement',primitives:structuredClone(kept)});changed.push({node:index,sourceMesh,replacementMesh:node.mesh,removedMaterials:removed.map((p:any)=>p.material)});
 }
 assert(changed.length,'Selected fixture materials are absent');assert([...selected].every(m=>changed.some(c=>c.removedMaterials.includes(m))),'Incomplete fixture replacement');return changed;
}
const minus=(a:V,b:V)=>a.map((x,i)=>x-b[i]) as V;
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export class SceneDetail {
 private chunks:Buffer[]=[];private bytes=0;private buffer:number;
 private groups=new Map<number,{positions:number[][];normals:number[][];colors:number[][];indices:number[][]}>();
 constructor(readonly g:any){this.buffer=g.buffers.length;}
 attribute(values:number[][],type='VEC3',indices=false){
  assert(values.length>0&&values.every(v=>v.every(Number.isFinite)),'Invalid detail attribute');
  const color=type==='VEC4'&&!indices,componentBytes=color?1:4,b=Buffer.alloc(values.length*values[0].length*componentBytes);let at=0;
  for(const row of values)for(const n of row){if(color)b.writeUInt8(Math.round(Math.max(0,Math.min(1,n))*255),at);else if(indices)b.writeUInt32LE(n,at);else b.writeFloatLE(n,at);at+=componentBytes;}
  const bufferView=this.g.bufferViews.length;this.g.bufferViews.push({buffer:this.buffer,byteOffset:this.bytes,byteLength:b.length,target:indices?34963:34962});this.bytes+=b.length;this.chunks.push(b);
  const id=this.g.accessors.length;this.g.accessors.push({bufferView,componentType:color?5121:indices?5125:5126,...(color?{normalized:true}:{}),count:values.length,type,...(type==='VEC3'?{min:[0,1,2].map(i=>values.reduce((a,v)=>Math.min(a,v[i]),Infinity)),max:[0,1,2].map(i=>values.reduce((a,v)=>Math.max(a,v[i]),-Infinity))}:{})});return id;
 }
 quad(points:V[],material:number,transform=Matrix.Identity(),color=[1,1,1,1]){
  let batch=this.groups.get(material);if(!batch){batch={positions:[],normals:[],colors:[],indices:[]};this.groups.set(material,batch);}
  const e=minus(points[1],points[0]),f=minus(points[2],points[0]),c=cross(e,f),len=Math.hypot(...c);assert(len>1e-10,'Degenerate detail face');
  const n=Vector3.TransformNormal(Vector3.FromArray(c.map(v=>v/len)),transform).normalize().asArray();
  const start=batch.positions.length;
  for(const point of points){batch.positions.push(Vector3.TransformCoordinates(Vector3.FromArray(point),transform).asArray());batch.normals.push(n);batch.colors.push(color);}
  for(const i of [0,1,2,0,2,3])batch.indices.push([start+i]);
 }
 box(center:V,size:V,material:number,transform=Matrix.Identity()){
  const p=Array.from({length:8},(_,i)=>center.map((n,k)=>n+((i>>k)&1?1:-1)*size[k]/2) as V);
  // Binary corners; outward RH winding, with inexpensive authored contact shading.
  for(const [face,shade]of [[[0,4,6,2],.72],[[1,3,7,5],.9],[[0,1,5,4],.55],[[2,6,7,3],1],[[0,2,3,1],.8],[[4,5,7,6],.8]]as [number[],number][])
   this.quad(face.map(i=>p[i]),material,transform,[shade,shade,shade,1]);
 }
 /** Six-sided pipe: highlights read as rounded without the cost of a smooth cylinder. */
 pipe(x:number,y:number,z0:number,z1:number,r:number,material:number,transform=Matrix.Identity()){
  for(let j=0;j<6;j++){const a=j*Math.PI/3,b=(j+1)*Math.PI/3;this.quad([[x+r*Math.cos(a),y+r*Math.sin(a),z0],[x+r*Math.cos(b),y+r*Math.sin(b),z0],[x+r*Math.cos(b),y+r*Math.sin(b),z1],[x+r*Math.cos(a),y+r*Math.sin(a),z1]],material,transform);}
 }
 /** Bake a sampled static shade into vertex colors, subdividing long source triangles offline. */
 bakeShade(primitive:any,buffers:Buffer[],shade:(position:number[],normal:number[])=>number,maxEdge=2.5){
  assert(primitive.mode===undefined||primitive.mode===4,'Only triangle surfaces can be baked');
  assert(primitive.attributes.COLOR_0===undefined,'Review inherited vertex colors before baking');
  const resolved=[...buffers,Buffer.concat(this.chunks)];
  const attributes=Object.fromEntries(Object.entries(primitive.attributes).map(([name,index])=>[name,accessor(this.g,resolved,index as number)]));
  const indices=primitive.indices===undefined?attributes.POSITION.map((_:any,i:number)=>i):accessor(this.g,buffers,primitive.indices).flat();
  const rows:Record<string,number[][]>=Object.fromEntries(Object.keys(attributes).map(k=>[k,[]]));rows.COLOR_0=[];
  type Vertex=Record<string,number[]>;
  const vertex=(index:number)=>Object.fromEntries(Object.entries(attributes).map(([k,v])=>[k,v[index]]));
  const middle=(a:Vertex,b:Vertex)=>Object.fromEntries(Object.keys(a).map(k=>[k,a[k].map((v,i)=>(v+b[k][i])/2)]));
  const emit=(a:Vertex,b:Vertex,c:Vertex,depth=0)=>{
   const vs=[a,b,c],lengths=vs.map((v,i)=>Math.hypot(...minus(v.POSITION as V,vs[(i+1)%3].POSITION as V))),edge=lengths.indexOf(Math.max(...lengths));
   if(lengths[edge]>maxEdge){assert(depth<20,'Excessive source subdivision');const x=vs[edge],y=vs[(edge+1)%3],z=vs[(edge+2)%3],m=middle(x,y);emit(x,m,z,depth+1);emit(m,y,z,depth+1);return;}
   for(const v of vs){for(const key of Object.keys(attributes))rows[key].push(v[key]);const light=shade(v.POSITION,v.NORMAL);rows.COLOR_0.push([light,light,light,1]);}
  };
  for(let i=0;i<indices.length;i+=3)emit(vertex(indices[i]),vertex(indices[i+1]),vertex(indices[i+2]));
  for(const [key,values]of Object.entries(rows))primitive.attributes[key]=this.attribute(values,key==='COLOR_0'?'VEC4':key.startsWith('TEXCOORD')?'VEC2':'VEC3');
  delete primitive.indices;
 }
 finish(uri:(b:Buffer)=>string){
  let triangles=0;
  for(const [material,b]of this.groups){const mesh=this.g.meshes.length;this.g.meshes.push({name:'Batched saved detail / '+this.g.materials[material].name,primitives:[{attributes:{POSITION:this.attribute(b.positions),NORMAL:this.attribute(b.normals),COLOR_0:this.attribute(b.colors,'VEC4')},indices:this.attribute(b.indices,'SCALAR',true),material,mode:4}]});
   const node=this.g.nodes.length;this.g.nodes.push({name:'saved-detail/'+material,mesh});this.g.scenes[this.g.scene??0].nodes.push(node);triangles+=b.indices.length/3;
  }
  assert(this.bytes>0,'Empty detail output');const binary=Buffer.concat(this.chunks);this.g.buffers.push({uri:uri(binary),byteLength:binary.length});return{triangles,batches:this.groups.size,bytes:binary.length};
 }
}
