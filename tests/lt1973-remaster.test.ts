import { describe,it,expect,vi } from 'vitest';
import fs, { mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync,cpSync,existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyCanonicalContent } from '../tools/content/verify';
import { buildLT1973Overlay,dialFace,activateLT1973Overlay,verifyLT1973Overlay,lt1973SourceRoot,type WideCabCandidate } from '../tools/lt1973-remaster/publish';
vi.mock('node:fs',async(importOriginal)=>{const actual=await importOriginal<typeof import('node:fs')>();return {...actual,writeFileSync:vi.fn(actual.writeFileSync)};});
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const root=path.resolve('public');
describe('LT1973 saved cab publisher',()=>{
 it('authors exact dial labels and no static needle',()=>{const svg=dialFace(100).toString();for(let n=0;n<=100;n+=10)expect(svg).toContain(`>${n}</text>`);expect(svg).toContain('km/h');expect(svg).not.toContain('needle');});
 it('retains operational semantics, owns every dependency, and inherits every source pairing',()=>{
  const dir=mkdtempSync(path.join(os.tmpdir(),'lt1973-candidate-'));let overlay:string|undefined;
  try{
   const sourceRoot=lt1973SourceRoot(root),source=JSON.parse(readFileSync(path.join(sourceRoot,'content/trains/lt1973/manifest.json'),'utf8')),v=source.variants['train-lt1973'];
   // Synthetic PNG header tests packaging/semantic behavior; never visual approval.
   const image=Buffer.alloc(24);Buffer.from('89504e470d0a1a0a','hex').copy(image);image.writeUInt32BE(2048,16);image.writeUInt32BE(1152,20);writeFileSync(path.join(dir,'cab.png'),image);
   const candidate:WideCabCandidate={schemaVersion:1,source:{manifestSha256:sha(readFileSync(path.join(sourceRoot,'content/trains/lt1973/manifest.json'))),panelSha256:sha(readFileSync(path.join(sourceRoot,v.panelUrl))),trainSha256:sha(readFileSync(path.join(sourceRoot,v.trainUrl)))},image:{name:'cab.png',sha256:sha(image),bytes:image.length,width:2048,height:1152},dial:{center:[1024,920],radius:105},doorLamp:{position:[450,920],size:[160,40]},sourcePanel:{resolution:2048,center:[1024,438],origin:[1024,438],bounds:{left:0,right:2048,top:0,bottom:1152}},reviewStatus:'awaiting-user-review',provenance:{testFixture:true}};
   writeFileSync(path.join(dir,'candidate.json'),JSON.stringify(candidate));const built=buildLT1973Overlay(root,dir);overlay=built.overlay;
   expect(built.report.reviewStatus).toBe('awaiting-user-review');
   for(const url of Object.values(built.manifest.variants['train-lt1973-remastered'].evidence))expect(url).toMatch(/^\/content\/trains\/lt1973-remastered\//);
   expect(built.report.compatiblePairings).toBeGreaterThanOrEqual(built.report.originalPairings);expect(built.report.originalPairings).toBe(3);
   const next=built.manifest.variants['train-lt1973-remastered'];const read=(url:string)=>JSON.parse(readFileSync(path.join(built.overlay,url),'utf8'));
   const original=JSON.parse(readFileSync(path.join(sourceRoot,v.trainUrl),'utf8')),train=read(next.trainUrl);train.definition.id=original.definition.id;train.definition.name=original.definition.name;expect(train).toEqual(original);
   const originalPanel=JSON.parse(readFileSync(path.join(sourceRoot,v.panelUrl),'utf8')),panel=read(next.panelUrl);
   for(const id of ['display-1','display-6'])expect(panel.cab.elements.find((e:any)=>e.id===id).subject).toEqual(originalPanel.cab.elements.find((e:any)=>e.id===id).subject);
   for(const asset of Object.values(next.assets) as any[]){expect(asset.url).toMatch(/^\/content\/trains\/lt1973-remastered\//);const sourceAsset=v.assets[asset.id];if(sourceAsset?.kind==='audio')expect(sha(readFileSync(path.join(built.overlay,asset.url)))).toBe(sha(readFileSync(path.join(sourceRoot,sourceAsset.url))));}
   expect(verifyLT1973Overlay(built).variants).toBe(1);
   const generated=next.assets['lt1973-wide-background'];expect(generated.sourcePath).toBe('Remaster/LT1973/wide-cab-v1/cab.png');expect(generated.sourceSha256).toBe(sha(image));
   const savedSnapshot=built.snapshot;built.snapshot={...savedSnapshot,'/content/catalog.json':'stale-concurrent-catalog'};expect(()=>activateLT1973Overlay(built,root)).toThrow(/Live content changed/);built.snapshot=savedSnapshot;
   const imagePath=path.join(built.overlay,generated.url),savedImage=readFileSync(imagePath);writeFileSync(imagePath,Buffer.from('corrupt saved asset'));expect(()=>activateLT1973Overlay(built,root)).toThrow(/hash mismatch/);writeFileSync(imagePath,savedImage);
   expect(built.catalog.trains.find(t=>t.id==='train-lt1973-remastered')?.remasterOfTrainIds).toEqual(['train-lt1973']);
   // Real successful activation against an independent, complete train-only library.
   const fixture=mkdtempSync(path.join(os.tmpdir(),'lt1973-activation-'));
   const backups:string[]=[];
   try{
    mkdirSync(path.join(fixture,'content/routes'),{recursive:true});mkdirSync(path.join(fixture,'content/trains'),{recursive:true});
    cpSync(path.join(sourceRoot,'content/trains/lt1973'),path.join(fixture,'content/trains/lt1973'),{recursive:true});
    const originalItem=JSON.parse(readFileSync(path.join(sourceRoot,'content/catalog.json'),'utf8')).trains.find((t:any)=>t.id==='train-lt1973')!,remasteredItem=built.catalog.trains.find(t=>t.id==='train-lt1973-remastered')!;
    const catalog={...built.catalog,routes:[],trains:[originalItem],launches:[]},catalogPath=path.join(fixture,'content/catalog.json');
    const originalCatalog=Buffer.from(JSON.stringify(catalog));writeFileSync(catalogPath,originalCatalog);
    const sourceManifest=readFileSync(path.join(fixture,'content/trains/lt1973/manifest.json'));
    const fixtureBuilt={...built,catalog:{...catalog,trains:[originalItem,remasteredItem]},snapshot:{'/content/trains/lt1973/manifest.json':sha(sourceManifest),'/content/catalog.json':sha(originalCatalog)}};
    const activated=activateLT1973Overlay(fixtureBuilt,fixture);backups.push(activated.backup);
    expect(readFileSync(path.join(fixture,'content/trains/lt1973-remastered/manifest.json'))).toEqual(readFileSync(path.join(built.overlay,'content/trains/lt1973-remastered/manifest.json')));
    expect(existsSync(path.join(fixture,'content/trains/lt1973-remastered.next'))).toBe(false);expect(verifyCanonicalContent(fixture).variants).toBe(2);
    expect(readFileSync(path.join(fixture,'content/trains/lt1973/manifest.json'))).toEqual(sourceManifest);
    expect(readFileSync(path.join(activated.backup,'catalog.json'))).toEqual(originalCatalog);
    // A catalog write failure after owner replacement must restore the previous owner and catalog.
    const delivered=readFileSync(path.join(fixture,'content/trains/lt1973-remastered/manifest.json')),deliveredCatalog=readFileSync(catalogPath);
    fixtureBuilt.snapshot={'/content/trains/lt1973/manifest.json':sha(sourceManifest),'/content/trains/lt1973-remastered/manifest.json':sha(delivered),'/content/catalog.json':sha(deliveredCatalog)} as typeof fixtureBuilt.snapshot;
    const realWrite=fs.writeFileSync;let failed=false;
    const spy=vi.mocked(writeFileSync).mockImplementation(((file:any,...args:any[])=>{if(file===catalogPath&&!failed){failed=true;throw Error('Injected catalog write failure');}return (realWrite as any)(file,...args);}) as typeof fs.writeFileSync);
    try{expect(()=>activateLT1973Overlay(fixtureBuilt,fixture)).toThrow(/Injected catalog write failure/);}finally{spy.mockImplementation(realWrite);}
    expect(failed).toBe(true);expect(readFileSync(catalogPath)).toEqual(deliveredCatalog);expect(readFileSync(path.join(fixture,'content/trains/lt1973-remastered/manifest.json'))).toEqual(delivered);expect(readFileSync(path.join(fixture,'content/trains/lt1973/manifest.json'))).toEqual(sourceManifest);
   }finally{rmSync(fixture,{recursive:true,force:true});for(const backup of backups)rmSync(backup,{recursive:true,force:true});}
   // A taller outpainted canvas preserves original lower artwork through width-bottom cropping.
   image.writeUInt32BE(1672,16);image.writeUInt32BE(1254,20);writeFileSync(path.join(dir,'cab.png'),image);
   candidate.image={name:'cab.png',sha256:sha(image),bytes:image.length,width:1672,height:1254};candidate.fit='width-bottom';candidate.dial={center:[817,1003],radius:65};candidate.doorLamp={position:[425,1116],size:[155,28]};candidate.sourcePanel={resolution:1672,center:[836,663],origin:[836,663],bounds:{left:0,right:1672,top:0,bottom:1254}};
   writeFileSync(path.join(dir,'candidate.json'),JSON.stringify(candidate));const tall=buildLT1973Overlay(root,dir);
   try{const tallPanel=JSON.parse(readFileSync(path.join(tall.overlay,tall.manifest.variants['train-lt1973-remastered'].panelUrl),'utf8'));expect(tallPanel.cab.fit).toBe('width-bottom');expect(tallPanel.cab.viewport).toEqual({width:1672,height:1254});expect(tallPanel.cab.sourcePanel).toEqual(candidate.sourcePanel);expect(tallPanel.cab.elements.find((e:any)=>e.id==='display-1').position).toEqual([817,1003]);expect(verifyLT1973Overlay(tall).variants).toBe(1);}finally{rmSync(tall.overlay,{recursive:true,force:true});}
   writeFileSync(path.join(dir,'candidate.json'),JSON.stringify({...candidate,fit:'stretch'}));expect(()=>buildLT1973Overlay(root,dir)).toThrow(/Unsupported cab fit/);
   candidate.source.panelSha256='0'.repeat(64);writeFileSync(path.join(dir,'candidate.json'),JSON.stringify(candidate));expect(()=>buildLT1973Overlay(root,dir)).toThrow(/conflict/);
  }finally{rmSync(dir,{recursive:true,force:true});if(overlay)rmSync(overlay,{recursive:true,force:true});}
 });
});
