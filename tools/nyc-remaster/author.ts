/** Explicit creative export. build.mjs only packages the saved output of this command. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseStaticObject } from './source';
import { toGltf } from '../../src/import/gltf';
import { createPathResolver } from '../../src/import/files';
import { decodeBmp, encodePng } from '../../src/import/image';
import type { LegacyMesh, MeshMaterial } from '../../src/import/b3d';
import { box, truss, metal } from '../remaster/meshPrimitives';
const root=process.cwd(), library=path.join(root,'reference-content/library');
const output=path.join(root,'reference-content/remaster/candidates/nyc-source-v1');
const study=path.join(root,'reference-content/remaster/candidates/nyc-f-r46-study-v1/materials');
const route='Routes/NYC Subway F Line - v5.0 RC',train='Trains/R46 2014 (8 Car)';
const resolveRoute=createPathResolver(path.join(library,route)),resolveTrain=createPathResolver(path.join(library,train));
const sha=(data:Uint8Array|string)=>createHash('sha256').update(data).digest('hex');
const dependencies=new Map<string,string>(),files=new Set<string>();
function source(file:string){const b=readFileSync(file);dependencies.set(path.relative(library,file).replaceAll('\\','/'),sha(b));return b;}
function write(file:string,data:Uint8Array|string){const p=path.join(output,file);mkdirSync(path.dirname(p),{recursive:true});writeFileSync(p,data);files.add(file);}
const textureSources=new Map<string,string>(),textureCache=new Map<string,string>();
function texture(file:string,key?:readonly number[]){
 const bytes=source(file),identity=file+JSON.stringify(key),cached=textureCache.get(identity);if(cached)return cached;
 let png:Uint8Array;
 if(path.extname(file).toLowerCase()==='.bmp')png=encodePng(decodeBmp(bytes),key);
 else if(!key)png=bytes;
 else png=execFileSync('python3',['-c',`from PIL import Image\nimport sys,io,json\nim=Image.open(sys.argv[1]).convert('RGBA');key=tuple(json.loads(sys.argv[2]));im.putdata([(0,0,0,0) if p[:3]==key else p for p in im.getdata()]);buf=io.BytesIO();im.save(buf,format='PNG');sys.stdout.buffer.write(buf.getvalue())`,file,JSON.stringify(key)],{maxBuffer:32*1024*1024});
 const filename=`textures/${sha(png)}.png`;write(filename,png);const uri=filename;textureCache.set(identity,uri);textureSources.set(uri,path.basename(file).toLowerCase());return uri;
}
function saved(name:string){const file='materials/'+name;write(file,readFileSync(path.join(study,name)));return file;}
const concrete=saved('platform-concrete-v1.png'),concreteNormal=saved('surface-v2/concrete-normal.png'),concreteORM=saved('surface-v2/concrete-orm.png'),paintNormal=saved('surface-v2/paint-normal.png');
const replacements:Record<string,string>={'@concrete':concrete};
// Data maps are analytic surface properties, not reconstructed image details.
const size=512,normal=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=4*(y*size+x),grain=Math.sin(y*.93)*Math.sin(y*.17+x*.003);normal.set([128,128+Math.round(grain*7),255,255],i);rough.set([255,Math.round(135+grain*13),255,255],i);}
write('materials/steel-normal.png',encodePng({width:size,height:size,pixels:normal}));write('materials/steel-orm.png',encodePng({width:size,height:size,pixels:rough}));
const definitions=[
 ['stillwell-platform',route,'Object/IND Valley Stream1/culver/CI Roof/CI Platform.csv'],
 ['stillwell-canopy',route,'Object/IND Valley Stream1/culver/CI Roof/CI Roof.csv'],
 ['stillwell-retaining-wall',route,'Object/IND Valley Stream1/culver/ci wall_l.b3d'],
 ['r46-body',train,'Cars/Body/Bodya0.b3d'],
 ['r46-left-door-a',train,'Cars/Body/doorl10.b3d'],['r46-left-door-b',train,'Cars/Body/doorl20.b3d'],
 ['r46-right-door-a',train,'Cars/Body/doorr10.b3d'],['r46-right-door-b',train,'Cars/Body/doorr20.b3d'],
 ['r46-truck',train,'Cars/Truck/Truck.b3d'],['r46-wheel',train,'Cars/Truck/Wheel/Wheel.b3d'],
] as const;
const entries:any[]=[];
function remaster(id:string,input:LegacyMesh[]){
 const result:LegacyMesh[]=[];
 for(const mesh of structuredClone(input)){
  const name=mesh.faces[0]?.material.texture?.toLowerCase();
  if(id==='stillwell-platform'&&name==='coneyisland.bmp'){
   const mat:MeshMaterial={color:[.8,.8,.78,1],texture:'@concrete'};
   for(let z=0;z<25;z+=2.5)for(let x=.48;x<7.5;x+=1.76){const b=box(x+.876,1.065,z+1.246,1.752,.07,2.492,mat);b.vertices.forEach(v=>v.uv=[v.position[0]/2,v.position[2]/2]);result.push(b);}
   const tactile=metal([.85,.65,.2,1]);
   for(const x of [.24,7.76]){
    result.push(box(x,1.106,12.5,.48,.012,25,tactile));
    // Raised studs represented as small low-poly boxes; saved into shared glTF buffers.
    for(let z=.12;z<25;z+=.25)for(let xx=x-.15;xx<x+.2;xx+=.1)result.push(box(xx,1.115,z,.025,.006,.025,tactile));
   }continue;
  }
  const trussKind=id==='stillwell-canopy'&&/^ci-([1-5])\.bmp$/.exec(name??'');
  if(trussKind){result.push(...truss(mesh,Number(trussKind[1])));continue;}
  if(name==='cementslab.bmp'||name==='concrete.bmp'){
   for(const f of mesh.faces){f.material.texture='@concrete';delete f.material.transparent;}
   for(const v of mesh.vertices)v.uv=[v.position[2]/2,(v.position[0]+v.position[1])/2];
  }
  // Preserve photographic lettering, doors and windows. Replace only plain roof sheet.
  if(id==='r46-body'&&name==='texture4.png')for(const f of mesh.faces){delete f.material.texture;f.material.color=[.61,.63,.64,1];}
  result.push(mesh);
 }
 return result;
}
function exportObject(id:string,variant:string,input:LegacyMesh[],sourceFile:string){
 const resolver=sourceFile.includes('/Trains/')?resolveTrain:resolveRoute;
 const merged:LegacyMesh={vertices:[],faces:[]};
 for(const mesh of input){const offset=merged.vertices.length;merged.vertices.push(...mesh.vertices);merged.faces.push(...mesh.faces.map(f=>({...f,indices:f.indices.map(i=>i+offset)})));}
 const exported=toGltf([merged],mat=>{
  if(!mat.texture)return;
  if(replacements[mat.texture])return replacements[mat.texture];
  const file=resolver(path.dirname(sourceFile),mat.texture);if(!file)throw Error(`Missing texture ${sourceFile}: ${mat.texture}`);
  return texture(file,mat.transparent);
 });
 const json=exported.json as any;json.buffers[0].uri=`${id}-${variant}.bin`;
 if(variant==='remastered'){
  delete json.extensionsRequired;delete json.extensionsUsed;
  const addTexture=(uri:string)=>{json.images??=[];json.textures??=[];json.samplers??=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];let index=json.images.findIndex((x:any)=>x.uri===uri);if(index<0){index=json.images.length;json.images.push({uri});json.textures.push({source:index,sampler:0});}return {index};};
  for(const m of json.materials){
   delete m.extensions;const p=m.pbrMetallicRoughness;const uri=p.baseColorTexture?json.images[json.textures[p.baseColorTexture.index].source].uri:'';
   const sourceName=textureSources.get(uri)??'';p.roughnessFactor=.68;p.metallicFactor=0;
   if(uri===concrete){p.roughnessFactor=1;m.normalTexture={...addTexture(concreteNormal),scale:.45};p.metallicRoughnessTexture=addTexture(concreteORM);}
   else if(id==='stillwell-canopy'&&!uri){p.roughnessFactor=.47;m.normalTexture={...addTexture(paintNormal),scale:.18};}
   else if(id.startsWith('r46')){
    const number=/^texture(\d+)(a)?\.png$/.exec(sourceName);const n=number?Number(number[1]):-1;
    const stainless=!sourceName||[0,1,2,3,4,5,6,7,8,33,35,36,37,44,70,71].includes(n);
    if(stainless){p.metallicFactor=.65;p.roughnessFactor=1;m.normalTexture={...addTexture('materials/steel-normal.png'),scale:.25};p.metallicRoughnessTexture=addTexture('materials/steel-orm.png');}
    if([17,18,20,21,22,30,31].includes(n)){p.metallicFactor=0;p.roughnessFactor=.37; m.normalTexture={...addTexture(paintNormal),scale:.12};}
    if(id.includes('truck')||id.includes('wheel')){p.metallicFactor=.35;p.roughnessFactor=.72;}
   }
   m.extras={sourceTexture:sourceName||null,artDirection:'NYC source-linked material study v1'};
  }
 }
 write(`${id}-${variant}.gltf`,JSON.stringify(json));write(`${id}-${variant}.bin`,exported.binary);
 return {url:`${id}-${variant}.gltf`,triangles:json.accessors.filter((_:any,i:number)=>json.meshes[0].primitives.some((p:any)=>p.indices===i)).reduce((n:number,a:any)=>n+a.count/3,0),materials:json.materials.length};
}
for(const [id,packageRoot,relative] of definitions){
 const resolver=packageRoot===train?resolveTrain:resolveRoute;const file=resolver(path.join(library,packageRoot),relative);if(!file)throw Error(`Missing ${relative}`);
 const original=parseStaticObject(source(file).toString('utf8'),relative);
 const before=exportObject(id,'original',original,file),after=exportObject(id,'remastered',remaster(id,original),file);
 entries.push({id,targetId:`mesh-${sha(path.relative(library,file).toLowerCase()).slice(0,20)}`,sourcePath:path.relative(library,file),sourceSha256:sha(source(file)),original:before,remastered:after});
 console.log(id,before.triangles,'→',after.triangles);
}
// Door positions and movement direction are taken from the actual 6022.animated source.
const animatedFile=path.join(library,train,'Cars/Body/6022.animated'),animated=source(animatedFile).toString('utf8');
const doors:any[]=[];
for(const block of animated.split(/\[object\]/i)){
 const state=/^states\s*=\s*(door[lr][12]0\.b3d)/im.exec(block),position=/^position\s*=\s*([^\r\n]+)/im.exec(block),expression=/^TranslateZFunction\s*=\s*([^\r\n]+)/im.exec(block);
 if(!state)continue;if(!position||!expression)throw Error('Incomplete door binding');
 const n=state[1].toLowerCase(),side=n.startsWith('doorl')?'left':'right',leaf=n.includes('10')?'a':'b';
 doors.push({id:`${side}-${doors.filter(d=>d.side===side).length}`,assetId:`r46-${side}-door-${leaf}`,side,position:position[1].split(',').map(Number),travelMeters:leaf==='a'?.8:-.8,sourceExpression:expression[1]});
}
if(doors.length!==16)throw Error(`Expected 16 source door leaves, got ${doors.length}`);
source(path.join(library,train,'extensions.cfg'));source(path.join(library,train,'Cars/Truck/truck.animated'));
const routeFile=path.join(library,route,'Route/NYCT-F [v5.0]/SMEE/F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP].csv');source(routeFile);
write('bindings.json',JSON.stringify({coordinateConvention:'glTF RH: source X reflected, source Z preserved; node translations must reflect X on direct glTF integration',sourceCoordinateConvention:'BVE LH X right Y up Z forward',doors,sourceDoorSeconds:{opening:1.5,closing:1.8},truckCentersMeters:[-8.1,8.1],wheelOffsets:[[0,.407,1.036],[0,.407,-1.034]],note:'Static body with source lights-off appearance. Viewer door controls are visual inspection only. Native plugin, signals, suspension and wheel rotation are not ported.'},null,2));
write('approval.json',JSON.stringify({sourceStudy:{status:'approved',evidence:'User approved NYC concepts, Surface pass and daylight sky; then authorized asset remastering here with playable integration in the main thread.'},exportedCandidate:{status:'awaiting-user-visual-review',scope:'Ten Stillwell/R46 visual source targets; not full-route or train compatibility'},reviewRecord:'review.json is retained alongside the authoring package; provenance and manifest identify delivered candidate resources'},null,2));
write('overrides.json',JSON.stringify(entries.map(e=>({id:e.id,targetId:e.targetId,expectedSourceSha256:e.sourceSha256,replacementResourceId:e.id,reason:'NYC source-linked visual candidate; user review pending'})),null,2));
write('provenance.json',JSON.stringify({status:'candidate-awaiting-user-review',scope:'Stillwell source modules and one R46 A-car visual asset set; no complete route or train simulation',tool:'tools/nyc-remaster/author.ts',references:'Approved NYC concepts, surface study and sky; original source geometry and UVs retained except explicitly remodeled platform surfaces and truss planes',changes:['Canopy cutout trusses replaced with 3D members fitted to source UV quads','Platform slabs, joints and raised tactile edge geometry','Saved reviewed concrete and normal maps','Separate PBR metal, seat and paint treatment on source R46 geometry','Source door leaves and exact attachment positions retained'],preserved:['All source files','Body silhouette, door openings, seating layout and texture lettering','Source audio is not modified or packaged'],limitations:['Not complete F-route coverage','Not a full 8-car consist','Cab remains the earlier separate blockout; source Panel2 live instruments are not ported','Truss internal topology is artist-authored, not surveyed engineering','Source baked highlights and low-resolution lettering remain on retained imagery','Native plugin behavior is not implemented'],dependencies:[...dependencies].sort().map(([sourcePath,sha256])=>({sourcePath,sha256})),entries},null,2));
const manifest={version:1,kind:'nyc-source-asset-candidate',entries,files:[...files].sort().map(file=>{const b=readFileSync(path.join(output,file));return {file,bytes:b.length,sha256:sha(b)};})};
writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Saved ${manifest.files.length} files; ${manifest.files.reduce((s,x)=>s+x.bytes,0)} bytes; ${dependencies.size} source dependencies.`);
