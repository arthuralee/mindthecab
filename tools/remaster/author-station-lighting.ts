/** Source-pinned station layer: saved finishes, hardware, offline lighting and crowd. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {sampleImportedTrack} from '../../src/import/track';
import type {ImportedTrackBlock} from '../../src/content/imported';
import {validateScenery} from '../../src/content/scenery';
import {SceneDetail,type V} from './sceneDetail';
import {accessor} from './railProfiles';
import {stationWall,stationTiles,doorAtlas,type StationWallStyle} from './showcaseSurfaces';
import {assembleSavedLighting} from './savedLighting';
import {encodeEnvironment} from './encode-environment';
import {authorStaticPassengers} from './author-static-passengers';
import {prepareStationRelighting} from './prepare-station-relighting';
import {addPlatformCoverage,platformTriangles,platformPointCovered,type PlatformLighting} from './stationPlatformLights';
import {resampleSavedLightmaps} from './savedLightmaps';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
/** Interior-facing bake references stop at the supplied track boundaries. */
export function stationInteriorReferences(geometry:ImportedTrackBlock[],startMeters:number,endMeters:number){
 const last=geometry.at(-1),length=last?last.startMeters+last.lengthMeters:0;
 assert(last&&Number.isFinite(startMeters)&&Number.isFinite(endMeters)&&startMeters>=0&&endMeters>startMeters&&endMeters<=length,'Station range outside supplied track');
 const start=Math.max(0,startMeters-50),end=Math.min(length,endMeters+50);
 return Array.from({length:Math.ceil((end-start)/5)+1},(_,i)=>{const pose=sampleImportedTrack(geometry,Math.min(end,start+i*5));return[pose.position.x,pose.position.y+2.5,pose.position.z];});
}
interface Plan {
 sourceManifestSha256:string;variantId:string;description:string;dependencyPreflight:{file:string;sha256:string};sourceGeometryReview?:{file:string;sha256:string};
 station:{id:string;startMeters:number;endMeters:number;cameraMeters:number;floorHeight:number;ceilingHeight:number;ambient:number;lightColor:V;wall:StationWallStyle;concreteColor?:V;wallWashEnergy?:number;platformLighting?:PlatformLighting;platformSide?:1|-1;advertisementWallX?:number;doorHeaderHeight?:number;ceilingPanelWidth?:number};
 meshes:{id:string;sha256:string;bake:boolean;atlasSize?:number}[];
 surfaces:{sourceSha256:string;recipe:'wall'|'mosaic'|'label'|'floor'|'platform';color?:V}[];
 ads:{url:string;sha256:string}[];modulePattern:string;bakePattern:string;atlasSize:number;samples:number;figuresPlan:{file:string;sha256:string};lightingAtlasMaxSize?:number;
}
export async function prepareStationLighting(base:string,planFile:string,work:string){
 base=path.resolve(base);work=path.resolve(work);assert(!existsSync(work),'Use a fresh station workspace');
 const planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString()) as Plan,record=parse(path.join(base,'candidate.json'));
 assert.equal(record.manifestSha256,p.sourceManifestSha256,'Changed station base');
 assert.equal(sha256(readFileSync(p.dependencyPreflight.file)),p.dependencyPreflight.sha256,'Changed dependency review');
 const prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const sourceRead=(url:string)=>{assert(url.startsWith(prefix),'Station input escaped owner');return pinnedRead(path.join(base,'public'),url.slice(1),pins.get(url));};
 const manifest=JSON.parse(sourceRead(prefix+'manifest.json').toString());assert.equal(sha256(sourceRead(prefix+'manifest.json')),p.sourceManifestSha256);
 const serviceUrl=manifest.variants[p.variantId]?.serviceUrl;assert(serviceUrl&&record.coverage.some((v:any)=>v.id===p.variantId),'Uncovered station variant');
 const service=JSON.parse(sourceRead(serviceUrl).toString());
 assert(p.meshes.length&&new Set(p.meshes.map(v=>v.id)).size===p.meshes.length,'Duplicate/empty station meshes');
 for(const selected of p.meshes){const a=service.assets[selected.id];assert(a?.kind==='mesh');assert.equal(sha256(sourceRead(a.url)),selected.sha256,'Changed station mesh');}
 if(p.sourceGeometryReview){const bytes=readFileSync(p.sourceGeometryReview.file);assert.equal(sha256(bytes),p.sourceGeometryReview.sha256,'Changed station geometry review');const review=JSON.parse(bytes.toString());for(const selected of p.meshes.filter(v=>v.bake))assert(review.modules.some((v:any)=>v.assetId===selected.id&&v.assetSha256===selected.sha256),'Unreviewed station module selection');}
 const candidate=path.join(work,'prepared');mkdirSync(work,{recursive:true});writeFileSync(path.join(work,'authoring-plan.json'),planBytes);
 const figurePlanBytes=readFileSync(p.figuresPlan.file);assert.equal(sha256(figurePlanBytes),p.figuresPlan.sha256,'Changed saved figure plan');writeFileSync(path.join(work,'figure-input-plan.json'),figurePlanBytes);
 for(const pin of record.outputs){const f=path.join(candidate,'public',pin.url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,sourceRead(pin.url));}
 const outputs=new Map(pins),put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(candidate,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;},asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const surfaces=new Map<string,string>();for(const s of p.surfaces){assert(!surfaces.has(s.sourceSha256),'Duplicate source surface');surfaces.set(s.sourceSha256,asset(s.recipe==='wall'?await stationWall(p.station.wall):await stationTiles(s.color!,s.recipe,{han:p.station.wall.han,latin:p.station.wall.latin}),'.png'));}
 const doors=asset(await doorAtlas(),'.png'),ads=p.ads.map(a=>{assert.equal(sha256(sourceRead(a.url)),a.sha256,'Changed saved poster');return a.url;});
 const side=p.station.platformSide??1;assert(side===1||side===-1,'Invalid station platform side');
 const fixtures:any[]=[],scenes:any[]=[],coverage:any[]=[],surfaceMatches=new Map<string,number>(),bakeDir=path.join(work,'bake-input');mkdirSync(bakeDir);
 for(const selected of p.meshes){
  const a=service.assets[selected.id],g=JSON.parse(sourceRead(a.url).toString()),originalNodes=structuredClone(g.nodes),buffers=g.buffers.map((v:any)=>sourceRead(v.uri)),d=new SceneDetail(g);
  const tex=(url:string)=>{const source=g.images.length;g.images.push({uri:url});const index=g.textures.length;g.textures.push({source,sampler:0});return{index};};
  const glass=g.materials.length;g.materials.push({name:'Saved station / reflective screen-door glass',pbrMetallicRoughness:{baseColorFactor:[.72,.82,.83,.065],metallicFactor:.05,roughnessFactor:.075},alphaMode:'BLEND',doubleSided:true,extensions:{KHR_materials_specular:{specularFactor:1}}});
  const steel=g.materials.length;g.materials.push({name:'Saved station / satin lightbox edges',pbrMetallicRoughness:{baseColorFactor:[.48,.49,.46,1],metallicFactor:.85,roughnessFactor:.22}});
  const panel=g.materials.length;g.materials.push({name:'Saved station / ceiling enamel',pbrMetallicRoughness:{baseColorFactor:[.67,.66,.62,1],metallicFactor:.08,roughnessFactor:.35}});
  const lens=g.materials.length;g.materials.push({name:'Saved station / steady luminous diffuser',pbrMetallicRoughness:{baseColorFactor:[.1,.1,.1,1],metallicFactor:0,roughnessFactor:1},emissiveFactor:[1,.91,.75],extras:{emissionOnly:true}});
  g.extensionsUsed=[...new Set([...(g.extensionsUsed??[]),'KHR_materials_specular'])];
  if(selected.bake){
   for(const m of g.materials){const name=m.name??'',b=m.pbrMetallicRoughness;if(!b)continue;
    if(p.station.concreteColor&&!b.baseColorTexture&&new RegExp(p.modulePattern).test(name)){const v=b.baseColorFactor?.slice(0,3)??[];if(v.length===3&&v.every((n:number)=>n>.01&&n<.04)){b.baseColorFactor=[...p.station.concreteColor,1];b.metallicFactor=0;b.roughnessFactor=.9;}}
    const source=b.baseColorTexture?g.images[g.textures[b.baseColorTexture.index].source]?.uri:undefined;
    if(source){const hash=sha256(sourceRead(source)),next=surfaces.get(hash);if(next){surfaceMatches.set(hash,(surfaceMatches.get(hash)??0)+1);b.baseColorTexture=tex(next);b.baseColorFactor=[1,1,1,1];b.metallicFactor=0;b.roughnessFactor=.42;delete m.emissiveTexture;delete m.emissiveFactor;delete m.extensions?.KHR_materials_unlit;}}
    if(/psd_001\.bmp/.test(name)){b.baseColorTexture=tex(doors);b.baseColorFactor=[1,1,1,1];b.metallicFactor=.75;b.roughnessFactor=.23;delete m.emissiveTexture;delete m.emissiveFactor;delete m.extensions?.KHR_materials_unlit;m.alphaMode='MASK';m.alphaCutoff=.4;}
    if(/adv_00[1-9]\.bmp/.test(name)){const i=Number(/adv_00(\d)/.exec(name)![1]);b.baseColorTexture=tex(ads[(i-1)%ads.length]);b.baseColorFactor=[1,1,1,1];b.metallicFactor=0;b.roughnessFactor=.8;m.emissiveTexture=b.baseColorTexture;m.emissiveFactor=[.5,.5,.5];m.extras={...m.extras,emissionOnly:true};}
   }
   for(const mesh of g.meshes)for(const q of [...mesh.primitives]){
    delete q.attributes.COLOR_0;if(!/psd_001\.bmp/.test(g.materials[q.material].name??''))continue;
    const positions=accessor(g,buffers,q.attributes.POSITION),uv=accessor(g,buffers,q.attributes.TEXCOORD_0),indices=q.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,q.indices).flat(),vertices:number[][]=[];
    for(let i=0;i+5<indices.length;i+=6){const ix=indices.slice(i,i+6),v=ix.map((j:number)=>positions[j]);if(Math.min(...ix.map((j:number)=>uv[j][1]))<.249)continue;const y0=Math.min(...v.map((v:number[])=>v[1]))+.03,y1=Math.max(...v.map((v:number[])=>v[1]))-.03,z0=Math.min(...v.map((v:number[])=>v[2]))+.025,z1=Math.max(...v.map((v:number[])=>v[2]))-.025,x=v[0][0]-side*.008;if(y1>y0&&z1>z0)vertices.push([x,y0,z0],[x,y1,z0],[x,y1,z1],[x,y0,z0],[x,y1,z1],[x,y0,z1]);}
    if(vertices.length)mesh.primitives.push({attributes:{POSITION:d.attribute(vertices),NORMAL:d.attribute(vertices.map(()=>[-side,0,0]))},material:glass,mode:4});
   }
   let modules=0;const visit=(index:number,parent:Matrix)=>{
    const n=originalNodes[index],world=(n.matrix?Matrix.FromArray(n.matrix):Matrix.Translation(...(n.translation??[0,0,0]) as V)).multiply(parent);
    if(n.mesh!==undefined){const mesh=g.meshes[n.mesh],names=mesh.primitives.map((q:any)=>g.materials[q.material].name??'').join('\n');
     if(new RegExp(p.modulePattern).test(names)){modules++;const origin=Vector3.TransformCoordinates(Vector3.Zero(),world),near=service.geometry.reduce((a:any,b:any)=>Math.hypot(a.position.x+origin.x,a.position.z-origin.z)<Math.hypot(b.position.x+origin.x,b.position.z-origin.z)?a:b);
      const footprint=platformTriangles(g,mesh,buffers);
      for(let z=2.5;z<25;z+=5){const rows=[2.4*side,4.5*side].filter(x=>platformPointCovered(footprint,x,z,p.station.floorHeight,p.station.ceilingHeight));if(!rows.length)continue;if(platformPointCovered(footprint,side*4.1,z,p.station.floorHeight,p.station.ceilingHeight))d.box([side*4.1,p.station.ceilingHeight-.025,z],[p.station.ceilingPanelWidth??3.95,.04,4.94],panel,world);d.box([side*1.915,p.station.doorHeaderHeight??p.station.floorHeight+2.43,z],[.04,.055,1.8],lens,world);for(const x of rows){d.box([x,p.station.ceilingHeight-.10,z],[.12,.055,3.4],lens,world);const v=Vector3.TransformCoordinates(new Vector3(x,p.station.ceilingHeight-.20,z),world);fixtures.push({distanceMeters:near.startMeters+z,position:[-v.x,v.y,v.z],color:p.station.lightColor});}
       if(p.station.wallWashEnergy)for(const[x,dx,energy]of[[4.75*side,.8*side,p.station.wallWashEnergy],[(p.station.advertisementWallX??-1.9*side)+.7*side,-.8*side,p.station.wallWashEnergy*.5]]){const v=Vector3.TransformCoordinates(new Vector3(x,p.station.ceilingHeight-.45,z),world),direction=Vector3.TransformNormal(new Vector3(dx,-.8,0),world).normalize();fixtures.push({distanceMeters:near.startMeters+z,position:[-v.x,v.y,v.z],direction:[-direction.x,direction.y,direction.z],color:p.station.lightColor,energy,size:[.4,3]});}
      }
      coverage.push({assetId:selected.id,node:index,...addPlatformCoverage(g,mesh,buffers,d,world,lens,p.station,near.startMeters,fixtures)});
      for(const q of mesh.primitives.filter((q:any)=>/adv_/.test(g.materials[q.material].name??''))){const pos=accessor(g,buffers,q.attributes.POSITION),ix=q.indices===undefined?pos.map((_:any,i:number)=>i):accessor(g,buffers,q.indices).flat();for(let i=0;i+5<ix.length;i+=6){const v=ix.slice(i,i+6).map((j:number)=>pos[j]),lo=[0,1,2].map(k=>Math.min(...v.map((v:number[])=>v[k]))),hi=[0,1,2].map(k=>Math.max(...v.map((v:number[])=>v[k]))),z=(lo[2]+hi[2])/2,y=(lo[1]+hi[1])/2,x=lo[0]+.025;for(const yy of[lo[1],hi[1]])d.box([x,yy,z],[.075,.035,hi[2]-lo[2]+.055],steel,world);for(const zz of[lo[2],hi[2]])d.box([x,y,zz],[.075,hi[1]-lo[1],.035],steel,world);}}
     }
    }for(const c of n.children??[])visit(c,world);
   };for(const i of g.scenes[g.scene??0].nodes)visit(i,Matrix.Identity());assert(modules,'No source station modules matched');d.finish(b=>asset(b,'.bin'));
  }
  const bytes=json(g),url=selected.bake?asset(bytes,'.gltf'):a.url;if(selected.bake){a.url=url;a.bytes=bytes.length;if('sha256'in a)a.sha256=sha256(bytes);}
  const bake=structuredClone(g),bakeMaterials:number[]=[];
  bake.materials.forEach((m:any,i:number)=>{if(new RegExp(p.bakePattern).test(m.name??'')&&!/psd_|adv_|pids_|director_|beacon_|signal_|glass/.test(m.name??'')&&(m.pbrMetallicRoughness?.metallicFactor??0)<.35&&!m.extras?.emissionOnly&&!m.extensions?.KHR_materials_unlit)bakeMaterials.push(i);m.name=`s${selected.id}-m${i}`;});
  // The baker's chunk key is a number; select it from explicit placement metadata.
  const chunk=service.placements.find((v:any)=>v.assetId===selected.id)?.positionMeters;assert(Number.isFinite(chunk),'Missing selected placement');
  bake.materials.forEach((m:any,i:number)=>m.name=`s${chunk}-m${i}`);bake.nodes.forEach((n:any,i:number)=>n.name=`s${chunk}-n${i}`);
  for(const resource of[...bake.buffers,...bake.images])if(!resource.uri.startsWith('data:'))resource.uri=path.relative(bakeDir,path.join(candidate,'public',resource.uri));
  const input=path.join(bakeDir,`${chunk}.gltf`);writeFileSync(input,json(bake));const dynamicNodes:number[]=[];
  const moving=(i:number,held=false)=>{const n=g.nodes[i],active=held||(/(?:psd\/|psd-added\/)/.test(n.name??'')&&/\/(?:left|right)$/.test(n.name??''));if(active)dynamicNodes.push(i);for(const c of n.children??[])moving(c,active);};for(const i of g.scenes[g.scene??0].nodes)moving(i);
  scenes.push({chunk,assetId:selected.id,url,bake:selected.bake,...(selected.atlasSize?{atlasSize:selected.atlasSize}:{}),input,inputSha256:sha256(json(bake)),bakeMaterials,dynamicNodes});
 }
 for(const source of surfaces.keys())assert(surfaceMatches.has(source),'Unused/changed station surface');
 put(serviceUrl,json(service));const pose=sampleImportedTrack(service.geometry,p.station.cameraMeters-.7),pitch=.191986217719376,camera={position:[pose.position.x+Math.cos(pose.headingRadians)*.73,pose.position.y+2.5,pose.position.z-Math.sin(pose.headingRadians)*.73],forward:[Math.sin(pose.headingRadians)*Math.cos(pitch),-Math.sin(pitch),Math.cos(pose.headingRadians)*Math.cos(pitch)]};
 const interiorReferences=stationInteriorReferences(service.geometry,p.station.startMeters,p.station.endMeters);
 writeFileSync(path.join(work,'bake.json'),json({schemaVersion:1,scenes,fixtures,camera,interiorReferences,atlasSize:p.atlasSize,samples:p.samples,output:path.join(work,'baked'),radianceScale:4}));
 writeFileSync(path.join(work,'preparation.json'),json({base,plan:path.join(work,'authoring-plan.json'),originalPlan:path.resolve(planFile),figurePlan:path.join(work,'figure-input-plan.json'),planSha256:sha256(planBytes),record,prefix,candidate,outputs:[...outputs.values()],serviceUrl,scenes,coverage,retainedFixtureCount:fixtures.filter(f=>f.layer!=='platform-coverage-v1').length,surfaceMatches:[...surfaceMatches]}));return{work,scenes:scenes.filter(v=>v.bake).map(v=>v.chunk),fixtures:fixtures.length};
}
export async function finishStationLighting(work:string,destination:string){
 work=path.resolve(work);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved candidate');const prep=parse(path.join(work,'preparation.json')),p=parse(prep.plan) as Plan;
 assert.equal(sha256(readFileSync(prep.plan)),prep.planSha256,'Changed station plan');const bake=path.join(work,'baked'),report=parse(path.join(bake,'bake-report.json'));
 assert.equal(report.sourceConfigSha256,sha256(readFileSync(path.join(work,'bake.json'))),'Changed bake configuration');assert.equal(report.bakeMethod,'joined-atlas-v1');assert.deepEqual(report.chunks,prep.scenes.filter((v:any)=>v.bake).map((v:any)=>v.chunk));assert.equal(report.samples,p.samples);assert.equal(report.atlasSize,p.atlasSize);
 const intermediate=path.join(work,'lit-'+path.basename(destination));assert(!existsSync(intermediate),'Use a fresh assembly workspace');cpSync(prep.candidate,intermediate,{recursive:true});
 const outputs=new Map<string,any>(prep.outputs.map((v:any)=>[v.url,v])),read=(url:string)=>pinnedRead(path.join(intermediate,'public'),url.slice(1),outputs.get(url));
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prep.prefix));const f=path.join(intermediate,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;},asset=(b:Buffer,ext:string)=>put(prep.prefix+'assets/'+sha256(b)+ext,b);
 const manifest=JSON.parse(read(prep.prefix+'manifest.json').toString()),service=JSON.parse(read(prep.serviceUrl).toString()),mappings=await assembleSavedLighting(prep.scenes,bake,service,read,asset),environment=asset(await encodeEnvironment(bake),'.env');
 const lightmaps:any[]=[];
 if(prep.relight&&p.lightingAtlasMaxSize)for(const m of mappings){
  const a=service.assets[prep.scenes.find((s:any)=>s.chunk===m.chunk).assetId],g=JSON.parse(read(a.url).toString());
  const edits=await resampleSavedLightmaps(g,p.lightingAtlasMaxSize,read,b=>asset(b,'.png')),bytes=json(g);
  a.url=asset(bytes,'.gltf');a.bytes=bytes.length;if('sha256'in a)a.sha256=sha256(bytes);m.outputUrl=a.url;
  lightmaps.push({chunk:m.chunk,edits});
 }
 const retainedFixtureCount=prep.retainedFixtureCount??(prep.relight?parse(path.join(work,'previous-bake.json')).fixtures.length:undefined);
 const rendering=service.scenery.rendering??={},previous=rendering.environments??(rendering.environment?[rendering.environment]:[]);
 if(prep.relight){assert.equal(previous.filter((v:any)=>v.url===prep.record.stationLighting.environmentUrl).length,1,'Missing selected reflection section');rendering.environments=previous.map((v:any)=>v.url===prep.record.stationLighting.environmentUrl?{...v,url:environment}:v);}
 else rendering.environments=[...previous,{url:environment,intensity:.85,range:{startMeters:p.station.startMeters-25,endMeters:p.station.endMeters+25,fadeMeters:25}}];delete rendering.environment;
 service.scenery.lighting.zones=service.scenery.lighting.zones.map((z:any)=>z.id===p.station.id?{...z,ambient:p.station.ambient,pointIntensity:0}:z);validateScenery(service.scenery);put(prep.serviceUrl,json(service));
 const evidence=prep.prefix+'station-lighting/'+prep.planSha256.slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',operation:prep.relight?'relight':'author',variantId:p.variantId,station:p.station,description:p.description,sourceManifestSha256:p.sourceManifestSha256,planSha256:prep.planSha256,authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),assemblyToolSha256:sha256(readFileSync(new URL('./savedLighting.ts',import.meta.url))),bakeToolSha256:sha256(readFileSync(new URL('./bake-scene-lighting.py',import.meta.url))),surfaceToolSha256:sha256(readFileSync(new URL('./showcaseSurfaces.ts',import.meta.url))),coverageToolSha256:sha256(readFileSync(new URL('./stationPlatformLights.ts',import.meta.url))),relightingToolSha256:sha256(readFileSync(new URL('./prepare-station-relighting.ts',import.meta.url))),coverage:prep.coverage,retainedFixtureCount,lightmaps,report,mappings,environmentUrl:environment,limitations:'Source-fitted artistic finishes and static passengers; source station proportions retained. No live reflection or rolling station lights.'};
 put(evidence+'lighting.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',lightingSha256:sha256(json(proof))}));
 const notes=Buffer.concat([read(manifest.variants[p.variantId].evidence['REMASTER.md']),Buffer.from(`\n## ${p.station.wall.latin} station lighting\n\n${p.description}\n\nSource-bound meshes ${mappings.map((v:any)=>v.chunk).join(', ')}. Saved ${p.atlasSize}px/${p.samples}-sample diffuse transport and local reflection cube. Source poses, moving leaves, station envelope, original services, A246 and recordings retained. Only the selected station receives this saved lighting layer. Existing figures remain exact when relighting. New visual review pending. See STATION-LIGHTING.json.\n`)]);
 put(prep.prefix+'REMASTER.md',notes);put(evidence+'REMASTER.md',notes);const v=manifest.variants[p.variantId];v.evidence={...v.evidence,'REMASTER.md':evidence+'REMASTER.md','STATION-LIGHTING.json':evidence+'lighting.json','STATION-BASE-APPROVAL.json':v.evidence['STATION-BASE-APPROVAL.json']??v.evidence['approval.json'],['STATION-BASE-APPROVAL-'+prep.planSha256.slice(0,8)+'.json']:v.evidence['approval.json'],'approval.json':evidence+'approval.json'};
 manifest.files=[...outputs.values()].filter(v=>v.url!==prep.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prep.prefix+'manifest.json',json(manifest));
 const overrides=structuredClone(prep.record.sceneryOverrides),scope=overrides.find((v:any)=>v.id===p.variantId);assert(scope);scope.targetSha256=sha256(json(service.scenery));scope.reason=p.description;
 writeFileSync(path.join(intermediate,'candidate.json'),json({...prep.record,parentTargetManifestSha256:p.sourceManifestSha256,manifestSha256:sha256(json(manifest)),sceneryOverrides:overrides,stationLighting:proof,outputs:[...outputs.values()]}));
 if(prep.relight){cpSync(intermediate,destination,{recursive:true});return{candidate:destination,manifestSha256:sha256(json(manifest)),mappings,lightmaps};}
 const figurePlanBytes=readFileSync(prep.figurePlan??p.figuresPlan.file);assert.equal(sha256(figurePlanBytes),p.figuresPlan.sha256,'Changed saved figure plan');const figures=JSON.parse(figurePlanBytes.toString());figures.sourceManifestSha256=sha256(json(manifest));const figurePlan=path.join(work,'bound-figures-plan.json');writeFileSync(figurePlan,json(figures));
 await authorStaticPassengers(intermediate,figurePlan,destination);const final=parse(path.join(destination,'candidate.json'));final.parentTargetManifestSha256=p.sourceManifestSha256;final.stationLighting=proof;writeFileSync(path.join(destination,'candidate.json'),json(final));return{candidate:destination,manifestSha256:final.manifestSha256,mappings};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[mode,a,b,c]=process.argv.slice(2);assert(a&&b);console.log(JSON.stringify(mode==='prepare'&&c?await prepareStationLighting(a,b,c):mode==='relight'&&c?await prepareStationRelighting(a,b,c):mode==='finish'?await finishStationLighting(a,b):assert.fail('Use prepare|relight <saved-base> <pinned-plan> <fresh-work> or finish <work> <fresh-candidate>')));}
