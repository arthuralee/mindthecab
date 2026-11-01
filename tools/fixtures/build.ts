/** Offline authoring for the tiny, repository-owned development railway. Never publishes live content. */
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {toGltf} from '../../src/import/gltf';
import {box, metal} from '../remaster/meshPrimitives';
import {buildTrackBlocks, sampleImportedTrack} from '../../src/import/track';
import {parseTrainDat} from '../../src/import/train';
import type {ImportedAsset, ImportedService, ImportedStop} from '../../src/content/imported';
import type {ContentLibrary} from '../../src/content/library';
import type {RouteFamilyPackage, TrainFamilyPackage} from '../../src/content/packages';
import type {CabDeliveryManifest, SavedCabControl} from '../../src/content/delivery';
import type {SceneryWindowSettings} from '../../src/content/scenery';

type Color=[number,number,number,number];
interface Plan {
 id:string; title:string; city:string; trainId:string; trainTitle:string; blockMeters:number; speedMps:number;
 segments:{lengthMeters:number;radiusMeters:number;gradient:number}[]; stops:ImportedStop[];
 tunnel:{startMeters:number;endMeters:number}; window:SceneryWindowSettings;
 colors:Record<string,Color>; tones:{id:string;frequencyHz:number;seconds:number;gain:number;file:string;sha256:string}[];
}
type Cuboid={name:string;at:[number,number,number];size:[number,number,number];color:Color};
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');

export function buildDevelopmentFixture(sourceDirectory:string, outputDirectory:string) {
 const source=path.resolve(sourceDirectory), output=path.resolve(outputDirectory);
 const planBytes=readFileSync(path.join(source,'plan.json')), trainBytes=readFileSync(path.join(source,'train.dat'));
 const p:Plan=JSON.parse(planBytes.toString());
 const audioInputs=new Map(p.tones.map(tone=>{
  if(!/^audio\/[a-z0-9-]+\.flac$/.test(tone.file))throw Error('Invalid saved fixture audio path');
  const bytes=readFileSync(path.join(source,tone.file));if(sha(bytes)!==tone.sha256)throw Error('Changed saved fixture audio '+tone.file);
  return[tone.id,bytes] as const;
 }));
 for(const id of [p.id,p.trainId])if(!/^[a-z0-9][a-z0-9-]*$/.test(id))throw Error('Invalid fixture owner identity');
 if(p.segments.some(s=>!Number.isInteger(s.lengthMeters/p.blockMeters)))throw Error('Segments must contain whole track blocks');
 // Refuse an existing destination, including public/; author into a new stage, then deliberately review/copy it.
 mkdirSync(output);
 const tooling=['tools/fixtures/build.ts','tools/remaster/meshPrimitives.ts','src/import/gltf.ts','src/import/quad.ts','src/import/track.ts','src/import/train.ts'];
 const repository=fileURLToPath(new URL('../../',import.meta.url));
 const sources=[{path:'plan.json',sha256:sha(planBytes)},{path:'train.dat',sha256:sha(trainBytes)},...p.tones.map(tone=>({path:tone.file,sha256:tone.sha256})),...tooling.map(file=>({path:file,sha256:sha(readFileSync(path.join(repository,file)))}))];
 const inputHash=sha(json(sources));
 const buildId=`fixture-${inputHash.slice(0,20)}`;
 const routeRoot=`/content/routes/${p.id}`, trainRoot=`/content/trains/${p.trainId}`;
 const pins=new Map<string,{url:string;bytes:number;sha256:string}[]>();
 const put=(owner:string,name:string,bytes:Uint8Array)=>{
  const url=`${owner}/${name}`, file=path.join(output,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);
  const pin={url,bytes:bytes.length,sha256:sha(bytes)};pins.set(owner,[...pins.get(owner)??[],pin]);return pin;
 };
 const cube=toGltf([box(0,0,0,1,1,1,metal())],()=>undefined);
 for(const owner of [routeRoot,trainRoot])put(owner,'cube.bin',cube.binary);
 function cuboids(owner:string,name:string,parts:Cuboid[]) {
  const prototype=cube.json as any, doc=structuredClone(prototype);
  doc.buffers[0].uri='cube.bin';doc.materials=[];doc.meshes=[];doc.nodes=[];
  const colors=new Map<string,number>();
  for(const part of parts){
   const key=JSON.stringify(part.color);let index=colors.get(key);
   if(index===undefined){index=Number(doc.materials.length);colors.set(key,index);doc.materials.push({name:part.name+'-material',pbrMetallicRoughness:{baseColorFactor:part.color,metallicFactor:0,roughnessFactor:1},doubleSided:true,extensions:{KHR_materials_unlit:{}}});}
   // Distinct mesh records preserve each part's transform through container cloning.
   doc.nodes.push({name:part.name,mesh:doc.meshes.length,translation:[-part.at[0],part.at[1],part.at[2]],scale:part.size});
   doc.meshes.push({primitives:[{...prototype.meshes[0].primitives[0],material:index}]});
  }
  doc.scenes=[{nodes:doc.nodes.map((_:unknown,i:number)=>i)}];
  const pin=put(owner,name+'.gltf',json(doc));
  return {id:name,url:pin.url,kind:'mesh',sourcePath:`authored/${name}`,sourceSha256:pin.sha256,bytes:pin.bytes,dependencies:[`${owner}/cube.bin`]} as ImportedAsset;
 }
 const shape=(name:string,at:Cuboid['at'],size:Cuboid['size'],color:Color):Cuboid=>({name,at,size,color});
 const c=p.colors, b=p.blockMeters;
 const track=cuboids(routeRoot,'track',[
  shape('ground',[0,-.3,b/2],[60,.4,b],c.ground),shape('ballast',[0,0,b/2],[3.4,.2,b],c.ballast),
  ...[-.72,.72].map(x=>shape('rail',[x,.2,b/2],[.10,.15,b],c.rail)),
  ...Array.from({length:Math.ceil(b/2)},(_,i)=>shape('sleeper',[0,.12,i*2],[2.2,.1,.22],c.ballast)),
 ]);
 const platform=cuboids(routeRoot,'platform',[
  shape('platform',[-4,.5,-12],[5,1,70],c.platform),shape('safety-edge',[-1.65,1.02,-12],[.22,.025,70],c.edge),
  shape('shelter',[-4,3.8,-12],[5,.2,24],c.rail),...[-22,-2].map(z=>shape('column',[-5,2,z],[.15,3.6,.15],c.rail)),
  shape('stop-marker',[-2.1,1.8,0],[.35,.65,.12],c.edge),
 ]);
 const tunnel=cuboids(routeRoot,'tunnel',[
  ...[-3.5,3.5].map(x=>shape('wall',[x,2.6,b/2],[.35,5.5,b],c.tunnel)),shape('roof',[0,5.3,b/2],[7.3,.3,b],c.tunnel),
  shape('lamp',[-3.2,3.6,b/2],[.10,.18,3],[.95,.89,.66,1]),
 ]);
 const blocks=buildTrackBlocks(p.segments.flatMap(s=>Array.from({length:s.lengthMeters/b},()=>({...s,heightMeters:0}))),b);
 const length=blocks.length*b;
 const placements:ImportedService['placements']=[];
 const place=(id:string,asset:ImportedAsset,start:number,end:number)=>{
  const pose=sampleImportedTrack(blocks,start);placements.push({id,assetId:asset.id,positionMeters:start,endMeters:end,position:pose.position,yawRadians:pose.headingRadians,pitchRadians:-pose.pitchRadians,rollRadians:0,kind:'free',sourceLine:0});
 };
 for(const block of blocks){place(`track-${block.startMeters}`,track,block.startMeters,block.startMeters+b);if(block.startMeters>=p.tunnel.startMeters&&block.startMeters<p.tunnel.endMeters)place(`tunnel-${block.startMeters}`,tunnel,block.startMeters,block.startMeters+b);}
 for(const stop of p.stops)place(`platform-${stop.id}`,platform,stop.positionMeters,stop.positionMeters+25);
 const level={ambient:1,pointIntensity:0,pointColor:[1,1,1] as [number,number,number],lateralMeters:0};
 const service:Omit<ImportedService,'trainUrl'>={schemaVersion:2,id:p.id,title:p.title,
  route:{schemaVersion:1,id:p.id,name:p.title,speedLimitMps:p.speedMps,segments:p.segments.map((s,i)=>({id:`segment-${i}`,lengthMeters:s.lengthMeters,curvaturePerMeter:s.radiusMeters?1/s.radiusMeters:0,gradient:s.gradient})),stations:p.stops.map(s=>({id:s.id,name:s.name,stopPositionMeters:s.positionMeters,platformSide:'left',dwellSeconds:s.dwellSeconds}))},
  scenario:{schemaVersion:1,id:p.id,routeId:p.id,trainId:'',startPositionMeters:p.stops[0].positionMeters,destinationStationId:p.stops.at(-1)!.id},
  serviceStops:p.stops,geometry:blocks,placements,assets:Object.fromEntries([track,platform,tunnel].map(a=>[a.id,a])),announcements:[],markers:[],
  routeSignals:p.stops.slice(0,-1).map(s=>({id:`exit-${s.id}`,positionMeters:s.positionMeters+15,clearAspect:4,departureStopId:s.id})),
  speedLimitEvents:[{positionMeters:0,speedMps:p.speedMps}],sceneryWindow:p.window,
  brightnessEvents:[{positionMeters:0,value:1,sourceLine:0},{positionMeters:p.tunnel.startMeters-15,value:1,sourceLine:0},{positionMeters:p.tunnel.startMeters+10,value:.3,sourceLine:0},{positionMeters:p.tunnel.endMeters-10,value:.3,sourceLine:0},{positionMeters:p.tunnel.endMeters+15,value:1,sourceLine:0}],
  scenery:{clearColor:[.60,.74,.83],farClipMeters:250,fog:{density:.002,color:[.60,.74,.83]},lighting:{direction:[0,1,0],diffuse:[1,1,1],ground:[.3,.3,.3],default:level,zones:[{...level,id:'tunnel',name:'Tunnel',startMeters:p.tunnel.startMeters,endMeters:p.tunnel.endMeters,ambient:.3}],rig:{offsetsMeters:[],heightMeters:4,rangeMeters:20,startMeters:0,endMeters:length}}},
  report:{importerVersion:'authored-development-fixture-1',sourceSha256:inputHash,sourceEncoding:'utf8',diagnostics:[],supportedCommands:[],overrides:[]},
 };
 put(routeRoot,'service.json',json(service));
 const train=parseTrainDat(trainBytes.toString(),'train.dat',{id:p.trainId,name:p.trainTitle});
 train.sounds={motor0:'motor.wav',run0:'rolling.wav',doorOpen:'door.wav',doorClose:'door.wav',horn:'horn.wav',horn0:'horn.wav',brake:'door.wav',air:'door.wav',airZero:'door.wav',airHigh:'door.wav'};
 const assets:Record<string,ImportedAsset>={};
 for(const tone of p.tones){
  const rate=8000,n=Math.round(rate*tone.seconds),wav=Buffer.alloc(44+n*2);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);
  for(let i=0;i<n;i++){const envelope=tone.id==='motor'||tone.id==='rolling'?1:Math.min(1,i/80,(n-1-i)/80);wav.writeInt16LE(Math.round(32767*tone.gain*envelope*Math.sin(2*Math.PI*tone.frequencyHz*i/rate)),44+i*2);}
  const flac=audioInputs.get(tone.id)!,packed=flac.readBigUInt64BE(18);
  if(flac.toString('ascii',0,4)!=='fLaC'||Number(packed>>44n)!==rate||Number((packed>>41n)&7n)!==0||Number((packed>>36n)&31n)+1!==16||Number(packed&0xfffffffffn)!==n||!flac.subarray(26,42).equals(createHash('md5').update(wav.subarray(44)).digest()))throw Error('Saved FLAC differs from authored tone; regenerate it before rebuilding');
  const pin=put(trainRoot,tone.id+'.flac',flac);assets[tone.id]={id:tone.id,kind:'audio',url:pin.url,bytes:pin.bytes,sourcePath:`authored/${tone.id}.wav`,sourceSha256:sha(wav),dependencies:[]};
 }
 put(trainRoot,'train.json',json(train));put(trainRoot,'panel.json',json({schemaVersion:1,elements:[]}));
 const cab=cuboids(trainRoot,'cab',[
  shape('console',[0,-.55,1.2],[2.7,.35,.48],c.cab),...[-.80,.80].map(x=>shape('pillar',[x,0,1.3],[.1,1.9,.1],c.cab)),
  ...[-.40,0,.40].map(x=>shape('dial',[x,-.24,1.05],[.25,.20,.035],[.03,.04,.05,1])),
  shape('speed-needle',[-.40,-.24,1.02],[.018,.14,.02],c.edge),shape('brake-needle',[0,-.24,1.02],[.018,.14,.02],c.edge),shape('door-lamp',[.40,-.24,1.02],[.12,.08,.02],[.2,.85,.4,1]),
 ]);
 const controls:SavedCabControl[]=[
  {kind:'rotation',node:'speed-needle',subject:{kind:'speed',unit:'km/h'},axis:'z',minimum:0,maximum:100,initialRadians:-1.6,finalRadians:1.6,clamp:true},
  {kind:'rotation',node:'brake-needle',subject:{kind:'pressure',circuit:'brake-cylinder'},axis:'z',minimum:0,maximum:400,initialRadians:-1.6,finalRadians:1.6,clamp:true},
  {kind:'visibility',node:'door-lamp',subject:{kind:'doors',state:'closed'},equals:1},
 ];
 const cubePin=pins.get(trainRoot)!.find(f=>f.url.endsWith('/cube.bin'))!;
 const cabPin=pins.get(trainRoot)!.find(f=>f.url===cab.url)!;
 const delivery:CabDeliveryManifest={schemaVersion:3,id:p.trainId,buildId,resources:{cab:{...cabPin,id:'cab',kind:'gltf',dependencies:['cube']},cube:{...cubePin,id:'cube',kind:'buffer',dependencies:[]}},cab:{resourceId:'cab',bindings:{},controls,maxBrakeNotch:train.definition.maxBrakeNotch},provenance:{sourceBuildId:buildId,tool:'tools/fixtures/build.ts',approvedStudy:'Authored functional test fixture; no real-world fidelity claim.',sourceHashes:Object.fromEntries(sources.map(s=>[s.path,s.sha256]))}};
 put(trainRoot,'cab-delivery.json',json(delivery));
 const base={schemaVersion:2 as const,buildId,sources,referenceCommit:'repository-owned-development-fixture',edition:'original' as const};
 const routeOwner:RouteFamilyPackage={...base,id:p.id,baseFamilyId:p.id,title:p.title,kind:'route',files:pins.get(routeRoot)!,variants:{[p.id]:{id:p.id,title:p.title,serviceUrl:routeRoot+'/service.json'}}};
 const trainOwner:TrainFamilyPackage={...base,id:p.trainId,baseFamilyId:p.trainId,title:p.trainTitle,kind:'train',files:pins.get(trainRoot)!,variants:{[p.trainId]:{id:p.trainId,title:p.trainTitle,trainUrl:trainRoot+'/train.json',panelUrl:trainRoot+'/panel.json',assets,cabDeliveryManifestUrl:trainRoot+'/cab-delivery.json',presentation:{cabKind:'source',assetSourcePrefix:'authored/',cameraPitchRadians:0}}}};
 for(const [owner,root]of [[routeOwner,routeRoot],[trainOwner,trainRoot]] as const)writeFileSync(path.join(output,root,'manifest.json'),json(owner));
 const routeManifestUrl=routeRoot+'/manifest.json',trainManifestUrl=trainRoot+'/manifest.json',launchId=p.id+'-'+p.trainId;
 const catalog:ContentLibrary={schemaVersion:1,defaultLaunchId:launchId,
  routes:[{id:p.id,familyId:p.id,familyTitle:p.title,title:p.title,manifestUrl:routeManifestUrl,availability:'supported',sourcePath:'authored/plan.json',presentation:{city:p.city,shortenedForTesting:false,theme:'blue'}}],
  trains:[{id:p.trainId,familyId:p.trainId,familyTitle:p.trainTitle,title:p.trainTitle,manifestUrl:trainManifestUrl,availability:'supported',sourcePath:'authored/train.dat'}],
  launches:[{id:launchId,title:p.title+' · '+p.trainTitle,routeId:p.id,routeFamilyId:p.id,trainId:p.trainId,trainFamilyId:p.trainId,manifestUrl:routeManifestUrl,routeManifestUrl,trainManifestUrl,stops:p.stops.map(s=>s.name),distanceMeters:p.stops.at(-1)!.positionMeters-p.stops[0].positionMeters,durationSeconds:p.stops.at(-1)!.departureSeconds,description:'Small, fictional development railway. Procedural scenery and synthesized test sounds.'}],
 };
 writeFileSync(path.join(output,'content/catalog.json'),json(catalog));
 return {output,buildId};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const [source,output]=process.argv.slice(2);if(!source||!output)throw Error('Usage: node --import tsx tools/fixtures/build.ts <source-directory> <new-public-root>');
 console.log(JSON.stringify(buildDevelopmentFixture(source,output)));
}
