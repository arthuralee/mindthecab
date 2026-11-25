/** Source-fitted offline lighting detail for explicitly reviewed circular tube modules. */
import {SceneDetail} from './sceneDetail';
import {rebuildMeshNormals} from './meshNormals';
import {sharp} from '../f-remaster/surfaces';
export interface TubeStationSelection {bakeMaterials:number[];radialMaterials:number[];floorMaterials:number[];platformSide:1|-1;lightingStyle?:'continuous'}
export async function prepareTubeStation(g:any,buffers:Buffer[],selection:TubeStationSelection,asset:(bytes:Buffer,extension:string)=>string){
 for(const i of selection.bakeMaterials){const m=g.materials[i];delete m.extensions?.KHR_materials_unlit;delete m.emissiveTexture;delete m.emissiveFactor;m.pbrMetallicRoughness.roughnessFactor=selection.floorMaterials.includes(i)?.62:.83;m.pbrMetallicRoughness.metallicFactor=0;}
 const width=512,height=128,pixels=Buffer.alloc(width*height*3);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const at=(y*width+x)*3;pixels[at]=255;pixels[at+1]=Math.round((y<height/2?.88:.42)*255);pixels[at+2]=0;}
 const roughness=asset(await sharp(pixels,{raw:{width,height,channels:3}}).png().toBuffer(),'.png'),image=g.images.length,texture=g.textures.length;
 g.images.push({uri:roughness});g.textures.push({source:image,sampler:0});
 for(const i of selection.radialMaterials){g.materials[i].pbrMetallicRoughness.metallicRoughnessTexture={index:texture};g.materials[i].pbrMetallicRoughness.roughnessFactor=1;}
 const d=new SceneDetail(g),normalRepairs:any[]=[],side=selection.platformSide;
 for(const mesh of g.meshes)for(const primitive of mesh.primitives)if(selection.bakeMaterials.includes(primitive.material))normalRepairs.push({material:primitive.material,...rebuildMeshNormals(g,buffers,primitive,v=>d.attribute(v),selection.radialMaterials.includes(primitive.material)?[2*side,1.5]:undefined)});
 const material=(name:string,color:number[],roughness:number,metallic=0)=>{const id=g.materials.length;g.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:metallic,roughnessFactor:roughness}});return id;};
 const continuous=selection.lightingStyle==='continuous';
 const steel=material('Piccadilly / satin aluminium luminaires',[.38,.4,.42],.28,.7),diffuser=material('Piccadilly / opal fluorescent diffuser',[.85,.85,.78],.45);
 g.materials[diffuser].emissiveFactor=[1,.96,.87];g.materials[diffuser].extensions={KHR_materials_emissive_strength:{emissiveStrength:2.2}};g.materials[diffuser].extras={emissionOnly:true};
 const fixtures:any[]=[];
 if(continuous){
  const cable=material('Saved dark cable tray',[.035,.043,.046],.74,.25),x=1.7*side,y=5.1;
  d.box([x,y+.045,12.5],[.33,.12,25],steel);
  for(let z=2.5;z<25;z+=5){
   d.box([x,y-.025,z],[.23,.035,4.62],diffuser);
   for(const zz of [z-1.8,z+1.8])d.box([x,y+.13,zz],[.045,.16,.045],steel);
   for(const offset of [-25,0,25]){
    fixtures.push({position:[-x,y-.08,z+offset],color:[1,.985,.95],energy:300,size:[.55,4.6]});
    fixtures.push({position:[-x,y+.14,z+offset],color:[1,.99,.97],energy:180,size:[.5,4.6],direction:[0,1,0]});
    fixtures.push({position:[-x,y-.06,z+offset],color:[1,.99,.97],energy:120,size:[.5,4.6],direction:[side,-.6,0]});
    fixtures.push({position:[-x,y-.09,z+offset],color:[1,.99,.97],energy:120,size:[.5,4.6],direction:[-side,-.8,0]});
   }
  }
  for(const dx of [-.2,-.1,0,.1,.2])d.pipe((4.55+dx)*side,4.42,0,25,.035,cable);
  for(const dx of [-.31,.31])d.box([(4.55+dx)*side,4.38,12.5],[.045,.10,25],cable);
  for(let z=.625;z<25;z+=1.25)d.box([4.55*side,4.34,z],[.66,.035,.035],cable);
 }else for(const [distance,y]of [[4.3,4.6],[1.7,5.1]])for(let z=2.5;z<25;z+=5){
  const x=distance*side;d.box([x,y+.035,z],[.16,.075,1.85],steel);d.box([x,y-.012,z],[.11,.025,1.72],diffuser);
  for(const zz of [z-.65,z+.65])d.box([x,y+.14,zz],[.025,.2,.025],steel);
  for(const offset of [-25,0,25]){fixtures.push({position:[-x,y-.05,z+offset],color:[1,.96,.88],energy:110,size:[.12,1.7]});fixtures.push({position:[-x,y+.09,z+offset],color:[1,.97,.91],energy:50,size:[.15,1.8],direction:[0,1,0]});if(distance===1.7)fixtures.push({position:[-x,y-.03,z+offset],color:[1,.97,.93],energy:100,size:[.12,1.7],direction:[side,-.6,0]});}
 }
 d.pipe(4.7*side,4.53,0,25,.022,steel);
 return{detail:{...d.finish(b=>asset(b,'.bin')),normalRepairs,roughnessMask:{url:roughness,width,height,plaster:.88,ceramic:.42}},fixtures};
}
