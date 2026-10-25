import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {ContentManifest, ImportedService} from '../../src/content/imported';
import {publishImmutable} from '../../src/remaster/publish';
import {validateRemasterOverrides, type RemasterOverride} from '../../src/remaster/overrides';
export const STILLWELL_LAUNCH_ID='nyc-f-remastered-r46';
export const STILLWELL_ROUTE_ID='nyc-f-remastered';
export const STILLWELL_PREFIX=`/content/library/${STILLWELL_LAUNCH_ID}/`;
const sourcePrefix='/content/library/nyc-f-r46/';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const safe=(name:string)=>{if(!name||path.isAbsolute(name)||/[?#\\]/.test(name)||name.split('/').includes('..'))throw Error(`Unsafe saved path ${name}`);return name;};
export function validateStillwellTargets(service:ImportedService, entries:any[], overrides:RemasterOverride[]) {
 const selected=entries.filter(e=>e.id.startsWith('stillwell-'));
 if(selected.length!==3||new Set(selected.map(e=>e.targetId)).size!==3)throw Error('Expected three unique Stillwell targets');
 const mappings=overrides.filter(o=>selected.some(e=>e.id===o.id));
 const errors=validateRemasterOverrides(service.assets,mappings);
 if(mappings.length!==3||errors.length)throw Error(`Invalid Stillwell overrides: ${errors.join('; ')}`);
 for(const e of selected){const asset=service.assets[e.targetId],o=mappings.find(o=>o.id===e.id)!;if(asset.sourcePath!==e.sourcePath||asset.sourceSha256!==e.sourceSha256||o.targetId!==e.targetId||o.replacementResourceId!==e.id)throw Error(`Stillwell source mapping differs: ${e.id}`);if(!service.placements.some(p=>p.assetId===e.targetId))throw Error(`Unplaced Stillwell target ${e.id}`);}
 return selected;
}
export async function buildStillwell(publicRoot=path.resolve('public'), saved=path.resolve('reference-content/remaster/candidates/nyc-source-v1'), library=path.resolve('reference-content/library')) {
 const read=(name:string)=>readFileSync(path.join(saved,safe(name)));
 const savedManifestBytes=read('manifest.json'), candidate=JSON.parse(savedManifestBytes.toString()), provenance=JSON.parse(read('provenance.json').toString());
 const listed=new Map<string,any>();
 for(const f of candidate.files){safe(f.file);if(listed.has(f.file))throw Error(`Duplicate saved resource ${f.file}`);listed.set(f.file,f);const bytes=read(f.file);if(bytes.length!==f.bytes||sha(bytes)!==f.sha256)throw Error(`Saved resource changed ${f.file}`);}
 const locked=new Set<string>();
 for(const d of provenance.dependencies){safe(d.sourcePath);if(locked.has(d.sourcePath))throw Error(`Duplicate source lock ${d.sourcePath}`);locked.add(d.sourcePath);if(sha(readFileSync(path.join(library,d.sourcePath)))!==d.sha256)throw Error(`Changed source dependency ${d.sourcePath}`);}
 for(const e of candidate.entries)for(const variant of ['original','remastered']){if(!listed.has(e[variant].url))throw Error(`Unlisted model ${e.id}`);const g=JSON.parse(read(e[variant].url).toString());for(const dep of [...g.buffers??[],...g.images??[]])if(!listed.has(safe(dep.uri)))throw Error(`Unlisted glTF dependency ${dep.uri}`);}
 const sourceBytes=readFileSync(path.join(publicRoot,sourcePrefix,'manifest.json')), source:ContentManifest=JSON.parse(sourceBytes.toString());
 if(source.buildId!=='84f392af6282b3013177')throw Error(`Changed pinned F source build ${source.buildId}`);
 const local=(url:string)=>{if(!url.startsWith(sourcePrefix))throw Error(`Source URL outside namespace ${url}`);return path.join(publicRoot,sourcePrefix,safe(url.slice(sourcePrefix.length)));};
 const original:ImportedService=JSON.parse(readFileSync(local(source.serviceUrl)).toString());
 const entries=validateStillwellTargets(original,candidate.entries,JSON.parse(read('overrides.json').toString()));
 const version=sha(Buffer.concat([sourceBytes,savedManifestBytes,readFileSync(fileURLToPath(import.meta.url))])).slice(0,24), prefix=STILLWELL_PREFIX+version+'/';
 const rewrite=(v:any):any=>typeof v==='string'?(v.startsWith(sourcePrefix)?prefix+v.slice(sourcePrefix.length):v):Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rewrite(x)])):v;
 const files=new Map<string,Uint8Array>();
 for(const f of source.files){let bytes=readFileSync(local(f.url));if(bytes.length!==f.bytes||sha(bytes)!==f.sha256)throw Error(`Changed source runtime resource ${f.url}`);if(/\.(json|gltf)$/.test(f.url))bytes=Buffer.from(JSON.stringify(rewrite(JSON.parse(bytes.toString()))));files.set(rewrite(f.url),bytes);}
 const service:ImportedService=rewrite(original);service.id=STILLWELL_LAUNCH_ID;service.title='F — Remastered · Stillwell Avenue → Neptune Avenue';service.route.id=STILLWELL_ROUTE_ID;service.route.name='F — Remastered';service.scenario.id=STILLWELL_LAUNCH_ID;service.scenario.routeId=STILLWELL_ROUTE_ID;
 const coverage=entries.map(e=>{const placements=original.placements.filter(p=>p.assetId===e.targetId);return {id:e.id,targetId:e.targetId,placementCount:placements.length,startMeters:Math.min(...placements.map(p=>p.positionMeters)),endMeters:Math.max(...placements.map(p=>p.positionMeters)),placementIds:placements.map(p=>p.id)};});
 const copied=new Set<string>();const copy=(name:string)=>{safe(name);if(copied.has(name))return;copied.add(name);if(!listed.has(name))throw Error(`Unlisted saved resource ${name}`);const bytes=read(name);files.set(prefix+'saved/'+name,bytes);if(name.endsWith('.gltf')){const g=JSON.parse(bytes.toString());for(const d of [...g.buffers??[],...g.images??[]])copy(d.uri);}};
 for(const e of entries){copy(e.remastered.url);const asset=service.assets[e.targetId];asset.url=prefix+'saved/'+e.remastered.url;asset.bytes=read(e.remastered.url).length+JSON.parse(read(e.remastered.url).toString()).buffers.reduce((total:number,b:{uri:string})=>total+read(b.uri).length,0);asset.materialMode='pbr';}
 for(const name of ['approval.json','provenance.json','overrides.json','manifest.json'])files.set(prefix+'evidence/'+name,read(name));
 files.set(prefix+'coverage.json',Buffer.from(JSON.stringify({sourceBuildId:source.buildId,coverage,excludedCandidateIds:candidate.entries.filter((e:any)=>!entries.includes(e)).map((e:any)=>e.id),scope:'Three Stillwell scenery modules only; source R46 cab, operating data and audio retained.'},null,2)));
 files.set(rewrite(source.serviceUrl),Buffer.from(JSON.stringify(service)));
 const manifest:ContentManifest={...rewrite(source),id:STILLWELL_LAUNCH_ID,buildId:'',files:[...files].map(([url,b])=>({url,sha256:sha(b),bytes:b.length})).sort((a,b)=>a.url.localeCompare(b.url)),sources:[...source.sources,{path:sourcePrefix+'manifest.json',sha256:sha(sourceBytes)},{path:'reference-content/remaster/candidates/nyc-source-v1/manifest.json',sha256:sha(savedManifestBytes)}]};
 manifest.presentation={...manifest.presentation!,sceneryLighting:'daylight',remasterCoverage:{label:'Stillwell Avenue scenery candidate',summary:'Three source-bound Stillwell scenery modules; source R46 cab and audio retained.',candidateStatus:JSON.parse(read('approval.json').toString()).exportedCandidate.status,sourceBuildId:source.buildId,startMeters:950,endMeters:1175,replacements:coverage,referenceViews:[{distanceMeters:1000,label:'Stillwell platform and canopy'},{distanceMeters:1100,label:'Stillwell canopy and wall'}]}};
 manifest.buildId=sha(JSON.stringify(manifest.files)).slice(0,20);
 await publishImmutable(path.join(publicRoot,STILLWELL_PREFIX),version,new Map([...files].map(([url,b])=>[url.slice(prefix.length),b])),JSON.stringify(manifest,null,2));
 return {manifest,coverage};
}

export function verifyStillwell(publicRoot=path.resolve('public')) {
 const read=(url:string)=>readFileSync(path.join(publicRoot,url));
 const manifest:ContentManifest=JSON.parse(read(STILLWELL_PREFIX+'manifest.json').toString());
 const source:ContentManifest=JSON.parse(read(sourcePrefix+'manifest.json').toString());
 const original:ImportedService=JSON.parse(read(source.serviceUrl).toString()), service:ImportedService=JSON.parse(read(manifest.serviceUrl).toString());
 const pinned=new Map(manifest.files.map(f=>[f.url,f]));
 const versionPrefix=path.posix.dirname(manifest.serviceUrl)+'/';
 for(const f of manifest.files){if(!f.url.startsWith(versionPrefix))throw Error(`Escaping Stillwell namespace ${f.url}`);const bytes=read(f.url);if(bytes.length!==f.bytes||sha(bytes)!==f.sha256)throw Error(`Stillwell delivery changed ${f.url}`);}
 const normalize=(v:any):any=>typeof v==='string'?(v.startsWith(versionPrefix)?sourcePrefix+v.slice(versionPrefix.length):v):Array.isArray(v)?v.map(normalize):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,normalize(x)])):v;
 const normalized:ImportedService=normalize(service);
 const coverage=manifest.presentation?.remasterCoverage;
 if(!coverage||coverage.candidateStatus!=='awaiting-user-visual-review'||coverage.sourceBuildId!==source.buildId||coverage.replacements.length!==3)throw Error('Missing candidate coverage/provenance');
 if(service.id!==STILLWELL_LAUNCH_ID||service.scenario.routeId!==STILLWELL_ROUTE_ID||service.scenario.trainId!=='r46')throw Error('Stillwell identity mismatch');
 normalized.id=original.id;normalized.title=original.title;normalized.route.id=original.route.id;normalized.route.name=original.route.name;normalized.scenario.id=original.scenario.id;normalized.scenario.routeId=original.scenario.routeId;
 for(const r of coverage.replacements){const asset=service.assets[r.targetId];if(asset.materialMode!=='pbr'||!asset.url.startsWith(versionPrefix+'saved/'))throw Error(`Missing PBR replacement ${r.id}`);const placements=original.placements.filter(p=>p.assetId===r.targetId);if(JSON.stringify(placements.map(p=>p.id))!==JSON.stringify(r.placementIds)||placements.length!==r.placementCount||Math.min(...placements.map(p=>p.positionMeters))!==r.startMeters||Math.max(...placements.map(p=>p.positionMeters))!==r.endMeters)throw Error(`Changed coverage ${r.id}`);normalized.assets[r.targetId]=original.assets[r.targetId];}
 if(JSON.stringify(normalized)!==JSON.stringify(original))throw Error('Scenery substitution changed source service state or non-target assets');
 if(!read(manifest.trainUrl).equals(read(source.trainUrl)))throw Error('Source R46 operating/audio train changed');
 if(!service.panelUrl||!read(service.panelUrl).equals(read(original.panelUrl!)))throw Error('Source R46 cab changed');
 for(const asset of Object.values(service.assets))if(!pinned.has(asset.url))throw Error(`Unpinned Stillwell asset ${asset.id}`);
 return {manifest,service,coverage};
}
