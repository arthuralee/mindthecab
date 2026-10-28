import {afterEach,expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {assertFlacDelivery,assertFlacPublicationReviewed,buildFlacDelivery,FLAC_DELIVERY_PROFILE,type AudioInput} from '../tools/content/flac-delivery';
import {verifyCanonicalContent} from '../tools/content/verify';
import {prepareHostedDelivery} from '../tools/hosting/publish';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
const sha=(bytes:Uint8Array|string)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
function fixture(){
 const parent=mkdtempSync(path.join(tmpdir(),'flac-policy-'));roots.push(parent);const source=path.join(parent,'source'),prefix='/content/trains/example/',pins:any[]=[];
 const put=(tail:string,bytes:Buffer|string)=>{const url=prefix+tail;mkdirSync(path.dirname(path.join(source,url)),{recursive:true});writeFileSync(path.join(source,url),bytes);pins.push({url,sha256:sha(bytes),bytes:Buffer.byteLength(bytes)});return url;};
 const sound=put('assets/source.wav','saved original recording'),bin=put('assets/mesh.bin','exact mesh bytes'),mesh=put('assets/mesh.gltf',json({asset:{version:'2.0'},buffers:[{uri:'mesh.bin'}]}));
 const trainUrl=put('variants/one/train.json',json({definition:{id:'one'},sounds:{motor0:'Motor0.wav'}}));
 const asset={id:'stable-audio',kind:'audio',url:sound,sourcePath:'Trains/Example/Motor0.wav',sourceSha256:'raw-source-hash',bytes:24,dependencies:[],conversion:{kind:'ima-adpcm-to-pcm'}};
 const delivery=put('assets/delivery.json',json({resources:{motor:{id:'motor',kind:'audio',url:sound,bytes:24,sha256:sha('saved original recording'),dependencies:[]}}}));
 const evidence=put('approval.json',json({status:'accepted',provenance:{url:'/content/private/master.wav'},mappingsSha256:'exact-evidence-hash'}));
 const manifest={schemaVersion:2,kind:'train',id:'example',baseFamilyId:'example',edition:'remastered',buildId:'original-build',sources:[{path:'Trains/Example/Motor0.wav',sha256:'raw-source-hash'}],referenceCommit:'source',variants:{one:{id:'one',trainUrl,assets:{sound:asset,mesh:{id:'mesh',kind:'mesh',url:mesh,dependencies:[bin]}},cabDeliveryManifestUrl:delivery,evidence:{'approval.json':evidence}},two:{id:'two',trainUrl,assets:{sound:asset}}},files:pins};
 writeFileSync(path.join(source,prefix,'manifest.json'),json(manifest));
 const catalog={schemaVersion:1,defaultLaunchId:'',routes:[],trains:[{id:'one',familyId:'example',title:'One',manifestUrl:prefix+'manifest.json'},{id:'two',familyId:'example',title:'Two',manifestUrl:prefix+'manifest.json'}],launches:[]};
 writeFileSync(path.join(source,'content/catalog.json'),json(catalog));
 const savedFlac=path.resolve('fixtures/development-source/audio/motor.flac'),bytes=readFileSync(savedFlac);
 const encode=(inputs:AudioInput[])=>inputs.map(input=>({profile:FLAC_DELIVERY_PROFILE,inputSha256:input.sha256,outputSha256:sha(bytes),file:savedFlac,bytes:bytes.length,sampleRateHz:8000,channels:1,frames:2000,bitsPerSample:16}));
 return{parent,source,prefix,manifest,encode,sound,mesh,evidence,trainUrl,catalog};
}
function inventory(root:string):Record<string,string>{const result:Record<string,string>={};function visit(folder:string){for(const entry of readdirSync(folder,{withFileTypes:true})){const file=path.join(folder,entry.name);if(entry.isDirectory())visit(file);else result[path.relative(root,file)]=sha(readFileSync(file));}}visit(root);return result;}
it('blocks production until the explicit local user review is recorded for this profile',()=>{
 const f=fixture(),file=path.join(f.parent,'review.json');expect(()=>assertFlacPublicationReviewed(file)).toThrow('awaits local user review');
 for(const review of [{schemaVersion:1,profile:FLAC_DELIVERY_PROFILE,status:'awaiting-local-user-review'},
  {schemaVersion:1,profile:'different',status:'accepted',userEvidence:'User approved'},
  {schemaVersion:1,profile:FLAC_DELIVERY_PROFILE,status:'accepted',userEvidence:''}]){
  writeFileSync(file,json(review));expect(()=>assertFlacPublicationReviewed(file)).toThrow('explicit user go-ahead');
 }
 writeFileSync(file,json({schemaVersion:1,profile:FLAC_DELIVERY_PROFILE,status:'accepted',userEvidence:'Fixture-only synthetic approval record for this test'}));expect(()=>assertFlacPublicationReviewed(file)).not.toThrow();
});
it('rewrites every pinned audio/JSON dependency while preserving IDs, source names, operations and exact non-audio evidence',()=>{
 const f=fixture(),before=inventory(f.source),out=path.join(f.parent,'delivery');
 const result=buildFlacDelivery(f.source,out,path.join(f.parent,'cache'),{encode:f.encode});
 expect(inventory(f.source)).toEqual(before);expect(readFileSync(path.join(out,'content/catalog.json'))).toEqual(readFileSync(path.join(f.source,'content/catalog.json')));
 const manifest=JSON.parse(readFileSync(path.join(out,f.prefix,'manifest.json'),'utf8')),asset=manifest.variants.one.assets.sound;
 expect(asset).toMatchObject({id:'stable-audio',sourcePath:'Trains/Example/Motor0.wav',sourceSha256:'raw-source-hash',conversion:{kind:'ima-adpcm-to-pcm'}});
 expect(asset.url).toMatch(/assets\/[a-f0-9]{64}\.flac$/);expect(asset.bytes).toBe(readFileSync(path.join(out,asset.url)).length);
 expect(manifest.variants.two.assets.sound.url).toBe(asset.url);expect(manifest.files.filter((pin:any)=>pin.url.endsWith('.flac'))).toHaveLength(1);
 const resource=JSON.parse(readFileSync(path.join(out,manifest.variants.one.cabDeliveryManifestUrl),'utf8')).resources.motor;
 expect(resource).toMatchObject({url:asset.url,bytes:asset.bytes,sha256:sha(readFileSync(path.join(out,asset.url)))});
 expect(readFileSync(path.join(out,f.trainUrl))).toEqual(readFileSync(path.join(f.source,f.trainUrl)));
 expect(readFileSync(path.join(out,f.mesh))).toEqual(readFileSync(path.join(f.source,f.mesh)));
 expect(readFileSync(path.join(out,f.evidence))).toEqual(readFileSync(path.join(f.source,f.evidence)));
 expect(existsSync(path.join(out,f.sound))).toBe(false);expect(result.verification.variants).toBe(2);assertFlacDelivery(out);
 const again=path.join(f.parent,'again');buildFlacDelivery(out,again,path.join(f.parent,'cache'),{encode:f.encode});
 expect(inventory(path.join(again,'content'))).toEqual(inventory(path.join(out,'content')));
});
it('fails on changed pins, corrupted encoder output and concurrent source edits without mutating source packages',()=>{
 const f=fixture(),before=readFileSync(path.join(f.source,f.prefix,'manifest.json'));
 expect(()=>buildFlacDelivery(f.source,f.source,'cache')).toThrow('separate');
 expect(()=>buildFlacDelivery(f.source,path.join(f.parent,'nested-cache'),path.join(f.source,'cache'),{encode:f.encode})).toThrow('cache must be separate');
 writeFileSync(path.join(f.source,f.sound),'changed');expect(()=>buildFlacDelivery(f.source,path.join(f.parent,'bad'),'cache',{encode:f.encode})).toThrow('hash mismatch');
 writeFileSync(path.join(f.source,f.sound),'saved original recording');
 expect(()=>buildFlacDelivery(f.source,path.join(f.parent,'wrong'),'cache',{encode:inputs=>f.encode(inputs).map(row=>({...row,outputSha256:'bad'}))})).toThrow('Changed FLAC');
 expect(()=>buildFlacDelivery(f.source,path.join(f.parent,'concurrent'),'cache',{encode:inputs=>{const rows=f.encode(inputs);writeFileSync(path.join(f.source,'content/catalog.json'),'changed');return rows;}})).toThrow('Source changed');
 expect(readFileSync(path.join(f.source,f.prefix,'manifest.json'))).toEqual(before);
});
it('the real hosted finalization path delivers FLAC and preserves reconciliation guards',()=>{
 const f=fixture(),manifestUrl=f.prefix+'manifest.json',digest=sha(readFileSync(path.join(f.source,manifestUrl)));
 const staged={root:f.source,stagedCatalog:f.catalog as any,result:verifyCanonicalContent(f.source),sourceManifestHashes:new Map([[manifestUrl,digest]]),pruning:undefined};
 const delivery=prepareHostedDelivery(staged,path.join(f.parent,'cache'),{encode:f.encode});roots.push(path.dirname(delivery.root));
 expect(delivery.sourceManifestHashes).toEqual(staged.sourceManifestHashes);expect(delivery.audioDelivery.profile).toBe(FLAC_DELIVERY_PROFILE);assertFlacDelivery(delivery.root);
 expect(existsSync(path.join(f.source,f.sound))).toBe(true);
});
