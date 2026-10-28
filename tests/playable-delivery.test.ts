import {afterEach,expect,it} from 'vitest';
import {cpSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {buildPlayableDelivery,readGeometryDeliveryPolicy,type GeometryDeliveryPolicy} from '../tools/content/playable-delivery';
import {FLAC_DELIVERY_PROFILE,assertFlacDelivery,type AudioInput} from '../tools/content/flac-delivery';
import {prepareHostedDelivery} from '../tools/hosting/publish';
import {sha256} from '../tools/content/saved-inputs';
import {verifyCanonicalContent} from '../tools/content/verify';
const roots:string[]=[];afterEach(()=>roots.splice(0).forEach(root=>rmSync(root,{recursive:true,force:true})));
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const policy:GeometryDeliveryPolicy={schemaVersion:1,profile:'static-primitives-v1',routeManifestUrls:['/content/routes/harbour-test/manifest.json']};
function encode(inputs:AudioInput[]){return inputs.map(input=>{const b=readFileSync(input.file),packed=b.readBigUInt64BE(18);return {profile:FLAC_DELIVERY_PROFILE,inputSha256:input.sha256,outputSha256:sha256(b),file:input.file,bytes:b.length,sampleRateHz:Number(packed>>44n),channels:Number((packed>>41n)&7n)+1,frames:Number(packed&0xfffffffffn),bitsPerSample:Number((packed>>36n)&31n)+1};});}
function inventory(root:string,prefix=''):Record<string,string>{return Object.fromEntries(readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?Object.entries(inventory(path.join(root,e.name),prefix+e.name+'/')):[[prefix+e.name,sha256(readFileSync(path.join(root,e.name)))]]));}
function fixture(){
 const parent=mkdtempSync(path.join(tmpdir(),'playable-delivery-test-'));roots.push(parent);const source=path.join(parent,'source');cpSync('fixtures/development',source,{recursive:true});
 const prefix='/content/routes/harbour-test/',manifestUrl=prefix+'manifest.json',manifest=JSON.parse(readFileSync(path.join(source,manifestUrl),'utf8')),url=prefix+'platform.gltf',g=JSON.parse(readFileSync(path.join(source,url),'utf8'));g.meshes[0].primitives.push(structuredClone(g.meshes[0].primitives[0]));writeFileSync(path.join(source,url),json(g));
 const serviceUrl=manifest.variants['harbour-test'].serviceUrl,service=JSON.parse(readFileSync(path.join(source,serviceUrl),'utf8'));
 for(const a of Object.values(service.assets) as any[])if(a.url===url){a.sha256=sha256(json(g));a.bytes=json(g).length;}
 writeFileSync(path.join(source,serviceUrl),json(service));for(const pin of manifest.files){const b=readFileSync(path.join(source,pin.url));pin.sha256=sha256(b);pin.bytes=b.length;}writeFileSync(path.join(source,manifestUrl),json(manifest));return{parent,source,manifestUrl,serviceUrl};
}
it('the real hosted finalization composes FLAC and route-wide geometry while retaining the original source guards',()=>{
 const f=fixture(),before=inventory(f.source),catalog=JSON.parse(readFileSync(path.join(f.source,'content/catalog.json'),'utf8'));
 const staged={root:f.source,stagedCatalog:catalog,result:verifyCanonicalContent(f.source),sourceManifestHashes:new Map([[f.manifestUrl,sha256(readFileSync(path.join(f.source,f.manifestUrl)))]]),pruning:undefined};
 const result=prepareHostedDelivery(staged,path.join(f.parent,'cache'),{encode,geometryPolicy:policy});roots.push(path.dirname(result.root));
 expect(result.geometryDelivery?.owners[0].changedAssets).toBeGreaterThan(0);expect(result.sourceManifestHashes).toEqual(staged.sourceManifestHashes);expect(inventory(f.source)).toEqual(before);
 assertFlacDelivery(result.root);expect(result.audioDelivery.profile).toBe(FLAC_DELIVERY_PROFILE);expect(result.result).toEqual(verifyCanonicalContent(result.root));
 const service=JSON.parse(readFileSync(path.join(result.root,f.serviceUrl),'utf8')),manifest=JSON.parse(readFileSync(path.join(result.root,f.manifestUrl),'utf8'));expect(manifest.geometryDelivery.profile).toBe(policy.profile);const train=JSON.parse(readFileSync(path.join(result.root,catalog.trains[0].manifestUrl),'utf8'));expect(train.audioDelivery.profile).toBe(FLAC_DELIVERY_PROFILE);
 expect(Object.values(service.assets).filter((a:any)=>a.kind==='mesh').some((a:any)=>a.url.includes('/assets/'))).toBe(true);
 for(const pin of manifest.files)if(pin.url.endsWith('.flac'))expect(sha256(readFileSync(path.join(result.root,pin.url)))).toBe(pin.sha256);
 const again=path.join(f.parent,'again');buildPlayableDelivery(result.root,again,path.join(f.parent,'cache'),{encode,geometryPolicy:policy});expect(inventory(path.join(again,'content'))).toEqual(inventory(path.join(result.root,'content')));
 const copy={...manifest,files:manifest.files.filter((pin:any)=>pin.url!==manifest.geometryDelivery.reportUrl)};writeFileSync(path.join(result.root,f.manifestUrl),json(copy));expect(()=>verifyCanonicalContent(result.root)).toThrow('unpinned');
});
it('does not apply geometry to unselected owners and validates policy and separate destinations',()=>{
 const f=fixture(),out=path.join(f.parent,'no-geometry'),result=buildPlayableDelivery(f.source,out,path.join(f.parent,'cache'),{encode,geometryPolicy:{...policy,routeManifestUrls:[]}});expect(result.geometryDelivery).toBe(null);assertFlacDelivery(out);
 expect(()=>buildPlayableDelivery(f.source,f.source,path.join(f.parent,'cache'),{encode,geometryPolicy:policy})).toThrow('separate');
 expect(()=>buildPlayableDelivery(f.source,path.join(f.parent,'bad-cache'),path.join(f.parent,'bad-cache','cache'),{encode,geometryPolicy:policy})).toThrow('cache');
 const invalid=path.join(f.parent,'invalid.json');writeFileSync(invalid,json({...policy,routeManifestUrls:['https://example.org/route.json']}));expect(()=>readGeometryDeliveryPolicy(invalid)).toThrow('policy');
 expect(()=>buildPlayableDelivery(f.source,path.join(f.parent,'duplicate'),path.join(f.parent,'cache'),{encode,geometryPolicy:{...policy,routeManifestUrls:[policy.routeManifestUrls[0],policy.routeManifestUrls[0]]}})).toThrow('policy');
});
