import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,cpSync,renameSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {encodePng} from '../src/import/image';
import {cabSubjectValue} from '../src/client/normalizedCab';
import {sourcePanelCamera} from '../src/client/cabLayout';
import {dialFace} from '../tools/c341-remaster/art';
import type {C341HandlingProfile} from '../tools/c341-remaster/handling';
import {applyApprovedTrainRetirements} from '../tools/content/trainRetirements';
import {SOURCE_ID,FAMILY,VARIANT,C341_DRIVER_X_METERS,sha,artworkVisibility,buildC341Overlay,verifyC341Overlay,activateC341Overlay,type PhotoCandidate} from '../tools/c341-remaster/publish';
function fixture(){
 const temp=mkdtempSync(path.join(os.tmpdir(),'c341-remaster-')),root=path.join(temp,'public'),directory=path.join(temp,'candidate'),prefix=`/content/trains/${SOURCE_ID}/`;
 for(const dir of ['content/routes','content/trains'])mkdirSync(path.join(root,dir),{recursive:true});mkdirSync(directory);
 const put=(url:string,value:Buffer|object)=>{const bytes=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);return{url,bytes:bytes.length,sha256:sha(bytes)};};
 const audio=Buffer.from('source recording bytes'),sound=put(prefix+'assets/motor.wav',audio);
 const train={schemaVersion:1,definition:{id:SOURCE_ID,name:'TRT C341',massKg:231000,maxPowerNotch:4,maxBrakeNotch:6},cockpit:{xMeters:-.85,yMeters:2.5,zMeters:-2.5},accelerationCurves:[{initialAccelerationMps2:1,stageOneAccelerationMps2:1,stageOneSpeedMps:130/3.6,stageTwoSpeedMps:130/3.6,exponent:1}],motorTables:{p1:[{sampleIndex:0,gain:100,pitch:100}]},sounds:{motor0:'sound'},sourcePhysics:{brakes:600000,delay:.5},diagnostics:['ACCELERATION_RECOVERY: retained']};
 const panel={schemaVersion:1,elements:[{type:'speedometer',properties:{maximum:'87',angle:'55'}},{type:'pressuremeter',properties:{maximum:'1200',angle:'50',lowerhand:'MR:255,255,40',upperhand:'BC:224,80,64'}},{type:'pilotlamp',properties:{turnon:'Dooropn',turnoff:'Doorcls'}}]};
 const trainPin=put(prefix+'variants/'+SOURCE_ID+'/train.json',train),panelPin=put(prefix+'variants/'+SOURCE_ID+'/panel.json',panel);
 const source={schemaVersion:2,kind:'train',id:SOURCE_ID,title:'TRT C341',baseFamilyId:SOURCE_ID,edition:'original',referenceCommit:'fixture',buildId:'source-build',variants:{[SOURCE_ID]:{id:SOURCE_ID,trainUrl:trainPin.url,panelUrl:panelPin.url,assets:{sound:{id:'sound',kind:'audio',url:sound.url,sourcePath:'Trains/TRT C341/Motor0.wav',sourceSha256:sound.sha256,bytes:sound.bytes,dependencies:[]}},presentation:{cabKind:'source',assetSourcePrefix:'Trains/TRT C341/'}}},files:[sound,trainPin,panelPin],sources:[]};
 const manifestPin=put(prefix+'manifest.json',source),item={id:SOURCE_ID,title:'TRT C341',sourcePath:'Trains/TRT C341/train.dat',availability:'experimental',manifestUrl:prefix+'manifest.json',familyId:SOURCE_ID,familyTitle:'TRT C341',baseFamilyId:SOURCE_ID,edition:'original'};
 const routes=['route-a','route-b'].map(id=>({id,title:id,sourcePath:id,availability:'supported',manifestUrl:`/content/routes/${id}/manifest.json`}));
 const launches=routes.map(route=>({id:'service-'+route.id,title:route.id,routeId:route.id,trainId:SOURCE_ID,manifestUrl:route.manifestUrl,routeManifestUrl:route.manifestUrl,trainManifestUrl:prefix+'manifest.json',description:'preserve',stops:['A','B']}));
 const catalog={schemaVersion:1,defaultLaunchId:launches[0].id,routes,trains:[item],launches};put('/content/catalog.json',catalog);
 const width=160,height=120,pixels=new Uint8Array(width*height*4);for(let y=84;y<height;y++)for(let x=0;x<width;x++)pixels.set([42,45,43,255],(y*width+x)*4);
 const image=Buffer.from(encodePng({width,height,pixels}));writeFileSync(path.join(directory,'cab.png'),image);
 const candidate:PhotoCandidate={schemaVersion:1,source:{manifestSha256:manifestPin.sha256,panelSha256:panelPin.sha256,trainSha256:trainPin.sha256},image:{name:'cab.png',sha256:sha(image),bytes:image.length,width,height},pressure:{center:[45,98],radius:9},speed:{center:[90,98],radius:10},door:{position:[60,88],size:[15,5]},screen:{position:[115,90]},principalPoint:[80,58],reviewStatus:'awaiting-user-review',provenance:{fixture:true}};
 writeFileSync(path.join(directory,'candidate.json'),JSON.stringify(candidate));
 return {temp,root,directory,candidate,source,train,panel,audio,catalog,image};
}
it('requires actual transparent windshield pixels and retains visibility in the widescreen crop',()=>{
 const f=fixture();try{
 const proof=artworkVisibility(f.image);expect(proof.fullyTransparentFractions['16:9']).toBeCloseTo(.6,6);
 const pixels=new Uint8Array(160*120*4).fill(255);expect(()=>artworkVisibility(encodePng({width:160,height:120,pixels}))).toThrow(/not transparent/);
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});
it('preserves source handling and audio, typed calibrations and every exact compatible pairing',()=>{
 const f=fixture();try{
 const built=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages')),v=built.manifest.variants[VARIANT],read=(url:string)=>JSON.parse(readFileSync(path.join(built.overlay,url),'utf8'));
 const train=read(v.trainUrl);train.definition.id=SOURCE_ID;train.definition.name=f.train.definition.name;expect(train).toEqual(f.train);
 expect(v.presentation.cameraEye).toEqual({...f.train.cockpit,xMeters:C341_DRIVER_X_METERS});expect(C341_DRIVER_X_METERS-f.train.cockpit.xMeters).toBeCloseTo(.4);
 expect(readFileSync(path.join(built.overlay,v.assets.sound.url))).toEqual(f.audio);expect(v.assets.sound.url).toMatch(new RegExp(`/content/trains/${FAMILY}/`));
 expect(built.catalog.launches).toEqual(f.catalog.launches);expect(built.catalog.routes).toEqual(f.catalog.routes);expect(built.report.inheritedLaunches).toHaveLength(2);expect(built.catalog.trains.find(t=>t.id===VARIANT)?.remasterOfTrainIds).toEqual([SOURCE_ID]);
 const cab=read(v.panelUrl).cab,needle=cab.elements.find((e:any)=>e.id==='speed-needle');expect(needle).toMatchObject({maximum:87,minimum:0,subject:{kind:'speed',unit:'km/h'}});expect(needle.initialRadians).toBeCloseTo(-125*Math.PI/180);expect(needle.finalRadians).toBeCloseTo(125*Math.PI/180);
 const pressure=cab.elements.filter((e:any)=>e.type==='needle'&&e.subject.kind==='pressure');expect(pressure.map((e:any)=>e.subject.circuit)).toEqual(['main-reservoir','brake-cylinder']);expect(pressure.every((e:any)=>e.maximum===1200&&e.initialRadians===-130*Math.PI/180)).toBe(true);
 const state={speedMps:10,doorsOpen:false,brakeCylinderPressurePa:600000,mainReservoirPressurePa:900000,powerNotch:2,brakeNotch:0,emergencyBrake:false};expect(cabSubjectValue(pressure[0].subject,state)).toBe(900);expect(cabSubjectValue(pressure[1].subject,state)).toBe(600);expect(cabSubjectValue(needle.subject,state)).toBe(36);
 const lamp=cab.elements.find((e:any)=>e.id==='doors-closed');expect(cabSubjectValue(lamp.subject,state)).toBe(1);expect(cabSubjectValue(lamp.subject,{...state,doorsOpen:true})).toBe(0);
 expect(cab.fit).toBe('width-bottom');for(const frame of [[800,600],[1280,720],[1920,1080]]){const lens=sourcePanelCamera(cab,...frame as [number,number])!;expect(lens.yaw).toBe(0);expect(lens.pitch).toBe(0);expect(lens.centerY).toBeGreaterThan(0);expect(lens.centerY).toBeLessThan(frame[1]*.6);}
 expect(verifyC341Overlay(built).variants).toBe(1);expect(built.report.reviewStatus).toBe('awaiting-user-review');
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});
it('rejects changed inputs, corrupt output and stale shared-workspace publication',()=>{
 const f=fixture();try{
 const stages=path.join(f.temp,'stages'),built=buildC341Overlay(f.root,f.directory,stages),v=built.manifest.variants[VARIANT];
 const file=path.join(built.overlay,v.assets['c341-photo-background'].url);writeFileSync(file,'corrupt');expect(()=>verifyC341Overlay(built)).toThrow(/hash mismatch/);writeFileSync(file,f.image);
 const catalogFile=path.join(f.root,'content/catalog.json');writeFileSync(catalogFile,JSON.stringify({...f.catalog,concurrent:'new data'}));expect(()=>activateC341Overlay(built,f.root,stages)).toThrow(/Live content changed/);
 const artwork=path.join(f.directory,'cab.png');writeFileSync(artwork,'changed');expect(()=>buildC341Overlay(f.root,f.directory,stages)).toThrow(/artwork hash conflict/);writeFileSync(artwork,f.image);
 f.candidate.source.trainSha256='0'.repeat(64);writeFileSync(path.join(f.directory,'candidate.json'),JSON.stringify(f.candidate));expect(()=>buildC341Overlay(f.root,f.directory,stages)).toThrow(/source lock/);
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});
it('publishes only the sibling owner and merged catalog with a recoverable backup',()=>{
 const f=fixture();try{
 const built=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages')),original=readFileSync(path.join(f.root,`content/trains/${SOURCE_ID}/manifest.json`)),catalog=readFileSync(path.join(f.root,'content/catalog.json'));
 const result=activateC341Overlay(built,f.root,path.join(f.temp,'backups'));expect(readFileSync(path.join(result.backup,'catalog.json'))).toEqual(catalog);expect(readFileSync(path.join(f.root,`content/trains/${SOURCE_ID}/manifest.json`))).toEqual(original);
 expect(JSON.parse(readFileSync(path.join(f.root,'content/catalog.json'),'utf8')).trains.map((t:any)=>t.id)).toEqual([SOURCE_ID,VARIANT]);
 expect(JSON.parse(readFileSync(path.join(f.root,`content/trains/${FAMILY}/approval.json`),'utf8')).reviewStatus).toBe('awaiting-user-review');
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});
it('prints instrument marks directly, without embedding a stationary needle',()=>{
 const svg=dialFace(100,1200,50,100,'bar',100).toString();for(const label of [0,2,4,6,8,10,12])expect(svg).toContain(`>${label}</text>`);expect(svg).not.toContain('needle');
});
it('repackages from an archived original without restoring its retired player choice',()=>{
 const f=fixture();try{
  const first=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages'));activateC341Overlay(first,f.root,path.join(f.temp,'backups'));
  const archive=path.join(f.temp,'archive');mkdirSync(path.join(archive,'content/trains'),{recursive:true});
  cpSync(path.join(f.root,'content/catalog.json'),path.join(archive,'content/catalog.json'));renameSync(path.join(f.root,'content/trains',SOURCE_ID),path.join(archive,'content/trains',SOURCE_ID));
  const catalog=applyApprovedTrainRetirements(first.catalog);writeFileSync(path.join(f.root,'content/catalog.json'),JSON.stringify(catalog,null,2)+'\n');
  const rebuilt=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages'),archive);
  expect(rebuilt.catalog).toEqual(catalog);expect(rebuilt.report.sourcePairings).toBe(2);expect(rebuilt.report.inheritedLaunches).toHaveLength(2);
  expect(rebuilt.manifest.variants[VARIANT].presentation.cameraEye.xMeters).toBe(C341_DRIVER_X_METERS);
  expect(verifyC341Overlay(rebuilt).variants).toBe(1);
  expect(readFileSync(path.join(rebuilt.overlay,rebuilt.manifest.variants[VARIANT].panelUrl))).toEqual(readFileSync(path.join(first.overlay,first.manifest.variants[VARIANT].panelUrl)));
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});

it('packages only a pinned source-bound handling profile and retains cab, sound and source evidence',()=>{
 const f=fixture();try{
  const original=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages'));
  const profile=JSON.parse(readFileSync(new URL('../tools/c341-remaster/handling-profile.json',import.meta.url),'utf8')) as C341HandlingProfile;
  // The synthetic publisher fixture has one prior curve; the explicit lock binds that fixture only.
  profile.sourceTrainSha256=f.candidate.source.trainSha256;profile.priorCurves=f.train.accelerationCurves;
  const bytes=Buffer.from(JSON.stringify(profile));writeFileSync(path.join(f.directory,'handling.json'),bytes);
  f.candidate.handlingProfile={name:'handling.json',sha256:sha(bytes)};writeFileSync(path.join(f.directory,'candidate.json'),JSON.stringify(f.candidate));
  const built=buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages')),v=built.manifest.variants[VARIANT];
  const train=JSON.parse(readFileSync(path.join(built.overlay,v.trainUrl),'utf8'));expect(train.accelerationCurves).toEqual(profile.curves);expect(train.definition.maxTractionForceN).toBe(231000);
  expect(readFileSync(path.join(built.overlay,v.panelUrl))).toEqual(readFileSync(path.join(original.overlay,original.manifest.variants[VARIANT].panelUrl)));
  expect(v.assets).toEqual(original.manifest.variants[VARIANT].assets);expect(v.presentation).toEqual(original.manifest.variants[VARIANT].presentation);
  expect(built.catalog.launches).toEqual(original.catalog.launches);expect(built.catalog.routes).toEqual(original.catalog.routes);
  expect(verifyC341Overlay(built).variants).toBe(1);expect(readFileSync(path.join(built.overlay,v.evidence['handling-profile.json']))).toEqual(bytes);
  writeFileSync(path.join(f.directory,'handling.json'),JSON.stringify({...profile,id:'changed'}));expect(()=>buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages'))).toThrow('profile hash conflict');
  writeFileSync(path.join(f.directory,'handling.json'),bytes);activateC341Overlay(built,f.root,path.join(f.temp,'backups'));
  delete f.candidate.handlingProfile;writeFileSync(path.join(f.directory,'candidate.json'),JSON.stringify(f.candidate));expect(()=>buildC341Overlay(f.root,f.directory,path.join(f.temp,'stages'))).toThrow('refuse to reset authored physics');
 }finally{rmSync(f.temp,{recursive:true,force:true});}
});
