/** Offline static-figure atlas and source-card replacement. No runtime dependency. */
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {sharp} from '../f-remaster/surfaces';
import {pinnedRead} from '../content/saved-inputs';
import {SceneDetail} from './sceneDetail';
export interface FigurePrimitive {region:string;position:number[][];normal:number[][];uv:number[][];indices:number[]}
export interface StaticFigure {id:string;sourceId:string;triangles:number;textures:Record<string,{file:string;sha256:string;bytes:number}>;primitives:FigurePrimitive[]}
export interface CardAnchor {foot:number[];height:number;yaw:number}
type Tile={x:number;y:number;size:number;overscan?:number};
const SIZE=2048,GUTTER=4;
export function atlasUv(uv:number[],tile:Tile){
 const o=tile.overscan??0;assert(uv.length===2&&uv.every(n=>Number.isFinite(n)&&n>=-o-1e-5&&n<=1+o+1e-5),'Figure UV leaves its pinned tile');
 return uv.map((n,i)=>((i===0?tile.x:tile.y)+GUTTER+.5+Math.max(0,Math.min(1,(n+o)/(1+2*o)))*(tile.size-2*GUTTER-1))/SIZE);
}
export async function figureAtlas(figures:StaticFigure[],root:string){
 const ids=[...new Set(figures.map(f=>f.sourceId))];assert.equal(ids.length,4,'Review atlas layout for a different source count');
 const tiles=new Map<string,Tile>(),composite:any[]=[];
 for(let i=0;i<ids.length;i++)for(const[region,row]of [['body',0],['head',1],['opacity',2]] as const){
  const texture=figures.find(f=>f.sourceId===ids[i])!.textures[region];assert(texture,'Missing pinned figure texture');
  const image=sharp(pinnedRead(root,texture.file,texture)),meta=await image.metadata();assert(meta.width&&meta.width===meta.height,'Review nonsquare source figure texture');const repeat=Math.ceil(meta.width*.025);
  const tile={x:i*512,y:row*512,size:512,overscan:repeat/meta.width};tiles.set(ids[i]+'/'+region,tile);
  // A small repeated border retains the source hair UVs just outside [0,1].
  const repeated=await image.ensureAlpha().extend({top:repeat,bottom:repeat,left:repeat,right:repeat,extendWith:'repeat'}).png().toBuffer();
  const input=await sharp(repeated).resize(504,504,{kernel:'lanczos3'}).extend({top:GUTTER,bottom:GUTTER,left:GUTTER,right:GUTTER,extendWith:'copy'}).png().toBuffer();
  composite.push({input,left:tile.x,top:tile.y});
 }
 const shadow=Buffer.alloc(512*512*4);
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){const d=((x-255.5)/190)**2+((y-255.5)/155)**2;shadow[(y*512+x)*4+3]=Math.round(100*Math.exp(-3*d));}
 composite.push({input:await sharp(shadow,{raw:{width:512,height:512,channels:4}}).png().toBuffer(),left:0,top:1536});
 const png:Buffer=await sharp({create:{width:SIZE,height:SIZE,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite(composite).png().toBuffer();
 return{png,tiles,shadowTile:{x:0,y:1536,size:512},width:SIZE,height:SIZE,sharpVersion:sharp.versions.sharp};
}
export function cardAnchors(positions:number[][],facingX:1|-1=-1):CardAnchor[]{
 assert(facingX===1||facingX===-1,'Invalid reviewed passenger facing');
 assert(positions.length>0&&positions.length%6===0&&positions.every(v=>v.length===3&&v.every(Number.isFinite)),'Expected saved passenger quads');
 const anchors:CardAnchor[]=[],seen=new Set<string>();
 for(let i=0;i<positions.length;i+=6){
  const q=positions.slice(i,i+6),min=[0,1,2].map(k=>Math.min(...q.map(v=>v[k]))),max=[0,1,2].map(k=>Math.max(...q.map(v=>v[k]))),height=max[1]-min[1];
  assert(height>1.3&&height<2.2,'Review source passenger height');
  const foot=[(min[0]+max[0])/2,min[1],(min[2]+max[2])/2],key=foot.map(n=>n.toFixed(4)).join(',');if(seen.has(key))continue;seen.add(key);
  let normal=Vector3.Cross(Vector3.FromArray(q[1]).subtract(Vector3.FromArray(q[0])),Vector3.FromArray(q[2]).subtract(Vector3.FromArray(q[0]))).normalize();
  assert(Math.abs(normal.y)<.001&&Math.hypot(normal.x,normal.z)>.99,'Review a nonvertical source passenger sheet');if(normal.x*facingX<0||(normal.x===0&&normal.z>0))normal=normal.negate();
  anchors.push({foot,height,yaw:Math.atan2(normal.x,normal.z)});
 }
 return anchors;
}
const random=(n:number)=>{n^=n<<13;n^=n>>>17;n^=n<<5;return(n>>>0)/4294967296;};
export function appendStaticFigures(d:SceneDetail,anchors:CardAnchor[],figures:StaticFigure[],tiles:Map<string,Tile>,shadowTile:Tile,material:number,shadowMaterial:number,seed:number){
 assert(figures.length>0&&anchors.length>0,'Empty static crowd');
 const position:number[][]=[],normal:number[][]=[],uv:number[][]=[],colors:number[][]=[],indices:number[][]=[],shadowPosition:number[][]=[],shadowUv:number[][]=[];let triangles=0;
 const sources=[...new Set(figures.map(f=>f.sourceId))].map((id,i)=>({id,score:random(Math.imul(seed+1,1664525)+Math.imul(i+11,1013904223))})).sort((a,b)=>a.score-b.score).map(v=>v.id);
 const placements:any[]=[];
 for(let i=0;i<anchors.length;i++){
  const cycle=Math.floor(i/sources.length),source=sources[(i+cycle)%sources.length],poses=figures.filter(f=>f.sourceId===source),a=anchors[i],figure=poses[(cycle+seed)%poses.length],yaw=a.yaw+(random(seed*97+i+7001)-.5)*.48,rotation=Matrix.RotationY(yaw),height=a.height*(.97+.06*random(seed*171+i+931));
  for(const p of figure.primitives){
   assert(p.position.length===p.normal.length&&p.position.length===p.uv.length&&p.indices.length%3===0,'Invalid frozen figure attributes');const tile=tiles.get(figure.sourceId+'/'+p.region);assert(tile,'Missing figure atlas region');const offset=position.length;
   for(let j=0;j<p.position.length;j++){
    const v=Vector3.TransformCoordinates(Vector3.FromArray(p.position[j]).scale(height),rotation).add(Vector3.FromArray(a.foot)),n=Vector3.TransformNormal(Vector3.FromArray(p.normal[j]),rotation).normalize();
    assert(v.asArray().every(Number.isFinite)&&n.asArray().every(Number.isFinite),'Invalid frozen figure transform');
    position.push(v.asArray());normal.push(n.asArray());uv.push(atlasUv(p.uv[j],tile));
    // Saved matte crowd illumination: overhead diffuse fill, warm station tint and
    // restrained side response. AO/contact shade supplies local grounding.
    const light=.62+.24*Math.max(0,n.y)+.08*Math.max(0,-n.x)-.12*Math.max(0,-n.y);
    colors.push([light,light*.96,light*.88,1]);
   }
   for(const index of p.indices){assert(Number.isInteger(index)&&index>=0&&index<p.position.length,'Invalid frozen figure index');indices.push([offset+index]);}triangles+=p.indices.length/3;
  }
  const points=[[-.44,.007,.32],[.44,.007,.32],[.44,.007,-.32],[-.44,.007,.32],[.44,.007,-.32],[-.44,.007,-.32]],tex=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
  for(let j=0;j<6;j++){shadowPosition.push(Vector3.TransformCoordinates(Vector3.FromArray(points[j]),rotation).add(Vector3.FromArray(a.foot)).asArray());shadowUv.push(atlasUv(tex[j],shadowTile));}
  placements.push({figureId:figure.id,foot:a.foot,height,yaw,triangles:figure.triangles});
 }
 const primitives=[{attributes:{POSITION:d.attribute(position),NORMAL:d.attribute(normal),TEXCOORD_0:d.attribute(uv,'VEC2'),COLOR_0:d.attribute(colors,'VEC4')},indices:d.attribute(indices,'SCALAR',true),material,mode:4},{attributes:{POSITION:d.attribute(shadowPosition),NORMAL:d.attribute(shadowPosition.map(()=>[0,1,0])),TEXCOORD_0:d.attribute(shadowUv,'VEC2')},material:shadowMaterial,mode:4}];
 return{primitives,triangles,vertices:position.length,placements};
}
