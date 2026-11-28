import { describe,it,expect } from 'vitest';
import { mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { ContentManifest,ImportedService } from '../src/content/imported';
import type { SavedDeliveryManifest } from '../src/content/delivery';
import type { ImportedTrain } from '../src/import/train';
import {verifyCanonicalContent} from '../tools/content/verify';
import { exportCanonicalPair } from '../tools/content/package';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'mindthecab-owners-'));
 const files:ContentManifest['files']=[];
 const put=(url:string,value:unknown)=>{const bytes=typeof value==='string'?Buffer.from(value):Buffer.from(JSON.stringify(value));const file=path.join(root,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);files.push({url,sha256:sha(bytes),bytes:bytes.length});};
 put('/content/old/mesh.gltf',{asset:{version:'2.0'},buffers:[{uri:'mesh.bin'}],images:[{uri:'texture.png'}]});put('/content/old/mesh.bin','geometry');put('/content/old/texture.png','pixels');put('/content/old/train.wav','audio');
 const service={schemaVersion:2,id:'source-pair',title:'Source',route:{id:'original'},scenario:{id:'source-pair',routeId:'original',trainId:'source-train'},serviceStops:[],geometry:[],placements:[],assets:{mesh:{id:'mesh',url:'/content/old/mesh.gltf',sourcePath:'Routes/Scenery',kind:'mesh',bytes:1,sourceSha256:'source',dependencies:[]},audio:{id:'audio',url:'/content/old/train.wav',sourcePath:'Trains/Source/Motor.wav',kind:'audio',bytes:5,sourceSha256:'source',dependencies:[]}},announcements:[],markers:[],trainUrl:'/content/old/train.json',report:{}} as unknown as ImportedService;
 const train={definition:{id:'source-train'}, sounds:{}} as ImportedTrain;
 const manifest={schemaVersion:2,id:'source',buildId:'source',serviceUrl:'/content/old/service.json',trainUrl:'/content/old/train.json',files,sources:[],referenceCommit:'pinned'} as ContentManifest;
 return {root,input:{publicRoot:root,routeId:'original',trainId:'source-train',manifest,service,train,panel:{elements:[]}}};
}
describe('self-contained owner packages',()=>{
 it('copies each dependency into its owner and leaves originals unchanged',()=>{
  const f=fixture();try{
   const original=readFileSync(path.join(f.root,'content/old/mesh.gltf'));
   const exported=exportCanonicalPair(f.input);
   const route=JSON.parse(readFileSync(path.join(f.root,exported.routeManifestUrl),'utf8'));
   const train=JSON.parse(readFileSync(path.join(f.root,exported.trainManifestUrl),'utf8'));
   expect(route.files.every((file:{url:string})=>file.url.startsWith('/content/routes/original/'))).toBe(true);
   expect(train.files.every((file:{url:string})=>file.url.startsWith('/content/trains/source-train/'))).toBe(true);
   const service=JSON.parse(readFileSync(path.join(f.root,route.serviceUrl),'utf8'));
   expect(Object.keys(service.assets)).toEqual(['mesh']);expect(Object.keys(train.assets)).toEqual(['audio']);
   expect(service.scenario.trainId).toBe('');expect(exported.scenarioOverride.scenario.trainId).toBe('source-train');
   const mesh=JSON.parse(readFileSync(path.join(f.root,service.assets.mesh.url),'utf8'));
   for(const url of [mesh.buffers[0].uri,mesh.images[0].uri])expect(url).toMatch(/^\/content\/routes\/original\//);
   for(const owner of [route,train])for(const file of owner.files){const bytes=readFileSync(path.join(f.root,file.url));expect(sha(bytes)).toBe(file.sha256);expect(bytes.length).toBe(file.bytes);}
   expect(readFileSync(path.join(f.root,'content/old/mesh.gltf'))).toEqual(original);
   expect(exportCanonicalPair(f.input)).toEqual(exported);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('splits remaster scenery and cab resource IDs into separate owner closures',()=>{
  const f=fixture();try{
   const pin=f.input.manifest.files.find(file=>file.url.endsWith('mesh.gltf'))!;
   const delivery={schemaVersion:3,id:'saved',buildId:'saved',serviceUrl:'unused',trainUrl:'unused',resources:{mesh:{...pin,id:'mesh',kind:'gltf',dependencies:[]}},chunks:[{id:'scenery',startMeters:0,endMeters:20,resourceId:'mesh'}],originalChunks:[],cab:{resourceId:'mesh',bindings:{}},sampleBounds:{startMeters:0,endMeters:20,platformEndMeters:10},provenance:{sourceBuildId:'original',tool:'saved',approvedStudy:'candidate',sourceHashes:{}}} as SavedDeliveryManifest;
   const exported=exportCanonicalPair({...f.input,delivery});
   const route=JSON.parse(readFileSync(path.join(f.root,exported.routeManifestUrl),'utf8'));
   const train=JSON.parse(readFileSync(path.join(f.root,exported.trainManifestUrl),'utf8'));
   const scenery=JSON.parse(readFileSync(path.join(f.root,route.deliveryManifestUrl),'utf8'));
   const cab=JSON.parse(readFileSync(path.join(f.root,train.cabDeliveryManifestUrl),'utf8'));
   expect(scenery.chunks[0].resourceId).toBe('route/mesh');expect(cab.cab.resourceId).toBe('train/mesh');
   expect(scenery.resources['route/mesh'].url).toMatch(/^\/content\/routes\/original\//);
   expect(cab.resources['train/mesh'].url).toMatch(/^\/content\/trains\/source-train\//);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('verifies catalog train owners without launches and ignores unrelated owner directories',()=>{
  const f=fixture();try{
   const exported=exportCanonicalPair(f.input);
   const ownerPath=path.join(f.root,exported.trainManifestUrl);
   const owner=JSON.parse(readFileSync(ownerPath,'utf8'));
   const {trainUrl,panelUrl,assets,...base}=owner;
   writeFileSync(ownerPath,JSON.stringify({...base,schemaVersion:2,baseFamilyId:owner.id,edition:'original',variants:{[owner.id]:{id:owner.id,trainUrl,panelUrl,assets}}}));
   writeFileSync(path.join(f.root,'content/catalog.json'),JSON.stringify({schemaVersion:1,defaultLaunchId:'',routes:[],trains:[{id:'source-train',title:'Standalone',manifestUrl:exported.trainManifestUrl,availability:'supported',sourcePath:'Trains/Source'}],launches:[]}));
   expect(verifyCanonicalContent(f.root)).toMatchObject({launches:0,packages:1});
   writeFileSync(path.join(f.root,trainUrl),'changed');
   expect(()=>verifyCanonicalContent(f.root)).toThrow('Owner package hash mismatch');
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('dry runs validate inputs without writing owner trees',()=>{
  const f=fixture();try{exportCanonicalPair({...f.input,dryRun:true});expect(existsSync(path.join(f.root,'content/routes'))).toBe(false);expect(existsSync(path.join(f.root,'content/trains'))).toBe(false);}finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('rejects changed pinned dependency bytes',()=>{
  const f=fixture();try{writeFileSync(path.join(f.root,'content/old/mesh.bin'),'changed');expect(()=>exportCanonicalPair(f.input)).toThrow('Source package hash mismatch');expect(existsSync(path.join(f.root,'content/routes'))).toBe(false);}finally{rmSync(f.root,{recursive:true,force:true});}
 });
});
