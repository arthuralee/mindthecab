import{afterEach,expect,it}from'vitest';
import{mkdtempSync,mkdirSync,writeFileSync,rmSync}from'node:fs';import path from'node:path';import{tmpdir}from'node:os';
import{assemblePhotoExtension,extendSourcePanel,PHOTO_EXTENSION}from'../tools/r46-remaster/photo-art';
import{buildR46Photo}from'../tools/r46-remaster/photo';import{sha256}from'../tools/content/saved-inputs';
import{encodePng,type RgbaImage}from'../src/import/image';import{decodePng}from'../src/import/png';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function image(height:number):RgbaImage{const pixels=new Uint8Array(1280*height*4);for(let y=0;y<height;y++)for(let x=0;x<1280;x++){const i=(y*1280+x)*4;pixels[i]=80;pixels[i+1]=90;pixels[i+2]=70;pixels[i+3]=(x>=237&&x<458||x>=867&&x<1221)?255:0;}return{width:1280,height,pixels};}
const source=image(720),generated=image(960),extended=assemblePhotoExtension(source,generated);
it('adds upper framing while retaining every source RGBA pixel and transparent openings',()=>{
 expect([extended.width,extended.height]).toEqual([1280,960]);expect(Buffer.from(extended.pixels.subarray(240*1280*4)).equals(Buffer.from(source.pixels))).toBe(true);
 for(const y of [0,120,239]){expect(extended.pixels[(y*1280+600)*4+3]).toBe(0);expect(extended.pixels[(y*1280+300)*4+3]).toBe(255);}
 expect(()=>assemblePhotoExtension(source,image(720))).toThrow('4:3');
});
function panel(){return{schemaVersion:1,elements:[],cab:{schemaVersion:1,viewport:{width:1280,height:720},projection:'width-bottom',elements:[{id:'background',type:'image',position:[0,0],image:{assetId:'photo',nightAssetId:'night',transparentColor:[0,0,255]},layer:-1000},{id:'mph',type:'number-strip',position:[510,418],frameHeight:22,subject:{kind:'speed',unit:'mph'},image:{assetId:'photo',transparentColor:[0,0,255]},layer:4}],limitations:['Native rain/wipers unavailable']}};}
it('keeps instrument calibration and screen positions while extending width-fit artwork',()=>{
 const original=panel(),before=structuredClone(original),after=extendSourcePanel(original,'upper');
 expect(original).toEqual(before);expect(after.cab.viewport.height).toBe(960);expect((after.cab as any).fit).toBe('width-bottom');
 expect(after.cab.elements[0].position).toEqual([0,0]);expect(after.cab.elements[0].image.assetId).toBe('upper');expect(after.cab.elements[0].image.nightAssetId).toBeUndefined();
 expect({...after.cab.elements[1],position:before.cab.elements[1].position}).toEqual(before.cab.elements[1]);
 for(const [w,h]of[[1280,720],[1440,900],[1280,960]]){const scale=w/1280;expect(h-960*scale+after.cab.elements[1].position[1]*scale).toBeCloseTo(h-720*scale+before.cab.elements[1].position[1]*scale);}
});
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'r46-photo-test-'));roots.push(root);const publicRoot=path.join(root,'public'),candidateRoot=path.join(root,'candidate'),prefix='/content/trains/r46/';
 const put=(base:string,url:string,bytes:Buffer)=>{mkdirSync(path.dirname(path.join(base,url)),{recursive:true});writeFileSync(path.join(base,url),bytes);return{url,bytes:bytes.length,sha256:sha256(bytes)};};
 const json=(v:unknown)=>Buffer.from(JSON.stringify(v)),variants:any={},locks:any={},files:any[]=[],ids=['train-r46-2014-4-car','train-r46-2014-8-car'];
 const photo=Buffer.from(encodePng(source)),audio=Buffer.from('original source sound');files.push(put(publicRoot,prefix+'assets/photo.png',photo),put(publicRoot,prefix+'assets/source.wav',audio));
 for(const id of ids){const train={schemaVersion:1,cockpit:{xMeters:id.includes('4-car')?1.191:.3,yMeters:2.7,zMeters:id.includes('4-car')?-.555:-.812},definition:{id,name:id,massKg:id.includes('4-car')?492000:984000},sounds:{run0:'sound'},motorTables:{p1:[1,2]},formation:{physicalCarCount:id.includes('4-car')?4:8}},p=panel();
  const trainUrl=prefix+id+'/train.json',panelUrl=prefix+id+'/panel.json';files.push(put(publicRoot,trainUrl,json(train)),put(publicRoot,panelUrl,json(p)));locks[id]={trainSha256:sha256(json(train)),panelSha256:sha256(json(p))};
  variants[id]={id,trainUrl,panelUrl,assets:{photo:{id:'photo',kind:'texture',url:prefix+'assets/photo.png',sourcePath:'Trains/R46/panel.png',sourceSha256:sha256(photo),bytes:photo.length},sound:{id:'sound',kind:'audio',url:prefix+'assets/source.wav',sourcePath:'Trains/R46/run.wav',sourceSha256:sha256(audio),bytes:audio.length}}};
 }
 const catalog={schemaVersion:1,defaultLaunchId:'launch',routes:[{id:'route',title:'Route'}],trains:ids.map(id=>({id,title:id,sourcePath:id,availability:'experimental',manifestUrl:prefix+'manifest.json',familyId:'r46'})),launches:ids.map(id=>({id:'launch'+id,routeId:'route',trainId:id,manifestUrl:'/content/routes/route/manifest.json',routeManifestUrl:'/content/routes/route/manifest.json',trainManifestUrl:prefix+'manifest.json',title:'Route',description:'unchanged'}))};
 put(publicRoot,'/content/catalog.json',json(catalog));put(publicRoot,prefix+'manifest.json',json({schemaVersion:2,id:'r46',kind:'train',variants,files,sources:[]}));
 const background=Buffer.from(encodePng(extended)),candidate={schemaVersion:1,sourceFamily:'r46',extensionPixels:PHOTO_EXTENSION,sourceBackgroundSha256:sha256(photo),variants:locks,background:{file:'background.png',bytes:background.length,sha256:sha256(background)}};
 put(candidateRoot,'background.png',background);const save=()=>put(candidateRoot,'candidate.json',json(candidate));save();for(const name of['approval.json','provenance.json'])put(candidateRoot,name,json({status:'awaiting-user-review'}));
 return{publicRoot,candidateRoot,candidate,save,put,json,audio,background,build:()=>buildR46Photo(publicRoot,candidateRoot)};
}
it('packages independent 4/8-car photographic variants with preserved audio, handling, pairing and deterministic hashes',()=>{
 const f=fixture(),a=f.build(),b=f.build();expect(a.manifest).toEqual(b.manifest);expect(a.report.pairings).toBe(2);
 for(const v of Object.values(a.manifest.variants)as any[]){expect(v.cabDeliveryManifestUrl).toBeUndefined();const train=JSON.parse(a.output.get(v.trainUrl)!.toString());expect(v.presentation.cameraEye).toEqual({...train.cockpit,yMeters:2.5});expect(v.presentation.cameraPitchRadians).toBeCloseTo(5*Math.PI/180);expect(train.cockpit.yMeters).toBe(2.7);expect(train.sounds).toEqual({run0:'sound'});expect(train.motorTables).toEqual({p1:[1,2]});expect(train.definition.massKg).toBe(v.id.includes('4-car')?492000:984000);expect(a.output.get(v.assets.sound.url)).toEqual(f.audio);expect(JSON.parse(a.output.get(v.panelUrl)!.toString()).cab.viewport.height).toBe(960);}
 for(const pin of a.manifest.files){expect(pin.url.startsWith('/content/trains/r46-remastered/')).toBe(true);expect(sha256(a.output.get(pin.url)!)).toBe(pin.sha256);}
});
it('rejects stale source locks, missing saved art and lower-photo edits rather than silently replacing them',()=>{
 let f=fixture();f.candidate.variants['train-r46-2014-4-car'].trainSha256='0'.repeat(64);f.save();expect(f.build).toThrow('Stale photo source mapping');
 f=fixture();rmSync(path.join(f.candidateRoot,'background.png'));expect(f.build).toThrow();
 f=fixture();const altered=decodePng(f.background);altered.pixels[240*1280*4]=255;const bytes=Buffer.from(encodePng(altered));f.put(f.candidateRoot,'background.png',bytes);f.candidate.background.bytes=bytes.length;f.candidate.background.sha256=sha256(bytes);f.save();expect(f.build).toThrow('altered the original');
});
