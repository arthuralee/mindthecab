import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {buildIndependentRemaster,verifyIndependentRemaster,REMASTERED_LIBRARY_PREFIX,REMASTERED_LAUNCH_ID} from '../tools/library/remastered';
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'mtrsim-separate-'));
 const put=(url:string,value:unknown)=>{const file=path.join(root,url);mkdirSync(path.dirname(file),{recursive:true});const bytes=Buffer.from(JSON.stringify(value));writeFileSync(file,bytes);return bytes;};
 put('/content/island-line/manifest.json',{buildId:'original1',referenceCommit:'pinned-reference'});
 const base='/content/remastered/saved1/';
 const sources:Record<string,{value:unknown;kind:string}>={
  'source/service.json':{kind:'metadata',value:{id:'island-first-service',route:{id:'island-line'},scenario:{id:'island-first-service',routeId:'island-line',trainId:'a246'},trainUrl:base+'source/train.json',panelUrl:base+'source/panel.json',assets:{}}},
  'source/train.json':{kind:'metadata',value:{definition:{id:'a246',name:'A246'},sounds:{motor0:'Motor0.wav'}}},
  'source/panel.json':{kind:'metadata',value:{schemaVersion:1,elements:[]}},
  'approval.json':{kind:'metadata',value:{exportedCandidate:{status:'awaiting-runtime-and-user-review'}}},
  'station.gltf':{kind:'gltf',value:{asset:{version:'2.0'},buffers:[],images:[]}},
  'continuation.json':{kind:'metadata',value:{placements:[]}},
 };
 const resources=Object.fromEntries(Object.entries(sources).map(([id,s])=>{const bytes=put(base+id,s.value);return[id,{id,url:base+id,sha256:hash(bytes),bytes:bytes.length,kind:s.kind,dependencies:[]}];}));
 const delivery={schemaVersion:3,id:'old-remastered',buildId:'saved1',serviceUrl:base+'source/service.json',trainUrl:base+'source/train.json',resources,chunks:[{id:'remastered/station',startMeters:390,endMeters:870,resourceId:'station.gltf'}],originalChunks:[{id:'original/continuation',startMeters:870,endMeters:2350,resourceId:'continuation.json'}],cab:{resourceId:'station.gltf',bindings:{}},sampleBounds:{startMeters:390,endMeters:870,platformEndMeters:534},provenance:{sourceBuildId:'original1',tool:'saved',approvedStudy:'candidate',sourceHashes:{}}};
 put('/content/remastered/manifest.json',delivery);
 return {root,put,delivery};
}
describe('independent saved remastered route/train package',()=>{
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
 it('refuses changed source bytes before publishing an incomplete package',async()=>{
  const f=fixture();try{
   f.put('/content/remastered/saved1/source/train.json',{definition:{id:'changed'}});
   await expect(buildIndependentRemaster(f.root)).rejects.toThrow('Saved remaster hash mismatch');
   expect(existsSync(path.join(f.root,REMASTERED_LIBRARY_PREFIX,'manifest.json'))).toBe(false);
  }finally{rmSync(f.root,{recursive:true,force:true});}
 });
 it('reports the exact saved-package build sequence when input is absent',async()=>{
  const root=mkdtempSync(path.join(tmpdir(),'mtrsim-absent-'));try{await expect(buildIndependentRemaster(root)).rejects.toThrow('npm run build:remaster');}finally{rmSync(root,{recursive:true,force:true});}
 });
});
