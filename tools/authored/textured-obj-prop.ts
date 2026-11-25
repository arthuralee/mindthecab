/** Convert pinned UV-mapped OBJ scenery with an explicit material/dependency allowlist. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {pinnedRead,sha256,type Pin} from '../content/saved-inputs';
interface Plan {schemaVersion:1;source:unknown;geometry:Pin&{file:string};metersPerUnit:number;materials:Record<string,{texture?:Pin&{file:string};color?:number[];unlit?:boolean;omit?:boolean;faceUvs?:number[][]}>}
export function parseTexturedObj(obj:string,materialNames:string[]){
 const v:number[][]=[],vt:number[][]=[],vn:number[][]=[],faces=new Map<string,string[][]>();let current='';
 for(const line of obj.split(/\r?\n/)){const a=line.trim().split(/\s+/);if(!a[0]||a[0].startsWith('#'))continue;
  if(a[0]==='v'||a[0]==='vt'||a[0]==='vn'){const count=a[0]==='vt'?2:3,row=a.slice(1,1+count).map(Number);assert(row.length===count&&row.every(Number.isFinite),'Invalid OBJ coordinate');(a[0]==='v'?v:a[0]==='vt'?vt:vn).push(row);}
  else if(a[0]==='usemtl'){current=a[1];assert(materialNames.includes(current),'Unmapped OBJ material '+current);}
  else if(a[0]==='f'){assert(current&&a.length>=4,'Invalid OBJ face');assert(a.length===4,'Only triangulated OBJ faces supported');const face=a.slice(1).map(token=>{const parts=token.split('/');assert(parts.length===3&&parts.every(Boolean),'UV and normal required');return parts.map((part,k)=>{const value=Number(part),count=[v,vt,vn][k].length;assert(Number.isInteger(value)&&value!==0,'Invalid OBJ index');const at=value>0?value:count+value+1;assert(at>=1&&at<=count,'OBJ index outside source');return at;}).join('/');});for(let i=1;i<face.length-1;i++){if(!faces.has(current))faces.set(current,[]);faces.get(current)!.push([face[0],face[i],face[i+1]]);}}
  // mtllib and other external-reference directives are deliberately never opened.
 }
 assert(faces.size,'Empty OBJ');return {v,vt,vn,faces};
}
export async function convertTexturedObj(source:string,planFile:string,output:string,runtime:string){
 const planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()) as Plan;
 assert(plan.schemaVersion===1&&Number.isFinite(plan.metersPerUnit)&&plan.metersPerUnit>0,'Invalid OBJ plan');
 const obj=pinnedRead(source,plan.geometry.file,plan.geometry).toString();
 const require=createRequire(path.resolve(runtime,'package.json')),sdk=await import(pathToFileURL(require.resolve('@gltf-transform/core')).href),ext=await import(pathToFileURL(require.resolve('@gltf-transform/extensions')).href);
 const doc=new sdk.Document(),buffer=doc.createBuffer(),scene=doc.createScene(),unlit=doc.createExtension(ext.KHRMaterialsUnlit),mesh=doc.createMesh('Pinned textured vehicle');
 const {v,vt,vn,faces}=parseTexturedObj(obj,Object.keys(plan.materials));
 let triangles=0;const materialReport=[],textureCache=new Map<string,any>();
 const coordinate=(row:number[],scale:number)=>[row[0]*scale,row[2]*scale,-row[1]*scale]; // source Z-up, front -Y -> glTF Y-up, front +Z.
 const index=(s:string,total:number)=>{const value=Number(s);assert(Number.isInteger(value)&&value!==0,'Invalid OBJ index');const at=value>0?value-1:total+value;assert(at>=0&&at<total,'OBJ index outside source');return at;};
 for(const [name,group] of faces){const spec=plan.materials[name];if(spec.omit)continue;
  const material=doc.createMaterial(name).setBaseColorFactor(spec.color??[1,1,1,1]).setMetallicFactor(0).setRoughnessFactor(.55).setDoubleSided(false);
  if(spec.unlit)material.setExtension('KHR_materials_unlit',unlit.createUnlit());
  if(spec.texture){const bytes=pinnedRead(source,spec.texture.file,spec.texture);let texture=textureCache.get(spec.texture.sha256);if(!texture){texture=doc.createTexture(name+' atlas').setImage(bytes).setMimeType(/\.jpe?g$/i.test(spec.texture.file)?'image/jpeg':'image/png');textureCache.set(spec.texture.sha256,texture);}material.setBaseColorTexture(texture);}
  const pos:number[]=[],norm:number[]=[],uv:number[]=[],indices:number[]=[],unique=new Map<string,number>();
  if(spec.faceUvs)assert(spec.faceUvs.length===group.length*3,'UV repair face count changed');
  for(const [faceIndex,face] of group.entries())for(const [corner,token] of face.entries()){const parts=token.split('/');assert(parts.length===3&&parts.every(Boolean),'UV and normal required');const t=spec.faceUvs?.[faceIndex*3+corner]??vt[index(parts[1],vt.length)];assert(t.length===2&&t.every(Number.isFinite),'Invalid UV repair');const key=token+'/'+t.join(',');if(!unique.has(key)){const p=v[index(parts[0],v.length)],n=vn[index(parts[2],vn.length)];pos.push(...coordinate(p,plan.metersPerUnit));norm.push(...coordinate(n,1));uv.push(t[0],1-t[1]);unique.set(key,unique.size);}indices.push(unique.get(key)!);}
  const accessor=(name:string,type:'SCALAR'|'VEC2'|'VEC3',data:Float32Array|Uint32Array)=>doc.createAccessor(name).setType(type).setArray(data).setBuffer(buffer);
  mesh.addPrimitive(doc.createPrimitive().setMaterial(material).setAttribute('POSITION',accessor(name+' positions','VEC3',new Float32Array(pos))).setAttribute('NORMAL',accessor(name+' normals','VEC3',new Float32Array(norm))).setAttribute('TEXCOORD_0',accessor(name+' UV','VEC2',new Float32Array(uv))).setIndices(accessor(name+' indices','SCALAR',new Uint32Array(indices))));
  triangles+=indices.length/3;materialReport.push({name,triangles:indices.length/3,texture:spec.texture,authoredFaceUvs:!!spec.faceUvs});
 }
 assert(triangles>0,'Empty OBJ');scene.addChild(doc.createNode('Static vehicle').setMesh(mesh));
 mkdirSync(output);const io=new sdk.NodeIO().registerExtensions(ext.ALL_EXTENSIONS),bytes=await io.writeBinary(doc);writeFileSync(path.join(output,'model.glb'),bytes);
 const report={schemaVersion:1,source:plan.source,geometry:plan.geometry,materials:materialReport,metersPerUnit:plan.metersPerUnit,triangles,coordinateTreatment:'Z-up source front -Y to Y-up glTF front +Z; original normals and UVs except explicit repairs; explicit pinned materials; OBJ material libraries never loaded',planSha256:sha256(planBytes),toolSha256:sha256(readFileSync(new URL(import.meta.url))),output:{file:'model.glb',bytes:bytes.length,sha256:sha256(bytes)},status:'awaiting-visual-review'};
 writeFileSync(path.join(output,'preparation.json'),JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [source,plan,output,runtime]=process.argv.slice(2);assert(source&&plan&&output&&runtime,'Usage: textured-obj-prop.ts <source-root> <plan.json> <fresh-output> <gltf-transform-runtime>');console.log(JSON.stringify(await convertTexturedObj(source,plan,output,runtime),null,2));}
