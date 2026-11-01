import {encodePng} from '../src/import/image';
import {test,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {convertRoutes} from '../tools/bulk/routes';
test('bulk preserves full source chainage and assets despite unsupported route commands',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-route-'));
 try{
  const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
  writeFileSync(path.join(library,'Object','rail.b3d'),'[MeshBuilder]\nVertex 0,0,0\nVertex 1,0,0\nVertex 0,0,1\nFace 0,1,2');
  const source='[Object]\nRail(0)=rail.b3d\n[Railway]\n0 @station(Origin) @stop(0)\n2500 @station(Far) @stop(0)\n5000 @unsupported(1)\n5500 @announce(missing.wav)\n6000';
  writeFileSync(path.join(library,'route.rw'),source);
  writeFileSync(path.join(library,'broken.csv'),'With Track\n$Include(missing.csv)');
  const results=await convertRoutes({library,output,variants:[{id:'whole',sourceFile:'route.rw',railwayRoot:'.'},{id:'broken',sourceFile:'broken.csv',railwayRoot:'.'}]});
  const route=results.find(r=>r.id==='whole')!;expect(route.status).toBe('partial');expect(route.extent).toEqual({startMeters:0,endMeters:6000,lastStopMeters:2500});expect(route.playable).toBe(false);expect(route.assets.some(a=>a.kind==='mesh')).toBe(true);
  const normalized=JSON.parse(readFileSync(path.join(output,route.normalizedPath!),'utf8'));expect(normalized.normalized.geometry.at(-1).startMeters).toBe(5975);expect(normalized.normalized.serviceStops).toHaveLength(2);expect(normalized.normalized.pendingAnnouncements.map((a:any)=>a.positionMeters)).toContain(5500);expect(route.diagnostics.some(d=>d.code==='UNSUPPORTED_COMMAND'&&d.line===6)).toBe(true);
  const broken=results.find(r=>r.id==='broken')!;
  expect(broken.diagnostics[0]).toMatchObject({code:'ROUTE_CONVERSION_FAILED',message:expect.stringContaining('Missing source include')});
  expect(broken.normalizedPath).toBeUndefined(); // An unresolved include may contain operating data; never drop it into a playable route.
  const before=readdirSync(path.join(output,'assets','meshes'));await convertRoutes({library,output,variants:[{id:'again',sourceFile:'route.rw',railwayRoot:'.'}]});expect(readdirSync(path.join(output,'assets','meshes'))).toEqual(before);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('bulk omits malformed CSV expressions without guessing values or losing later route extent',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-tolerant-'));
 try{
 const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
 const source='With Track\n0,.Sta Origin;0.0000;0.0010;0;0;0;0;0;0;0;0,.Stop 0\n2500,.FreeObj 0;571-0.08;0;0,.\n5000,.Sta Far;0.0100;0.0110;0;0;0;0;0;0;0;0,.Stop 0\n6000,.';writeFileSync(path.join(library,'bad.csv'),source);
 const [result]=await convertRoutes({library,output,variants:[{id:'bad',sourceFile:'bad.csv',railwayRoot:'.'}]});
 expect(result.normalizedPath).toBeTruthy();expect(result.extent?.endMeters).toBe(6000);expect(result.normalizedCoverage?.stopCount).toBe(2);expect(result.diagnostics.filter(d=>d.code==='SOURCE_EXPRESSION_OMITTED')).toHaveLength(3);
 const ir=JSON.parse(readFileSync(path.join(output,result.sourceIrPath!),'utf8'));expect(ir.originalSourceText).toBe(source);expect(ir.rejectedExpressions.map((e:any)=>e.line)).toEqual([3,5,3]);expect(ir.operations.some((op:any)=>op.args.includes('571-0.08'))).toBe(true);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
test('CSV station cues use source arrival and departure fields',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-cues-'));
 try{
 const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Sound'),{recursive:true});mkdirSync(path.join(library,'Object'));
 const wav=Buffer.alloc(46);wav.write('RIFF',0);wav.writeUInt32LE(38,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(2,40);
 for(const name of ['arrive.wav','depart.wav'])writeFileSync(path.join(library,'Sound',name),wav);
 writeFileSync(path.join(library,'route.csv'),'With Track\n0,.Sta Origin;0.0000;0.0010;0;0;0;0;\\arrive.wav;10;0;\\depart.wav;0;100,.Stop 0\n100,.Sta End;0.0100;0.0110;0;0;0;0;;10;0;;0;100,.Stop 0');
 const [result]=await convertRoutes({library,output,variants:[{id:'cues',sourceFile:'route.csv',railwayRoot:'.'}]});
 expect(result.assets.filter(a=>a.kind==='audio').map(a=>a.sourceFile).sort()).toEqual(['Sound/arrive.wav','Sound/depart.wav']);expect(result.diagnostics.some(d=>d.code==='STATION_AUDIO_CONVERSION_FAILED')).toBe(false);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('bulk saves source-derived timed signal model and every multihead visual state',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-signals-'));
 try{
 const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
 for(const name of ['red','yellow','green'])writeFileSync(path.join(library,'Object',`${name}.csv`),'CreateMeshBuilder\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nAddFace,0,1,2\nAddFace,2,1,0\nLoadTexture,shared.png,night.png');
 writeFileSync(path.join(library,'Object','shared.png'),encodePng({width:1,height:1,pixels:new Uint8Array([255,255,255,255])}));
 writeFileSync(path.join(library,'Object','custom.animated'),'[Object]\nPosition=1,2,3\nStates=red.csv,yellow.csv,green.csv\nStateFunction=if[trackDistance>60 | section==0,0,min[value+0.5*delta/1.49,2]]\n[Object]\nStates=red.csv,green.csv\nStateFunction=section/4');
 writeFileSync(path.join(library,'route.csv'),'Signal(9).Load custom.animated\nWith Track\n0,.Sta Origin;0.0000;0.0010;0;-1;0;;;;,.Stop 0\n50,.Section 0;2;4,.SigF 9;0;0;0\n100,.Sta End;0.0100;0.0110;0;1;0;;;;,.Stop 0\n150');
 const [result]=await convertRoutes({library,output,variants:[{id:'signals',sourceFile:'route.csv',railwayRoot:'.'}]});
 expect(result.normalizedPath).toBeTruthy();
 const saved=JSON.parse(readFileSync(path.join(output,result.normalizedPath!),'utf8'));
 expect(saved.normalized.routeSignals[0].modelParts[0].rule).toMatchObject({kind:'approach',distanceMeters:60});
 expect(saved.normalized.signalVisualBindings[0].states.map((item:any)=>item.visualState)).toEqual([0,1,2,3,4,5]);
 for(const state of saved.normalized.signalVisualBindings[0].states){const placement=saved.normalized.placements.find((item:any)=>item.id===state.placementIds[0]);expect(saved.assetBindings[placement.assetId]).toBeTruthy();}
 expect(result.diagnostics.filter(item=>item.code==='SIGNAL_STATE_CONVERSION_FAILED')).toEqual([]);
 expect(result.diagnostics.filter(item=>item.code==='NIGHT_TEXTURE_DAYTIME_FALLBACK')).toHaveLength(3);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('decorative artwork named signal stays optional while unknown operating signal models fail',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-object-role-'));
 try{
  const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
  writeFileSync(path.join(library,'Object/signal-button.animated'),'[Object]\nStates=button.b3d\nRefreshRate=1');
  const stops='With Track\n0,.Sta Origin;0.0000;0.0010;0;-1;;;;;,.Stop 0\n100,.Sta End;0.0100;0.0110;0;-1;;;;;,.Stop 0';
  writeFileSync(path.join(library,'decoration.csv'),'With Structure\n.FreeObj(9) signal-button.animated\n'+stops+'\n125,.FreeObj 0;9\n150');
  writeFileSync(path.join(library,'operating.csv'),'Signal(9).Load signal-button.animated\n'+stops+'\n125,.Section 0;4,.SigF 9;0;0;0\n150');
  const results=await convertRoutes({library,output,variants:[{id:'decoration',sourceFile:'decoration.csv',railwayRoot:'.'},{id:'operating',sourceFile:'operating.csv',railwayRoot:'.'}]});
  expect(results[0].normalizedPath).toBeTruthy();expect(results[0].diagnostics.find(d=>d.code==='DECORATIVE_OBJECT_CONVERSION_FAILED')?.message).toContain('signal-button');
  expect(results[1].normalizedPath).toBeUndefined();expect(results[1].diagnostics.some(d=>d.code==='ROUTE_NORMALIZATION_FAILED')).toBe(true);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('missing mesh texture retains route geometry with a neutral material',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-neutral-'));
 try{
  const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
  writeFileSync(path.join(library,'Object','rail.b3d'),'[MeshBuilder]\nVertex 0,0,0\nVertex 1,0,0\nVertex 0,0,1\nFace 0,1,2\n[Texture]\nLoad missing.bmp');
  writeFileSync(path.join(library,'route.rw'),'[Object]\nRail(0)=rail.b3d\n[Railway]\n0 @station(Origin) @stop(0)\n100 @station(End) @stop(0)');
  const [result]=await convertRoutes({library,output,variants:[{id:'neutral',sourceFile:'route.rw',railwayRoot:'.'}]});
  expect(result.assets.some(a=>a.kind==='mesh')).toBe(true);expect(result.diagnostics.some(d=>d.code==='TEXTURE_FALLBACK')).toBe(true);expect(result.diagnostics.some(d=>d.code==='OBJECT_CONVERSION_FAILED')).toBe(false);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('BVE4 signal meshes retain sparse aspect textures, glow and runtime section bindings',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-bve4-'));
 try{
  const library=path.join(temp,'library'),output=path.join(temp,'output'),objects=path.join(library,'Object');mkdirSync(objects,{recursive:true});
  const mesh='xof 0303txt 0032\nMesh {3;0;0;0;,1;0;0;,0;1;0;;1;3;0,1,2;;MeshTextureCoords {3;0;0;,1;0;,0;1;;}}';
  for(const name of ['home','glow'])writeFileSync(path.join(objects,name+'.x'),mesh);
  for(const name of ['home0','home4','glow0','glow4','glow5'])writeFileSync(path.join(objects,name+'.png'),encodePng({width:1,height:1,pixels:new Uint8Array(name.endsWith('0')?[255,0,0,255]:[0,255,0,255])}));
  writeFileSync(path.join(library,'route.csv'),'With Route\n.Signal (1) 80\nSignal(6).Load home;glow\nWith Track\n0,.Sta Origin;0.0000;0.0010;0;-1;1;;;;,.Stop 0\n50,.SigF 6;1;2;3,.Section 0;4\n100,.Sta End;0.0100;0.0110;0;1;0;;;;,.Stop 0\n150');
  const [result]=await convertRoutes({library,output,variants:[{id:'bve4',sourceFile:'route.csv',railwayRoot:'.'}]});
  expect(result.normalizedPath).toBeTruthy();expect(result.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
  const saved=JSON.parse(readFileSync(path.join(output,result.normalizedPath!),'utf8')),signal=saved.normalized.routeSignals[0];
  expect(signal).toMatchObject({sectionIndex:1,clearAspect:4,departureStopId:saved.normalized.serviceStops[0].id,modelParts:[{rule:{kind:'aspect',aspects:[0,4,5]},stateCount:3}]});
  expect(saved.normalized.signalVisualBindings[0].states.map((s:any)=>s.placementIds.length)).toEqual([1,1,0]);
  const assets=result.assets.filter(a=>a.kind==='mesh');expect(new Set(assets.flatMap(a=>a.files.filter(f=>f.path.endsWith('.gltf')).map(f=>f.path))).size).toBe(2);
  const gltf=JSON.parse(readFileSync(path.join(output,assets[0].files.find(f=>f.path.endsWith('.gltf'))!.path),'utf8'));
  expect(gltf.materials.some((m:any)=>m.extras?.sourceBlendMode==='additive'&&m.extras.sourceGlow.exponent===4)).toBe(true);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
