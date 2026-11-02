/** Explicit authoring, offline baking and saved-output assembly; publication stays separate. */
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {authorRouteMaterials,archiveInheritedEvidence,type RouteMaterialPlan} from './author-route-materials';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {sampleImportedTrack} from '../../src/import/track';
import {SceneDetail,type V} from './sceneDetail';
import {accessor} from './railProfiles';
import {stationWall,doorAtlas,ceramicFloor} from './showcaseSurfaces';
import {sharp} from '../f-remaster/surfaces';
import {encodeEnvironment} from './encode-environment';
import {validateScenery} from '../../src/content/scenery';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
type Plan=RouteMaterialPlan&{inputRoot:string;ads:{file:string;sha256:string;bytes:number}[];catalog:unknown;chunks:number[];bakeChunks:number[];atlasSize:number;samples:number};
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
export async function prepareShowcase(root:string,planFile:string,work:string){
 root=path.resolve(root);work=path.resolve(work);assert(!existsSync(work),'Use a fresh authoring workspace');mkdirSync(work,{recursive:true});
 const p=parse(planFile) as Plan,candidate=path.join(work,'candidate');await authorRouteMaterials(root,planFile,candidate);
 const record=parse(path.join(candidate,'candidate.json'));renameSync(path.join(candidate,'candidate.json'),path.join(work,'base-candidate.json'));
 const prefix=`/content/routes/${p.targetFamily}/`,outputs=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>pinnedRead(path.join(candidate,'public'),url.slice(1),outputs.get(url));
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(candidate,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const art={wall:asset(await stationWall(),'.png'),doors:asset(await doorAtlas(),'.png'),floor:asset(await ceramicFloor(),'.png'),ads:await Promise.all(p.ads.map(async pin=>asset(await sharp(pinnedRead(p.inputRoot,pin.file,pin)).resize(2048,1024,{fit:'fill'}).png().toBuffer(),'.png')))};
 const manifest=parse(path.join(candidate,'public',prefix,'manifest.json')),variant=manifest.variants[record.coverage[0].id],service=JSON.parse(read(variant.serviceUrl).toString());
 const scenes:any[]=[],fixtures:any[]=[];const bakeDir=path.join(work,'bake-input');mkdirSync(bakeDir);
 for(const chunk of p.chunks){
  const assetId=`scene/island-full-${chunk}`,a=service.assets[assetId],g=JSON.parse(read(a.url).toString()),buffers=g.buffers.map((v:any)=>read(v.uri)),originalNodes=structuredClone(g.nodes),d=new SceneDetail(g);
  const tex=(url:string)=>{const source=g.images.length;g.images.push({uri:url});const index=g.textures.length;g.textures.push({source,sampler:0});return{index};};
  const wall=tex(art.wall),floor=tex(art.floor),doors=tex(art.doors),ads=art.ads.map(tex);
  g.extensionsUsed=[...new Set([...(g.extensionsUsed??[]),'KHR_materials_emissive_strength','KHR_materials_clearcoat','KHR_materials_specular'])];
  const steel=g.materials.length;g.materials.push({name:'Showcase / satin stainless edges',pbrMetallicRoughness:{baseColorFactor:[.48,.49,.46,1],metallicFactor:.85,roughnessFactor:.22}});
  const panel=g.materials.length;g.materials.push({name:'Showcase / warm ceiling enamel',pbrMetallicRoughness:{baseColorFactor:[.61,.60,.56,1],metallicFactor:.08,roughnessFactor:.32}});
  const glass=g.materials.length;g.materials.push({name:'Showcase / reflective door glass',pbrMetallicRoughness:{baseColorFactor:[.72,.82,.83,.065],metallicFactor:.05,roughnessFactor:.075},alphaMode:'BLEND',doubleSided:true,extensions:{KHR_materials_specular:{specularFactor:1}}});
  for(const m of g.materials){const name=m.name??'',b=m.pbrMetallicRoughness;
   if(!b)continue;
   if(/shw_001\.bmp/.test(name)){b.baseColorTexture=wall;b.baseColorFactor=[1,1,1,1];b.metallicFactor=0;b.roughnessFactor=.36;delete b.metallicRoughnessTexture;delete m.emissiveTexture;delete m.emissiveFactor;m.extensions={KHR_materials_clearcoat:{clearcoatFactor:.16,clearcoatRoughnessFactor:.25}};}
   if(/shw_form|shw_exit_floor/.test(name)){b.baseColorTexture={...floor,texCoord:1};b.baseColorFactor=[1,1,1,1];b.metallicFactor=0;b.roughnessFactor=.32;delete b.metallicRoughnessTexture;delete m.emissiveTexture;delete m.emissiveFactor;m.extensions={KHR_materials_clearcoat:{clearcoatFactor:.20,clearcoatRoughnessFactor:.3}};}
   if(/psd_001/.test(name)){b.baseColorTexture=doors;b.baseColorFactor=[1,1,1,1];b.metallicFactor=.75;b.roughnessFactor=.23;delete m.emissiveTexture;delete m.emissiveFactor;delete m.extensions?.KHR_materials_unlit;m.alphaMode='MASK';m.alphaCutoff=.4;}
   if(/adv_00[1-9]\.bmp/.test(name)){const i=Number(/adv_00(\d)/.exec(name)![1])-1;b.baseColorTexture=ads[i%ads.length];b.baseColorFactor=[1,1,1,1];b.metallicFactor=0;b.roughnessFactor=.8;m.emissiveTexture=b.baseColorTexture;m.emissiveFactor=[1,1,1];m.extensions={KHR_materials_emissive_strength:{emissiveStrength:2}};m.extras={...m.extras,emissionOnly:true};}
   if(/ppl_/.test(name)){delete m.extensions?.KHR_materials_unlit;delete m.emissiveFactor;delete m.emissiveTexture;b.roughnessFactor=1;}
   if(/dimensional polished running rail/.test(name)){b.metallicFactor=.9;b.roughnessFactor=.16;delete m.emissiveFactor;}
   if(/structure|concrete sleeper|fixture edges|PSD framing|clips and service|recessed concrete/.test(name)){delete m.emissiveTexture;delete m.emissiveFactor;}
  }
  // Existing UV0 artwork and all original transforms remain. New finish UVs are metric.
  for(const mesh of g.meshes)for(const primitive of [...mesh.primitives]){
   const name=g.materials[primitive.material].name??'';
   delete primitive.attributes.COLOR_0;
   if(/shw_form|shw_exit_floor/.test(name)){const pos=accessor(g,buffers,primitive.attributes.POSITION);primitive.attributes.TEXCOORD_1=d.attribute(pos.map(v=>[v[0]/4.8,v[2]/4.8]),'VEC2');}
   if(/psd_001/.test(name)){
    const pos=accessor(g,buffers,primitive.attributes.POSITION),uv=accessor(g,buffers,primitive.attributes.TEXCOORD_0),vertices:number[][]=[];
    for(let i=0;i+5<pos.length;i+=6){const q=pos.slice(i,i+6),u=uv.slice(i,i+6);if(Math.min(...u.map(v=>v[1]))<.249)continue;const y0=Math.min(...q.map(v=>v[1]))+.03,y1=Math.max(...q.map(v=>v[1]))-.03,z0=Math.min(...q.map(v=>v[2]))+.025,z1=Math.max(...q.map(v=>v[2]))-.025,x=q[0][0]-.008;if(y1<=y0||z1<=z0)continue;vertices.push([x,y0,z0],[x,y1,z0],[x,y1,z1],[x,y0,z0],[x,y1,z1],[x,y0,z1]);}
    if(vertices.length)mesh.primitives.push({attributes:{POSITION:d.attribute(vertices),NORMAL:d.attribute(vertices.map(()=>[-1,0,0]))},material:glass,mode:4});
   }
  }
  // Saved dimensional lightboxes, ceiling coffers and suspension hardware fitted to source modules.
  const visit=(index:number,parent:Matrix)=>{
   const n=originalNodes[index],world=(n.matrix?Matrix.FromArray(n.matrix):Matrix.Translation(...(n.translation??[0,0,0]) as V)).multiply(parent);
   if(n.mesh!==undefined){const mesh=g.meshes[n.mesh],names=mesh.primitives.map((q:any)=>g.materials[q.material].name??'').join('\n');
    if(/shw_00[234]\.b3d \/ structure/.test(names)){
     const origin=Vector3.TransformCoordinates(Vector3.Zero(),world),near=service.geometry.reduce((a:any,b:any)=>Math.hypot(a.position.x+origin.x,a.position.z-origin.z)<Math.hypot(b.position.x+origin.x,b.position.z-origin.z)?a:b);
     for(let z=1.25;z<25;z+=5){
      d.box([4,4.91,z],[3.92,.055,4.96],panel,world);
      for(const zz of[z-1,z+1])d.box([4.1,4.52,zz],[.026,.73,.026],steel,world);
      for(const x of[1.73,4.1]){const v=Vector3.TransformCoordinates(new Vector3(x,4.00,z),world);fixtures.push({distanceMeters:near.startMeters+z,position:[-v.x,v.y,v.z],color:[1,.87,.68],intensity:35,rangeMeters:11});}
     }
     for(const q of mesh.primitives){if(!/adv_/.test(g.materials[q.material].name??''))continue;const b=g.accessors[q.attributes.POSITION],z=(b.min[2]+b.max[2])/2,y=(b.min[1]+b.max[1])/2,w=b.max[2]-b.min[2],h=b.max[1]-b.min[1],x=b.min[0]+.025;
      for(const yy of[b.min[1],b.max[1]])d.box([x,yy,z],[.075,.035,w+.055],steel,world);
      for(const zz of[b.min[2],b.max[2]])d.box([x,y,zz],[.075,h,.035],steel,world);
     }
    }
   }
   for(const child of n.children??[])visit(child,world);
  };for(const index of g.scenes[g.scene??0].nodes)visit(index,Matrix.Identity());
  d.finish(b=>asset(b,'.bin'));
  const preparedUrl=asset(json(g),'.gltf');a.url=preparedUrl;a.bytes=outputs.get(preparedUrl).bytes;
  const bake=structuredClone(g),bakeMaterials:number[]=[];
  bake.materials.forEach((m:any,i:number)=>{const name=m.name??'',target=/shw_|wall_201_|ppl_/.test(name)&&!/psd_|adv_|pids_|board_|beacon_|signal_|glass/i.test(name)&&(m.pbrMetallicRoughness?.metallicFactor??0)<.35&&!m.extensions?.KHR_materials_unlit;if(target)bakeMaterials.push(i);m.name=`s${chunk}-m${i}`;});
  bake.nodes.forEach((n:any,i:number)=>{n.name=`s${chunk}-n${i}`;});bake.meshes.forEach((m:any,i:number)=>m.name=`s${chunk}-mesh${i}`);
  for(const r of[...bake.buffers,...bake.images])if(!r.uri.startsWith('data:'))r.uri=path.relative(bakeDir,path.join(candidate,'public',r.uri));
  const file=path.join(bakeDir,`${chunk}.gltf`);writeFileSync(file,json(bake));
  const dynamic=new Set<number>();function moving(i:number,held=false){const n=g.nodes[i],active=held||(/(?:psd\/|psd-added\/)/.test(n.name??'')&&/\/(?:left|right)$/.test(n.name??''));if(active)dynamic.add(i);for(const c of n.children??[])moving(c,active);}for(const i of g.scenes[g.scene??0].nodes)moving(i);
  scenes.push({chunk,assetId,url:preparedUrl,input:file,inputSha256:sha256(json(bake)),bake:p.bakeChunks.includes(chunk),bakeMaterials,dynamicNodes:[...dynamic],nodeCount:g.nodes.length});
 }
 put(variant.serviceUrl,json(service));
 const pose=sampleImportedTrack(service.geometry,317.5-.7),pitch=.191986217719376,camera={position:[pose.position.x+Math.cos(pose.headingRadians)*.73,pose.position.y+2.5,pose.position.z-Math.sin(pose.headingRadians)*.73],forward:[Math.sin(pose.headingRadians)*Math.cos(pitch),-Math.sin(pitch),Math.cos(pose.headingRadians)*Math.cos(pitch)]};
 const interiorReferences=Array.from({length:61},(_,i)=>{const pose=sampleImportedTrack(service.geometry,190+i*5);return[pose.position.x,pose.position.y+2.5,pose.position.z];});
 const config={schemaVersion:1,scenes,fixtures,camera,interiorReferences,atlasSize:p.atlasSize,samples:p.samples,output:path.join(work,'baked'),radianceScale:4};writeFileSync(path.join(work,'bake.json'),json(config));
 writeFileSync(path.join(work,'preparation.json'),json({plan:path.resolve(planFile),planSha256:sha256(readFileSync(planFile)),root,candidate,prefix,outputs:[...outputs.values()],record,serviceUrl:variant.serviceUrl,scenes,fixtures,art}));
 return{work,bakeConfig:path.join(work,'bake.json'),candidate};
}

/** Assemble only the completed, saved bake into a fresh candidate; never re-run Blender. */
export async function finishShowcase(work:string,destination:string,profileFile:string){
 work=path.resolve(work);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved-output directory');
 const prep=parse(path.join(work,'preparation.json')),p=parse(prep.plan) as Plan;
 assert.equal(sha256(readFileSync(prep.plan)),prep.planSha256,'Authoring plan changed');
 const bake=path.join(work,'baked'),report=parse(path.join(bake,'bake-report.json'));
 assert.equal(report.bakeMethod,'joined-atlas-v1','Review and rebake older multi-object atlases before assembly');
 assert(parse(path.join(work,'bake.json')).interiorReferences?.length,'Bake requires authored interior references for two-sided sheets');
 assert.equal(report.sourceConfigSha256,sha256(readFileSync(path.join(work,'bake.json'))),'Bake configuration changed');
 assert.deepEqual(report.chunks,p.bakeChunks);assert.equal(report.atlasSize,p.atlasSize);assert.equal(report.samples,p.samples);
 cpSync(prep.candidate,destination,{recursive:true});
 const outputs=new Map<string,any>(prep.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>pinnedRead(path.join(destination,'public'),url.slice(1),outputs.get(url));
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prep.prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
 const asset=(b:Buffer,ext:string)=>put(prep.prefix+'assets/'+sha256(b)+ext,b);
 const environment=asset(await encodeEnvironment(bake),'.env'),manifest=JSON.parse(read(prep.prefix+'manifest.json').toString()),service=JSON.parse(read(prep.serviceUrl).toString()),sourceScenery=structuredClone(service.scenery),mappings:any[]=[];
 for(const item of prep.scenes){
  if(!item.bake)continue;
  const g=JSON.parse(read(item.url).toString()),oldNodes=structuredClone(g.nodes),result=parse(path.join(bake,`mesh-${item.chunk}.json`)),d=new SceneDetail(g),raw=readFileSync(path.join(bake,`diffuse-${item.chunk}.rgb`));
  assert.equal(raw.length,result.size*result.size*3);const atlas=asset(await sharp(raw,{raw:{width:result.size,height:result.size,channels:3}}).png().toBuffer(),'.png');
  const image=g.images.length;g.images.push({uri:atlas});const texture=g.textures.length;g.textures.push({source:image,sampler:0});const materials=new Map<number,number>();
  for(const m of g.materials)if(/adv_00[1-9]\.bmp/.test(m.name??'')){m.extras={...m.extras,emissionOnly:true};m.emissiveFactor=[.5,.5,.5];}
  const bakedMaterial=(original:number)=>{
   if(materials.has(original))return materials.get(original)!;const next=g.materials.length,m=structuredClone(g.materials[original]);m.name+=' / saved diffuse transport';m.emissiveTexture={index:texture,texCoord:2};m.emissiveFactor=[1,1,1];m.extensions={...m.extensions,KHR_materials_emissive_strength:{emissiveStrength:result.radianceScale}};m.extras={...m.extras,bakedDiffuse:true};g.materials.push(m);materials.set(original,next);return next;
  };
  let triangles=0;
  for(const object of result.meshes){
   assert(!item.dynamicNodes.includes(object.node),'Moving source leaf entered diffuse bake');
   const node=g.nodes[object.node],original=g.meshes[node.mesh],replaced=new Set(object.primitives.map((v:any)=>v.material)),primitives=original.primitives.filter((q:any)=>!replaced.has(q.material));
   for(const q of object.primitives){
    assert(item.bakeMaterials.includes(q.material),'Unselected material entered bake');const length=q.position.length;assert(length>0&&length%3===0&&['normal','uv0','uv1','uv2'].every(k=>q[k].length===length),'Invalid baked mesh attributes');
    const buffers=g.buffers.map((v:any)=>read(v.uri)),source:number[][]=[];
    for(const primitive of original.primitives.filter((v:any)=>v.material===q.material)){
     const positions=accessor(g,buffers,primitive.attributes.POSITION),indices=primitive.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,primitive.indices).flat();
     source.push(...indices.map((i:number)=>positions[i]));
    }
    const order=(a:number[],b:number[])=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2],saved=[...q.position].sort(order);source.sort(order);
    assert.equal(saved.length,source.length,'Baked source vertex count changed');
    assert(saved.every((v:number[],i:number)=>v.every((n:number,k:number)=>Math.abs(n-source[i][k])<1e-4)),'Baked source positions changed');
    primitives.push({attributes:{POSITION:d.attribute(q.position),NORMAL:d.attribute(q.normal),TEXCOORD_0:d.attribute(q.uv0,'VEC2'),TEXCOORD_1:d.attribute(q.uv1,'VEC2'),TEXCOORD_2:d.attribute(q.uv2,'VEC2')},material:bakedMaterial(q.material),mode:4});triangles+=length/3;
   }
   node.mesh=g.meshes.length;g.meshes.push({...original,name:original.name+'/baked-node-'+object.node,primitives});
  }
  d.finish(b=>asset(b,'.bin'));
  for(let i=0;i<oldNodes.length;i++){const{mesh:a,...next}=g.nodes[i],{mesh:b,...old}=oldNodes[i];assert.equal(a===undefined,b===undefined);assert.deepEqual(next,old,'Source node pose/hierarchy changed during bake');}
  const b=json(g),url=asset(b,'.gltf'),a=service.assets[item.assetId];a.url=url;a.bytes=b.length;if('sha256'in a)a.sha256=sha256(b);
  mappings.push({chunk:item.chunk,sourcePreparedUrl:item.url,outputUrl:url,atlasUrl:atlas,atlasSize:result.size,bakedNodes:result.meshes.length,bakedMaterials:materials.size,bakedTriangles:triangles});
 }
 const profile=parse(profileFile);
 service.scenery={...service.scenery,rendering:{...profile.rendering,environment:{url:environment,intensity:profile.environmentIntensity,range:{startMeters:200,endMeters:490,fadeMeters:35}}},lighting:{...service.scenery.lighting,zones:service.scenery.lighting.zones.map((z:any)=>z.startMeters<490&&z.endMeters>200?{...z,ambient:.16,pointIntensity:0}:z),fixtures:{maxActive:profile.maxActiveLights,lights:prep.fixtures}}};
 validateScenery(service.scenery);put(prep.serviceUrl,json(service));
 const sceneryOverrides=[{sourceId:prep.record.coverage[0].sourceId,id:service.id,sourceSha256:sha256(json(sourceScenery)),targetSha256:sha256(json(service.scenery)),reason:'User authorized the shared authored-lighting/reflection capability and a maximum-quality experimental sibling on 2 November 2026.'}];
 const evidence=prep.prefix+'showcase-evidence/',status={status:'awaiting-user-visual-review',authorization:'go for it. lets push the limits all the way, see what we can achieve, and then optimize/dial back from there',sourceManifestSha256:p.sourceManifestSha256,bakeReport:report,profile,profileSha256:sha256(readFileSync(profileFile)),mappings,environmentUrl:environment,notes:'Saved Cycles diffuse transport, captured/GGX-prefiltered reflection radiance; unchanged source operations and moving leaves. Saved outputs are authoritative.'};
 put(evidence+'lighting.json',json(status));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',lightingSha256:sha256(json(status))}));
 const notes=Buffer.from(`# ${p.title}\n\n${p.description}\n\nSource ${p.sourceFamily}/${prep.record.coverage[0].sourceId}. Full supplied service, track geometry, stops, controls, train and recordings retained. Source nodes and screen-door bindings preserved. Strongest treatment: Sheung Wan, 250–450 m; saved diffuse-lighting atlases cover the two 150–450 m chunks. Reflection radiance fades over 200–490 m. Photographic finish applies throughout this experimental route.\n\nNew authored ceramic finish, exact Sheung Wan lettering, two fictional photographic advertisements, reflective door glass, dimensional lightbox rims and suspended ceiling panels. The retained source proportions and hardware are artistic approximations, not surveyed reconstruction.\n\nBlender ${report.blender} Cycles: ${report.samples} samples, ${report.bounces} bounces, ${report.atlasSize}px diffuse atlases. Saved 256px reflection cube with offline GGX mip filtering. ${profile.label} profile; runtime features are authored package settings.\n\nAwaiting visual acceptance. See showcase-evidence/lighting.json and approval.json. No production upload.\n`);
 put(prep.prefix+'REMASTER.md',notes);
 for(const v of Object.values(manifest.variants) as any[]){for(const[name,url]of Object.entries(v.evidence) as [string,string][])if(name.endsWith('.json')&&!name.startsWith('IMPORT-REPORT'))put(url,archiveInheritedEvidence(read(url),prep.prefix));put(v.evidence['REMASTER.md'],notes);v.evidence['SHOWCASE.json']=evidence+'lighting.json';v.evidence['approval.json']=evidence+'approval.json';}
 manifest.files=[...outputs.values()].filter(v=>v.url!==prep.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prep.prefix+'manifest.json',json(manifest));
 const record={...prep.record,toolVersion:'island-showcase-v1',catalog:p.catalog,authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),bakeToolSha256:sha256(readFileSync(new URL('./bake-scene-lighting.py',import.meta.url))),sceneryOverrides,lighting:status,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(record));
 assert.equal(sha256(readFileSync(path.join(prep.root,`content/routes/${p.sourceFamily}/manifest.json`))),p.sourceManifestSha256,'Source changed during authoring');return{candidate:destination,profile:profile.label,mappings};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[mode,a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use prepare <public-root> <pinned-plan.json> <fresh-work> or finish <work> <fresh-candidate> <rendering-profile.json>');console.log(JSON.stringify(mode==='prepare'?await prepareShowcase(a,b,c):mode==='finish'?await finishShowcase(a,b,c):assert.fail('Unknown authoring mode')));}
