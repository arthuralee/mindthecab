/** Original N Judah authoring. Consumes explicit saved inputs; writes a new isolated playable library. */
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {box,bar} from '../remaster/meshPrimitives';
import {exportScene,lettering,material,quad,ellipsoid,type V} from '../authored/geometry';
import {authoredAlignment} from '../authored/alignment';
import {sampleImportedTrack} from '../../src/import/track';
import {parseTrainDat} from '../../src/import/train';
import {photoCabPanel,type PhotoCabLayout} from './photoCab';
import {loadRecordedTrainAudio} from '../content/recorded-train-audio';
import {buildVisualScene} from './visualScene';
import type {CityContext} from '../authored/city-context';
import {finishAuthoredGeometry,type VertexShade} from '../authored/finish-geometry';
import {loadStaticProps} from '../authored/static-props';
import type {LegacyMesh,MeshMaterial} from '../../src/import/b3d';
import type {ImportedAsset,ImportedService,ImportedStop} from '../../src/content/imported';
import type {CabDeliveryManifest,SavedCabControl} from '../../src/content/delivery';
import type {ContentLibrary} from '../../src/content/library';
import type {RouteFamilyPackage,TrainFamilyPackage} from '../../src/content/packages';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
type Point=[number,number];
export interface AuthoringPlan {
 schemaVersion:1;id:string;title:string;trainId:string;trainTitle:string;city:string;blockMeters:number;waypoints:Point[];
 tunnel:{entrance:Point;exit:Point;grade:number};
 stops:{id:string;name:string;coordinates:Point;dwellSeconds:number;doorSide:'left'|'right';sourceStopCode:string}[];
 train:{unitLengthMeters:number;unitMassKg:number;units:number;widthMeters:number;maximumSpeedMps:number;maximumAccelerationMps2:number;serviceDecelerationMps2:number};review:Record<string,string>;
}
const basePalette={road:material(.28,.29,.30),concrete:material(.65,.64,.59),edge:material(.89,.70,.24),rail:material(.48,.50,.51),groove:material(.10,.11,.11),ballast:material(.33,.31,.28),wood:material(.30,.25,.19),white:material(.88,.86,.79),trim:material(.78,.75,.67),glass:material(.22,.32,.35),red:material(.61,.17,.13),black:material(.08,.10,.11),green:material(.19,.28,.17),grass:material(.38,.44,.27),bark:material(.32,.28,.21),leaf:material(.22,.32,.19),tunnel:material(.26,.25,.23),lamp:material(.76,.75,.62)};
const houseColors=[[.65,.68,.64],[.72,.64,.53],[.57,.64,.64],[.66,.56,.52],[.77,.72,.60],[.64,.67,.58]];

export function buildMuniRoute(sourceDirectory:string,outputDirectory:string,materialDirectory?:string,audioDirectory?:string,cityContextFile?:string,propDirectory?:string) {
 const source=path.resolve(sourceDirectory),output=path.resolve(outputDirectory),planBytes=readFileSync(path.join(source,'plan.json')),referencesBytes=readFileSync(path.join(source,'references.json'));
 const p=JSON.parse(planBytes.toString()) as AuthoringPlan;
 if(p.schemaVersion!==1||[p.id,p.trainId].some(id=>!/^[a-z0-9][a-z0-9-]*$/.test(id)))throw Error('Invalid authoring identity');
 const alignment=authoredAlignment(p.waypoints,p.blockMeters,p.tunnel),{geometry,length}=alignment,t=alignment.tunnel;
 if(p.stops.length<2||p.stops.some(s=>!Number.isFinite(s.dwellSeconds)||s.dwellSeconds<0))throw Error('Invalid authored stops');
 const repository=fileURLToPath(new URL('../../',import.meta.url));
 const inputs=['tools/muni-n-judah/build.ts','tools/muni-n-judah/photoCab.ts','tools/muni-n-judah/visualScene.ts','tools/authored/city-context.ts','tools/authored/finish-geometry.ts','tools/authored/static-props.ts','tools/remaster/railProfiles.ts','tools/content/recorded-train-audio.ts','tools/c341-remaster/art.ts','tools/authored/geometry.ts','tools/authored/alignment.ts','tools/remaster/meshPrimitives.ts','src/import/gltf.ts','src/import/track.ts','src/import/train.ts','src/import/png.ts'];
 const sources=[{path:'plan.json',sha256:sha(planBytes)},{path:'references.json',sha256:sha(referencesBytes)},...inputs.map(file=>({path:file,sha256:sha(readFileSync(path.join(repository,file)))}))];
 const materialInputs=materialDirectory?(()=>{
  const root=realpathSync(materialDirectory),manifest=readFileSync(path.join(source,cityContextFile?'materials-visual.json':'materials.json')),doc=JSON.parse(manifest.toString());
  if(doc.schemaVersion!==1||!Array.isArray(doc.textures))throw Error('Invalid saved material manifest');
  sources.push({path:cityContextFile?'materials-visual.json':'materials.json',sha256:sha(manifest)});
  return doc.textures.map((texture:{id:string;file:string;sha256:string})=>{
   if(!['asphalt','siding','concrete','facades','cab','facades-detailed','foliage','ballast','grass','sky','shops'].includes(texture.id)||!/^[a-z0-9-]+\.png$/.test(texture.file))throw Error('Invalid saved texture identity');
   const file=realpathSync(path.join(root,texture.file));if(!file.startsWith(root+path.sep))throw Error('Escaped texture input');
   const bytes=readFileSync(file);if(sha(bytes)!==texture.sha256)throw Error('Changed saved material '+texture.id);
   if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Expected PNG material');
   sources.push({path: 'materials/'+texture.file,sha256:texture.sha256});return {...texture,bytes,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
  }) as {id:string;file:string;sha256:string;bytes:Buffer;width:number;height:number}[];
 })():[];
 if(materialDirectory&&(materialInputs.length<3||new Set(materialInputs.map(t=>t.id)).size!==materialInputs.length||['asphalt','siding','concrete'].some(id=>!materialInputs.find(t=>t.id===id))))throw Error('Missing or duplicate saved materials');
 const photo=materialInputs.find(t=>t.id==='cab');
 const photoLayoutBytes=photo?readFileSync(path.join(source,'cab-layout.json')):undefined;
 if(photoLayoutBytes)sources.push({path:'cab-layout.json',sha256:sha(photoLayoutBytes)});
 const audioPolicyBytes=audioDirectory?readFileSync(path.join(source,'audio.json')):undefined;
 const recorded=audioDirectory?loadRecordedTrainAudio(audioDirectory,audioPolicyBytes!):undefined;
 const cityBytes=cityContextFile?readFileSync(cityContextFile):undefined,city=cityBytes?JSON.parse(cityBytes.toString()) as CityContext:undefined;
 if(city&&!propDirectory)throw Error('Visual city builds require saved vehicle prototypes');
 const propPolicyBytes=propDirectory?readFileSync(path.join(source,'vehicles.json')):undefined,props=propDirectory?loadStaticProps(propDirectory,propPolicyBytes!):undefined;
 if(props)sources.push({path:'vehicles.json',sha256:sha(propPolicyBytes!)},{path:'props/prepared.json',sha256:sha(props.reportBytes)},...props.report.files.map(f=>({path:'props/'+f.name,sha256:f.sha256})));
 if(city){const policyBytes=readFileSync(path.join(source,'visual.json')),policy=JSON.parse(policyBytes.toString());if(city.schemaVersion!==1||policy.contextSha256!==sha(cityBytes!)||policy.planSha256!==sha(planBytes)||['facades-detailed','foliage','ballast','grass','sky','shops'].some(id=>!materialInputs.find(m=>m.id===id)))throw Error('Changed or incomplete city visual inputs');sources.push({path:'city-context.json',sha256:sha(cityBytes!)},{path:'visual.json',sha256:sha(policyBytes)});}
 if(recorded){sources.push({path:'audio.json',sha256:sha(audioPolicyBytes!)},...recorded.sources);if(recorded.policy.routeAnchors?.tunnelStartMeters!==t.startMeters||recorded.policy.routeAnchors?.tunnelEndMeters!==t.endMeters)throw Error('Recorded route acoustics need updated tunnel anchors');}
 const review:Record<string,string>={...p.review,...(props?{vehicles:props.policy.description}:{}),audio:recorded?.policy.description??p.review.audio,...(city?{status:'visual-refinement-awaiting-user-review',geography:'DataSF footprint outlines, median heights, street centerlines, five-foot contour relief and tree locations guide the surrounding city. Facades, vegetation cards and local clearance/datum adjustments are authored interpretations; the original rounded railway alignment and grades are retained.'}:{})};
 const buildId=`authored-${sha(json(sources)).slice(0,20)}`;
 const palette=Object.fromEntries(Object.entries(basePalette).map(([key,m])=>[key,{...m}])) as typeof basePalette;
 // Refuse live trees and existing stages; assembly cannot overwrite saved review candidates.
 mkdirSync(output);
 const routeRoot=`/content/routes/${p.id}`,trainRoot=`/content/trains/${p.trainId}`;
 const pins=new Map<string,{url:string;sha256:string;bytes:number}[]>();
 const put=(owner:string,name:string,b:Uint8Array)=>{const url=`${owner}/${name}`,file=path.join(output,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);const pin={url,sha256:sha(b),bytes:b.length};pins.set(owner,[...pins.get(owner)??[],pin]);return pin;};
 const geometryReports:ReturnType<typeof finishAuthoredGeometry>['report'][]=[];
 const asset=(owner:string,name:string,groups:{name:string;meshes:LegacyMesh[]}[],shade?:VertexShade):ImportedAsset=>{
  const bounded=city&&owner===routeRoot?groups.flatMap(group=>{const parts:typeof groups=[];let meshes:LegacyMesh[]=[],vertices=0;for(const mesh of group.meshes){if(vertices+mesh.vertices.length>20000&&meshes.length){parts.push({name:group.name+'-'+parts.length,meshes});meshes=[];vertices=0;}meshes.push(mesh);vertices+=mesh.vertices.length;}if(meshes.length)parts.push({name:group.name+'-'+parts.length,meshes});return parts;}):groups;
  let result=exportScene(bounded,name+'.bin');
  if(city&&owner===routeRoot){const finished=finishAuthoredGeometry(result.json,result.binary,shade);result=finished;geometryReports.push(finished.report);}
  if(city&&owner===routeRoot){const doc=result.json as any;for(const m of doc.materials){delete m.extensions?.KHR_materials_unlit;m.pbrMetallicRoughness.roughnessFactor=.88;}doc.extensionsUsed=[];}
  const buffer=put(owner,name+'.bin',result.binary),pin=put(owner,name+'.gltf',json(result.json));
  const textures=[...new Set(groups.flatMap(group=>group.meshes.flatMap(mesh=>mesh.faces.flatMap(face=>face.material.texture?[face.material.texture]:[]))))];
  return {id:name,url:pin.url,kind:'mesh',sourcePath:`authored/${name}`,sourceSha256:pin.sha256,bytes:pin.bytes,dependencies:[buffer.url,...textures],...(city&&owner===routeRoot?{materialMode:'pbr' as const}:{})};
 };
 const sample=(s:number)=>sampleImportedTrack(geometry,Math.max(0,Math.min(length,s)));
 const point=(s:number,x:number,y:number):V=>{const pose=sample(s);return [pose.position.x+Math.cos(pose.headingRadians)*x,pose.position.y+y,pose.position.z-Math.sin(pose.headingRadians)*x];};
 const moved=(meshes:LegacyMesh[],s:number,x=0,y=0,angle=0):LegacyMesh[]=>{const pose=sample(s),origin=point(s,x,y),h=pose.headingRadians+angle;return meshes.map(mesh=>({...mesh,vertices:mesh.vertices.map(v=>({...v,position:[origin[0]+Math.cos(h)*v.position[0]+Math.sin(h)*v.position[2],origin[1]+v.position[1],origin[2]-Math.sin(h)*v.position[0]+Math.cos(h)*v.position[2]] as V}))}));};
 const b=(x:number,y:number,z:number,w:number,h:number,d:number,m:MeshMaterial)=>box(x,y,z,w,h,d,m);
 const ribbon=(s:number,end:number,x1:number,x2:number,y:number,m:MeshMaterial)=>{const mesh=quad([point(s,x1,y),point(s,x2,y),point(end,x2,y),point(end,x1,y)],m);if(m.texture)mesh.vertices.forEach((v,i)=>{v.uv=[(i===0||i===3?x1:x2)/4,(i<2?s:end)/4];});return mesh;};
 const placements:ImportedService['placements']=[],assets:Record<string,ImportedAsset>={};
 let reflectionUrl:string|undefined;
 if(props){
  const resource=(name:string)=>{const bytes=props.read(name),extension=path.extname(name),url=routeRoot+'/assets/'+sha(bytes)+extension;return pins.get(routeRoot)?.find(p=>p.url===url)??put(routeRoot,'assets/'+sha(bytes)+extension,bytes);};
  for(const model of props.report.models){
   const g=JSON.parse(props.read(model.document).toString()),dependencies:string[]=[];
   for(const r of [...g.buffers??[],...g.images??[]]){const name=path.posix.join(path.posix.dirname(model.document),r.uri),pin=resource(name);r.uri=pin.url;dependencies.push(pin.url);if(/\.png$/.test(name)){const bytes=props.read(name),id='vehicle-texture-'+pin.sha256;assets[id]??={id,url:pin.url,kind:'texture',sourcePath:'authored/props/'+name,sourceSha256:pin.sha256,bytes:pin.bytes,dependencies:[],width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};}}
   const bytes=json(g),pin=put(routeRoot,'assets/'+sha(bytes)+'.gltf',bytes),id='vehicle-'+model.id;assets[id]={id,url:pin.url,kind:'mesh',materialMode:'pbr',sourcePath:'authored/props/'+model.document,sourceSha256:model.source.sha256,bytes:pin.bytes,dependencies:[...new Set(dependencies)]};
  }
  reflectionUrl=resource(props.report.environment.name).url;put(routeRoot,'VEHICLE-PROVENANCE.json',props.reportBytes);put(routeRoot,'VEHICLES.json',propPolicyBytes!);put(routeRoot,'VEHICLE-CREDITS.txt',props.read('CREDITS.txt'));
 }
 const textureUrls=new Map<string,string>();
 for(const input of materialInputs.filter(t=>t.id!=='cab')){const pin=put(routeRoot,'assets/'+input.sha256+'.png',input.bytes);textureUrls.set(input.id,pin.url);assets['texture-'+input.id]={id:'texture-'+input.id,url:pin.url,kind:'texture',sourcePath:'authored/materials/'+input.file,sourceSha256:input.sha256,bytes:pin.bytes,dependencies:[],width:input.width,height:input.height};}
 if(materialInputs.length){palette.road={...material(.92,.92,.92),texture:textureUrls.get('asphalt')};palette.concrete={...material(.95,.94,.90),texture:textureUrls.get('concrete')};palette.tunnel={...material(.55,.54,.52),texture:textureUrls.get('concrete')};}
 const place=(name:string,meshes:LegacyMesh[],start:number,end:number,shade?:VertexShade)=>{if(!meshes.length)return;const a=asset(routeRoot,name,[{name,meshes}],shade);assets[a.id]=a;placements.push({id:name,assetId:a.id,positionMeters:start,endMeters:end,position:{x:0,y:0,z:0},yawRadians:0,pitchRadians:0,rollRadians:0,kind:'free',sourceLine:0});};
 const tree=(s:number,x:number,seed:number)=>{
  const meshes=[b(0,2.8,0,.32,5.6,.32,palette.bark)];
  for(let k=0;k<3;k++)meshes.push(...ellipsoid([Math.sin(seed+k)*.7,4.5+k*.85,Math.cos(seed+k)*.6],[2.1-k*.35,1.6,2-k*.3],k%2?palette.green:palette.leaf));
  return moved(meshes,s,x);
 };
 const house=(s:number,x:number,seed:number)=>{
  const width=7+(seed%3),height=8+(seed%3)*1.8,m=material(...houseColors[seed%houseColors.length] as [number,number,number]);
  if(textureUrls.has('siding'))m.texture=textureUrls.get('siding');
  const meshes=[b(0,height/2,0,width,height,10,m),b(0,height+.18,0,width+.4,.38,10.4,palette.trim),b(0,.45,-5.15,width,.9,.28,palette.concrete)];
  if(textureUrls.has('facades')){
   const facade={...material(.96,.96,.96),texture:textureUrls.get('facades')},index=seed%3;
   // Project one saved facade across shallow bay facets; texture detail carries the windows/cornices.
   const sections=[[-.5,-5.1],[-.44,-5.1],[-.34,-5.8],[-.17,-5.8],[-.07,-5.1],[.5,-5.1]];
   for(let i=0;i<sections.length-1;i++){
    const [u,z]=sections[i],[v,nextZ]=sections[i+1],face=quad([[u*width,0,z],[v*width,0,nextZ],[v*width,height,nextZ],[u*width,height,z]],facade);
    face.vertices.forEach((vertex,j)=>{vertex.uv=[(index+(j===0||j===3?u:v)+.5)/3,j<2?1:0];});meshes.push(face);
   }
   return moved(meshes,s,x,0,x>0?Math.PI/2:-Math.PI/2);
  }
  // Bay-window rhythm, projecting cornices, recessed doors and front steps.
  for(let floor=0;floor<3;floor++)for(const column of [-1,1]){
   const xx=column*width*.24,yy=2.1+floor*2.65;
   meshes.push(b(xx,yy,-5.35,2,2,.8,palette.trim),b(xx,yy,-5.78,1.5,1.5,.025,palette.glass),b(xx,yy,-5.81,.055,1.6,.04,palette.white),b(xx,yy,-5.81,1.6,.065,.04,palette.white),b(xx,yy+1.1,-5.5,2.3,.18,1,palette.trim));
  }
  meshes.push(b(0,1.25,-5.1,1.1,2,.1,palette.black));
  for(let step=0;step<3;step++)meshes.push(b(0,.10+step*.12,-6.2+step*.32,1.7,.2+step*.24,.4,palette.concrete));
  return moved(meshes,s,x,0,x>0?Math.PI/2:-Math.PI/2);
 };
 const car=(s:number,x:number,seed:number)=>{
  const color=material(...[[.65,.67,.65],[.24,.30,.35],[.62,.28,.22],[.77,.75,.67]][seed%4] as [number,number,number]);
  const meshes=[b(0,.65,0,1.8,.65,4.3,color),b(0,1.15,-.1,1.55,.65,2.3,palette.glass),b(0,1.49,-.1,1.6,.08,2.4,color)];
  for(const xx of [-.85,.85])for(const z of [-1.35,1.35])meshes.push(b(xx,.35,z,.25,.55,.65,palette.black));
  meshes.push(b(-.55,.7,2.17,.35,.15,.03,palette.white),b(.55,.7,2.17,.35,.15,.03,palette.white));
  return moved(meshes,s,x);
 };
 if(!city)for(let start=0;start<length;start+=40){
  const end=Math.min(length,start+40),meshes:LegacyMesh[]=[];
  for(let s=start;s<end;s+=5){const next=Math.min(end,s+5),underground=s>=t.startMeters&&s<t.endMeters;
   meshes.push(ribbon(s,next,underground?-6:-45,underground?3:45,-.12,underground?palette.ballast:palette.grass));
   if(!underground){meshes.push(ribbon(s,next,-10,5,-.02,palette.road),ribbon(s,next,-13,-10,.14,palette.concrete),ribbon(s,next,5,8,.14,palette.concrete));}
   for(const offset of [0,-3.25]){
    if(underground)for(let z=s;z<next;z+=.7)meshes.push(bar(point(z,offset-1.1,-.03),point(z,offset+1.1,-.03),.14,.13,palette.wood));
    for(const x of [-.7175,.7175]){
     if(!underground)meshes.push(ribbon(s,next,offset+x-.11,offset+x+.11,.012,palette.groove));
     meshes.push(bar(point(s,offset+x,.045),point(next,offset+x,.045),.065,.075,palette.rail));
    }
    meshes.push(bar(point(s,offset,5.25),point(next,offset,5.25),.025,.025,palette.wood));
   }
   if(underground){
    const center=-1.625,r=4.1,spring=1.4;
    for(let k=0;k<16;k++){const a=k*Math.PI/16,c=(k+1)*Math.PI/16;meshes.push(quad([point(s,center+Math.cos(a)*r,spring+Math.sin(a)*r),point(s,center+Math.cos(c)*r,spring+Math.sin(c)*r),point(next,center+Math.cos(c)*r,spring+Math.sin(c)*r),point(next,center+Math.cos(a)*r,spring+Math.sin(a)*r)],palette.tunnel));}
    for(const x of [center-r,center+r])meshes.push(quad([point(s,x,-.1),point(s,x,spring),point(next,x,spring),point(next,x,-.1)],palette.tunnel));
    meshes.push(ribbon(s,next,-5.65,-5.05,.18,palette.concrete),ribbon(s,next,1.8,2.4,.18,palette.concrete));
    if(s%20===0){meshes.push(bar(point(s,1.95,3.1),point(s+2,1.95,3.1),.14,.10,palette.lamp));for(const x of [-5.4,2.15])meshes.push(bar(point(s,x,1),point(s+5,x,1),.06,.06,palette.concrete));}
   }
  }
  if(start<t.startMeters||start>=t.endMeters){
   const park=start>170&&start<t.startMeters;
   for(const s of [start+5,start+15,start+25,start+35])if(s<length){
    meshes.push(...house(s,-19,Math.floor(s/20)));
    if(park){meshes.push(...tree(s,12,Math.floor(s)),...tree(s,23,Math.floor(s+1)));meshes.push(bar(point(s,7.8,.6),point(Math.min(s+19,length),7.8,.6),.05,.05,palette.black));}
    else meshes.push(...house(s,14,Math.floor(s/20)+3));
    if(Math.floor(s/20)%3!==0)meshes.push(...car(s,-8.5,Math.floor(s/20)));
   }
   const s=start+20;if(s<length){meshes.push(bar(point(s,5.5,0),point(s,5.5,7),.12,.12,palette.black),bar(point(s,5.5,6.3),point(s,-4.5,5.4),.035,.035,palette.black));if(start%80===0)meshes.push(...tree(s,8.5,start));}
   // Yellow double centreline and short white lane markings are baked geometry.
   for(const x of [-1.75,-1.5])meshes.push(ribbon(start,end,x,x+.05,.025,palette.edge));
  }
  place(`corridor-${start}`,meshes,start,end);
 }
 let time=0;
 const stops:ImportedStop[]=p.stops.map((stop,index)=>{const positionMeters=alignment.chainage(stop.coordinates);if(index)time+=(positionMeters-alignment.chainage(p.stops[index-1].coordinates))/6+12;const arrivalSeconds=Math.round(time);time+=stop.dwellSeconds;return {id:stop.id,name:stop.name,positionMeters,arrivalSeconds,departureSeconds:Math.round(time),dwellSeconds:stop.dwellSeconds,doorSide:stop.doorSide,sourceLine:0};});
 if(stops.some((s,i)=>i&&s.positionMeters<=stops[i-1].positionMeters))throw Error('Non-increasing authored stop positions');
 for(const [i,stop]of stops.entries()){
  const s=stop.positionMeters,meshes:LegacyMesh[]=[],east=i===1;
  const platformX=2.6;
  meshes.push(...moved([b(platformX,.12,-24,1.8,.24,48,palette.concrete),b(1.74,.25,-24,.16,.03,48,palette.edge),b(3.15,2.5,-14,.1,5,.1,palette.black),b(3.15,4.5,-14,.9,.8,.08,palette.red),...lettering('N',[3.15,4.5,-14.06],.48,palette.white)],s));
  if(east){meshes.push(...moved([b(3.2,2.8,-20,2.6,.18,12,palette.red),b(3.2,2.35,-14,2.6,.7,.15,palette.red),...lettering('EAST PORTAL',[3.2,2.4,-14.1],.22,palette.white),...[-25,-15].map(z=>b(4.1,1.4,z,.15,2.8,.15,palette.red))],s));}
  else meshes.push(...moved([b(3.2,2.7,-20,2.3,.12,5,palette.black),b(4.2,1.5,-20,.06,2.4,5,palette.glass),b(3.2,.6,-20,1.6,.12,.5,palette.wood)],s));
  const sign=i===0?'DUBOCE & CHURCH':i===1?'DUBOCE PARK':i===2?'CARL & COLE':'CARL & STANYAN';
  meshes.push(...moved([b(3.2,1.8,-3,2.5,.55,.10,palette.black),...lettering(sign,[3.2,1.8,-3.06],.17,palette.white)],s));
  // Cross street opening and zebra crossing; static scene only.
  for(let k=0;k<10;k++)meshes.push(...moved([b(-2.5+k*.7,.035,5,.4,.012,2.8,palette.white)],s));
  place(`stop-${stop.id}`,meshes,Math.max(0,s-80),Math.min(length,s+50));
 }
 if(!city)for(const [s,name,reverse]of [[t.startMeters,'SUNSET TUNNEL',false],[t.endMeters,'SUNSET TUNNEL',true]] as const){
  const local:LegacyMesh[]=[],r=4.1,center=-1.625;
  for(let k=0;k<24;k++){const a=k*Math.PI/24,c=(k+1)*Math.PI/24;local.push(quad([[center+Math.cos(a)*r,1.4+Math.sin(a)*r,0],[center+Math.cos(c)*r,1.4+Math.sin(c)*r,0],[center+Math.cos(c)*(r+.7),1.4+Math.sin(c)*(r+.7),0],[center+Math.cos(a)*(r+.7),1.4+Math.sin(a)*(r+.7),0]],palette.concrete));}
  local.push(b(center,6.2,0,10,1,.9,palette.concrete),...lettering(name,[center,6.25,-.46],.36,palette.black));
  // The tunnel is cut into a planted, inhabited hillside, not a freestanding pipe.
  const back=reverse?-1:1;
  local.push(b(center,10.6,back*40,80,7.8,80,palette.grass),b(-23,3.4,back*30,34,6.8,60,palette.grass),b(21,3.4,back*30,36,6.8,60,palette.grass));
  local.push(b(-12,3.2,0,12,6.4,1,palette.concrete),b(9,3.2,0,12,6.4,1,palette.concrete));
  for(const x of [-6.1,2.85]){local.push(b(x,2,0,.8,4,2,palette.concrete));for(let z=-15;z<15;z+=5)local.push(b(x,1.7,z,.35,3.4,5,palette.concrete));}
  const hillside=moved(local,s);
  for(const x of [-22,-12,10,22]){
   hillside.push(...house(s+back*30,x,Math.abs(x)).map(mesh=>({...mesh,vertices:mesh.vertices.map(v=>({...v,position:[v.position[0],v.position[1]+14.5,v.position[2]] as V}))})));
   hillside.push(...tree(s+back*20,x,Math.abs(x)).map(mesh=>({...mesh,vertices:mesh.vertices.map(v=>({...v,position:[v.position[0],v.position[1]+14.5,v.position[2]] as V}))})));
  }
  place(`portal-${reverse?'west':'east'}`,hillside,Math.max(0,s-160),Math.min(length,s+160));
 }
 const placeVehicle=(s:number,x:number,index:number)=>{if(!props)throw Error('Missing saved vehicles');const pose=sample(s),p=point(s,x,-.025),id=props.policy.placementOverrides?.['parked-vehicle-'+index]??props.policy.mix[index%props.policy.mix.length];placements.push({id:'parked-vehicle-'+index,assetId:'vehicle-'+id,positionMeters:s-4,endMeters:s+4,position:{x:p[0],y:p[1],z:p[2]},yawRadians:pose.headingRadians+Math.PI,pitchRadians:pose.pitchRadians,rollRadians:0,kind:'free',sourceLine:0});};
 const visualReport=city?buildVisualScene(city,geometry,length,t,textureUrls,place,placeVehicle):undefined;
 if(cityBytes)put(routeRoot,'CITY-CONTEXT.json',cityBytes);
 if(city)put(routeRoot,'VISUAL.json',readFileSync(path.join(source,'visual.json')));
 const level={ambient:1,pointIntensity:0,pointColor:[1,1,1] as [number,number,number],lateralMeters:0};
 const speedLimitEvents=[{positionMeters:0,speedMps:8.94},{positionMeters:Math.max(0,t.startMeters-130),speedMps:4.47},{positionMeters:t.startMeters+30,speedMps:11.17},{positionMeters:t.endMeters-90,speedMps:4.47},{positionMeters:stops[2].positionMeters+35,speedMps:8.94}];
 const service:Omit<ImportedService,'trainUrl'>={schemaVersion:2,id:p.id,title:p.title,route:{schemaVersion:1,id:p.id,name:p.title,speedLimitMps:11.17,segments:alignment.states.map((state,i)=>({id:`track-${i}`,lengthMeters:p.blockMeters,curvaturePerMeter:state.radiusMeters?1/state.radiusMeters:0,gradient:state.gradient})),stations:stops.map(s=>({id:s.id,name:s.name,stopPositionMeters:s.positionMeters,platformSide:s.doorSide==='left'?'left':'right',dwellSeconds:s.dwellSeconds}))},scenario:{schemaVersion:1,id:p.id,routeId:p.id,trainId:'',startPositionMeters:stops[0].positionMeters,destinationStationId:stops.at(-1)!.id},serviceStops:stops,geometry,placements,assets,announcements:[],markers:[],routeSignals:[],speedLimitEvents,sceneryWindow:{behindMeters:180,aheadMeters:400,visibleBehindMeters:100,visibleAheadMeters:320,concurrency:3},brightnessEvents:[{positionMeters:0,value:1,sourceLine:0},{positionMeters:t.startMeters-5,value:1,sourceLine:0},{positionMeters:t.startMeters+8,value:.24,sourceLine:0},{positionMeters:t.endMeters-8,value:.24,sourceLine:0},{positionMeters:t.endMeters+12,value:1,sourceLine:0}],scenery:{clearColor:[.68,.73,.75],farClipMeters:320,fog:{density:.0022,color:[.68,.73,.75]},textureFiltering:{anisotropy:4,fxaa:true},lighting:{direction:[.2,1,-.3],diffuse:[1,.97,.90],ground:[.3,.32,.34],default:level,zones:[{...level,id:'sunset-tunnel',name:'Sunset Tunnel',startMeters:t.startMeters,endMeters:t.endMeters,ambient:.2}],rig:{offsetsMeters:[],heightMeters:4,rangeMeters:20,startMeters:0,endMeters:length}}},report:{importerVersion:'original-authored-muni-1',sourceSha256:sha(planBytes),sourceEncoding:'utf8',diagnostics:Object.entries(p.review).filter(([key])=>key!=='status').map(([code,message])=>({file:'plan.json',line:0,severity:'info' as const,code,message,scope:'service' as const})),supportedCommands:[],overrides:[]}};
 service.report.diagnostics=service.report.diagnostics.map(d=>d.code==='audio'?{...d,message:review.audio}:d);
 if(city){
  service.scenery!.clearColor=[.72,.77,.80];service.scenery!.fog={density:.0009,color:[.72,.77,.80]};service.scenery!.farClipMeters=900;service.backgroundAssetId='texture-sky';
  service.scenery!.textureFiltering={anisotropy:8,fxaa:true};service.scenery!.lighting.default.ambient=1.35;service.scenery!.lighting.ground=[.55,.59,.62];service.scenery!.lighting.zones[0].ambient=.65;
  service.scenery!.rendering={exposure:1.12,contrast:1.12,toneMapping:'aces',ambientOcclusion:{strength:.7,radius:1.1,samples:8,ratio:.5}};
  if(reflectionUrl)service.scenery!.rendering.environments=[{url:reflectionUrl,intensity:.75,range:{startMeters:0,endMeters:t.startMeters,fadeMeters:30}},{url:reflectionUrl,intensity:.75,range:{startMeters:t.endMeters,endMeters:length,fadeMeters:30}}];
  service.sceneryWindow={behindMeters:220,aheadMeters:510,visibleBehindMeters:150,visibleAheadMeters:450,concurrency:3};
  service.scenery!.lighting.headlight={heightMeters:1.2,lateralMeters:0,rangeMeters:65,intensity:7,color:[1,.91,.76],innerAngleRadians:.28,outerAngleRadians:.65,dipRadians:.05};
 }
 if(recorded?.policy.environment)service.audioEnvironment=recorded.policy.environment;
 const variantRoot=`variants/${p.id}`;put(routeRoot,variantRoot+'/service.json',json(service));
 // Original authored parameters use the shared train adapter solely as a unit-normalizing authoring tool.
 const a=p.train.maximumAccelerationMps2*3.6;
 const trainText=`OPENBVE\n#ACCELERATION\n${a*.25},${a*.25},25,50,2\n${a*.5},${a*.5},25,50,2\n${a*.75},${a*.75},25,50,2\n${a},${a},25,50,2\n#PERFORMANCE\n${p.train.serviceDecelerationMps2*3.6}\n0.3\n#DELAY\n0.15\n0.15\n0.2\n0.15\n0.2\n0.15\n#MOVE\n100\n100\n100\n100\n300\n300\n#BRAKE\n1\n0\n0\n#PRESSURE\n320\n350\n700\n780\n#HANDLE\n1\n4\n4\n4\n#COCKPIT\n0\n2200\n0\n#CAR\n${p.train.unitMassKg/1000}\n${p.train.units}\n0\n0\n${p.train.unitLengthMeters}\n0\n#DEVICE\n0\n0\n0\n0\n0\n0\n0\n0\n`;
 const train=parseTrainDat(trainText+'#MOTOR_P1\n-1,100,0\n#MOTOR_P2\n-1,100,0\n#MOTOR_B1\n-1,100,0\n#MOTOR_B2\n-1,100,0\n','authored-lrv4.dat',{id:p.trainId,name:p.trainTitle});
 // Retain the first drive's authored controller delays across importer revisions.
 train.delays.motorBrakeUp=.2;train.delays.motorBrakeDown=.15;
 train.definition.maxSpeedMps=p.train.maximumSpeedMps;train.car.widthMeters=p.train.widthMeters;train.car.exposedAreaM2=8.5;train.definition.dragCoefficient=2.5;train.sounds={};train.motorTables={p1:[],p2:[],b1:[],b2:[]};
 train.formation={lengthMeters:p.train.units*p.train.unitLengthMeters,physicalCarCount:p.train.units,units:Array.from({length:p.train.units},(_,i)=>({lengthMeters:p.train.unitLengthMeters,centerFromFrontMeters:(i+.5)*p.train.unitLengthMeters,axles:[-7.5,7.5]})),couplerDistancesMeters:[0]};
 if(recorded){train.sounds=recorded.sounds;train.motorTables=recorded.motorTables;train.playback={outputGain:recorded.policy.outputGain};}
 train.diagnostics.push(p.review.handling,review.audio);
 const trainVariant=`variants/${p.trainId}`,trainAssets:Record<string,ImportedAsset>={};
 if(recorded){
  for(const clip of recorded.clips){const pin=put(trainRoot,'assets/'+clip.sha256+'.flac',clip.bytes),id='audio-'+clip.id;trainAssets[id]={id,kind:'audio',url:pin.url,sourcePath:'authored/audio/'+clip.file,sourceSha256:clip.sha256,bytes:pin.bytes,dependencies:[]};}
  put(trainRoot,'AUDIO-PROVENANCE.json',recorded.reportBytes);put(trainRoot,'AUDIO-BINDINGS.json',audioPolicyBytes!);
 }
 if(photo){
  const panel=photoCabPanel(photo.bytes,JSON.parse(photoLayoutBytes!.toString()) as PhotoCabLayout,(id,bytes,extension)=>{
   const pin=put(trainRoot,'assets/'+sha(bytes)+extension,bytes);trainAssets[id]={id,kind:'texture',url:pin.url,sourcePath:'authored/cab/'+id+extension,sourceSha256:sha(bytes),bytes:bytes.length,dependencies:[]};return {assetId:id,transparentColor:[0,0,255]};
  });
  put(trainRoot,trainVariant+'/panel.json',json({schemaVersion:1,elements:[],cab:panel}));
 }else{
 const cabGrey=material(.34,.36,.37),cabTrim=material(.60,.61,.59),screen=material(.13,.20,.29),lcd=material(.45,.55,.36);
 const staticCab:LegacyMesh[]=[b(0,-.95,.85,2.5,.65,.9,cabGrey),b(0,-.58,1.18,2.6,.14,.45,cabTrim),b(-.90,-.50,.78,.48,.55,.8,cabGrey),b(.98,-.50,.9,.5,.5,.7,cabGrey),b(0,-.35,1.36,1.9,.46,.12,palette.black),b(-.35,-.31,1.28,.67,.36,.04,screen),b(.60,-.31,1.28,.43,.25,.04,lcd),b(.18,-.24,1.23,.085,.085,.1,palette.red),b(.18,-.24,1.15,.12,.12,.035,palette.red),b(0,-.08,1.33,2.0,.035,.1,cabTrim)];
 // Thin windshield framing preserves the view; no opaque placeholder windshield.
 for(const x of [-1.15,1.15])staticCab.push(b(x,.35,1.35,.075,2.5,.09,cabTrim));
 staticCab.push(b(0,1.28,1.35,2.4,.14,.1,cabGrey),b(0,-.11,1.25,1.8,.04,.05,cabGrey));
 staticCab.push(...lettering('SIEMENS',[0,-.09,1.255],.035,palette.trim),...lettering('N OCEAN BEACH',[.60,-.31,1.245],.031,palette.black),...lettering('MPH',[-.35,-.43,1.245],.03,palette.white));
 for(let i=0;i<10;i++)staticCab.push(b(-.64+i*.064,-.40,1.245,.04,.02,.01,palette.white));
 for(let i=0;i<4;i++)for(let j=0;j<3;j++)staticCab.push(b(.39+i*.12,-.52-j*.06,1.24,.055,.04,.02,(i+j)%3?cabGrey:palette.edge));
 for(let i=0;i<4;i++)staticCab.push(b(-.99,-.24+i*.10,1.05,.09,.05,.02,i===0?palette.green:palette.black));
 // All moving instruments have local pivots; static dash remains independently batched.
 const controller=[b(0,.09,0,.055,.18,.055,palette.black),b(0,.18,0,.21,.05,.065,palette.black)];
 const cabScale=(meshes:LegacyMesh[],translate=false)=>meshes.map(mesh=>({...mesh,vertices:mesh.vertices.map(v=>({...v,position:[v.position[0]*.85,v.position[1]*.85-(translate?.16:0),v.position[2]*1.3] as V}))}));
 const cab=asset(trainRoot,'cab',[{name:'console',meshes:cabScale(staticCab,true)},{name:'controller',meshes:cabScale(controller)},{name:'speed-indicator',meshes:cabScale([b(0,0,0,.014,.12,.015,palette.edge)])},{name:'doors-closed',meshes:cabScale([b(0,0,0,.07,.035,.015,material(.25,.8,.35))])}]);
 const cabFile=path.join(output,cab.url),cabDoc=JSON.parse(readFileSync(cabFile,'utf8'));
 for(const [name,at]of [['controller',[-.82,-.44,.7]],['speed-indicator',[-.35,-.31,1.23]],['doors-closed',[.95,-.24,1.20]]] as [string,V][]){const node=cabDoc.nodes.find((n:any)=>n.name===name);node.translation=[-at[0]*.85,at[1]*.85-.16,at[2]*1.3];}
 const cabBytes=json(cabDoc);writeFileSync(cabFile,cabBytes);const cabPin=pins.get(trainRoot)!.find(f=>f.url===cab.url)!;cabPin.sha256=sha(cabBytes);cabPin.bytes=cabBytes.length;
 const controls:SavedCabControl[]=[{kind:'rotation',node:'controller',subject:{kind:'controller'},axis:'x',minimum:-4,maximum:4,initialRadians:.55,finalRadians:-.45,clamp:true},{kind:'rotation',node:'speed-indicator',subject:{kind:'speed',unit:'mph'},axis:'z',minimum:0,maximum:50,initialRadians:-1.6,finalRadians:1.6,clamp:true},{kind:'visibility',node:'doors-closed',subject:{kind:'doors',state:'closed'},equals:1}];
 const bufferPin=pins.get(trainRoot)!.find(f=>f.url===trainRoot+'/cab.bin')!;
 const cabDelivery:CabDeliveryManifest={schemaVersion:3,id:p.trainId,buildId,resources:{cab:{...cabPin,id:'cab',kind:'gltf',dependencies:['geometry']},geometry:{...bufferPin,id:'geometry',kind:'buffer',dependencies:[]}},cab:{resourceId:'cab',bindings:{},controls,maxBrakeNotch:4},provenance:{sourceBuildId:buildId,tool:'tools/muni-n-judah/build.ts',approvedStudy:'Original early drivable cab blockout; visual and handling acceptance pending.',sourceHashes:Object.fromEntries(sources.map(s=>[s.path,s.sha256]))}};
 put(trainRoot,trainVariant+'/panel.json',json({schemaVersion:1,elements:[]}));put(trainRoot,'cab-delivery.json',json(cabDelivery));
 }
 put(trainRoot,trainVariant+'/train.json',json(train));
 const cabNote=photo?'Saved photographic interpretation of the Siemens console with transparent windshield and live MPH/door-status overlays. Physical handle, wiper and switch art is static. Imagegen reference reconstruction, not a measured photograph of a particular vehicle.':'Dimensional cab blockout with moving controller, speed indicator and door lamp.';
 const report={schemaVersion:1,buildId,status:review.status,review,cab: cabNote,...(visualReport?{visual:visualReport,geometryFinish:geometryReports.reduce((a,b)=>({beforeVertices:a.beforeVertices+b.beforeVertices,afterVertices:a.afterVertices+b.afterVertices,inputBytes:a.inputBytes+b.inputBytes,outputBytes:a.outputBytes+b.outputBytes}),{beforeVertices:0,afterVertices:0,inputBytes:0,outputBytes:0})}:{}),materials:materialInputs.map(({bytes,...metadata})=>metadata),geographicLengthMeters:alignment.geographicLengthMeters,trackLengthMeters:length,tunnel:t,stops:stops.map((stop,i)=>({...stop,sourceStopCode:p.stops[i].sourceStopCode,coordinates:p.stops[i].coordinates})),audioAssets:recorded?.clips.length??0,geometryAssets:Object.values(assets).filter(a=>a.kind==='mesh').length,method:'Original authored scenery and cab; SFMTA route/stop anchors. No imported BVE assets or runtime route branches.'};
 for(const owner of [routeRoot,trainRoot]){put(owner,'AUTHORING.json',json(report));put(owner,'PLAN.json',planBytes);put(owner,'REFERENCES.json',referencesBytes);if(photoLayoutBytes)put(owner,'CAB-LAYOUT.json',photoLayoutBytes);if(materialDirectory)put(owner,'MATERIALS.json',readFileSync(path.join(source,city?'materials-visual.json':'materials.json')));put(owner,'AUTHORING.md',Buffer.from(`# ${owner===routeRoot?p.title:p.trainTitle}\n\nEarly drivable review milestone.\n\n${cabNote}\n\n${Object.entries(review).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\nSee REFERENCES.json for source attribution and AUTHORING.json for exact scope.\n`));}
 const base={schemaVersion:2 as const,buildId,sources,referenceCommit:'original-authored-content',edition:'original' as const};
 const routeOwner:RouteFamilyPackage={...base,id:p.id,baseFamilyId:p.id,title:p.title,kind:'route',files:pins.get(routeRoot)!,variants:{[p.id]:{id:p.id,title:p.title,serviceUrl:routeRoot+'/'+variantRoot+'/service.json',...(city?{presentation:{cabKind:'source' as const,assetSourcePrefix:'authored/',sourceBackground:{repeatX:1,keepAspectRatio:false}}}:{})}}};
 const trainOwner:TrainFamilyPackage={...base,id:p.trainId,baseFamilyId:p.trainId,title:p.trainTitle,kind:'train',files:pins.get(trainRoot)!,variants:{[p.trainId]:{id:p.trainId,title:p.trainTitle,trainUrl:trainRoot+'/'+trainVariant+'/train.json',panelUrl:trainRoot+'/'+trainVariant+'/panel.json',assets:trainAssets,...(!photo?{cabDeliveryManifestUrl:trainRoot+'/cab-delivery.json'}:{}),presentation:{cabKind:'source',assetSourcePrefix:'authored/',cameraEye:{xMeters:0,yMeters:2.2,zMeters:0},cameraPitchRadians:3*Math.PI/180}}}};
 for(const [owner,root]of [[routeOwner,routeRoot],[trainOwner,trainRoot]] as const)writeFileSync(path.join(output,root,'manifest.json'),json(owner));
 const launchId=p.id+'-'+p.trainId,routeManifestUrl=routeRoot+'/manifest.json',trainManifestUrl=trainRoot+'/manifest.json';
 const catalog:ContentLibrary={schemaVersion:1,defaultLaunchId:launchId,routes:[{id:p.id,familyId:p.id,familyTitle:p.title,title:p.title,manifestUrl:routeManifestUrl,availability:'experimental',sourcePath:'authored/muni-n-judah/plan.json',presentation:{city:p.city,shortenedForTesting:true,theme:'blue'}}],trains:[{id:p.trainId,familyId:p.trainId,familyTitle:p.trainTitle,title:p.trainTitle,manifestUrl:trainManifestUrl,availability:'experimental',sourcePath:'authored/muni-n-judah/plan.json'}],launches:[{id:launchId,title:p.title+' · Siemens LRV4',routeId:p.id,trainId:p.trainId,routeFamilyId:p.id,trainFamilyId:p.trainId,manifestUrl:routeManifestUrl,routeManifestUrl,trainManifestUrl,stops:stops.map(s=>s.name),distanceMeters:stops.at(-1)!.positionMeters-stops[0].positionMeters,durationSeconds:Math.round(time),description:'Westbound from Duboce & Church through Sunset Tunnel to Carl & Stanyan. Four stops with a two-car Siemens train.'}]};
 writeFileSync(path.join(output,'content/catalog.json'),json(catalog));
 return {output,buildId,report};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [source,output,materials,audio,city,props]=process.argv.slice(2);if(!source||!output)throw Error('Usage: node --import tsx tools/muni-n-judah/build.ts <authoring-directory> <new-public-root> [saved-material-directory] [saved-audio-directory] [saved-city-context.json] [saved-prop-directory]');console.log(JSON.stringify(buildMuniRoute(source,output,materials,audio,city,props)));}
