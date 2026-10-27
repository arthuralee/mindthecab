import {expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {localRead,pinIndex,pinnedRead,savedName,sha256,validateControls} from '../tools/content/saved-inputs';
import type {SavedCabControl} from '../src/content/delivery';

it('rejects escaping paths, duplicate/malformed pins and changed saved bytes',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'saved-inputs-'));
 try{
  writeFileSync(path.join(root,'asset.bin'),'saved');
  const pin={bytes:5,sha256:sha256('saved')};
  expect(pinnedRead(root,'asset.bin',pin).toString()).toBe('saved');
  for(const name of ['../asset.bin','/asset.bin','https://outside/asset','a//b','a/./b','a%2fb','a\\b'])expect(()=>localRead(root,name)).toThrow('Unsafe');
  expect(()=>pinnedRead(root,'asset.bin',undefined)).toThrow('Unpinned');
  expect(()=>pinnedRead(root,'asset.bin',{...pin,sha256:'0'.repeat(64)})).toThrow('hash mismatch');
  expect(()=>pinIndex([{name:'asset.bin',...pin},{name:'asset.bin',...pin}],'name',savedName)).toThrow('Duplicate');
  expect(()=>pinIndex([{name:'asset.bin',...pin,bytes:-1}],'name',savedName)).toThrow('Invalid');
 }finally{rmSync(root,{recursive:true});}
});
it('refuses saved file, ancestor and root symlinks even when their bytes match',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'saved-links-'));
 try{
  mkdirSync(path.join(root,'real'));writeFileSync(path.join(root,'real/a.bin'),'saved');
  symlinkSync(path.join(root,'real/a.bin'),path.join(root,'file.bin'));
  symlinkSync(path.join(root,'real'),path.join(root,'alias'));
  expect(()=>localRead(root,'file.bin')).toThrow('Symlink');
  expect(()=>localRead(root,'alias/a.bin')).toThrow('Symlink');
  expect(()=>localRead(path.join(root,'alias'),'a.bin')).toThrow('Symlink');
 }finally{rmSync(root,{recursive:true});}
});
it('validates unique typed controls independently of a particular train publisher',()=>{
 const control:SavedCabControl={kind:'rotation',node:'controller',subject:{kind:'controller'},axis:'z',minimum:-3,maximum:3,initialRadians:-1,finalRadians:1};
 const gltf={nodes:[{name:'controller'}]};
 expect(()=>validateControls([control],gltf)).not.toThrow();
 for(const c of [{...control,subject:{kind:'invented'}},{...control,maximum:-3},{...control,node:'missing'}])expect(()=>validateControls([c as SavedCabControl],gltf)).toThrow();
 expect(()=>validateControls([control],{nodes:[...gltf.nodes,...gltf.nodes]})).toThrow('ambiguous');
 expect(()=>validateControls([control,control],gltf)).toThrow('ambiguous');
});
