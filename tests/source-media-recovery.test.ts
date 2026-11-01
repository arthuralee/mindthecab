import{it,expect}from 'vitest';
import{mkdtempSync,writeFileSync,rmSync,symlinkSync}from 'node:fs';
import{tmpdir}from 'node:os';import path from 'node:path';
import{sha256}from '../tools/content/saved-inputs';
import{recoveredSourceMedia,type SourceMediaRecovery}from '../tools/bulk/source-media-recoveries';
it('requires an exact source mapping, exact saved bytes and a confined regular file',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'source-media-'));try{
  const src=Buffer.from('source'),png=Buffer.from('saved');writeFileSync(path.join(root,'saved.png'),png);const r:SourceMediaRecovery={sourcePath:'Railway/Object/mislabeled.bmp',sourceSha256:sha256(src),kind:'texture',savedRoot:root,name:'saved.png',sha256:sha256(png),bytes:png.length,evidence:'Reviewed decode'};
  expect(recoveredSourceMedia('other.bmp',src,[r])).toBeUndefined();expect(recoveredSourceMedia(r.sourcePath,src,[r])).toEqual(png);expect(()=>recoveredSourceMedia(r.sourcePath,Buffer.from('changed'),[r])).toThrow('Changed source');expect(()=>recoveredSourceMedia(r.sourcePath,src,[r,r])).toThrow('Ambiguous');
  writeFileSync(path.join(root,'saved.png'),'corrupt');expect(()=>recoveredSourceMedia(r.sourcePath,src,[r])).toThrow('Content hash mismatch');symlinkSync(path.join(root,'saved.png'),path.join(root,'linked.png'));expect(()=>recoveredSourceMedia(r.sourcePath,src,[{...r,name:'linked.png'}])).toThrow('Symlink');
 }finally{rmSync(root,{recursive:true,force:true});}
});
