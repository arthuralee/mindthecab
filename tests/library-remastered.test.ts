import {publishSavedIslandRemaster} from '../tools/remaster/publish';
import {resolveLibraryLaunch, type ContentLibrary} from '../src/content/library';
import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {buildIndependentRemaster,verifyIndependentRemaster,REMASTERED_LIBRARY_PREFIX,REMASTERED_LAUNCH_ID} from '../tools/library/remastered';
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const cabBindings=Object.fromEntries(['speedNeedle','brakeNeedle','reservoirNeedle','handle','doorsMaterial','emergencyMaterial','leftFrame','rightFrame'].map(key=>[key,key]));
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'mindthecab-separate-'));
 const put=(url:string,value:unknown)=>{const file=path.join(root,url);mkdirSync(path.dirname(file),{recursive:true});const bytes=Buffer.from(JSON.stringify(value));writeFileSync(file,bytes);return bytes;};
 put('/content/island-line/manifest.json',{buildId:'original1',referenceCommit:'pinned-reference'});
 const base='/content/remastered/saved1/';
 const sources:Record<string,{value:unknown;kind:string}>={
  'source/service.json':{kind:'metadata',value:{id:'island-first-service',route:{id:'island-line'},scenario:{id:'island-first-service',routeId:'island-line',trainId:'a246'},trainUrl:base+'source/train.json',panelUrl:base+'source/panel.json',assets:{},placements:[],serviceStops:[{positionMeters:445}],geometry:[]}},
  'source/train.json':{kind:'metadata',value:{definition:{id:'a246',name:'A246'},sounds:{}}},
  'source/panel.json':{kind:'metadata',value:{schemaVersion:1,elements:[]}},
  'approval.json':{kind:'metadata',value:{exportedCandidate:{status:'awaiting-runtime-and-user-review'}}},
  'station.gltf':{kind:'gltf',value:{asset:{version:'2.0'},buffers:[],images:[],nodes:Object.keys(cabBindings).filter(name=>!name.endsWith('Material')).map(name=>({name})),materials:['doorsMaterial','emergencyMaterial'].map(name=>({name}))}},
  'continuation.json':{kind:'metadata',value:{placements:[]}},
 };
 const resources=Object.fromEntries(Object.entries(sources).map(([id,s])=>{const bytes=put(base+id,s.value);return[id,{id,url:base+id,sha256:hash(bytes),bytes:bytes.length,kind:s.kind,dependencies:[]}];}));
 const delivery={schemaVersion:3,id:'old-remastered',buildId:'saved1',serviceUrl:base+'source/service.json',trainUrl:base+'source/train.json',resources,chunks:[{id:'remastered/station',startMeters:390,endMeters:870,resourceId:'station.gltf'}],originalChunks:[{id:'original/continuation',startMeters:870,endMeters:2350,resourceId:'continuation.json'}],cab:{resourceId:'station.gltf',bindings:cabBindings},worldBindings:{platformDoors:[],stations:[{id:'s',name:'Station',startMeters:390,endMeters:870,stopMeters:445,side:-1}]},sampleBounds:{startMeters:390,endMeters:870,platformEndMeters:534},provenance:{sourceBuildId:'original1',tool:'saved',approvedStudy:'candidate',sourceHashes:{}}};
 put('/content/remastered/manifest.json',delivery);
 return {root,put,delivery};
}
describe('independent saved remastered route/train package',()=>{
 it('publishes and registers the separate saved remaster without changing original content', async()=>{
  const f=fixture();try{
   const originalService=f.put('/content/island-line/service.json',{id:'original-service',untouched:true,route:{id:'island-line'},scenario:{id:'original',routeId:'island-line',trainId:'a246'},assets:{},serviceStops:[],panelUrl:'/content/island-line/panel.json'});
   f.put('/content/island-line/panel.json',{schemaVersion:1,elements:[]});
   f.put('/content/island-line/train.json',{definition:{id:'a246'},sounds:{}});
   f.put('/content/island-line/manifest.json',{schemaVersion:2,id:'original',buildId:'original1',referenceCommit:'pinned-reference',serviceUrl:'/content/island-line/service.json',trainUrl:'/content/island-line/train.json',files:[],sources:[]});
   const originalManifest=readFileSync(path.join(f.root,'content/island-line/manifest.json'));
   const existing:ContentLibrary={schemaVersion:1,defaultLaunchId:'original',routes:[{id:'island-line',title:'Original Island',availability:'supported',sourcePath:'original'}],trains:[{id:'a246',title:'Original A246',availability:'supported',sourcePath:'original'}],launches:[{id:'original',title:'Original',routeId:'island-line',trainId:'a246',manifestUrl:'/content/island-line/manifest.json',description:'Original'}]};
   f.put('/content/library/catalog.json',existing);
   const first=await publishSavedIslandRemaster(f.root);
   expect(first.catalog.defaultLaunchId).toBe('original');
   expect(first.catalog.routes.find(route=>route.id==='island-line')).toMatchObject(existing.routes[0]);
   expect(first.catalog.launches.find(launch=>launch.id==='original')).toMatchObject({id:'original',routeId:'island-line',trainId:'a246-remastered',routeManifestUrl:'/content/routes/island-line/manifest.json'});
   expect(resolveLibraryLaunch(first.catalog,REMASTERED_LAUNCH_ID)).toMatchObject({routeId:'island-line-remastered',trainId:'a246-remastered'});
   expect(readFileSync(path.join(f.root,'content/island-line/manifest.json'))).toEqual(originalManifest);
   expect(readFileSync(path.join(f.root,'content/island-line/service.json'))).toEqual(originalService);
   const second=await publishSavedIslandRemaster(f.root);expect(second).toEqual(first);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('verifies input hashes, rewrites identities and relocates all delivery and continuation resources',async()=>{
  const f=fixture();try{
   const manifest=await buildIndependentRemaster(f.root);
   const checked=verifyIndependentRemaster(f.root);
   expect(manifest.id).toBe(REMASTERED_LAUNCH_ID);expect(manifest.referenceCommit).toBe('pinned-reference');
   expect(checked.service.route.id).toBe('island-line-remastered');expect(checked.train.definition.id).toBe('a246-remastered');
   expect(checked.delivery.originalChunks[0].startMeters).toBe(870);
   expect(manifest.files.every(file=>file.url.startsWith(REMASTERED_LIBRARY_PREFIX))).toBe(true);
   expect(checked.delivery.resources['approval.json']).toBeTruthy();
   expect(readFileSync(path.join(f.root,checked.delivery.resources['approval.json'].url),'utf8')).toContain('awaiting-runtime-and-user-review');
   const repeat=await buildIndependentRemaster(f.root);expect(repeat).toEqual(manifest);
   const oldFiles=manifest.files.map(file=>({url:file.url,bytes:readFileSync(path.join(f.root,file.url))}));
   f.delivery.provenance.approvedStudy='second saved metadata revision';f.put('/content/remastered/manifest.json',f.delivery);
   const changed=await buildIndependentRemaster(f.root);expect(changed.buildId).not.toBe(manifest.buildId);
   for(const old of oldFiles)expect(readFileSync(path.join(f.root,old.url))).toEqual(old.bytes);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('rejects a hash-valid saved delivery for a different source identity',async()=>{
  const f=fixture();try{
   const bytes=f.put('/content/remastered/saved1/source/train.json',{definition:{id:'other-train'}});
   Object.assign(f.delivery.resources['source/train.json'],{bytes:bytes.length,sha256:hash(bytes)});
   f.put('/content/remastered/manifest.json',f.delivery);
   await expect(buildIndependentRemaster(f.root)).rejects.toThrow('requires source train a246');
   expect(existsSync(path.join(f.root,REMASTERED_LIBRARY_PREFIX,'manifest.json'))).toBe(false);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('refuses changed source bytes before publishing an incomplete package',async()=>{
  const f=fixture();try{
   f.put('/content/remastered/saved1/source/train.json',{definition:{id:'changed'}});
   await expect(buildIndependentRemaster(f.root)).rejects.toThrow('Saved remaster hash mismatch');
   expect(existsSync(path.join(f.root,REMASTERED_LIBRARY_PREFIX,'manifest.json'))).toBe(false);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('reports the exact saved-package build sequence when input is absent',async()=>{
  const root=mkdtempSync(path.join(tmpdir(),'mindthecab-absent-'));try{await expect(buildIndependentRemaster(root)).rejects.toThrow('npm run build:remaster');}finally{rmSync(root,{recursive:true,force:true});}
 });
});
