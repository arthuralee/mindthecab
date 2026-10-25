import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {encodePng} from '../src/import/image';
import {decodePng} from '../src/import/png';
import {refreshLegacyPanels} from '../tools/bulk/refresh-panels';
import {hasSourceCab} from '../src/import/legacyPanel';
describe('legacy source cab panel bindings',()=>{
 it('refreshes only referenced cab artwork with native blue transparency and valid saved pins',()=>{
  const temp=mkdtempSync(path.join(tmpdir(),'panel-refresh-'));
  try{
   const library=path.join(temp,'library'),converted=path.join(temp,'converted'),source=path.join(library,'Trains/Fixture'),output=path.join(converted,'trains/train-fixture');mkdirSync(source,{recursive:true});mkdirSync(output,{recursive:true});
   writeFileSync(path.join(source,'panel.cfg'),'[panel]\nBackground=panel\n[Speedometer]\nBackground=speed\nCover=missing');
   const image=encodePng({width:2,height:1,pixels:new Uint8Array([0,0,255,255,120,100,90,255])});writeFileSync(path.join(source,'panel.png'),image);writeFileSync(path.join(source,'speed.png'),image);
   writeFileSync(path.join(converted,'trains/index.json'),JSON.stringify({trains:[{id:'train-fixture',assetRoot:'Trains/Fixture',sourcePath:'Trains/Fixture/train.dat',manifestUrl:'converted:/trains/train-fixture/manifest.json',diagnostics:[]}]}));
   writeFileSync(path.join(output,'assets.json'),'{}');writeFileSync(path.join(output,'assets.json'),JSON.stringify({assets:{}}));writeFileSync(path.join(output,'manifest.json'),JSON.stringify({files:[],dependencyClosure:{assets:{}}}));
   expect(refreshLegacyPanels(library,converted)).toEqual({refreshed:1,encodedImages:1});
   const panel=JSON.parse(readFileSync(path.join(output,'panel.json'),'utf8')),assets=JSON.parse(readFileSync(path.join(output,'assets.json'),'utf8')).assets;expect(hasSourceCab(panel)).toBe(true);expect(panel.imageBindings.missing).toBeUndefined();
   const asset=assets[panel.imageBindings.panel],pixels=decodePng(readFileSync(path.join(output,asset.url.split('converted:/trains/train-fixture/')[1]))).pixels;expect(pixels[3]).toBe(0);expect(pixels[7]).toBe(255);
   const manifest=JSON.parse(readFileSync(path.join(output,'manifest.json'),'utf8'));for(const file of manifest.files){const bytes=readFileSync(path.join(output,file.url.split('converted:/trains/train-fixture/')[1]));expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);expect(bytes.length).toBe(file.bytes);}
  }finally{rmSync(temp,{recursive:true,force:true});}
 });
});

describe('runtime source cab eligibility',()=>{
 it('rejects an empty or stale bound panel before choosing the source renderer',()=>{
  expect(hasSourceCab({schemaVersion:1,elements:[]})).toBe(false);
  const panel={schemaVersion:1 as const,elements:[{type:'panel',properties:{background:'panel'}}],imageBindings:{panel:'art'}};
  expect(hasSourceCab(panel,{art:{kind:'texture'}})).toBe(true);
  expect(hasSourceCab(panel,{})).toBe(false);
  expect(hasSourceCab(panel,{art:{kind:'audio'}})).toBe(false);
 });
});
