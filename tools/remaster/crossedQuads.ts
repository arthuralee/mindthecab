/** Offline repair of expanded, coplanar bow-tie quads. Never changes their four corners. */
import {accessor} from './railProfiles';
import {crossedQuadOrder} from '../../src/import/quad';
const sub=(a:number[],b:number[])=>a.map((v,i)=>v-b[i]);
const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
const equal=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i])<1e-6);
export function repairCrossedQuads(g:any,buffers:Buffer[], accept?: (corners:number[][])=>boolean) {
 let repaired=0;
 const write=(index:number,vertex:number,value:number[])=>{
  const a=g.accessors[index],v=g.bufferViews[a.bufferView];
  if(a.componentType!==5126||a.sparse)throw Error('Crossed-quad repair requires plain float attributes');
  const stride=v.byteStride??value.length*4,start=(v.byteOffset??0)+(a.byteOffset??0)+vertex*stride;
  value.forEach((n,i)=>buffers[v.buffer].writeFloatLE(n,start+i*4));
 };
 for(const mesh of g.meshes??[])for(const p of mesh.primitives){
  if(p.mode!==undefined&&p.mode!==4)continue;
  const positions=accessor(g,buffers,p.attributes.POSITION),indices=p.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,p.indices).flat();
  // Only the importer’s expanded fan layout has safe independent attribute slots.
  if(indices.some((v:number,i:number)=>v!==i))continue;
  const attributes=Object.fromEntries(Object.entries(p.attributes).map(([name,index])=>[name,accessor(g,buffers,index as number)]));
  // Source-bound callers may identify quads after an odd number of triangles.
  // Historical unbound use retains its original six-vertex alignment.
  for(let i=0;i+5<indices.length;i+=accept?3:6){
   const v=positions.slice(i,i+6);if(!equal(v[0],v[3])||!equal(v[1],v[5]))continue;
   const corners=[v[0],v[2],v[1],v[4]],perimeter=crossedQuadOrder(corners);
   if(!perimeter||accept&&!accept(corners))continue;
   const slots=[0,2,1,4],order=[perimeter[0],perimeter[2],perimeter[1],perimeter[0],perimeter[3],perimeter[2]].map(j=>slots[j]),out=order.map(j=>v[j]);
   const na=cross(sub(out[1],out[0]),sub(out[2],out[0])),nb=cross(sub(out[4],out[3]),sub(out[5],out[3]));
   if(dot(na,nb)<=0)continue;
   for(const [name,index]of Object.entries(p.attributes))for(let k=0;k<6;k++)write(index as number,i+k,attributes[name][i+order[k]]);
   // Fix generated flat normals along with the corrected triangles. Authored
   // corner normals keep their original association, like the UV coordinates.
   if(p.attributes.NORMAL!==undefined){
    const old=[cross(sub(v[1],v[0]),sub(v[2],v[0])),cross(sub(v[4],v[3]),sub(v[5],v[3]))].map(n=>n.map(x=>x/Math.hypot(...n)));
    if(attributes.NORMAL.slice(i,i+6).every((n:number[],k:number)=>equal(n,old[Math.floor(k/3)]))){
     const next=[na,nb].map(n=>n.map(x=>x/Math.hypot(...n)));
     for(let k=0;k<6;k++)write(p.attributes.NORMAL,i+k,next[Math.floor(k/3)]);
    }
   }
   repaired++;
   if(accept)i+=3;
  }
 }
 return repaired;
}
