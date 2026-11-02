import {it,expect}from 'vitest';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync}from 'node:fs';
import {tmpdir}from 'node:os';
import path from 'node:path';
import {sharp}from '../tools/f-remaster/surfaces';
import {sha256}from '../tools/content/saved-inputs';
import {authorMaterial,authorRouteMaterials,materialCacheKey,archiveInheritedEvidence,type MaterialTreatment}from '../tools/remaster/author-route-materials';
import {stageRouteSibling}from '../tools/remaster/route-sibling';
it('reuses identical recipes across owner URLs and invalidates source, recipe and tool changes',()=>{
 const t:MaterialTreatment={sourceUrl:'/content/routes/a/x.png',sourceSha256:'a'.repeat(64),recipe:'concrete',color:[80,80,80],width:512,height:512,reason:'First owner'};
 expect(materialCacheKey({...t,sourceUrl:'/content/routes/b/y.png',reason:'Another owner'})).toBe(materialCacheKey(t));
 for(const change of [{sourceSha256:'b'.repeat(64)},{color:[81,80,80]as[number,number,number]},{preserveDarkPixels:16}])expect(materialCacheKey({...t,...change})).not.toBe(materialCacheKey(t));expect(materialCacheKey(t,'next-version')).not.toBe(materialCacheKey(t));
});
it('retains byte-recoverable ancestry without making old owner URLs runtime dependencies',()=>{
 const source=Buffer.from('{"output":"/content/routes/old/assets/old.gltf", "approval":"pending"}\n'),next=archiveInheritedEvidence(source,'/content/routes/new/'),v=JSON.parse(next.toString());
 expect(Buffer.from(v.provenance.originalBytesBase64,'base64')).toEqual(source);expect(v.provenance.inheritedEvidenceSha256).toBe(sha256(source));expect(v.provenance.document.output).toContain('/old/');expect(archiveInheritedEvidence(next,'/content/routes/new/')).toEqual(next);
});
it('retains the full alpha envelope and authored atlas borders when changing aspect ratio',async()=>{
 const rgba=Buffer.from([100,110,120,0,150,160,170,255,20,30,40,128,50,60,70,255]);const src=await sharp(rgba,{raw:{width:2,height:2,channels:4}}).png().toBuffer();
 const bytes=await authorMaterial(src,{sourceUrl:'x',sourceSha256:sha256(src),recipe:'concrete',color:[90,90,90],width:32,height:16,preserveBorders:.2,reason:'test'}),raw=await sharp(bytes).raw().toBuffer();
 expect([...raw.subarray(0,4)]).toEqual([100,110,120,0]);expect([...raw.subarray((15*32)*4,(15*32)*4+4)]).toEqual([20,30,40,128]);
 for(let y=0;y<16;y++)for(let x=0;x<32;x++)expect(raw[(y*32+x)*4+3]).toBe(rgba[(Math.floor(y/8)*2+Math.floor(x/16))*4+3]);
});
it('packages a source-bound independent sibling and blocks stale source/dependency evidence',async()=>{
 const temp=mkdtempSync(path.join(tmpdir(),'material-author-'));try{
  const root=path.join(temp,'live');cpSync('fixtures/development',root,{recursive:true});const file=path.join(root,'content/routes/harbour-test/manifest.json'),original=readFileSync(file),audit=path.join(temp,'audit.json');writeFileSync(audit,JSON.stringify({findings:[]}));
  const plan={schemaVersion:1,sourceFamily:'harbour-test',targetFamily:'harbour-test-remastered',sourceManifestSha256:sha256(original),title:'Fixture materials',description:'Test',limitations:'Test',dependencyPreflight:{file:audit,sha256:sha256(readFileSync(audit))},textures:[]},pf=path.join(temp,'plan.json');writeFileSync(pf,JSON.stringify(plan));
  const candidate=path.join(temp,'candidate');await authorRouteMaterials(root,pf,candidate);const stage=stageRouteSibling(candidate,path.join(temp,'stage'),root);expect(stage.verification.packages).toBe(3);expect(readFileSync(file)).toEqual(original);
  writeFileSync(file,Buffer.concat([original,Buffer.from('\n')]));await expect(authorRouteMaterials(root,pf,path.join(temp,'stale'))).rejects.toThrow('Changed source owner');writeFileSync(file,original);
  writeFileSync(audit,JSON.stringify({findings:[{routeId:'harbour-test',reconversionRequired:true}]}));plan.dependencyPreflight.sha256=sha256(readFileSync(audit));writeFileSync(pf,JSON.stringify(plan));await expect(authorRouteMaterials(root,pf,path.join(temp,'blocked'))).rejects.toThrow('Resolve source dependency blockers');
 }finally{rmSync(temp,{recursive:true,force:true});}
});
