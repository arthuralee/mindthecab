import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {standardizeIslandOwners} from '../tools/remaster/standardize';
import {prepareLoopWav} from '../tools/remaster/prepareAudio';
import {clipSourceMesh} from '../tools/remaster/clipMesh';
import {readAccessor} from '../tools/remaster/islandSource';
import {islandCabControls,islandAudioEnvironment} from '../tools/remaster/islandPresentation';
import {savedCabControlValue} from '../src/client/savedCabControls';
import {artCabReadings,artCabNeedleRadians} from '../tools/remaster/islandCabReadings';
import {validateScenery} from '../src/content/scenery';
import {validateAudioEnvironment} from '../src/content/audio';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function wav(){const bytes=Buffer.alloc(44+1000*2);bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(48000,24);bytes.writeUInt32LE(96000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(2000,40);for(let i=0;i<1000;i++)bytes.writeInt16LE(i*30-15000,44+i*2);return bytes;}
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'shared-route-migration-'));
 const owner=(kind:string,id:string)=>{const prefix=`/content/${kind}/${id}/`,m:any={schemaVersion:2,kind:kind==='routes'?'route':'train',id,buildId:'before',files:[],variants:{[id]:{id}}};
 const put=(name:string,value:any)=>{const url=prefix+name,bytes=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);m.files.push({url,sha256:sha(bytes),bytes:bytes.length});return url;};
 const finish=()=>{mkdirSync(path.join(root,prefix),{recursive:true});writeFileSync(path.join(root,prefix,'manifest.json'),JSON.stringify(m));};return{m,v:m.variants[id],put,finish};};
 const route=owner('routes','island-line-remastered'),train=owner('trains','a246-remastered');
 const bindings=Object.fromEntries(['speedNeedle','brakeNeedle','reservoirNeedle','handle','doorsMaterial','emergencyMaterial','leftFrame','rightFrame'].map(key=>[key,key]));
 const mesh=route.put('scene.gltf',{asset:{version:'2.0'},nodes:[{name:'left'},{name:'right'}],meshes:[]});
 const service={schemaVersion:2,route:{id:'island-line-remastered'},scenario:{trainId:'a246-remastered',startPositionMeters:445},serviceStops:[{positionMeters:445}],geometry:[],placements:[],assets:{},announcements:[]};
 route.v.serviceUrl=route.put('service.json',service);
 route.v.deliveryManifestUrl=route.put('delivery.json',{chunks:[{id:'remastered/station',startMeters:200,endMeters:700,resourceId:'scene'}],resources:{scene:{url:mesh,bytes:route.m.files[0].bytes,sha256:route.m.files[0].sha256}},worldBindings:{stations:[{id:'station',name:'Station',startMeters:200,endMeters:500,stopMeters:445,side:-1}],platformDoors:[{leftNode:'left',rightNode:'right',slideVector:[0,0,1],travelMeters:1.38,stopMeters:445}]}});
 const audio=train.put('source.wav',wav());train.v.assets={motor:{id:'motor',kind:'audio',sourcePath:'Trains/motor.wav',url:audio,bytes:wav().length}};
 const definition={definition:{id:'a246-remastered',massKg:120000},sounds:{motor0:'motor.wav'}};train.v.trainUrl=train.put('train.json',definition);
 const cabModel=train.put('cab.gltf',{nodes:Object.keys(bindings).filter(name=>!name.endsWith('Material')).map(name=>({name})),materials:['doorsMaterial','emergencyMaterial'].map(name=>({name}))});const cabPin=train.m.files.find((pin:any)=>pin.url===cabModel);
 train.v.cabDeliveryManifestUrl=train.put('cab.json',{schemaVersion:3,cab:{bindings,resourceId:'cab'},resources:{cab:{url:cabModel,sha256:cabPin.sha256,bytes:cabPin.bytes}}});
 route.finish();train.finish();return{root,route,train,service,definition,read:(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8'))};
}
describe('offline migration to standard route and train assets',()=>{
 it('preserves operations and saved scene bytes, prepares WAVs once and emits independent bindings',()=>{
  const f=fixture();try{const sceneBefore=readFileSync(path.join(f.root,'content/routes/island-line-remastered/scene.gltf'));const result=standardizeIslandOwners(f.root);
   const r=f.read('/content/routes/island-line-remastered/manifest.json').variants['island-line-remastered'],t=f.read('/content/trains/a246-remastered/manifest.json').variants['a246-remastered'];
   const s=f.read(r.serviceUrl),definition=f.read(t.trainUrl);
   expect(r.deliveryManifestUrl).toBeUndefined();expect(s.route).toEqual(f.service.route);expect(s.scenario).toEqual(f.service.scenario);expect(s.serviceStops).toEqual(f.service.serviceStops);expect(s.geometry).toEqual(f.service.geometry);expect(s.announcements).toEqual(f.service.announcements);
   expect(s.placements).toHaveLength(1);expect(s.platformDoors[0].placementId).toBe(s.placements[0].id);expect(readFileSync(path.join(f.root,s.assets[s.placements[0].assetId].url))).toEqual(sceneBefore);
   expect(definition.definition).toEqual(f.definition.definition);expect(definition.playback.outputGain).toBe(.6);expect(f.read(t.cabDeliveryManifestUrl).cab.controls).toHaveLength(8);expect(result.loops).toHaveLength(1);expect(t.assets.motor.url).not.toBe(f.train.v.assets.motor.url);expect(readFileSync(path.join(f.root,t.assets.motor.url))).toEqual(Buffer.from(prepareLoopWav(wav())));
   validateScenery(s.scenery);validateAudioEnvironment(s.audioEnvironment);
   const manifests=['routes/island-line-remastered','trains/a246-remastered'].map(owner=>readFileSync(path.join(f.root,'content',owner,'manifest.json')));
   expect(standardizeIslandOwners(f.root).alreadyStandard).toBe(true);expect(['routes/island-line-remastered','trains/a246-remastered'].map(owner=>readFileSync(path.join(f.root,'content',owner,'manifest.json')))).toEqual(manifests);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('rejects changed saved bytes before migration',()=>{const f=fixture();try{writeFileSync(path.join(f.root,'content/routes/island-line-remastered/scene.gltf'),'changed');expect(()=>standardizeIslandOwners(f.root)).toThrow('Changed saved input');}finally{rmSync(f.root,{recursive:true,force:true});}});
 it('rejects missing source door nodes instead of silently losing animation',()=>{const f=fixture();try{const file=f.route.v.deliveryManifestUrl,d=f.read(file);d.worldBindings.platformDoors[0].leftNode='missing';const bytes=Buffer.from(JSON.stringify(d));writeFileSync(path.join(f.root,file),bytes);const manifest=f.read('/content/routes/island-line-remastered/manifest.json');Object.assign(manifest.files.find((pin:any)=>pin.url===file),{sha256:sha(bytes),bytes:bytes.length});writeFileSync(path.join(f.root,'content/routes/island-line-remastered/manifest.json'),JSON.stringify(manifest));expect(()=>standardizeIslandOwners(f.root)).toThrow('Missing or ambiguous door pair');}finally{rmSync(f.root,{recursive:true,force:true});}});
 it('retains exact source instrument sweeps and controller detents as declarative controls',()=>{
  const controls=islandCabControls({speedNeedle:'speed',brakeNeedle:'bc',reservoirNeedle:'mr',handle:'handle'});
  for(const speedMps of [0,20,40])for(const brakeNotch of [0,1,3])for(const emergencyBrake of [false,true]){
   const state={speedMps,brakeNotch,powerNotch:2,emergencyBrake,doorsOpen:false,brakeCylinderPressurePa:320000,mainReservoirPressurePa:780000},reading=artCabReadings(state);
   expect(savedCabControlValue(controls[0],state)).toBeCloseTo(-artCabNeedleRadians(reading.speedKmh,120),12);
   expect(savedCabControlValue(controls[1],state)).toBeCloseTo(-artCabNeedleRadians(reading.brakeCylinderKpa,1000),12);
   expect(savedCabControlValue(controls[3],state)).toBeCloseTo(-reading.handleRadians,12);
  }
 });
 it('validates finite route profiles and ordered acoustic frames',()=>{expect(()=>validateAudioEnvironment({...islandAudioEnvironment,keyframes:[...islandAudioEnvironment.keyframes].reverse()})).toThrow('range');});
});
it('bakes boundary clipping into triangles while retaining interpolated UVs and material identity',()=>{
 const arrays=[new Float32Array([-1,0,0,1,0,0,-1,2,0]),new Float32Array([0,0,1,0,0,1,0,0,1]),new Float32Array([0,0,1,0,0,1]),new Uint32Array([0,1,2])];
 const buffers=arrays.map(array=>new Uint8Array(array.buffer));const g:any={buffers:buffers.map(b=>({byteLength:b.length})),bufferViews:buffers.map((b,i)=>({buffer:i,byteLength:b.length})),accessors:[{bufferView:0,count:3,type:'VEC3',componentType:5126},{bufferView:1,count:3,type:'VEC3',componentType:5126},{bufferView:2,count:3,type:'VEC2',componentType:5126},{bufferView:3,count:3,type:'SCALAR',componentType:5125}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:4}]}]};
 const clipped=clipSourceMesh(g,buffers,point=>point[0]);expect(clipped.changed).toBe(true);expect(clipped.empty).toBe(false);const primitive=clipped.gltf.meshes[0].primitives[0];expect(primitive.material).toBe(4);const p=readAccessor(clipped.gltf,[clipped.bytes],primitive.attributes.POSITION),uv=readAccessor(clipped.gltf,[clipped.bytes],primitive.attributes.TEXCOORD_0);expect(p.filter((_,i)=>i%3===0).every(x=>x<=0)).toBe(true);expect(uv).toContain(.5);expect(readAccessor(clipped.gltf,[clipped.bytes],primitive.indices)).toHaveLength(6);
});
