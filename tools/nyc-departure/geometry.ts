import type { LegacyMesh, MeshMaterial } from '../../src/import/b3d';
import { bar, box, metal } from '../nyc-remaster/geometry';
export {bar,box,metal};
type V=[number,number,number];
const mix=(a:V,b:V,t:number)=>a.map((x,i)=>x+(b[i]-x)*t) as V;
export function railDetail(mesh:LegacyMesh):LegacyMesh[]{
 const result:LegacyMesh[]=[];
 for(const f of mesh.faces){if(f.indices.length!==4)continue;const vs=f.indices.map(i=>mesh.vertices[i].position);if(Math.max(...vs.map(p=>p[1]))-Math.min(...vs.map(p=>p[1]))>.015)continue;
 const edges=vs.map((p,i)=>({a:p,b:vs[(i+1)%4],i,l:Math.hypot(...p.map((n,j)=>n-vs[(i+1)%4][j]))})).sort((a,b)=>a.l-b.l);
 const e=edges[0],o=edges.find(x=>x.i===(e.i+2)%4)!;if(e.l>.2||o.l>.2)continue;
 const a=mix(e.a,e.b,.5),b=mix(o.a,o.b,.5),len=Math.hypot(...a.map((v,i)=>v-b[i]));if(len<.5)continue;
 const head=metal([.48,.50,.49,1]),rust=metal([.25,.19,.14,1]),plate=metal([.20,.21,.20,1]);
 result.push(bar(a.map((v,i)=>v+(i===1?-.025:0)) as V,b.map((v,i)=>v+(i===1?-.025:0)) as V,.05,e.l,head));
 result.push(bar(a.map((v,i)=>v+(i===1?-.105:0)) as V,b.map((v,i)=>v+(i===1?-.105:0)) as V,.11,.035,rust));
 result.push(bar(a.map((v,i)=>v+(i===1?-.163:0)) as V,b.map((v,i)=>v+(i===1?-.163:0)) as V,.022,.15,rust));
 for(let d=.3;d<len;d+=.65){const p=mix(a,b,d/len);result.push(box(p[0],p[1]-.15,p[2],.32,.025,.20,plate));for(const side of [-1,1])result.push(box(p[0]+side*.115,p[1]-.115,p[2],.037,.052,.045,head));}
 }
 return result;
}
/** Texture coordinates bind facade details to the photographed source openings. */
export function uvPoint(mesh:LegacyMesh,u:number,v:number):V{
 const verts=mesh.vertices;const a=verts.find(p=>p.uv[0]===0&&p.uv[1]===0),b=verts.find(p=>p.uv[0]===1&&p.uv[1]===0),c=verts.find(p=>p.uv[0]===0&&p.uv[1]===1);if(!a||!b||!c)throw Error('Expected source UV rectangle');return a.position.map((n,i)=>n+(b.position[i]-n)*u+(c.position[i]-n)*v) as V;
}
export function towerFacade(mesh:LegacyMesh,rectangles:number[][]=[[.025,.09,.137,.49],[.35,.085,.49,.19],[.696,.085,.816,.19],[.35,.245,.49,.82]],fill=false):LegacyMesh[]{
 const result:LegacyMesh[]=[];const trim=metal([.21,.23,.22,1]);const glass=metal([.12,.20,.23,1]);const sill=metal([.56,.55,.49,1]);
 for(const [u0,v0,u1,v1] of rectangles){
  const a=uvPoint(mesh,u0,v0),b=uvPoint(mesh,u1,v0),c=uvPoint(mesh,u1,v1),d=uvPoint(mesh,u0,v1);const center=mix(a,c,.5);const horizontal=Math.abs(a[0]-b[0])>Math.abs(a[2]-b[2]);const width=Math.hypot(...a.map((n,i)=>n-b[i]));const height=Math.abs(a[1]-d[1]);
  if(fill)result.push(box(center[0],center[1],center[2],horizontal?width:.06,height,horizontal?.06:width,glass));
  for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])result.push(bar(p,q,.065,.075,trim));
  if(v1<.8){const rows=height>1?4:1;const cols=width>1?2:1;for(let row=1;row<rows;row++)result.push(bar(mix(a,d,row/rows),mix(b,c,row/rows),.025,.055,trim));for(let col=1;col<cols;col++)result.push(bar(mix(a,b,col/cols),mix(d,c,col/cols),.025,.055,trim));}
  result.push(bar(d,c,.10,.14,sill));
 }
 // Source facade courses and roof fascia retain their actual elevation.
 for(const v of [.02,.65,.80])result.push(bar(uvPoint(mesh,0,v),uvPoint(mesh,1,v),.07,.09,sill));
 return result;
}
