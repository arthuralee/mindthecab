import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {splitSourceDoor} from './islandSource';
export interface ScreenPrimitive {positions:number[];normals:number[];uvs:number[];indices:number[];material:'screen'|'frame'}
/** A 25 m module matching the existing source screen-door artwork and platform datum.
 * Side is in the driving view; glTF's source-local X has the opposite sign.
 * This extends the existing approximate 5 m door rhythm, not surveyed train-door spacing.
 */
export function platformScreenModule(side:number,lengthMeters=25){
 if(side!==1&&side!==-1)throw Error('Screen doors require an explicit platform side');
 if(!Number.isFinite(lengthMeters)||lengthMeters<=0||lengthMeters>25||lengthMeters%5!==0)throw Error('Screen module length must be 5–25 m in complete source bays');
 const x=-side*2,normal=Math.sign(x);
 const split=splitSourceDoor([x,1,lengthMeters,x,4,0,x,4,lengthMeters,x,1,lengthMeters,x,1,0,x,4,0],[0,1,lengthMeters/5,0,0,0,0,1,lengthMeters/5,1,lengthMeters/5,0]);
 const fixed:ScreenPrimitive[]=[],leaves:{bay:number;side:'left'|'right';geometry:ScreenPrimitive}[]=[];
 for(const part of split.parts){
  const geometry:ScreenPrimitive={positions:part.positions,normals:Array.from({length:4},()=>[normal,0,0]).flat(),uvs:part.uvs,indices:normal<0?[0,2,1,0,3,2]:[0,1,2,0,2,3],material:'screen'};
  if(part.moving)leaves.push({bay:part.bay,side:part.moving,geometry});else fixed.push(geometry);
 }
 const box=(x:number,y:number,z:number,width:number,height:number,depth:number)=>{
  const b=CreateBoxVertexData({width,height,depth});
  fixed.push({positions:Array.from(b.positions!).map((v,i)=>v+[x,y,z][i%3]),normals:Array.from(b.normals!),uvs:Array.from(b.uvs!),indices:Array.from(b.indices!).map((_,i,a)=>a[i%3===1?i+1:i%3===2?i-1:i]),material:'frame'});
 };
 for(let z=0;z<lengthMeters;z+=5)for(const offset of [1.25,3.75])box(-side*1.99,2.13,z+offset,.09,2.26,.045);
 box(-side*1.99,3.27,lengthMeters/2,.13,.09,lengthMeters);
 return {fixed,leaves,travelMeters:split.travelMeters,screenX:x,startMeters:0,endMeters:lengthMeters};
}

/** Source station variants may have no screen geometry despite their station having doors. */
export function missingScreenDoorPlacements<T extends {id:string}>(placements:readonly T[],bindings:readonly {leftNode:string}[]):T[]{
 return placements.filter(placement=>{
  const pairs=bindings.filter(binding=>binding.leftNode.includes(`/${placement.id}/`)).length;
  if(pairs!==0&&pairs!==5)throw Error(`Review partial door coverage for ${placement.id}: ${pairs} pairs`);
  return pairs===0;
 });
}
