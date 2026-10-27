/** Explicit offline authoring. Publication consumes saved outputs and never invokes this tool. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {sharp,ceramic,steel,rail} from './surfaces';
import {appendRailProfiles} from '../remaster/railProfiles';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const publicRoot=path.resolve('public'),full=process.argv.includes('--all');
const output=path.resolve(process.env.F_REMASTER_CANDIDATE??`reference-content/remaster/candidates/f-faithful-${full?'v1':'sample-v1'}`);
if(existsSync(path.join(output,'approval.json')))throw Error('Use a new candidate directory; do not overwrite saved candidate evidence');
mkdirSync(path.join(output,'assets'),{recursive:true});
const manifestBytes=readFileSync('public/content/routes/nyc-f/manifest.json'),manifest=JSON.parse(manifestBytes.toString());
const pins=new Map<string,any>(manifest.files.map((p:any)=>[p.url,p]));
const cache=new Map<string,Buffer>();
function source(url:string){if(cache.has(url))return cache.get(url)!;const b=readFileSync(path.join(publicRoot,url)),pin=pins.get(url);if(!pin||pin.sha256!==sha(b)||pin.bytes!==b.length)throw Error(`Changed/unpinned source ${url}`);cache.set(url,b);return b;}
const outputs=new Map<string,any>();
function put(ext:string,b:Buffer){const file='assets/'+sha(b)+ext;writeFileSync(path.join(output,file),b);outputs.set(file,{path:file,bytes:b.length,sha256:sha(b),...(ext==='.png'?{width:b.readUInt32BE(16),height:b.readUInt32BE(20)}:{})});return file;}
const variantIds=Object.keys(manifest.variants).filter(id=>id!=='nyc-f'&&(full||id==='route-08e23b193acff69f'));
const assets=new Map<string,any>(),variants:any[]=[];
for(const id of variantIds){const v=manifest.variants[id],b=source(v.serviceUrl),s=JSON.parse(b.toString());variants.push({id,serviceUrl:v.serviceUrl,serviceSha256:sha(b),placementsSha256:sha(JSON.stringify(s.placements)),stations:s.serviceStops.map((stop:any)=>({id:stop.id,name:stop.name,positionMeters:stop.positionMeters})),endMeters:s.route.segments.reduce((sum:number,segment:any)=>sum+segment.lengthMeters,0)});for(const a of Object.values(s.assets) as any[])assets.set(a.id,a);}
const generationRoot=path.resolve('reference-content/remaster/candidates/f-faithful-v1/generated'),generated=JSON.parse(readFileSync(path.join(generationRoot,'records.json'),'utf8'));
for(const r of generated){const local=path.join(generationRoot,r.id+'.png');if(!existsSync(local))copyFileSync(r.generatedPath,local);r.file=r.id+'.png';r.sha256=sha(readFileSync(local));delete r.generatedPath;}
writeFileSync(path.join(generationRoot,'records.json'),json(generated));
const concrete=await sharp(readFileSync(path.join(generationRoot,'concrete.png'))).resize(512,512,{fit:'fill',kernel:'lanczos3'}).png().toBuffer();
const timber=await sharp(readFileSync(path.join(generationRoot,'timber.png'))).resize(128,512,{fit:'fill',kernel:'lanczos3'}).png().toBuffer();
const skyRecord=JSON.parse(readFileSync(path.join(generationRoot,'sky-record.json'),'utf8'));
const skyFile=path.join(generationRoot,'urban-sky.png');if(!existsSync(skyFile))copyFileSync(skyRecord.generatedPath,skyFile);
skyRecord.file='urban-sky.png';skyRecord.sha256=sha(readFileSync(skyFile));delete skyRecord.generatedPath;writeFileSync(path.join(generationRoot,'sky-record.json'),json(skyRecord));generated.push(skyRecord);
const sky=await sharp(readFileSync(skyFile)).resize(1024,512,{fit:'fill',kernel:'lanczos3'}).png().toBuffer();
const images=new Map<string,any>(),generatedFiles=new Map<string,string>();
const named=(name:string,b:Buffer)=>{if(!generatedFiles.has(name))generatedFiles.set(name,put('.png',b));return generatedFiles.get(name)!;};
for(const a of assets.values()){
 if(a.kind!=='texture'||images.has(a.url))continue;
 const name=path.posix.basename(a.sourcePath).toLowerCase(),b=source(a.url),w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 let bytes:Buffer|undefined,recipe:string|undefined;
 if(a.sourcePath==='../OpenBVE/assets/Compatibility/Uchibo/Back_Mt.png'){bytes=sky;recipe='saved-generic-urban-sky-replaces-mountain-compatibility-backdrop';}
 else if(/^cementslab(?:3)?(?:light)?\.bmp$/.test(name)||a.sourcePath.endsWith('/4thAve/concrete2.bmp')||a.sourcePath.endsWith('/smith/Concrete.bmp')){bytes=concrete;recipe='saved-generated-concrete-512';}
 else if(/^wood [123]\.bmp$/.test(name)){bytes=w>h?await sharp(timber).rotate(90).png().toBuffer():timber;recipe='saved-generated-timber-128x512-source-grain-orientation';}
 else if(name==='rail.bmp'||name==='railside.bmp'){bytes=await rail(w,h,name==='railside.bmp');recipe='authored-matte-rail-v1';}
 else if((name==='tile.bmp'||name==='tiles2.bmp')&&w>=128&&h<=64){bytes=await ceramic(w,h);recipe='authored-ceramic-source-eight-pixel-grid-v1';}
 else if(/^(?:beamside|beammid)[_ -]?(?:gr|red|blue|litgr|green)\.bmp$/.test(name)){
  const stats=await sharp(b).stats(),color=stats.channels.slice(0,3).map((c:any)=>c.mean/255);bytes=await steel(w,h,color,name);recipe='authored-steel-profile-source-average-colour-v1';
 }
 if(bytes&&recipe)images.set(a.url,{sourceUrl:a.url,sourceSha256:sha(b),sourcePaths:[...assets.values()].filter(x=>x.url===a.url).map(x=>x.sourcePath),file:named(sha(bytes),bytes),recipe,sourceDimensions:[w,h],outputDimensions:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]});
}
const railImages=new Set([...assets.values()].filter(a=>a.kind==='texture'&&path.posix.basename(a.sourcePath).toLowerCase()==='rail.bmp').map(a=>a.url));
const priorRoot=path.resolve('reference-content/remaster/candidates/nyc-departure-v1'),priorBytes=readFileSync(path.join(priorRoot,'manifest.json')),prior=JSON.parse(priorBytes.toString());
const priorPins=new Map<string,any>(prior.files.map((f:any)=>[f.file,f]));
function priorFile(file:string){if(file.includes('..')||path.isAbsolute(file))throw Error('Unsafe prior candidate dependency');const b=readFileSync(path.join(priorRoot,file)),pin=priorPins.get(file);if(!pin||sha(b)!==pin.sha256||b.length!==pin.bytes)throw Error(`Changed prior saved candidate ${file}`);return b;}
function importPrior(file:string):string{const b=priorFile(file);if(!file.endsWith('.gltf'))return put(path.extname(file),b);const g=JSON.parse(b.toString());for(const r of [...g.buffers??[],...g.images??[]])r.uri=path.posix.basename(importPrior(path.posix.join(path.posix.dirname(file),r.uri)));return put('.gltf',json(g));}
const meshes:any[]=[],seen=new Set<string>();
for(const a of assets.values()){
 if(a.kind!=='mesh'||seen.has(a.url))continue;seen.add(a.url);
 // Saved architectural detail is source-bound; animated signal states are deliberately excluded.
 const priorEntry=prior.entries.find((e:any)=>!e.id.includes('signal')&&e.sourcePath===a.sourcePath&&e.sourceSha256===a.sourceSha256);
 if(priorEntry){meshes.push({sourceUrl:a.url,sourceSha256:sha(source(a.url)),sourcePath:a.sourcePath,file:importPrior(priorEntry.remastered.url),recipe:'saved-nyc-departure-source-matched',materialMode:'pbr',priorEntry:priorEntry.id,addedRailQuads:0});continue;}
 const g=JSON.parse(source(a.url).toString()),original=structuredClone(g);
 // Signal geometries, operational signs, transparency and live state meshes are preserved.
 const protectedMesh=/signal|glow|marker|beacon|speed|tripper|optrip/i.test(a.sourcePath);
 let changed=false;
 const buffers=(g.buffers??[]).map((b:any)=>source(path.posix.resolve(path.posix.dirname(a.url),b.uri)));
 const detail=protectedMesh?{quads:0,triangles:0,binary:Buffer.alloc(0)}:appendRailProfiles(g,buffers,railImages);
 if(detail.quads){const file=put('.bin',detail.binary);g.buffers.at(-1).uri=path.posix.basename(file);changed=true;}
 for(const image of g.images??[]){const url=path.posix.resolve(path.posix.dirname(a.url),image.uri),replacement=protectedMesh?undefined:images.get(url);if(replacement){image.uri=path.posix.basename(replacement.file);changed=true;}else image.uri=path.posix.basename(put(path.extname(url),source(url)));}
 for(let i=0;i<(original.buffers??[]).length;i++){const uri=path.posix.resolve(path.posix.dirname(a.url),original.buffers[i].uri);g.buffers[i].uri=path.posix.basename(put(path.extname(uri),source(uri)));}
 if(changed)meshes.push({sourceUrl:a.url,sourceSha256:sha(source(a.url)),sourcePath:a.sourcePath,file:put('.gltf',json(g)),recipe:detail.quads?'source-surfaces-and-append-only-rail-profiles':'source-bound-surface-replacements',addedRailQuads:detail.quads,addedTriangles:detail.triangles});
}
const mappings={schemaVersion:1,sourceFamilyId:'nyc-f',targetFamilyId:'nyc-f-remastered',sourceManifestSha256:sha(manifestBytes),variants,images:[...images.values()],meshes};
writeFileSync(path.join(output,'mappings.json'),json(mappings));
writeFileSync(path.join(output,'approval.json'),json({schemaVersion:1,sourceStudy:{status:'style-selected',style:'A — Faithful realism',userEvidence:['A — Faithful realism','i basically think they all look great so lets go with the lowest effort one'],conceptSha256:'664a65feb2fe235e3ad14a6e47b8b6d27bba86d0ae9878f385114e1cef3e9c88'},exportedCandidate:{status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false},scope:full?'Full supplied F family visual pass':'Representative full-service preview before family expansion',mappingsSha256:sha(readFileSync(path.join(output,'mappings.json'))),outputs:[...outputs.values()],tooling:Object.fromEntries(['author.ts','surfaces.ts','geometry.ts'].map(file=>[file,sha(readFileSync('tools/f-remaster/'+file))])),generatedInputs:generated,priorCandidateManifestSha256:sha(priorBytes),limitations:['Generated source-bound concrete and timber are artistic restorations, not measured material scans','New generic urban daylight panorama replaces the mountain compatibility image; not a surveyed skyline; original black/tunnel transitions retained','Code-authored tile and steel detail approximates surface wear; source signs, station mosaics and colour bands retained','Original imported geometry/layout/operations and announced stopping patterns retained; existing import limitations remain','Representative browser review and user acceptance are separate from saved-file verification']}));
console.log(JSON.stringify({output,variants:variants.length,images:images.size,meshes:meshes.length,railQuads:meshes.reduce((n,m)=>n+m.addedRailQuads,0),savedFiles:outputs.size}));
