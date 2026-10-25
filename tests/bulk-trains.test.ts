import {encodePng} from '../src/import/image';
import {decodePng} from '../src/import/png';
import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {discoverTrainVariants,convertAllTrains,hash} from '../tools/bulk/trains';
const dat=`OPENBVE
#HANDLE
1
2
4
0
#CAR
41
12
41
0
22.9
1
#PERFORMANCE
3.6
0.3
#BRAKE
1
0
0
#PRESSURE
440
480
690
780
#DELAY
0
0
0
0
#MOVE
100
100
100
100
200
200
#DEVICE
0
0
0
0
0
0
0
0
#ACCELERATION
3.6,3.6,20,40,1
3.6,3.6,20,40,1
#MOTOR_P1
-1,100,128
#MOTOR_P2
-1,100,128
#MOTOR_B1
-1,100,128
#MOTOR_B2
-1,100,128
`;
describe('standalone bulk trains',()=>{
 it('keeps embedded variants distinct, preserves SI mass and source units, and produces deterministic hashes',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'bulk-train-'));try{
 const folder=path.join(root,'library/Trains/R46 2014 (4 Car)');mkdirSync(path.join(folder,'Car Lengths/8 Car Set'),{recursive:true});writeFileSync(path.join(folder,'train.dat'),dat);writeFileSync(path.join(folder,'extensions.cfg'),'[Car0]\nLength=3.5\n');writeFileSync(path.join(folder,'Car Lengths/8 Car Set/train.dat'),dat.replace('\n12\n41\n','\n24\n41\n'));writeFileSync(path.join(folder,'ats.dll'),'DO NOT EXECUTE');
 writeFileSync(path.join(folder,'key.png'),encodePng({width:2,height:1,pixels:new Uint8Array([0,0,255,255,255,0,0,255])}));writeFileSync(path.join(folder,'body.csv'),'CreateMeshBuilder\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nAddFace2,0,1,2\nLoadTexture,key.png,night.png\nSetDecalTransparentColor,0,0,255');
 writeFileSync(path.join(folder,'panel.animated'),'[object]\nstates=body.csv\nposition=0,2,12\nrotatexfunction=-3.55+abs[speedometer]*0.14');
 const library=path.join(root,'library'),output=path.join(root,'out');const variants=discoverTrainVariants(library);expect(variants).toHaveLength(2);expect(variants.filter(v=>v.kind==='configuration-variant')).toHaveLength(1);
 const results=convertAllTrains({libraryRoot:library,outputRoot:output});expect(results.map(r=>r.status)).toEqual(['partial','partial']);expect(results.map(r=>r.physicalCarCount).sort()).toEqual([4,8]);expect(results.map(r=>r.massKg).sort()).toEqual([492000,984000]);
 expect(results.every(r=>r.diagnostics.filter(d=>d.includes('Source day/night pair body.csv: key.png / night.png')).length===1)).toBe(true);expect(results.every(r=>!r.diagnostics.some(d=>d.includes('Exterior conversion failed body.csv')))).toBe(true);
 const packaged=JSON.parse(readFileSync(path.join(output,results[0].id,'assets.json'),'utf8'));const textures=Object.values(packaged.assets).filter((a:any)=>a.kind==='texture') as any[];expect(textures).toHaveLength(2);expect(textures.map(a=>decodePng(readFileSync(path.join(output,results[0].id,a.url.split(results[0].id+'/')[1]))).pixels[3]).sort()).toEqual([0,255]);const mesh=Object.values(packaged.assets).find((a:any)=>a.kind==='mesh') as any;expect(JSON.parse(readFileSync(path.join(output,results[0].id,mesh.url.split(results[0].id+'/')[1]),'utf8')).materials[0].alphaMode).toBe('MASK');
 for(const result of results){const panel=JSON.parse(readFileSync(path.join(output,result.id,'panel.json'),'utf8'));const assets=JSON.parse(readFileSync(path.join(output,result.id,'assets.json'),'utf8')).assets;expect(panel.animatedCab.parts).toHaveLength(1);expect(assets[panel.animatedCab.parts[0].states[0]].kind).toBe('mesh');}
 const first=results.map(r=>hash(readFileSync(path.join(output,r.id,'manifest.json'))));convertAllTrains({libraryRoot:library,outputRoot:output});expect(results.map(r=>hash(readFileSync(path.join(output,r.id,'manifest.json'))))).toEqual(first);
 for(const r of results){const manifest=JSON.parse(readFileSync(path.join(output,r.id,'manifest.json'),'utf8'));expect(manifest.dependencyClosure.sourceFiles.some((s:any)=>s.path.endsWith('ats.dll'))).toBe(true);expect(r.diagnostics.some(d=>d.includes('not executed'))).toBe(true)}
 }finally{rmSync(root,{recursive:true,force:true})}
 });
 it('continues after an invalid train',()=>{const root=mkdtempSync(path.join(tmpdir(),'bulk-bad-train-'));try{for(const [name,value]of [['bad','invalid'],['good',dat]]){mkdirSync(path.join(root,'Trains',name),{recursive:true});writeFileSync(path.join(root,'Trains',name,'Train.dat'),value)}const r=convertAllTrains({libraryRoot:root,outputRoot:path.join(root,'out')});expect(r.map(x=>x.status)).toEqual(['failed','partial'])}finally{rmSync(root,{recursive:true,force:true})}});
});
