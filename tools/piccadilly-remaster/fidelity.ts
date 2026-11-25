/** Saved Piccadilly lighting pilot; uses the shared route clone, baker and assembler. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {cloneSavedRoute,candidateJson as json,type SavedRouteSelection} from '../remaster/savedRouteCandidate';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {SceneDetail,type V} from '../remaster/sceneDetail';
import {accessor,appendRailProfiles} from '../remaster/railProfiles';
import {rebuildMeshNormals} from '../remaster/meshNormals';
import {assembleSavedLighting} from '../remaster/savedLighting';
import {encodeEnvironment} from '../remaster/encode-environment';
import {validateScenery} from '../../src/content/scenery';
import {sharp} from '../f-remaster/surfaces';

interface Plan extends SavedRouteSelection {
 assets:{id:string;sha256:string;role:'station'|'tunnel'|'rail'|'passengers';profilePrimitive?:number}[];
 station:{assetId:string;startMeters:number;endMeters:number;moduleMeters:number;rotationY:number;bakeMaterials:number[];materialNames:string[]};
 atlasSize:number;samples:number;
 rendering:any;headlight:any;
}
const parse=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const material=(g:any,name:string,color:number[],roughness:number,metallic=0)=>{
 const id=g.materials.length;g.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:metallic,roughnessFactor:roughness}});return id;
};
const lit=(m:any,roughness:number,metallic=0)=>{
 delete m.extensions?.KHR_materials_unlit;delete m.emissiveTexture;delete m.emissiveFactor;
 m.pbrMetallicRoughness.roughnessFactor=roughness;m.pbrMetallicRoughness.metallicFactor=metallic;
};

export async function preparePiccadillyFidelity(root:string,planFile:string,work:string) {
 work=path.resolve(work);assert(!existsSync(work),'Use a fresh authoring workspace');
 const planBytes=readFileSync(planFile),p=parse(planFile) as Plan;
 const c=cloneSavedRoute(root,path.join(work,'candidate'),p),mappings:any[]=[];
 const sourceService=c.original;
 const fixtures:any[]=[];
 for(const selected of p.assets){
  const source=sourceService.assets[selected.id];assert(source?.kind==='mesh','Missing selected source mesh');
  assert.equal(sha256(readFileSync(path.join(root,source.url))),selected.sha256,'Changed selected mesh');
  const a=c.service.assets[selected.id],g=JSON.parse(c.read(a.url).toString()),buffers=g.buffers.map((b:any)=>c.read(b.uri));
  const before=g.nodes.map((n:any)=>structuredClone(n));let detail:any;
  if(selected.role==='passengers'){
   g.materials.forEach((m:any,i:number)=>m.name='Piccadilly source passenger card / '+i);
  } else if(selected.role==='station'){
   assert.equal(g.materials.length,p.station.materialNames.length,'Station material selection changed');
   g.materials.forEach((m:any,i:number)=>{m.name=p.station.materialNames[i];if(p.station.bakeMaterials.includes(i))lit(m,[3,4].includes(i)?.62:.83);});
   // The reviewed station artwork has plaster in its upper half and ceramic
   // below. A saved roughness mask preserves all colour, lettering and alpha.
   const width=512,height=128,pixels=Buffer.alloc(width*height*3);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const at=(y*width+x)*3;pixels[at]=255;pixels[at+1]=Math.round((y<height/2?.88:.42)*255);pixels[at+2]=0;
   }
   const roughness=c.asset(await sharp(pixels,{raw:{width,height,channels:3}}).png().toBuffer(),'.png'),image=g.images.length,texture=g.textures.length;
   g.images.push({uri:roughness});g.textures.push({source:image,sampler:0});
   for(const i of [8,10]){g.materials[i].pbrMetallicRoughness.metallicRoughnessTexture={index:texture};g.materials[i].pbrMetallicRoughness.roughnessFactor=1;}
   const d=new SceneDetail(g),normalRepairs:any[]=[];
   for(const mesh of g.meshes)for(const primitive of mesh.primitives)if(p.station.bakeMaterials.includes(primitive.material))normalRepairs.push({material:primitive.material,...rebuildMeshNormals(g,buffers,primitive,v=>d.attribute(v),[8,10].includes(primitive.material)?[-2,1.5]:undefined)});
   const steel=material(g,'Piccadilly / satin aluminium luminaires',[.38,.4,.42],.28,.7),diffuser=material(g,'Piccadilly / opal fluorescent diffuser',[.85,.85,.78],.45);
   g.materials[diffuser].emissiveFactor=[1,.96,.87];g.materials[diffuser].extensions={KHR_materials_emissive_strength:{emissiveStrength:2.2}};g.materials[diffuser].extras={emissionOnly:true};
   for(const [x,y]of [[-4.3,4.6],[-1.7,5.1]])for(let z=2.5;z<p.station.moduleMeters;z+=5){
    d.box([x,y+.035,z],[.16,.075,1.85],steel);
    d.box([x,y-.012,z],[.11,.025,1.72],diffuser);
    for(const zz of [z-.65,z+.65])d.box([x,y+.14,zz],[.025,.2,.025],steel);
    for(const offset of [-p.station.moduleMeters,0,p.station.moduleMeters]){
     fixtures.push({position:[-x,y-.05,z+offset],color:[1,.96,.88],energy:110,size:[.12,1.7]});
     fixtures.push({position:[-x,y+.09,z+offset],color:[1,.97,.91],energy:50,size:[.15,1.8],direction:[0,1,0]});
     if(x===-1.7)fixtures.push({position:[-x,y-.03,z+offset],color:[1,.97,.93],energy:100,size:[.12,1.7],direction:[-1,-.6,0]});
    }
   }
   // Static cable conduit follows the inspected platform-side roof, above the signs.
   d.pipe(-4.7,4.53,0,p.station.moduleMeters,.022,steel);
   detail={...d.finish(b=>c.asset(b,'.bin')),normalRepairs,roughnessMask:{url:roughness,width,height,plaster:.88,ceramic:.42}};
   a.materialMode='pbr';
  } else if(selected.role==='tunnel'){
   g.materials.forEach((m:any,i:number)=>{m.name='Piccadilly / retained tunnel finish '+i;lit(m,.86);});
   const primitive=g.meshes[0].primitives[selected.profilePrimitive!];assert(primitive,'Missing reviewed tunnel profile');
   const positions=accessor(g,buffers,primitive.attributes.POSITION),section=[...new Map(positions.filter(v=>Math.abs(v[2])<.001).map(v=>[v.slice(0,2).map(n=>n.toFixed(4)).join(','),v])).values()];
   assert(section.length>=8&&section.length<=20,'Review changed tunnel cross-section');
   // Each reviewed half-tube is monotonic in height. Angle sorting wraps on
   // the negative-X half and would connect distant ends across the tunnel.
   section.sort((a,b)=>a[1]-b[1]);
   for(let i=1;i<section.length;i++)assert(Math.hypot(section[i][0]-section[i-1][0],section[i][1]-section[i-1][1])<.8,'Discontinuous tunnel rib profile');
   const d=new SceneDetail(g),normalRepairs:any[]=[];
   for(const mesh of g.meshes)for(const q of mesh.primitives)normalRepairs.push({material:q.material,...rebuildMeshNormals(g,buffers,q,v=>d.attribute(v),q===primitive?[0,1.3]:undefined)});
   const iron=material(g,'Piccadilly / cast iron lining ribs',[.035,.038,.04],.72,.25);
   for(let z=1.25;z<25;z+=1.25)for(let i=0;i<section.length-1;i++){
    const a=section[i],b=section[i+1],inward=(v:number[])=>[v[0]*.988,1.3+(v[1]-1.3)*.988] as [number,number],aa=inward(a),bb=inward(b);
    d.quad([[aa[0],aa[1],z-.022],[bb[0],bb[1],z-.022],[bb[0],bb[1],z+.022],[aa[0],aa[1],z+.022]],iron);
   }
   for(const x of [-1.88,1.88])if(section.some(v=>Math.sign(v[0])===Math.sign(x)))for(const y of [.55,.66,.77])d.pipe(x,y,0,25,.016,iron);
   detail={...d.finish(b=>c.asset(b,'.bin')),normalRepairs};a.materialMode='pbr';
  } else {
   // Keep original rail faces and alignment; append the reviewed narrow-head profiles.
   detail=appendRailProfiles(g,buffers,new Set<string>((g.images??[]).map((i:any)=>i.uri)));
   if(detail.quads){
    const head=g.meshes[0].primitives.at(-3),acc=g.accessors[head.attributes.POSITION],view=g.bufferViews[acc.bufferView];
    for(let i=0;i<acc.count;i++){const at=(view.byteOffset??0)+(acc.byteOffset??0)+i*12+4;detail.binary.writeFloatLE(detail.binary.readFloatLE(at)+.003,at);}
    acc.min[1]+=.003;acc.max[1]+=.003;
    g.buffers.at(-1).uri=c.asset(detail.binary,'.bin');
    for(const m of g.materials.slice(-3))lit(m,m.name==='faithful rail head'?.2:.7,m.name==='faithful rail head'?.85:.35);
    a.materialMode='pbr';
   }
   detail={quads:detail.quads,triangles:detail.triangles};
  }
  for(let i=0;i<before.length;i++)assert.deepEqual(g.nodes[i],before[i],'Source node pose changed');
  const bytes=json(g),url=c.asset(bytes,'.gltf');Object.assign(a,{url,sha256:sha256(bytes),bytes:bytes.length});
  mappings.push({...selected,sourcePath:source.sourcePath,outputUrl:url,detail,referencingPlacements:sourceService.placements.filter((v:any)=>v.assetId===selected.id).length});
 }
 c.put(c.serviceUrl,json(c.service));c.save();
 const station=c.service.assets[p.station.assetId],stationG=JSON.parse(c.read(station.url).toString()),bakeDir=path.join(work,'bake-input');mkdirSync(bakeDir,{recursive:true});
 const scenes:any[]=[];
 for(const offset of [-p.station.moduleMeters,0,p.station.moduleMeters]){
  const g=structuredClone(stationG);g.nodes.forEach((n:any,i:number)=>n.name=`s${offset}-n${i}`);g.materials.forEach((m:any,i:number)=>m.name=`s${offset}-m${i}`);
  if(offset)for(const id of g.scenes[g.scene??0].nodes){const n=g.nodes[id];assert(!n.matrix&&!n.rotation&&!n.scale,'Review transformed source roots');n.translation=[...(n.translation??[0,0,0])];n.translation[2]+=offset;}
  for(const r of [...g.buffers,...g.images])if(!r.uri.startsWith('data:'))r.uri=path.relative(bakeDir,path.join(c.destination,'public',r.uri));
  const input=path.join(bakeDir,offset+'.gltf'),bytes=json(g);writeFileSync(input,bytes);
  scenes.push({chunk:offset,assetId:p.station.assetId,url:station.url,input,inputSha256:sha256(bytes),bake:offset===0,bakeMaterials:p.station.bakeMaterials,dynamicNodes:[]});
 }
 const bake={schemaVersion:1,scenes,fixtures,camera:{position:[0,2.3,12.5],forward:[0,-.12,1]},interiorReferences:Array.from({length:21},(_,i)=>[0,2.3,-25+i*5]),atlasSize:p.atlasSize,samples:p.samples,radianceScale:4,output:path.join(work,'baked')};
 writeFileSync(path.join(work,'bake.json'),json(bake));
 writeFileSync(path.join(work,'preparation.json'),json({plan:path.resolve(planFile),planSha256:sha256(planBytes),candidate:c.destination,scenes,mappings,serviceUrl:c.serviceUrl,sourceScenery:sourceService.scenery??null,sourceBrightness:sourceService.brightnessEvents??[]}));
 return {work,candidate:c.destination,selectedMeshes:mappings.length,bakeConfig:path.join(work,'bake.json')};
}

export async function finishPiccadillyFidelity(work:string,destination:string,bakedWork=work){
 work=path.resolve(work);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved output');
 const prep=parse(path.join(work,'preparation.json')),p=parse(prep.plan) as Plan;assert.equal(sha256(readFileSync(prep.plan)),prep.planSha256,'Plan changed');
 bakedWork=path.resolve(bakedWork);const bake=path.join(bakedWork,'baked'),config=parse(path.join(work,'bake.json')),savedConfig=parse(path.join(bakedWork,'bake.json'));
 const comparable=(c:any)=>({...c,output:undefined,scenes:c.scenes.map((s:any)=>({...s,input:undefined}))});
 assert.deepEqual(comparable(config),comparable(savedConfig),'Saved bake does not match prepared geometry/lighting');
 for(const c of [config,savedConfig])for(const scene of c.scenes)assert.equal(sha256(readFileSync(scene.input)),scene.inputSha256,'Changed prepared bake input');
 const report=parse(path.join(bake,'bake-report.json'));assert.equal(report.sourceConfigSha256,sha256(readFileSync(path.join(bakedWork,'bake.json'))),'Bake inputs changed');
 assert.equal(report.bakeMethod,'joined-atlas-v1');assert.deepEqual(report.chunks,[0]);assert.equal(report.atlasSize,p.atlasSize);assert.equal(report.samples,p.samples);
 cpSync(prep.candidate,destination,{recursive:true});const record=parse(path.join(destination,'candidate.json')),prefix=`/content/routes/${record.targetFamily}/`,outputs=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>{const pin=outputs.get(url);assert(pin);return pinnedRead(path.join(destination,'public'),url.slice(1),pin);};
 const put=(url:string,bytes:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});return url;};
 const asset=(bytes:Buffer,extension:string)=>put(prefix+'assets/'+sha256(bytes)+extension,bytes),manifest=JSON.parse(read(prefix+'manifest.json').toString()),service=JSON.parse(read(prep.serviceUrl).toString());
 const mappings=await assembleSavedLighting(prep.scenes,bake,service,read,asset);
 const cube=asset(await encodeEnvironment(bake),'.env');
 const baseLight={ambient:.085,pointIntensity:0,pointColor:[1,.97,.91],lateralMeters:0};
 const daylight=service.brightnessEvents.filter((e:any)=>e.value>=.8).map((e:any,i:number)=>({...baseLight,id:'source-daylight-'+i,name:'Source daylight',startMeters:e.positionMeters,endMeters:service.brightnessEvents.find((n:any)=>n.positionMeters>e.positionMeters)?.positionMeters??service.geometry.at(-1).startMeters+25,ambient:.8}));
 // The station range is explicitly source-fitted; all other station art remains unlit.
 const zones=daylight.filter((z:any)=>z.endMeters<=p.station.startMeters||z.startMeters>=p.station.endMeters);
 zones.push({...baseLight,id:'knightsbridge-pilot',name:'Knightsbridge',startMeters:p.station.startMeters,endMeters:p.station.endMeters,ambient:.16});zones.sort((a:any,b:any)=>a.startMeters-b.startMeters);
 service.scenery={clearColor:[0,0,0],farClipMeters:1200,fog:{density:0,color:[0,0,0]},textureFiltering:{anisotropy:8,fxaa:true},lighting:{direction:[.3,1,-.2],diffuse:[.9,.91,.94],ground:[.06,.065,.07],default:baseLight,zones,rig:{offsetsMeters:[],heightMeters:1.1,rangeMeters:50,startMeters:service.geometry[0].startMeters,endMeters:service.geometry.at(-1).startMeters+service.geometry.at(-1).lengthMeters},headlight:p.headlight},rendering:{...p.rendering,environments:[{url:cube,intensity:.65,rotationY:p.station.rotationY,range:{startMeters:p.station.startMeters,endMeters:p.station.endMeters,fadeMeters:18}}]}};
 validateScenery(service.scenery);
 service.brightnessEvents=service.brightnessEvents.map((v:any)=>({...v,value:Math.max(.6,v.value)}));
 put(prep.serviceUrl,json(service));
 const evidence=prefix+'fidelity-evidence/',proof={schemaVersion:1,status:'awaiting-user-visual-review',sourceManifestSha256:p.sourceManifestSha256,planSha256:prep.planSha256,preparation:prep.mappings,bakeReport:report,savedBakeWork:bakedWork,lighting:mappings,reflectionCube:cube,scope:'Knightsbridge platform lighting and fixtures; selected shared tunnel/rail finishes throughout this full retained service. Original geometry, placements, stops, signals, train and all recordings retained.'};
 put(evidence+'Fidelity.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',proofSha256:sha256(json(proof))}));
 const notes=Buffer.from(`# ${p.title}\n\n${p.description}\n\nKnightsbridge: saved ${p.atlasSize}px diffuse lighting, dimensional fluorescent fittings and local saved reflection cube. Shared tunnel lining ribs/cable conduits and dimensional rail profiles use the inspected source cross-sections and track surfaces. One shadowless train-front spotlight. The original exterior sky and the full unchanged continuation remain. Other station surfaces retain the existing station-artwork remaster. Cab brightness uses a 60% floor. Existing PCC announcements, train, source layout, stops, signals, handling and audio are retained. This is artistic source-fitted lighting, not a surveyed reconstruction or measured photometry. New art awaits user acceptance; saved bakes are authoritative. No production publication.\n`);
 put(prefix+'REMASTER.md',notes);
 const variant:any=Object.values(manifest.variants)[0];variant.evidence['FIDELITY.json']=evidence+'Fidelity.json';variant.evidence['PREVIOUS-APPROVAL.json']=variant.evidence['approval.json'];variant.evidence['approval.json']=evidence+'approval.json';
 record.sceneryOverrides=[{sourceId:p.sourceVariant,id:p.targetVariant,sourceSha256:sha256(json(prep.sourceScenery===null?undefined:prep.sourceScenery)),targetSha256:sha256(json(service.scenery)),reason:'User requested applying the accepted Island/F remaster principles to Piccadilly on 24 November 2026.'}];
 record.cabBrightnessOverrides=[{sourceId:p.sourceVariant,id:p.targetVariant,sourceSha256:sha256(json(prep.sourceBrightness)),targetSha256:sha256(json(service.brightnessEvents)),reason:'Route-local cab visibility treatment, following the accepted Island tunnel brightness principle.'}];
 manifest.files=[...outputs.values()].filter(v=>v.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prefix+'manifest.json',json(manifest));
 record.toolVersion='piccadilly-fidelity-v1';record.outputs=[...outputs.values()];record.manifestSha256=sha256(json(manifest));record.fidelity=proof;record.authorToolSha256=sha256(readFileSync(new URL(import.meta.url)));writeFileSync(path.join(destination,'candidate.json'),json(record));
 return{candidate:destination,manifestSha256:record.manifestSha256,lighting:mappings};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const[mode,a,b,c]=process.argv.slice(2);assert(a&&b,'Use prepare <public-root> <plan> <fresh-work> or finish <work> <fresh-candidate>');
 console.log(JSON.stringify(mode==='prepare'?(assert(c),await preparePiccadillyFidelity(a,b,c)):mode==='finish'?await finishPiccadillyFidelity(a,b,c):assert.fail('Unknown mode')));
}
