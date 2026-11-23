import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {loadStaticProps} from '../tools/authored/static-props';
import {sha256} from '../tools/content/saved-inputs';
function bundle(){
 const root=mkdtempSync(path.join(tmpdir(),'static-props-'));mkdirSync(path.join(root,'sedan'));
 const file=(name:string,bytes:Buffer)=>{writeFileSync(path.join(root,name),bytes);return {name,bytes:bytes.length,sha256:sha256(bytes)};};
 const buffer=file('sedan/model.bin',Buffer.alloc(36)),document=file('sedan/model.gltf',Buffer.from(JSON.stringify({asset:{version:'2.0'},buffers:[{uri:'model.bin',byteLength:36}],scenes:[{nodes:[]}]}))),environment=file('overcast.env',Buffer.from('pinned reflection fixture')),credits=file('CREDITS.txt',Buffer.from('CC0 fixture'));
 const report={schemaVersion:1,models:[{id:'sedan',document:document.name,files:[buffer,document]}],environment,files:[buffer,document,environment,credits]},bytes=Buffer.from(JSON.stringify(report));writeFileSync(path.join(root,'prepared.json'),bytes);const policy={schemaVersion:1,preparedSha256:sha256(bytes),mix:['sedan']};
 return {root,report,policy,policyBytes:()=>Buffer.from(JSON.stringify(policy)),save:()=>{const b=Buffer.from(JSON.stringify(report));writeFileSync(path.join(root,'prepared.json'),b);policy.preparedSha256=sha256(b);}};
}
it('loads selected saved static prototypes with owned dependencies and exact pins',()=>{
 const b=bundle();try{const p=loadStaticProps(b.root,b.policyBytes());expect(p.policy.mix).toEqual(['sedan']);expect(p.read('sedan/model.bin')).toHaveLength(36);expect(p.report.models[0].document).toBe('sedan/model.gltf');}finally{rmSync(b.root,{recursive:true,force:true});}
});
it('refuses changed reports, missing selected prototypes and corrupt saved dependencies',()=>{
 const b=bundle();try{
  b.policy.preparedSha256='0'.repeat(64);expect(()=>loadStaticProps(b.root,b.policyBytes())).toThrow('Changed prepared');b.save();
  b.policy.mix=['missing'];expect(()=>loadStaticProps(b.root,b.policyBytes())).toThrow('selection');b.policy.mix=['sedan'];
  writeFileSync(path.join(b.root,'sedan/model.bin'),'corrupt');expect(()=>loadStaticProps(b.root,b.policyBytes())).toThrow('hash mismatch');
 }finally{rmSync(b.root,{recursive:true,force:true});}
});
it('rejects dependency traversal and symlinks rather than substituting a placeholder',()=>{
 const b=bundle();try{
  const model=path.join(b.root,'sedan/model.gltf'),g=JSON.parse(readFileSync(model,'utf8'));g.buffers[0].uri='../outside.bin';const bytes=Buffer.from(JSON.stringify(g));writeFileSync(model,bytes);const pin=b.report.files.find(p=>p.name==='sedan/model.gltf')!;pin.sha256=sha256(bytes);pin.bytes=bytes.length;b.save();expect(()=>loadStaticProps(b.root,b.policyBytes())).toThrow('Unsafe');
  rmSync(model);symlinkSync(path.join(b.root,'CREDITS.txt'),model);expect(()=>loadStaticProps(b.root,b.policyBytes())).toThrow('Symlink');
 }finally{rmSync(b.root,{recursive:true,force:true});}
});

it('validates a single-prop study override against the same pinned model set',()=>{
 const b=bundle();try{
  const policy={...b.policy,placementOverrides:{'parked-vehicle-7':'sedan'}};expect(loadStaticProps(b.root,Buffer.from(JSON.stringify(policy))).policy.placementOverrides['parked-vehicle-7']).toBe('sedan');
  policy.placementOverrides['parked-vehicle-7']='missing';expect(()=>loadStaticProps(b.root,Buffer.from(JSON.stringify(policy)))).toThrow('selection');
 }finally{rmSync(b.root,{recursive:true,force:true});}
});
