/** Rebuild explicitly selected legacy shading normals before introducing PBR/baked light. */
import assert from 'node:assert/strict';
import {accessor} from './railProfiles';

export function rebuildMeshNormals(g:any,buffers:Buffer[],primitive:any,append:(values:number[][])=>number,radialCenter?:[number,number]){
 const positions=accessor(g,buffers,primitive.attributes.POSITION);
 const old=primitive.attributes.NORMAL===undefined?undefined:accessor(g,buffers,primitive.attributes.NORMAL);
 const indices=primitive.indices===undefined?positions.map((_,i)=>i):accessor(g,buffers,primitive.indices).flat();
 assert(indices.length%3===0,'Review nontriangle shading geometry');
 const normals=positions.map(()=>[0,0,0]);
 if(radialCenter){
  const radii=positions.map(p=>Math.hypot(p[0]-radialCenter[0],p[1]-radialCenter[1]));
  const minimum=radii.reduce((a,b)=>Math.min(a,b),Infinity),maximum=radii.reduce((a,b)=>Math.max(a,b),-Infinity);
  assert(minimum>.1&&maximum-minimum<.3,'Review noncircular radial-normal target');
  positions.forEach((p,i)=>{normals[i]=[(radialCenter[0]-p[0])/radii[i],(radialCenter[1]-p[1])/radii[i],0];});
 }else for(let i=0;i<indices.length;i+=3){
  const ids=indices.slice(i,i+3),[a,b,c]=ids.map(id=>positions[id]),u=b.map((v,k)=>v-a[k]),v=c.map((n,k)=>n-a[k]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  assert(Math.hypot(...n)>1e-10,'Review degenerate shading triangle');
  for(const id of ids)for(let k=0;k<3;k++)normals[id][k]+=n[k];
 }
 for(const n of normals){const length=Math.hypot(...n);assert(length>1e-10,'Unused normal vertex');for(let k=0;k<3;k++)n[k]/=length;}
 const reversedCorners=old?old.filter((n,i)=>n.reduce((s,v,k)=>s+v*normals[i][k],0)<-.1).length:0;
 primitive.attributes.NORMAL=append(normals);
 return {vertices:positions.length,reversedCorners,mode:radialCenter?'reviewed-radial':'geometric',radialCenter};
}
