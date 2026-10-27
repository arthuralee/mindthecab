import type { LegacyMesh, MeshMaterial } from '../../src/import/b3d';
type V=[number,number,number];
export const metal=(color:MeshMaterial['color']=[.7,.72,.73,1]):MeshMaterial=>({color});
export function bar(a:V,b:V,width:number,depth:number,material:MeshMaterial):LegacyMesh {
  const v=b.map((x,i)=>x-a[i]) as V,l=Math.hypot(...v);if(l<1e-5)throw Error('Zero length bar');
  const y=v.map(x=>x/l) as V,ref:V=Math.abs(y[2])<.9?[0,0,1]:[1,0,0];
  let x:V=[y[1]*ref[2]-y[2]*ref[1],y[2]*ref[0]-y[0]*ref[2],y[0]*ref[1]-y[1]*ref[0]];
  const xl=Math.hypot(...x);x=x.map(n=>n/xl) as V;const z:V=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const coords=[[-1,0,-1],[1,0,-1],[1,1,-1],[-1,1,-1],[-1,0,1],[1,0,1],[1,1,1],[-1,1,1]];
  return {vertices:coords.map(([xx,yy,zz])=>({position:a.map((n,i)=>n+v[i]*yy+x[i]*xx*width/2+z[i]*zz*depth/2) as V,uv:[xx/2+.5,yy*l]})),faces:[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]].map(indices=>({indices:[...indices].reverse(),doubleSided:false,material}))};
}
export function box(x:number,y:number,z:number,w:number,h:number,d:number,m:MeshMaterial){return bar([x,y-h/2,z],[x,y+h/2,z],w,d,m);}
/** Reconstruct the texture-space truss as dimensional members within its source quad. */
export function truss(mesh:LegacyMesh,kind:number):LegacyMesh[]{
 const vertices=mesh.faces[0].indices.map(i=>mesh.vertices[i]);
 const a=vertices.find(v=>v.uv[0]===0&&v.uv[1]===0), b=vertices.find(v=>v.uv[0]===1&&v.uv[1]===0), c=vertices.find(v=>v.uv[0]===0&&v.uv[1]===1);
 if(!a||!b||!c)throw Error(`Truss ${kind} lacks a canonical source UV rectangle`);
 const point=(u:number,v:number):V=>a.position.map((n,i)=>n+(b.position[i]-n)*u+(c.position[i]-n)*v) as V;
 const edges:number[][]=[];const edge=(u:number,v:number,s:number,t:number)=>edges.push([u,v,s,t]);
 if(kind===1){
   edge(0,0,1,0);
   const arch=(x:number)=>.98-.62*Math.sin(Math.PI*x);
   for(let i=0;i<10;i++){const u=i/10,v=(i+1)/10;edge(u,arch(u),v,arch(v));edge(u,0,u,arch(u));edge(u,i%2?0:arch(u),v,i%2?arch(v):0);}edge(1,0,1,1);
 } else if(kind===3){
   edge(0,1,1,0);edge(0,1,1,1);edge(1,0,1,1);
   for(let i=1;i<5;i++){const u=i/5;edge(u,1-u,u,1);edge(u,1,(i+1)/5,1-(i+1)/5);}
 } else {edge(0,0,1,0);edge(0,1,1,1);edge(0,0,0,1);edge(1,0,1,1);
   if(kind===5){for(let i=1;i<8;i++)edge(i/8,0,i/8,1);}
   else if(kind===4){edge(0,0,1,1);edge(0,1,1,0);}
   else for(let i=0;i<4;i++)edge(i/4,i%2,(i+1)/4,(i+1)%2);
 }
 const material=metal([.77,.79,.75,1]);return edges.map(([u,v,s,t])=>bar(point(u,v),point(s,t),.085,.10,material));
}
