import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {parseDirectX} from '../../src/import/directX';
import {parseB3d,type LegacyMesh} from '../../src/import/b3d';
import type {CsvSignalSource} from '../../src/import/csvRoute';

export interface Bve4Signal {
 file:string;
 aspects:number[];
 meshes:(state:number)=>LegacyMesh[];
}
/** Native BVE4 source meshes plus indexed aspect textures; no synthetic artwork. */
export function loadBve4Signal(source:CsvSignalSource,objectRoot:string,resolve:(base:string,value:string)=>string|undefined):Bve4Signal {
 const object=(name:string)=>{for(const suffix of ['', '.x','.csv','.b3d']){const file=resolve(objectRoot,name+suffix);if(file)return file;}throw Error(`Missing BVE4 signal object ${name}`);};
 const file=object(source.path),glow=source.glowPath?object(source.glowPath):undefined;
 const textures=(mesh:string)=>{
  const stem=path.basename(mesh,path.extname(mesh)),result=new Map<number,string>();
  for(const name of readdirSync(path.dirname(mesh)).sort()){
   if(!/\.(bmp|png)$/i.test(name))continue;
   const candidate=path.basename(name,path.extname(name));
   if(!candidate.toLowerCase().startsWith(stem.toLowerCase()))continue;
   const suffix=candidate.slice(stem.length).trim();if(!/^\d+$/.test(suffix))continue;
   const aspect=Number(suffix);if(result.has(aspect))throw Error(`Ambiguous BVE4 aspect ${mesh}:${aspect}`);result.set(aspect,path.join(path.dirname(mesh),name));
  }return result;
 };
 const baseTextures=textures(file),glowTextures=glow?textures(glow):new Map<number,string>();
 const aspects=[...new Set([...baseTextures.keys(),...glowTextures.keys()])].sort((a,b)=>a-b);
 if(!baseTextures.size)throw Error(`BVE4 signal has no aspect textures: ${source.path}`);
 const read=(mesh:string,texture:string,additive=false)=>{
  const bytes=readFileSync(mesh),meshes=/\.x$/i.test(mesh)?parseDirectX(bytes,mesh):parseB3d(bytes.toString('utf8'),mesh);
  const seen=new Set<object>();for(const m of meshes)for(const face of m.faces)if(!seen.has(face.material)){
   seen.add(face.material);face.material.texture=texture;delete face.material.nightTexture;
   if(additive){face.material.blendMode='additive';face.material.glow={halfDistanceMeters:200,exponent:4};}
   else face.material.transparent=[0,0,0];
  }return meshes;
 };
 return {file,aspects,meshes(state){
  const aspect=aspects[state];if(aspect===undefined)throw Error(`Invalid BVE4 signal state ${state}`);
  const texture=baseTextures.get(aspect);
  // Native Bve4SignalData emits an empty state when only a glow texture exists.
  if(!texture)return [];
  const result=read(file,texture),glowTexture=glowTextures.get(aspect);
  if(glow&&glowTexture)result.push(...read(glow,glowTexture,true));return result;
 }};
}
