import {validateSavedCabControls} from '../../src/client/savedCabControls';
import {clipSourceMesh} from './clipMesh';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {sourcePlacementMatrix} from './islandSource';
import {sampleImportedTrack} from '../../src/import/track';
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync,renameSync,rmSync,readdirSync,symlinkSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {islandScenery,islandAudioEnvironment,islandCabControls} from './islandPresentation';
import {prepareLoopWav} from './prepareAudio';
import {verifyCanonicalContent} from '../content/verify';
import type {ImportedService} from '../../src/content/imported';
import type {CabDeliveryManifest,SavedDeliveryManifest} from '../../src/content/delivery';
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');

/** Mechanical migration of saved owners: no reimport, art generation or review promotion. */
export function standardizeIslandOwners(root:string){
 const report:any={schemaVersion:1,route:'island-line-remastered',train:'a246-remastered',loops:[],sourceManifests:{}};
 const owner=(kind:string,id:string)=>{
  const url=`/content/${kind}/${id}/manifest.json`,file=path.join(root,url),manifest=JSON.parse(readFileSync(file,'utf8'));
  report.sourceManifests[url]=sha(readFileSync(file));
  for(const pin of manifest.files){const b=readFileSync(path.join(root,pin.url));if(b.length!==pin.bytes||sha(b)!==pin.sha256)throw Error(`Changed saved input ${pin.url}`);}
  const variant=manifest.schemaVersion===2?manifest.variants[id]:manifest;
  const put=(name:string,bytes:Uint8Array)=>{const target=`/content/${kind}/${id}/assets/${sha(bytes)}.${name.split('.').at(-1)}`;mkdirSync(path.dirname(path.join(root,target)),{recursive:true});writeFileSync(path.join(root,target),bytes);manifest.files=manifest.files.filter((pin:any)=>pin.url!==target);manifest.files.push({url:target,sha256:sha(bytes),bytes:bytes.length});return target;};
  const update=(url:string,value:unknown)=>{const bytes=json(value);writeFileSync(path.join(root,url),bytes);manifest.files=manifest.files.filter((pin:any)=>pin.url!==url);manifest.files.push({url,sha256:sha(bytes),bytes:bytes.length});};
  const note=(text:string)=>{const urls=new Set<string>([...(manifest.files as any[]).filter(pin=>pin.url.endsWith('/REMASTER.md')).map(pin=>pin.url)]);if(!urls.size)urls.add(`/content/${kind}/${id}/REMASTER.md`);for(const url of urls){const before=existsSync(path.join(root,url))?readFileSync(path.join(root,url),'utf8'):'';if(!before.includes('## Shared runtime migration')){const bytes=Buffer.from(before+'\n## Shared runtime migration\n\n'+text+'\n');writeFileSync(path.join(root,url),bytes);manifest.files=manifest.files.filter((pin:any)=>pin.url!==url);manifest.files.push({url,sha256:sha(bytes),bytes:bytes.length});}}};
  const finish=()=>{manifest.files.sort((a:any,b:any)=>a.url.localeCompare(b.url));manifest.buildId=sha(json({variants:manifest.variants??variant,files:manifest.files})).slice(0,24);writeFileSync(file,json(manifest));};
  return {manifest,variant,put,update,note,finish};
 };
 const route=owner('routes','island-line-remastered'),train=owner('trains','a246-remastered');
 const read=(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'));
 if(!route.variant.deliveryManifestUrl){if(read(route.variant.serviceUrl).scenery&&read(train.variant.trainUrl).playback){return {...report,alreadyStandard:true};}throw Error('Missing saved Island delivery for migration');}
 const delivery=read(route.variant.deliveryManifestUrl) as SavedDeliveryManifest;
 for(const resource of Object.values(delivery.resources)){const pin=route.manifest.files.find((pin:any)=>pin.url===resource.url);if(!pin||pin.sha256!==resource.sha256||pin.bytes!==resource.bytes)throw Error(`Conflicting saved scenery resource pin: ${resource.url}`);}
 const service=read(route.variant.serviceUrl) as ImportedService;
 const ordered=[...delivery.chunks].sort((a,b)=>a.startMeters-b.startMeters);
 if(ordered.some((chunk,i)=>!delivery.resources[chunk.resourceId]||!Number.isFinite(chunk.startMeters)||chunk.endMeters<=chunk.startMeters||(i>0&&ordered[i-1].endMeters!==chunk.startMeters)))throw Error('Missing, overlapping or ambiguous saved scene chunks');
 const start=ordered[0].startMeters,end=ordered.at(-1)!.endMeters;
 // A partial source overlap cannot be discarded: require a real offline split before publishing.
 for(const placement of service.placements.filter(p=>p.positionMeters<start||p.positionMeters>=end)){
  const boundary=sampleImportedTrack(service.geometry,placement.positionMeters<start?start:end),normal=new Vector3(-Math.sin(boundary.headingRadians)*Math.cos(boundary.pitchRadians),Math.sin(boundary.pitchRadians),Math.cos(boundary.headingRadians)*Math.cos(boundary.pitchRadians)),origin=new Vector3(-boundary.position.x,boundary.position.y,boundary.position.z);
  const asset=service.assets[placement.assetId],gltf=read(asset.url),buffers=(gltf.buffers??[]).map((buffer:any)=>readFileSync(path.join(root,path.posix.resolve(path.posix.dirname(asset.url),buffer.uri))));
  if(gltf.nodes.length!==1||gltf.nodes[0].mesh!==0)throw Error('Boundary source mesh needs explicit offline hierarchy support');
  const matrix=Matrix.FromArray(sourcePlacementMatrix(placement));
  const clipped=clipSourceMesh(gltf,buffers,position=>{const point=Vector3.TransformCoordinates(Vector3.FromArray(position),matrix);return Vector3.Dot(point.subtract(origin),normal)*(placement.positionMeters<start?1:-1);});
  if(clipped.changed){
   if(clipped.empty){service.placements=service.placements.filter(p=>p.id!==placement.id);continue;}
   clipped.gltf.buffers[0].uri=route.put('clipped.bin',clipped.bytes);
   const id=asset.id+'/boundary/'+placement.id,url=route.put('clipped.gltf',json(clipped.gltf));
   service.assets[id]={...asset,id,url,bytes:json(clipped.gltf).length+clipped.bytes.length};placement.assetId=id;
   report.clippedPlacements??=[];report.clippedPlacements.push(placement.id);
  }

 }

 service.placements=service.placements.filter(p=>p.positionMeters<start||p.positionMeters>=end);
 const nodeOwners=new Map<string,string>();
 for(const chunk of ordered){
  const resource=delivery.resources[chunk.resourceId],gltf=read(resource.url),id=`scene/${chunk.id.replace(/^remastered\//,'')}`;
  service.assets[id]={id,url:resource.url,kind:'mesh',sourcePath:chunk.resourceId,sourceSha256:resource.sha256,bytes:resource.bytes,dependencies:[],materialMode:'pbr'};
  service.placements.push({id,assetId:id,positionMeters:chunk.startMeters,endMeters:chunk.endMeters,position:{x:0,y:0,z:0},yawRadians:0,pitchRadians:0,rollRadians:0,kind:'free',sourceLine:0});
  for(const node of gltf.nodes??[])if(node.name){if(nodeOwners.has(node.name))throw Error(`Ambiguous saved node ${node.name}`);nodeOwners.set(node.name,id);}
 }
 service.placements.sort((a,b)=>a.positionMeters-b.positionMeters);
 service.platformDoors=(delivery.worldBindings?.platformDoors??[]).map(door=>{const placementId=nodeOwners.get(door.leftNode);if(!placementId||nodeOwners.get(door.rightNode)!==placementId)throw Error(`Missing or ambiguous door pair ${door.leftNode}`);return {placementId,leftNode:door.leftNode,rightNode:door.rightNode,slideVector:door.slideVector,travelMeters:door.travelMeters,stopMeters:door.stopMeters};});
 service.scenery=delivery.worldBindings?.scenery??islandScenery(delivery);service.sceneryWindow={behindMeters:30,aheadMeters:220,visibleBehindMeters:3,visibleAheadMeters:105,concurrency:1};
 service.audioEnvironment=structuredClone(delivery.worldBindings?.audioEnvironment??islandAudioEnvironment);
 route.update(route.variant.serviceUrl,service);delete route.variant.deliveryManifestUrl;
 route.variant.presentation={...route.variant.presentation};delete route.variant.presentation.deliveryManifestUrl;
 route.note('Saved Island scene chunks are ordinary placed glTF assets consumed by the shared route renderer. Materials and softened images are retained byte-for-byte. Fog, filtering, station lighting zones, light-rig values, stop-specific platform-door bindings and the historical 390–870 m acoustic interpretation are explicit saved route data. The acoustic sample scope remains unchanged. Original geometry, timetable, signals and physics remain unchanged. Prior candidate/review status is retained; migration is not visual or listening approval.');
 const cab=read(train.variant.cabDeliveryManifestUrl) as CabDeliveryManifest;
 cab.cab.controls??=islandCabControls(cab.cab.bindings);cab.cab.maxBrakeNotch=3;
 const cabResource=cab.resources[cab.cab.resourceId];if(!cabResource)throw Error('Missing saved cab resource');
 for(const resource of Object.values(cab.resources)){const pin=train.manifest.files.find((pin:any)=>pin.url===resource.url);if(!pin||pin.sha256!==resource.sha256||pin.bytes!==resource.bytes)throw Error(`Conflicting saved cab resource pin: ${resource.url}`);}
 const cabModel=read(cabResource.url);for(const control of cab.cab.controls){const targets=control.kind==='material'?cabModel.materials:cabModel.nodes;if(targets?.filter((target:any)=>target.name===control.node).length!==1)throw Error(`Missing or ambiguous saved cab target: ${control.node}`);}
 validateSavedCabControls(cab.cab.controls,new Set([...(cabModel.nodes??[]).map((node:any)=>node.name),...(cabModel.materials??[]).map((material:any)=>material.name)]));
 cab.buildId=sha(json(cab)).slice(0,24);train.variant.cabDeliveryManifestUrl=train.put('cab.json',json(cab));
 const definition=read(train.variant.trainUrl);definition.playback={outputGain:.6};
 const roles=new Set(Object.entries(definition.sounds as Record<string,string>).filter(([role])=>/^(motor\d+|run\d+|loop)$/.test(role)).map(([,name])=>name.toLowerCase()));
 const prepared=new Map<string,string>();
 for(const asset of Object.values(train.variant.assets) as any[]){if(asset.kind!=='audio'||!roles.has(asset.id.toLowerCase())&&!roles.has(asset.sourcePath.replaceAll('\\','/').split('/').at(-1).toLowerCase()))continue;
  const old=asset.url;let target=prepared.get(old);if(!target){const input=readFileSync(path.join(root,old)),bytes=prepareLoopWav(input);target=train.put('loop.wav',bytes);prepared.set(old,target);report.loops.push({assetId:asset.id,inputSha256:sha(input),outputSha256:sha(bytes),inputBytes:input.length,outputBytes:bytes.length});}
  asset.url=target;asset.bytes=readFileSync(path.join(root,target)).length;
 }
 train.update(train.variant.trainUrl,definition);
 train.note('Source configuration IDs remain a246 and train-island-line-a246; inherited route compatibility is retained. The former browser 4 ms loop overlap is saved into motor/running/equipment WAV assets as float PCM; one-shot recordings are retained. Output gain 0.6 is explicit train data. Cab needles, handle detents, indicator materials and viewport framing are explicit shared cab controls; no cab selection enables environmental audio or runtime sample processing. Source handling is unchanged. Existing candidate status and outstanding human listening/visual acceptance remain unchanged.');
 route.finish();train.finish();report.chunks=ordered.length;report.platformDoors=service.platformDoors.length;
 return report;
}

/** Scoped activation, with manifest reconciliation immediately before replacing only these owners. */
export function migrateInstalledIsland(publicRoot=path.resolve('public'),workRoot=path.resolve('reference-content/runtime-migration')){
 const stage=path.join(workRoot,'staged-public'),snapshot=path.join(workRoot,'snapshot');
 if(existsSync(snapshot))throw Error('Choose a new migration work directory; existing backup is retained');
 mkdirSync(stage,{recursive:true});
 const affected=['routes/island-line-remastered','trains/a246-remastered'];
 const original=new Map(affected.map(owner=>[owner,readFileSync(path.join(publicRoot,'content',owner,'manifest.json'))]));
 const catalog=readFileSync(path.join(publicRoot,'content/catalog.json'));
 for(const owner of affected)cpSync(path.join(publicRoot,'content',owner),path.join(stage,'content',owner),{recursive:true});
 const report=standardizeIslandOwners(stage);
 // Verification uses live unaffected owners without copying/publishing a stale complete tree.
 for(const plural of ['routes','trains'])for(const id of readdirSync(path.join(publicRoot,'content',plural))){if(affected.includes(plural+'/'+id))continue;const target=path.join(stage,'content',plural,id);if(!existsSync(target))symlinkSync(path.join(publicRoot,'content',plural,id),target);}
 writeFileSync(path.join(stage,'content/catalog.json'),catalog);
 report.verification=verifyCanonicalContent(stage);
 if(!readFileSync(path.join(publicRoot,'content/catalog.json')).equals(catalog)||[...original].some(([owner,bytes])=>!readFileSync(path.join(publicRoot,'content',owner,'manifest.json')).equals(bytes)))throw Error('Live owners/catalog changed during migration; reconcile and retry in a new work directory');
 mkdirSync(snapshot,{recursive:true});
 const activated:string[]=[];
 try{for(const owner of affected){const destination=path.join(publicRoot,'content',owner),backup=path.join(snapshot,owner);mkdirSync(path.dirname(backup),{recursive:true});renameSync(destination,backup);try{renameSync(path.join(stage,'content',owner),destination);}catch(error){renameSync(backup,destination);throw error;}activated.push(owner);}}
 catch(error){for(const owner of activated.reverse()){rmSync(path.join(publicRoot,'content',owner),{recursive:true});renameSync(path.join(snapshot,owner),path.join(publicRoot,'content',owner));}throw error;}
 report.activated=true;report.snapshot=snapshot;report.catalogSha256=sha(catalog);writeFileSync(path.join(workRoot,'activation.json'),json(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(migrateInstalledIsland(process.argv[2]?path.resolve(process.argv[2]):undefined,process.argv[3]?path.resolve(process.argv[3]):undefined),null,2));
