/** Small offline mesh authoring helpers. Output is ordinary saved glTF, never runtime code. */
import {toGltf} from '../../src/import/gltf';
import type {LegacyMesh, MeshMaterial} from '../../src/import/b3d';
export type V = [number, number, number];
export const material = (r:number,g:number,b:number):MeshMaterial => ({color:[r,g,b,1]});
export function quad(points:V[],m:MeshMaterial):LegacyMesh {
  return {vertices:points.map((position,i)=>({position,uv:[[0,0],[1,0],[1,1],[0,1]][i] as [number,number]})),faces:[{indices:[0,1,2,3],doubleSided:true,material:m}]};
}
export function combine(meshes:LegacyMesh[]):LegacyMesh {
  const result:LegacyMesh={vertices:[],faces:[]};
  for(const mesh of meshes){const offset=result.vertices.length;result.vertices.push(...mesh.vertices);result.faces.push(...mesh.faces.map(face=>({...face,indices:face.indices.map(i=>i+offset)})));}
  return result;
}
/** Material batching within each named group, retaining independently bound cab nodes. */
export function exportScene(groups:{name:string;meshes:LegacyMesh[]}[],bufferName:string) {
  const result:any={asset:{version:'2.0',generator:'Mind The Cab offline authored geometry'},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[],images:[],textures:[],samplers:[]};
  const buffers:Uint8Array[]=[];let byteLength=0;
  for(const group of groups){
    const {json,binary}=toGltf([combine(group.meshes)],m=>m.texture),doc=json as any;
    const viewOffset=result.bufferViews.length,accessorOffset=result.accessors.length,materialOffset=result.materials.length;
    result.bufferViews.push(...doc.bufferViews.map((v:any)=>({...v,byteOffset:(v.byteOffset??0)+byteLength})));
    result.accessors.push(...doc.accessors.map((a:any)=>({...a,bufferView:a.bufferView+viewOffset})));
    const textureOffset=result.textures.length,imageOffset=result.images.length,samplerOffset=result.samplers.length;
    result.materials.push(...doc.materials.map((m:any)=>({...m,pbrMetallicRoughness:{...m.pbrMetallicRoughness,...(m.pbrMetallicRoughness.baseColorTexture?{baseColorTexture:{...m.pbrMetallicRoughness.baseColorTexture,index:m.pbrMetallicRoughness.baseColorTexture.index+textureOffset}}:{})}})));
    result.images.push(...doc.images??[]);result.samplers.push(...doc.samplers??[]);result.textures.push(...(doc.textures??[]).map((t:any)=>({...t,source:t.source+imageOffset,sampler:t.sampler+samplerOffset})));
    result.meshes.push({name:group.name,primitives:doc.meshes[0].primitives.map((p:any)=>({...p,indices:p.indices+accessorOffset,material:p.material+materialOffset,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,Number(v)+accessorOffset]))}))});
    result.nodes.push({name:group.name,mesh:result.meshes.length-1});result.scenes[0].nodes.push(result.nodes.length-1);
    buffers.push(binary);byteLength+=binary.length;
  }
  result.buffers=[{uri:bufferName,byteLength}];
  return {json:result,binary:Buffer.concat(buffers)};
}
/** Low-poly rounded foliage with face tones; no square billboard/tree placeholders. */
export function ellipsoid(center:V,radii:V,m:MeshMaterial):LegacyMesh[] {
 const result:LegacyMesh[]=[];
 const p=(latitude:number,longitude:number):V=>[center[0]+radii[0]*Math.cos(latitude)*Math.cos(longitude),center[1]+radii[1]*Math.sin(latitude),center[2]+radii[2]*Math.cos(latitude)*Math.sin(longitude)];
 for(let row=0;row<6;row++)for(let col=0;col<10;col++){
  const a=-Math.PI/2+row*Math.PI/6,b=a+Math.PI/6,c=col*Math.PI/5,d=c+Math.PI/5;
  const tone=.86+.14*(row/6)+.04*Math.cos(col*1.7);
  result.push(quad([p(a,c),p(a,d),p(b,d),p(b,c)],{...m,color:m.color.map((v,i)=>i===3?v:v*tone) as MeshMaterial['color']}));
 }
 return result;
}
const font:Record<string,string>={
 A:'01110/10001/10001/11111/10001/10001/10001',B:'11110/10001/10001/11110/10001/10001/11110',C:'01111/10000/10000/10000/10000/10000/01111',D:'11110/10001/10001/10001/10001/10001/11110',E:'11111/10000/10000/11110/10000/10000/11111',F:'11111/10000/10000/11110/10000/10000/10000',G:'01111/10000/10000/10111/10001/10001/01111',H:'10001/10001/10001/11111/10001/10001/10001',I:'11111/00100/00100/00100/00100/00100/11111',J:'00111/00010/00010/00010/10010/10010/01100',K:'10001/10010/10100/11000/10100/10010/10001',L:'10000/10000/10000/10000/10000/10000/11111',M:'10001/11011/10101/10101/10001/10001/10001',N:'10001/11001/10101/10011/10001/10001/10001',O:'01110/10001/10001/10001/10001/10001/01110',P:'11110/10001/10001/11110/10000/10000/10000',Q:'01110/10001/10001/10001/10101/10010/01101',R:'11110/10001/10001/11110/10100/10010/10001',S:'01111/10000/10000/01110/00001/00001/11110',T:'11111/00100/00100/00100/00100/00100/00100',U:'10001/10001/10001/10001/10001/10001/01110',V:'10001/10001/10001/10001/10001/01010/00100',W:'10001/10001/10001/10101/10101/10101/01010',X:'10001/10001/01010/00100/01010/10001/10001',Y:'10001/10001/01010/00100/00100/00100/00100',Z:'11111/00001/00010/00100/01000/10000/11111',
 '0':'01110/10001/10011/10101/11001/10001/01110','1':'00100/01100/00100/00100/00100/00100/01110','2':'01110/10001/00001/00010/00100/01000/11111','3':'11110/00001/00001/01110/00001/00001/11110','4':'00010/00110/01010/10010/11111/00010/00010','5':'11111/10000/10000/11110/00001/00001/11110','6':'01110/10000/10000/11110/10001/10001/01110','7':'11111/00001/00010/00100/01000/01000/01000','8':'01110/10001/10001/01110/10001/10001/01110','9':'01110/10001/10001/01111/00001/00001/01110', '&':'01100/10010/10100/01000/10101/10010/01101','-':'00000/00000/00000/11111/00000/00000/00000','/':'00001/00010/00010/00100/01000/01000/10000','.':'00000/00000/00000/00000/00000/00110/00110'};
/** Baked lettering facing an approaching driver; no font downloads or runtime text textures. */
export function lettering(text:string,center:V,height:number,m:MeshMaterial):LegacyMesh[] {
 const pixel=height/7,width=text.length*6*pixel,result:LegacyMesh[]=[];
 [...text.toUpperCase()].forEach((character,index)=>{const rows=font[character]?.split('/')??[];rows.forEach((row,y)=>[...row].forEach((cell,x)=>{if(cell!=='1')return;const left=center[0]-width/2+(index*6+x)*pixel,bottom=center[1]+height/2-(y+1)*pixel,z=center[2];result.push(quad([[left,bottom,z],[left+pixel*.9,bottom,z],[left+pixel*.9,bottom+pixel*.9,z],[left,bottom+pixel*.9,z]],m));}));});
 return result;
}
