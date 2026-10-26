import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import {splitSourceDoor} from './islandSource';
export interface ScreenPrimitive {positions:number[];normals:number[];uvs:number[];indices:number[];material:'screen'|'frame'}
/** A 25 m module matching the existing source screen-door artwork and platform datum.
 * Side is in the driving view; glTF's source-local X has the opposite sign.
 * This extends the existing approximate 5 m door rhythm, not surveyed train-door spacing.
 */
export function platformScreenModule(side:number){
 if(side!==1&&side!==-1)throw Error('Screen doors require an explicit platform side');
 const x=-side*2,normal=Math.sign(x);
 const split=splitSourceDoor([x,1,25,x,4,0,x,4,25,x,1,25,x,1,0,x,4,0],[0,1,5,0,0,0,0,1,5,1,5,0]);
 const fixed:ScreenPrimitive[]=[],leaves:{bay:number;side:'left'|'right';geometry:ScreenPrimitive}[]=[];
 for(const part of split.parts){
  const geometry:ScreenPrimitive={positions:part.positions,normals:Array.from({length:4},()=>[normal,0,0]).flat(),uvs:part.uvs,indices:normal<0?[0,2,1,0,3,2]:[0,1,2,0,2,3],material:'screen'};
  if(part.moving)leaves.push({bay:part.bay,side:part.moving,geometry});else fixed.push(geometry);
 }
 const box=(x:number,y:number,z:number,width:number,height:number,depth:number)=>{
  const b=CreateBoxVertexData({width,height,depth});
  fixed.push({positions:Array.from(b.positions!).map((v,i)=>v+[x,y,z][i%3]),normals:Array.from(b.normals!),uvs:Array.from(b.uvs!),indices:Array.from(b.indices!).map((_,i,a)=>a[i%3===1?i+1:i%3===2?i-1:i]),material:'frame'});
 };
 for(let z=0;z<25;z+=5)for(const offset of [1.25,3.75])box(-side*1.99,2.13,z+offset,.09,2.26,.045);
 box(-side*1.99,3.27,12.5,.13,.09,25);
 return {fixed,leaves,travelMeters:split.travelMeters,screenX:x,startMeters:0,endMeters:25};
}
