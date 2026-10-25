import {it,expect} from 'vitest';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import path from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';
import {repairSourcePane} from '../tools/content/repairSourcePane';
import {KTRAIN_EMERGENCY_PANE_SHA256} from '../src/import/sourceImageRecovery';
const source='reference-content/library/Trains/Tseung Kwan O Line K-Train 25m (A301-302)/exterior/cab/em1.png';
it.skipIf(!existsSync(source))('repins only the scoped pane and alpha material while preserving existing tinted glass',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'source-pane-'));try{
 const stage=path.join(root,'stage'),library=path.join(root,'library'),converted=path.join(root,'converted');mkdirSync(path.join(converted,'trains'),{recursive:true});
 const sourceTarget=path.join(library,source.replace('reference-content/library/',''));mkdirSync(path.dirname(sourceTarget),{recursive:true});writeFileSync(sourceTarget,readFileSync(source));
 const prefix='/content/trains/tseung-kwan-o-k-train/',tex=prefix+'assets/old.png',mesh=prefix+'assets/old.gltf';
 const put=(url:string,b:string|Buffer)=>{mkdirSync(path.dirname(path.join(stage,url)),{recursive:true});writeFileSync(path.join(stage,url),b);};
 put(tex,readFileSync(source));put(mesh,JSON.stringify({images:[{uri:'old.png'},{uri:'glass.png'}],textures:[{source:0},{source:1}],materials:[{pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],baseColorTexture:{index:0}},alphaMode:'OPAQUE'},{pbrMetallicRoughness:{baseColorFactor:[1,1,1,30/255],baseColorTexture:{index:1}},alphaMode:'BLEND'}]}));
 const assets={pane:{id:'pane',kind:'texture',url:tex,sourcePath:'Trains/source/exterior/cab/em1.png',sourceSha256:KTRAIN_EMERGENCY_PANE_SHA256,bytes:readFileSync(source).length,dependencies:[]},cab:{id:'cab',kind:'mesh',url:mesh,sourcePath:'cab.csv',sourceSha256:'mesh',bytes:readFileSync(path.join(stage,mesh)).length,dependencies:['pane']}};
 put(prefix+'manifest.json',JSON.stringify({variants:{train:{assets}},files:[{url:tex},{url:mesh}]}));
 repairSourcePane(stage,converted,library,true);const manifest=JSON.parse(readFileSync(path.join(stage,prefix+'manifest.json'),'utf8')),a=manifest.variants.train.assets;
 expect(a.pane.url).not.toBe(tex);const gltf=JSON.parse(readFileSync(path.join(stage,a.cab.url),'utf8'));expect(gltf.materials[0].alphaMode).toBe('MASK');expect(gltf.materials[1].alphaMode).toBe('BLEND');expect(gltf.materials[1].pbrMetallicRoughness.baseColorFactor[3]).toBe(30/255);
 for(const pin of manifest.files)expect(pin.sha256).toBe(createHash('sha256').update(readFileSync(path.join(stage,pin.url))).digest('hex'));
 }finally{rmSync(root,{recursive:true,force:true});}
});
