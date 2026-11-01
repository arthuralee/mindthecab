/** Source-bound saved geometry recovery. Never reimports materials or generates artwork. */
import assert from 'node:assert/strict';
import {cpSync,existsSync,mkdirSync,readFileSync,realpathSync,renameSync,symlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseB3dRecovering} from '../../src/import/b3d';
import {decodeLegacy} from '../../src/import/text';
import {crossedQuadOrder} from '../../src/import/quad';
import {repairCrossedQuads} from '../remaster/crossedQuads';
import {recoverZeroScale} from '../f-remaster/recovery';
import {localRead,sha256,savedName} from './saved-inputs';
import {verifyCanonicalContent} from './verify';

const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const cornerKey=(points:readonly (readonly number[])[])=>points.map(p=>p.map(Math.fround).join(',')).sort().join(';');
interface PreparedOwner {kind:string;id:string;prefix:string;before:string;manifest:any;outputs:Map<string,Buffer>;changes:any[]}

function prepare(root:string,library:string,selectedOwners?:string[]) {
 root=realpathSync(root);library=realpathSync(library);
 const catalogBytes=localRead(root,'content/catalog.json'),catalog=JSON.parse(catalogBytes.toString());
 assert(!catalog.packageVersions,'Repair canonical authoring owners; hosted versions require the normal publisher');
 let manifestUrls=[...new Set<string>([...catalog.routes,...catalog.trains].map((v:any)=>v.manifestUrl).filter((url:unknown)=>typeof url==='string'))].sort();
 if(selectedOwners){
  assert(selectedOwners.length>0&&new Set(selectedOwners).size===selectedOwners.length,'Empty or duplicate owner selection');
  for(const key of selectedOwners){assert(/^(?:routes|trains)\/[a-z0-9][a-z0-9_-]*$/.test(key),'Unsafe selected owner');assert(manifestUrls.includes('/content/'+key+'/manifest.json'),'Unrecognized selected owner '+key);}
  const selected=new Set(selectedOwners.map(key=>'/content/'+key+'/manifest.json'));manifestUrls=manifestUrls.filter(url=>selected.has(url));
 }
 const sourceCache=new Map<string,{keys:Set<string>;faces:number}>(),skipped:any[]=[],normalizations:any[]=[],owners:PreparedOwner[]=[],sources=new Map<string,string>();
 let checked=0;
 for(const manifestUrl of manifestUrls){
  savedName(manifestUrl.slice(1));const bytes=localRead(root,manifestUrl.slice(1)),manifest=JSON.parse(bytes.toString());
  assert.equal(manifest.schemaVersion,2,'Repair saved family owners only');
  const prefix=path.posix.dirname(manifestUrl)+'/',kind=manifest.kind==='route'?'routes':'trains';
  assert.equal(prefix,`/content/${kind}/${manifest.id}/`);
  const pins=new Map<string,any>(manifest.files.map((f:any)=>[f.url,f])),outputs=new Map<string,Buffer>(),changes:any[]=[],replacements=new Map<string,string>();
  const read=(url:string)=>{
   assert(url.startsWith(prefix),'Geometry dependency escapes owner');savedName(url.slice(1));
   const pin=pins.get(url);assert(pin,'Unpinned geometry dependency '+url);
   const b=localRead(root,url.slice(1));assert.equal(sha256(b),pin.sha256,'Changed geometry input '+url);assert.equal(b.length,pin.bytes);return b;
  };
  const put=(url:string,b:Buffer)=>{outputs.set(url,b);pins.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
  const assetMap=new Map<string,any>();
  for(const variant of Object.values(manifest.variants)as any[]){
   const assets=variant.serviceUrl?JSON.parse(read(variant.serviceUrl).toString()).assets:variant.assets;
   for(const a of Object.values(assets??{})as any[])if(a.kind==='mesh'&&!assetMap.has(a.url))assetMap.set(a.url,a);
  }
  for(const asset of assetMap.values()){
   checked++;if(!/\.(b3d|csv)$/i.test(asset.sourcePath))continue;
   let source:Buffer;
   try{source=localRead(library,asset.sourcePath);}catch(error){skipped.push({owner:manifest.id,source:asset.sourcePath,reason:String(error)});continue;}
   assert.equal(sha256(source),asset.sourceSha256,'Source hash changed: '+asset.sourcePath);
   const cacheKey=asset.sourcePath+'|'+asset.sourceSha256;
   let binding=sourceCache.get(cacheKey);
   if(!binding){
    let meshes;
    try{
     // Some already saved meshes used the established native zero-scale-to-one
     // recovery. Reuse it only to match their source corners; never alter input files.
     const recovered=recoverZeroScale(decodeLegacy(source).text);
     if(recovered.changes.length)normalizations.push({sourcePath:asset.sourcePath,sourceSha256:asset.sourceSha256,changes:recovered.changes});
     meshes=parseB3dRecovering(recovered.text,asset.sourcePath,()=>{});
    }
    catch(error){skipped.push({owner:manifest.id,source:asset.sourcePath,reason:String(error)});continue;}
    const keys=new Set<string>();let faces=0;
    for(const mesh of meshes)for(const face of mesh.faces){const corners=face.indices.map(i=>mesh.vertices[i].position);if(!crossedQuadOrder(corners))continue;faces++;
     // The standard exporter reflects X; source structure mirrors may reflect it again.
     for(const sign of [-1,1])keys.add(cornerKey(corners.map(p=>[p[0]*sign,p[1],p[2]])));
    }
    binding={keys,faces};sourceCache.set(cacheKey,binding);
   }
   if(!binding.faces)continue;
   const original=read(asset.url),g=JSON.parse(original.toString());
   const bufferUrls=(g.buffers??[]).map((b:any)=>{assert(!/^(?:[a-z]+:|\/\/)/i.test(b.uri),'External/embedded geometry buffer');return path.posix.resolve(path.posix.dirname(asset.url),b.uri);});
   const buffers:Buffer[]=bufferUrls.map(read),beforeBuffers=buffers.map(b=>Buffer.from(b));
   const count=repairCrossedQuads(g,buffers,corners=>binding!.keys.has(cornerKey(corners)));
   if(!count)continue;
   const bufferChanges:any[]=[];
   for(let i=0;i<buffers.length;i++)if(!buffers[i].equals(beforeBuffers[i])){
    const url=put(prefix+'assets/'+sha256(buffers[i])+'.bin',buffers[i]);
    bufferChanges.push({before:bufferUrls[i],after:url,sha256:sha256(buffers[i]),bytes:buffers[i].length});g.buffers[i].uri=url;
   }
   const data=json(g),url=put(prefix+'assets/'+sha256(data)+'.gltf',data);replacements.set(asset.url,url);
   sources.set(asset.sourcePath,asset.sourceSha256);
   changes.push({assetId:asset.id,sourcePath:asset.sourcePath,sourceSha256:asset.sourceSha256,before:asset.url,after:url,beforeSha256:sha256(original),afterSha256:sha256(data),quads:count,buffers:bufferChanges});
  }
  if(!changes.length)continue;
  const affected:string[]=[];
  for(const variant of Object.values(manifest.variants)as any[]){
   const service=variant.serviceUrl?JSON.parse(read(variant.serviceUrl).toString()):undefined;
   const assets=service?.assets??variant.assets;let changed=false;
   for(const asset of Object.values(assets??{})as any[]){const next=replacements.get(asset.url);if(!next)continue;
    const old=pins.get(asset.url),b=outputs.get(next)!;asset.url=next;
    if(typeof asset.bytes==='number')asset.bytes+=b.length-old.bytes;
    if(asset.sha256)asset.sha256=sha256(b);changed=true;
   }
   if(!changed)continue;affected.push(variant.id);if(service)put(variant.serviceUrl,json(service));
   variant.evidence={...variant.evidence,'GEOMETRY-REPAIRS.json':prefix+'geometry-repairs.json'};
  }
  // A second run finds no crossed faces and writes nothing. Retain any earlier
  // repair provenance rather than replacing it if a later source layer adds more.
  const prior=pins.has(prefix+'geometry-repairs.json')?JSON.parse(read(prefix+'geometry-repairs.json').toString()):undefined;
  put(prefix+'geometry-repairs.json',json({schemaVersion:1,algorithm:'coplanar-crossed-quads-v1',status:'mechanical-repair-awaiting-visual-review',provenance:{beforeManifestSha256:sha256(bytes),prior},variants:affected,changes}));
  manifest.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json(manifest.files)).slice(0,24);
  put(manifestUrl,json(manifest));
  owners.push({kind,id:manifest.id,prefix,before:sha256(bytes),manifest,outputs,changes});
 }
 const report={schemaVersion:1,root,library,catalogSha256:sha256(catalogBytes),...(selectedOwners?{selectedOwners}:{}),checkedMeshes:checked,sources:[...sources].map(([sourcePath,sha256])=>({sourcePath,sha256})),owners:owners.map(o=>({kind:o.kind,id:o.id,beforeManifestSha256:o.before,afterManifestSha256:sha256(o.outputs.get(o.prefix+'manifest.json')!),changes:o.changes})),normalizations,skipped};
 return {catalogBytes,catalog,owners,report};
}

export function auditCrossedQuads(root:string,library:string,selectedOwners?:string[]){return prepare(root,library,selectedOwners).report;}

export function stageCrossedQuads(root:string,library:string,work:string,selectedOwners?:string[]){
 root=path.resolve(root);library=path.resolve(library);work=path.resolve(work);assert(!existsSync(work),'Use a fresh work directory');
 const prepared=prepare(root,library,selectedOwners),stage=path.join(work,'public'),affected=new Map(prepared.owners.map(o=>[o.kind+'/'+o.id,o]));
 mkdirSync(path.join(stage,'content'),{recursive:true});writeFileSync(path.join(stage,'content/catalog.json'),prepared.catalogBytes);
 for(const kind of ['routes','trains']){
  mkdirSync(path.join(stage,'content',kind),{recursive:true});
  const ids=[...new Set<string>(prepared.catalog[kind].map((v:any)=>v.familyId).filter((id:unknown)=>typeof id==='string'))];
  for(const id of ids){savedName(id);const from=path.join(root,'content',kind,id),to=path.join(stage,'content',kind,id),owner=affected.get(kind+'/'+id);
   if(owner){cpSync(from,to,{recursive:true});for(const[url,b]of owner.outputs){const file=path.join(stage,url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);}}
   else symlinkSync(from,to);
  }
 }
 const verification=verifyCanonicalContent(stage),record={...prepared.report,stage,verification};writeFileSync(path.join(work,'staging.json'),json(record));return record;
}

export function activateCrossedQuads(work:string){
 work=path.resolve(work);const r=parse(path.join(work,'staging.json'));
 const guard=()=>{
  assert.equal(sha256(localRead(r.root,'content/catalog.json')),r.catalogSha256,'Catalog changed; restage');
  assert.equal(sha256(localRead(r.stage,'content/catalog.json')),r.catalogSha256,'Staged catalog changed');
  for(const source of r.sources)assert.equal(sha256(localRead(r.library,source.sourcePath)),source.sha256,'Source changed; restage');
  for(const o of r.owners){const name=`content/${o.kind}/${o.id}/manifest.json`;savedName(name);assert.equal(sha256(localRead(r.root,name)),o.beforeManifestSha256,'Owner changed; restage');assert.equal(sha256(localRead(r.stage,name)),o.afterManifestSha256,'Staged owner changed');}
 };
 guard();verifyCanonicalContent(r.root);const verification=verifyCanonicalContent(r.stage);guard();const backup=path.join(work,'original-public'),moved:any[]=[];
 mkdirSync(path.join(backup,'content'),{recursive:true});writeFileSync(path.join(backup,'content/catalog.json'),localRead(r.root,'content/catalog.json'));
 try{for(const o of r.owners){const name=`content/${o.kind}/${o.id}`,saved=path.join(backup,name);mkdirSync(path.dirname(saved),{recursive:true});renameSync(path.join(r.root,name),saved);moved.push(o);renameSync(path.join(r.stage,name),path.join(r.root,name));}}
 catch(error){for(const o of moved.reverse()){const name=`content/${o.kind}/${o.id}`;if(existsSync(path.join(r.root,name)))renameSync(path.join(r.root,name),path.join(work,'failed-'+o.kind+'-'+o.id));renameSync(path.join(backup,name),path.join(r.root,name));}throw error;}
 const result={status:'geometry-repaired-awaiting-visual-review',backup,verification,owners:r.owners.map((o:any)=>({kind:o.kind,id:o.id,quads:o.changes.reduce((s:number,c:any)=>s+c.quads,0)}))};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[command,a,b,c]=process.argv.slice(2),ownerIndex=process.argv.indexOf('--owners'),selectedOwners=ownerIndex>=0?process.argv[ownerIndex+1]?.split(','):undefined;if(ownerIndex>=0&&!selectedOwners)throw Error('Missing --owners list');if(command==='audit'&&a&&b&&c){assert(!existsSync(c),'Use a fresh report');mkdirSync(path.dirname(c),{recursive:true});const report=auditCrossedQuads(a,b,selectedOwners);writeFileSync(c,json(report));console.log(JSON.stringify({report:c,owners:report.owners.map(o=>({id:o.id,meshes:o.changes.length,quads:o.changes.reduce((s,c)=>s+c.quads,0)})),skipped:report.skipped.length}));}else if(command==='stage'&&a&&b&&c)console.log(JSON.stringify(stageCrossedQuads(a,b,c,selectedOwners)));else if(command==='activate'&&a)console.log(JSON.stringify(activateCrossedQuads(a)));else throw Error('Use audit <public-root> <source-library> <fresh-report> | stage <public-root> <source-library> <fresh-work> | activate <work>');}
