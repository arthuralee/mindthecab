/** Offline station coverage from the paired source floor/ceiling footprint. */
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {accessor} from './railProfiles';
import {SceneDetail,type V} from './sceneDetail';
export type Triangle=[V,V,V];
export interface PlatformLighting {spacingX:number;spacingZ:number;energy:number;ceilingFillFraction:number;existingClearance:number}
export const defaultPlatformLighting:PlatformLighting={spacingX:4,spacingZ:5,energy:140,ceilingFillFraction:.3,existingClearance:1.2};
export function platformPointCovered(triangles:Triangle[],x:number,z:number,floor:number,ceiling:number){
 return[floor,ceiling].every(y=>triangles.some(t=>t.every(v=>Math.abs(v[1]-y)<.025)&&inside(x,z,t)));
}
export function platformTriangles(g:any,mesh:any,buffers:Buffer[]){
 const triangles:Triangle[]=[];
 for(const q of mesh.primitives){if((q.mode!==undefined&&q.mode!==4)||g.bufferViews[g.accessors[q.attributes.POSITION].bufferView].buffer>=buffers.length)continue;const pos=accessor(g,buffers,q.attributes.POSITION),ix=q.indices===undefined?pos.map((_:any,i:number)=>i):accessor(g,buffers,q.indices).flat();for(let i=0;i+2<ix.length;i+=3)triangles.push(ix.slice(i,i+3).map((j:number)=>pos[j]) as Triangle);}
 return triangles;
}
function inside(x:number,z:number,t:Triangle){
 const cross=(a:V,b:V)=>(b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]);
 const area=(t[1][0]-t[0][0])*(t[2][2]-t[0][2])-(t[1][2]-t[0][2])*(t[2][0]-t[0][0]);
 if(Math.abs(area)<1e-8)return false;
 const c=t.map((a,i)=>cross(a,t[(i+1)%3]));return c.every(v=>v>=-1e-6)||c.every(v=>v<=1e-6);
}
function intervalsAt(triangles:Triangle[],z:number){
 const result:[number,number][]=[];
 for(const t of triangles){const xs:number[]=[];for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3];if(Math.abs(a[2]-z)<1e-6)xs.push(a[0]);if((a[2]<z&&b[2]>z)||(b[2]<z&&a[2]>z))xs.push(a[0]+(b[0]-a[0])*(z-a[2])/(b[2]-a[2]));}if(xs.length>1){const lo=Math.min(...xs),hi=Math.max(...xs);if(hi-lo>1e-5)result.push([lo,hi]);}}
 return result;
}
export function platformLightGrid(triangles:Triangle[],floor:number,ceiling:number,p:PlatformLighting){
 assert([floor,ceiling,...Object.values(p)].every(Number.isFinite)&&ceiling>floor&&p.spacingX>0&&p.spacingZ>0&&p.energy>0&&p.ceilingFillFraction>=0&&p.existingClearance>=0,'Invalid platform lighting profile');
 assert(triangles.every(t=>t.length===3&&t.every(v=>v.length===3&&v.every(Number.isFinite))),'Invalid platform surface');
 const floors=triangles.filter(t=>t.every(v=>Math.abs(v[1]-floor)<.025)),ceilings=triangles.filter(t=>t.every(v=>Math.abs(v[1]-ceiling)<.025));
 assert(floors.length&&ceilings.length,'Missing paired platform floor/ceiling');
 const xs=floors.flat().map(v=>v[0]),zs=floors.flat().map(v=>v[2]),xmin=Math.min(...xs),xmax=Math.max(...xs),zmin=Math.min(...zs),zmax=Math.max(...zs),points:[number,number][]=[];
 assert((xmax-xmin)*(zmax-zmin)/(p.spacingX*p.spacingZ)<10000,'Excessive platform lighting grid');
 for(let x=xmin+Math.min(p.spacingX,xmax-xmin)/2;x<xmax;x+=p.spacingX)for(let z=zmin+Math.min(p.spacingZ,zmax-zmin)/2;z<zmax;z+=p.spacingZ)
  if(floors.some(t=>inside(x,z,t))&&ceilings.some(t=>inside(x,z,t)))points.push([x,z]);
 // A roof over an open stairwell can leave strips narrower than the regular
 // grid. Sample the actual paired intervals without bridging the roof opening.
 for(let z=zmin+Math.min(p.spacingZ,zmax-zmin)/2;z<zmax;z+=p.spacingZ){
  if(points.some(v=>Math.abs(v[1]-z)<1e-6))continue;
  const intervals:[number,number][]=[];for(const[a,b]of intervalsAt(floors,z))for(const[c,d]of intervalsAt(ceilings,z)){const lo=Math.max(a,c),hi=Math.min(b,d);if(hi-lo>1e-5)intervals.push([lo,hi]);}
  intervals.sort((a,b)=>a[0]-b[0]);const merged:[number,number][]=[];for(const v of intervals){const last=merged.at(-1);if(last&&v[0]<=last[1]+1e-5)last[1]=Math.max(last[1],v[1]);else merged.push([...v]);}
  for(const[a,b]of merged)for(let x=a+Math.min(p.spacingX,b-a)/2;x<b;x+=p.spacingX)if(platformPointCovered(triangles,x,z,floor,ceiling))points.push([x,z]);
 }
 assert(points.length,'No covered platform lighting positions');return points;
}
/** Preserve the reviewed door rows; extend only across supported station surfaces. */
export function addPlatformCoverage(g:any,mesh:any,buffers:Buffer[],d:SceneDetail,world:Matrix,lens:number,station:{floorHeight:number;ceilingHeight:number;lightColor:V;platformLighting?:PlatformLighting;platformSide?:1|-1},distance:number,fixtures:any[],addFittings=true){
 const p=station.platformLighting??defaultPlatformLighting,side=station.platformSide??1,triangles=platformTriangles(g,mesh,buffers);assert(side===1||side===-1,'Invalid platform side');
 const grid=platformLightGrid(triangles,station.floorHeight,station.ceilingHeight,p),existing:[number,number][]=[];
 for(let z=2.5;z<25;z+=5)for(const x of[2.4,4.5])if(platformPointCovered(triangles,x*side,z,station.floorHeight,station.ceilingHeight))existing.push([x*side,z]);
 const extra=grid.filter(([x,z])=>!existing.some(([a,b])=>Math.hypot(a-x,b-z)<p.existingClearance));
 const position=(x:number,y:number,z:number)=>{const v=Vector3.TransformCoordinates(new Vector3(x,y,z),world);return[-v.x,v.y,v.z];};
 for(const[x,z]of extra){if(addFittings)d.box([x,station.ceilingHeight-.10,z],[.12,.055,3.4],lens,world);fixtures.push({layer:'platform-coverage-v1',distanceMeters:distance+z,position:position(x,station.ceilingHeight-.20,z),color:station.lightColor,energy:p.energy,size:[.16,2.5]});}
 const direction=Vector3.TransformNormal(Vector3.Up(),world).normalize(),fills=[...existing,...extra].filter(([x,z])=>[station.floorHeight,station.ceilingHeight].every(y=>triangles.some(t=>t.every(v=>Math.abs(v[1]-y)<.025)&&inside(x,z,t))));
 for(const[x,z]of fills)if(p.ceilingFillFraction)fixtures.push({layer:'platform-coverage-v1',distanceMeters:distance+z,position:position(x,station.ceilingHeight-.4,z),direction:[-direction.x,direction.y,direction.z],color:station.lightColor,energy:(existing.some(([a,b])=>a===x&&b===z)?140:p.energy)*p.ceilingFillFraction,size:[1.5,3]});
 return{gridPoints:grid.length,addedDownlights:extra.length,ceilingFills:p.ceilingFillFraction?fills.length:0,localExtentX:[Math.min(...grid.map(v=>v[0])),Math.max(...grid.map(v=>v[0]))]};
}
