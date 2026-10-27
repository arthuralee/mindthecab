/** One-variant saved ground study. Never activates or changes the live library. */
import {readFileSync,writeFileSync,mkdirSync,cpSync,symlinkSync,readdirSync,existsSync,constants} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sharp} from './surfaces';
import {accessor} from '../remaster/railProfiles';
import {sourceToneGain} from './recovery';
const hash=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const [input,work]=process.argv.slice(2);assert(input&&work,'Use <saved gravel image> <fresh preview directory>');
const out=path.resolve(work),live=path.resolve('public'),family='nyc-f-remastered',prefix=`/content/routes/${family}/`,variant='route-08e23b193acff69f-remastered';
assert(!existsSync(out),'Use a fresh preview directory');mkdirSync(out,{recursive:true});
const stage=path.join(out,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
for(const d of readdirSync(path.join(live,'content'),{withFileTypes:true}))if(d.name!=='routes'&&d.name!=='catalog.json')symlinkSync(path.join(live,'content',d.name),path.join(stage,'content',d.name));
for(const d of readdirSync(path.join(live,'content/routes'),{withFileTypes:true}))if(d.name!==family)symlinkSync(path.join(live,'content/routes',d.name),path.join(stage,'content/routes',d.name));
cpSync(path.join(live,prefix),path.join(stage,prefix),{recursive:true,mode:constants.COPYFILE_FICLONE});cpSync(path.join(live,'content/catalog.json'),path.join(stage,'content/catalog.json'));
const manifestBytes=readFileSync(path.join(live,prefix,'manifest.json')),manifest=JSON.parse(manifestBytes.toString()),pins=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p]));
const read=(url:string)=>{const b=readFileSync(path.join(live,url)),pin=pins.get(url);assert(pin&&hash(b)===pin.sha256&&b.length===pin.bytes,'Unpinned parent input');return b;};
const put=(url:string,b:Buffer)=>{mkdirSync(path.dirname(path.join(stage,url)),{recursive:true});writeFileSync(path.join(stage,url),b);pins.set(url,{url,sha256:hash(b),bytes:b.length});return url;},asset=(ext:string,b:Buffer)=>put(prefix+'assets/'+hash(b)+ext,b);
const source=prefix+'assets/5db60bef2fb62d3bac77bdcecc82d658e0483d8a2abba59821715cd596f5b5d4.png',originalTexture=read(source),raw=readFileSync(input);
writeFileSync(path.join(out,'generated-gravel.png'),raw);
// Bounded delivery texture; source illumination is preserved in each material below.
const tile=await sharp(raw).resize(256,256).png().toBuffer(),tileUrl=asset('.png',tile),oldStats=await sharp(originalTexture).stats(),newStats=await sharp(tile).stats();
const gain=sourceToneGain(oldStats.channels.slice(0,3).map((c:any)=>c.mean),newStats.channels.slice(0,3).map((c:any)=>c.mean));assert(gain,'Review a darker generated tile before forcing an incompatible brightness gain');
const serviceUrl=manifest.variants[variant].serviceUrl,parent=JSON.parse(read(serviceUrl).toString()),service=structuredClone(parent),changed:any[]=[],replacements=new Map<string,{url:string;bytes:number;sha256:string}>();
for(const a of Object.values(service.assets) as any[]){
 if(a.kind!=='mesh'||replacements.has(a.url))continue;
 const g=JSON.parse(read(a.url).toString()),before=structuredClone(g),images=new Set<number>();for(const [i,image]of (g.images??[]).entries())if(path.posix.resolve(path.posix.dirname(a.url),image.uri)===source)images.add(i);if(!images.size)continue;
 const materials=new Set<number>();for(const [i,m]of (g.materials??[]).entries()){const p=m.pbrMetallicRoughness,t=p?.baseColorTexture?.index;if(t!==undefined&&images.has(g.textures[t].source)){materials.add(i);const base=p.baseColorFactor??[1,1,1,1];p.baseColorFactor=base.map((v:number,c:number)=>c<3?v*gain[c]:v);}}
 const buffers=(g.buffers??[]).map((b:any)=>read(path.posix.resolve(path.posix.dirname(a.url),b.uri))),chunks:Buffer[]=[];let offset=0,primitives=0;
 for(const mesh of g.meshes??[])for(const p of mesh.primitives)if(materials.has(p.material)){
  const vertices=accessor(g,buffers,p.attributes.POSITION),uv=Buffer.alloc(vertices.length*8);vertices.forEach((v,i)=>{uv.writeFloatLE(v[0]/1.5,i*8);uv.writeFloatLE(v[2]/1.5,i*8+4);});
  const view=g.bufferViews.length;g.bufferViews.push({buffer:g.buffers.length,byteOffset:offset,byteLength:uv.length,target:34962});offset+=uv.length;chunks.push(uv);
  p.attributes.TEXCOORD_0=g.accessors.length;g.accessors.push({bufferView:view,componentType:5126,count:vertices.length,type:'VEC2'});primitives++;
 }
 for(const i of images)g.images[i].uri=tileUrl;
 const bin=Buffer.concat(chunks);g.buffers.push({uri:asset('.bin',bin),byteLength:bin.length});
 // No positions, indices, primitive/material counts, source shade factors or bindings drift.
 assert.equal(g.materials.length,before.materials.length);assert.equal(g.meshes.length,before.meshes.length);
 for(let m=0;m<g.meshes.length;m++){assert.equal(g.meshes[m].primitives.length,before.meshes[m].primitives.length);for(let p=0;p<g.meshes[m].primitives.length;p++){const after=g.meshes[m].primitives[p],old=before.meshes[m].primitives[p];assert.deepEqual({...after.attributes,TEXCOORD_0:old.attributes.TEXCOORD_0},old.attributes);assert.equal(after.indices,old.indices);}}
 const bytes=json(g),url=asset('.gltf',bytes);replacements.set(a.url,{url,bytes:bytes.length,sha256:hash(bytes)});changed.push({sourceUrl:a.url,sourceSha256:hash(read(a.url)),outputUrl:url,primitives,addedUvBytes:bin.length});
}
for(const a of Object.values(service.assets)as any[]){const replacement=replacements.get(a.url);if(replacement)Object.assign(a,replacement);else if(a.url===source)Object.assign(a,{url:tileUrl,bytes:tile.length,sha256:hash(tile),width:256,height:256});}
assert(changed.length>0);assert.deepEqual(service.placements,parent.placements);for(const key of Object.keys(parent).filter(k=>k!=='assets'))assert.deepEqual(service[key],parent[key]);
put(serviceUrl,json(service));
const record={status:'one-variant-preview-awaiting-user-choice',variant,parentManifestSha256:hash(manifestBytes),generatedInputSha256:hash(raw),texture:{source,sourceSha256:hash(originalTexture),output:tileUrl,dimensions:[256,256],linearGain:gain,addedDecodedBaseBytes:256*256*4-64*64*4},tileMeters:1.5,changed,geometryChanged:false,addedPrimitives:0,addedMaterials:0,liveCatalogSha256:hash(readFileSync(path.join(live,'content/catalog.json')))};
put(prefix+'ground-preview/approval.json',json(record));manifest.variants[variant].evidence={...manifest.variants[variant].evidence,'GROUND-PREVIEW.json':prefix+'ground-preview/approval.json'};manifest.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=hash(json({variants:manifest.variants,files:manifest.files})).slice(0,24);writeFileSync(path.join(stage,prefix,'manifest.json'),json(manifest));
assert.equal(hash(readFileSync(path.join(live,prefix,'manifest.json'))),record.parentManifestSha256);assert.equal(hash(readFileSync(path.join(live,'content/catalog.json'))),record.liveCatalogSha256);
writeFileSync(path.join(out,'preview.json'),json(record));console.log(JSON.stringify({out,meshes:changed.length,texture:record.texture,geometryChanged:false,addedPrimitives:0,addedMaterials:0}));
