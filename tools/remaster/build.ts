import {publishSavedIslandRemaster} from './publish';
import path from 'node:path';
const publicRoot=path.resolve(process.env.CONTENT_PUBLIC_ROOT??'reference-content/staging/public');
import { readFile, readdir } from 'node:fs/promises';
import { publishImmutable } from '../../src/remaster/publish';
import { validateRangeOverrides } from '../../src/remaster/overrides';
import { packageRemaster, sha256 } from '../../src/remaster/package';
const saved:Record<string,Uint8Array>={};
const approved=process.env.REMASTER_APPROVED_DIRECTORY??'reference-content/remaster/candidates/island-softened-v1';
for(const file of (await readdir(approved,{recursive:true})).sort()) if(/\.(gltf|bin|png|json)$/.test(file)&&!['ranges.json','provenance.json','approval.json','runtime-review.json'].includes(file)) saved[file]=await readFile(`${approved}/${file}`);
saved['approval.json']=await readFile(`${approved}/approval.json`);
const source=JSON.parse(await readFile(path.join(publicRoot,'content/island-line/manifest.json'),'utf8'));
const service=JSON.parse(await readFile(path.join(publicRoot,'content/island-line/service.json'),'utf8'));
const ranges=JSON.parse(await readFile(`${approved}/ranges.json`,'utf8'));
const conflicts=validateRangeOverrides(service,ranges,Object.keys(saved),saved['route.json']?JSON.parse(Buffer.from(saved['route.json']).toString()):undefined);
if(conflicts.length)throw Error(conflicts.join('\n'));
const provenanceBytes=await readFile(`${approved}/provenance.json`);
const provenance=JSON.parse(provenanceBytes.toString());
const sourceHashes=Object.fromEntries(Object.entries(provenance).filter(([,value])=>typeof value==='string'));
if(saved['route.json']) {
 saved['provenance.json']=provenanceBytes;
 const approval=JSON.parse(Buffer.from(saved['approval.json']).toString());
 for(const output of approval.outputs??[]) {
  const bytes=await readFile(`${approved}/${output.path}`);
  if(bytes.length!==output.bytes||sha256(bytes)!==output.sha256)throw Error(`Saved candidate output changed: ${output.path}; review and author a new candidate before packaging`);
 }
 if(!approval.outputs?.length)throw Error('Complete route candidate requires saved output hashes');
}

const {manifest,files}=packageRemaster(saved,service,source,{...sourceHashes,currentSourceManifest:sha256(JSON.stringify(source)),packagerSha256:sha256(await readFile('src/remaster/package.ts')),builderSha256:sha256(await readFile('tools/remaster/build.ts')),validatorSha256:sha256(await readFile('src/remaster/overrides.ts')),publisherSha256:sha256(await readFile('src/remaster/publish.ts'))},ranges);
const sourcePrefix=`/content/remastered/${manifest.buildId}/source/`;
manifest.serviceUrl=source.serviceUrl.replace('/content/island-line/',sourcePrefix);
manifest.trainUrl=source.trainUrl.replace('/content/island-line/',sourcePrefix);
for(const entry of source.files) {
 const relative=entry.url.replace('/content/island-line/','');
 let bytes=await readFile(path.join(publicRoot,entry.url));
 if(sha256(bytes)!==entry.sha256) throw Error(`Changed source file ${entry.url}: rebuild imported content before packaging`);
 if(/\.(json|gltf)$/.test(relative)) bytes=Buffer.from(bytes.toString('utf8').replaceAll('/content/island-line/',sourcePrefix));
 files.set(`source/${relative}`,bytes);
 const id=`source/${relative}`;
 manifest.resources[id]={id,url:sourcePrefix+relative,sha256:sha256(bytes),bytes:bytes.length,kind:relative.endsWith('.gltf')?'gltf':relative.endsWith('.bin')?'buffer':relative.endsWith('.wav')?'audio':relative.endsWith('.png')?'texture':'metadata',dependencies:[]};
}
for(const resource of Object.values(manifest.resources)) {
 if(!resource.id.startsWith('source/') || !/\.(gltf|json)$/.test(resource.id)) continue;
 const value=JSON.parse(Buffer.from(files.get(resource.id)!).toString('utf8'));
 const references:string[]=[];
 const visit=(entry:unknown)=>{if(typeof entry==='string'&&entry.startsWith(sourcePrefix)) references.push(entry);else if(Array.isArray(entry))entry.forEach(visit);else if(entry&&typeof entry==='object')Object.values(entry).forEach(visit)}; visit(value);
 if(resource.kind==='gltf') for(const item of [...(value.buffers??[]),...(value.images??[])]) if(item.uri&&!item.uri.startsWith('data:')) references.push(new URL(item.uri,`http://local${resource.url}`).pathname);
 resource.dependencies=[...new Set(references.map(url=>Object.values(manifest.resources).find(r=>r.url===url)?.id).filter((id):id is string=>!!id&&id!==resource.id))];
}
const json=JSON.stringify(manifest,null,2)+'\n';
await publishImmutable(path.join(publicRoot,'content/remastered'),manifest.buildId,files,json);
console.log(JSON.stringify({buildId:manifest.buildId,files:files.size,bytes:[...files.values()].reduce((s,b)=>s+b.length,0),manifestSha256:sha256(json)}));

await publishSavedIslandRemaster(publicRoot, '/content/remastered/manifest.json', path.resolve('public'));
