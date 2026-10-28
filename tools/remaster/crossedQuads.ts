/** Offline repair of expanded, coplanar bow-tie quads. Never changes their four corners. */
import {accessor} from './railProfiles';
const sub=(a:number[],b:number[])=>a.map((v,i)=>v-b[i]);
const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
const equal=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i])<1e-6);
export function repairCrossedQuads(g:any,buffers:Buffer[]) {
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
  for(let i=0;i+5<indices.length;i+=6){
   const v=positions.slice(i,i+6);if(!equal(v[0],v[3])||!equal(v[1],v[5]))continue;
   const n=cross(sub(v[1],v[0]),sub(v[2],v[0])),m=cross(sub(v[4],v[3]),sub(v[5],v[3])),nl=Math.hypot(...n),ml=Math.hypot(...m);
   if(nl<1e-7||ml<1e-7||dot(n,m)/(nl*ml)>-.99999)continue;
   const unique=[v[0],v[1],v[2],v[4]];if(unique.some((a,j)=>unique.slice(j+1).some(b=>equal(a,b))))continue;
   const drop=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))),project=(p:number[])=>p.filter((_,j)=>j!==drop);
   const polygon=[v[0],v[2],v[1],v[4]].map(project),orient=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   const crosses=(a:number[],b:number[],c:number[],d:number[])=>orient(a,b,c)*orient(a,b,d)<-1e-12&&orient(c,d,a)*orient(c,d,b)<-1e-12;
   if(!crosses(polygon[0],polygon[1],polygon[2],polygon[3])&&!crosses(polygon[1],polygon[2],polygon[3],polygon[0]))continue;
   // Original [a,c,b,a,d,c] becomes [a,d,b,a,c,d]. The two new triangles
   // must agree in winding and cover the same coplanar four-corner envelope.
   const order=[0,4,2,3,1,4],out=order.map(j=>v[j]);
   const na=cross(sub(out[1],out[0]),sub(out[2],out[0])),nb=cross(sub(out[4],out[3]),sub(out[5],out[3]));
   if(dot(na,nb)<=0)continue;
   for(const [name,index]of Object.entries(p.attributes))for(let k=0;k<6;k++)write(index as number,i+k,attributes[name][i+order[k]]);
   repaired++;
  }
 }
 return repaired;
}
