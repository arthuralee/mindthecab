import {it,expect} from 'vitest';
import {mkdtempSync,readFileSync,cpSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {cloneSavedRoute} from '../tools/remaster/savedRouteCandidate';
import {stageRouteSibling} from '../tools/remaster/route-sibling';
import {sha256} from '../tools/content/saved-inputs';

function setup(){
 const work=mkdtempSync(path.join(tmpdir(),'saved-route-clone-')),root=path.join(work,'public');
 cpSync(path.resolve('fixtures/development'),root,{recursive:true});
 const file=path.join(root,'content/routes/harbour-test/manifest.json');
 const m=JSON.parse(readFileSync(file,'utf8')),url='/content/routes/harbour-test/INHERITED.json',bytes=Buffer.from(JSON.stringify({outputUrl:m.files.find((p:any)=>p.url.endsWith('.bin')).url}));
 writeFileSync(path.join(root,url),bytes);m.files.push({url,bytes:bytes.length,sha256:sha256(bytes)});m.variants['harbour-test'].evidence={'INHERITED.json':url};writeFileSync(file,JSON.stringify(m,null,2)+'\n');
 const plan={sourceFamily:'harbour-test',sourceVariant:'harbour-test',sourceManifestSha256:sha256(readFileSync(file)),targetFamily:'harbour-lighting',targetVariant:'harbour-lighting',title:'Harbour lighting study',description:'Saved appearance study; source operations and recordings retained.',catalog:{launchIdSuffix:'-lighting',launchTitleSuffix:' · Lighting study'}};
 return{work,root,file,plan};
}
it('makes a self-contained stageable current-source sibling with exact operations and recordings',()=>{
 const s=setup();try{
  const source=readFileSync(s.file),c=cloneSavedRoute(s.root,path.join(s.work,'candidate'),s.plan);
  expect(c.service.placements).toEqual(c.original.placements);expect(c.service.serviceStops).toEqual(c.original.serviceStops);
  const inherited=JSON.parse(c.read(c.manifest.variants[s.plan.targetVariant].evidence['INHERITED.json']).toString());
  expect(Buffer.from(inherited.provenance.originalBytesBase64,'base64')).toEqual(readFileSync(path.join(s.root,'content/routes/harbour-test/INHERITED.json')));
  for(const [id,a]of Object.entries(c.original.assets)as [string,any][]){
   expect(c.service.assets[id].url).toMatch(/^\/content\/routes\/harbour-lighting\//);
   if(a.kind==='audio')expect(c.read(c.service.assets[id].url)).toEqual(readFileSync(path.join(s.root,a.url)));
  }
  expect(stageRouteSibling(c.destination,path.join(s.work,'stage'),s.root)).toBeTruthy();
  expect(readFileSync(s.file)).toEqual(source);
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects changed source owners and dependencies before authoring can accept them',()=>{
 const s=setup();try{
  expect(()=>cloneSavedRoute(s.root,path.join(s.work,'wrong'),{...s.plan,sourceManifestSha256:'0'.repeat(64)})).toThrow('source owner changed');
  const m=JSON.parse(readFileSync(s.file,'utf8')),pin=m.files.find((p:any)=>p.url.endsWith('.bin'));
  writeFileSync(path.join(s.root,pin.url),Buffer.from('corrupt geometry'));
  expect(()=>cloneSavedRoute(s.root,path.join(s.work,'bad-dependency'),s.plan)).toThrow();
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
