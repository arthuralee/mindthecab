import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import path from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';
import {recoverPreparedSourceCab} from '../tools/content/recoverSourceCab';
it('recovers a prepared cab from saved source assets while retaining train physics and audio',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'saved-source-cab-'));try{
 const family=path.join(root,'content/trains/a279');mkdirSync(family,{recursive:true});
 const put=(file:string,value:unknown)=>{const bytes=JSON.stringify(value);writeFileSync(path.join(family,file),bytes);return '/content/trains/a279/'+file;};
 const sourcePanel=put('source-panel.json',{schemaVersion:1,elements:[],animatedCab:{schemaVersion:1,parts:[{states:['body'],position:[0,0,0],rotations:[],state:'constant'}],limitations:[]}});
 const sourceTrain=put('source-train.json',{cockpit:{xMeters:1.03,yMeters:2.2,zMeters:.62},car:{lengthMeters:22.5}});
 const targetPanel=put('target-panel.json',{schemaVersion:1,elements:[]});const targetTrain=put('target-train.json',{physics:'authored',audio:'retained'}),before=readFileSync(path.join(root,targetTrain),'utf8');
 put('manifest.json',{variants:{a279:{panelUrl:targetPanel,trainUrl:targetTrain,assets:{sound:{kind:'audio'}},presentation:{cabKind:'generic'}},'train-kwun-tong-line-a279-a262':{panelUrl:sourcePanel,trainUrl:sourceTrain,assets:{body:{kind:'mesh',dependencies:['texture']},texture:{kind:'texture',dependencies:[]}}}},files:[{url:targetPanel}]});
 expect(recoverPreparedSourceCab(root).parts).toBe(1);
 const manifest=JSON.parse(readFileSync(path.join(family,'manifest.json'),'utf8')),panelBytes=readFileSync(path.join(root,targetPanel));
 expect(manifest.variants.a279.assets.sound.kind).toBe('audio');expect(manifest.variants.a279.assets.texture.kind).toBe('texture');expect(manifest.variants.a279.presentation.cameraEye.zMeters).toBe(.62);
 expect(JSON.parse(panelBytes.toString()).animatedCab.driverEye.xMeters).toBe(1.03);
 expect(manifest.files[0].sha256).toBe(createHash('sha256').update(panelBytes).digest('hex'));expect(readFileSync(path.join(root,targetTrain),'utf8')).toBe(before);
 }finally{rmSync(root,{recursive:true,force:true})}
});
