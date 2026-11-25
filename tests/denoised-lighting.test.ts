import {it,expect,vi} from 'vitest';
vi.mock('../tools/f-remaster/surfaces',()=>({sharp:()=>{throw Error('Integrity verification needs no raster runtime');}}));
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {sha256} from '../tools/content/saved-inputs';
import {verifyDenoisedLighting} from '../tools/piccadilly-remaster/route-lighting';
it('binds a denoised derivative to the exact raw radiance, pixels and bake geometry',()=>{
 const work=mkdtempSync(path.join(tmpdir(),'denoised-lighting-')),source=path.join(work,'raw'),output=path.join(work,'filtered');mkdirSync(source);mkdirSync(output);
 const json=(v:unknown)=>Buffer.from(JSON.stringify(v)),report={chunks:[0],sourceConfigSha256:'f'.repeat(64)},reportBytes=json(report),mesh=json({size:2}),exr=Buffer.from('source-hdr'),raw=Buffer.alloc(12,50),filtered=Buffer.alloc(12,51),filteredExr=Buffer.from('filtered-hdr');
 const proof={sourceBakeReportSha256:sha256(reportBytes),mappings:[{chunk:0,size:2,sourceExrSha256:sha256(exr),sourceRgbSha256:sha256(raw),outputExrSha256:sha256(filteredExr),outputRgbSha256:sha256(filtered)}]};
 try{
  for(const[dir,files]of [[source,{'bake-report.json':reportBytes,'mesh-0.json':mesh,'diffuse-0.exr':exr,'diffuse-0.rgb':raw}],[output,{'bake-report.json':json({...report,denoising:proof}),'denoising.json':json(proof),'mesh-0.json':mesh,'diffuse-0.exr':filteredExr,'diffuse-0.rgb':filtered}]]as [string,Record<string,Buffer>][])
   for(const[name,bytes]of Object.entries(files))writeFileSync(path.join(dir,name),bytes);
  expect(verifyDenoisedLighting(source,output)).toEqual(proof);
  writeFileSync(path.join(output,'mesh-0.json'),json({size:2,changedUVs:true}));expect(()=>verifyDenoisedLighting(source,output)).toThrow('Changed bake UVs/geometry');
  writeFileSync(path.join(output,'mesh-0.json'),mesh);writeFileSync(path.join(source,'diffuse-0.exr'),'other HDR');expect(()=>verifyDenoisedLighting(source,output)).toThrow('Changed raw HDR bake');
 }finally{rmSync(work,{recursive:true,force:true});}
});
