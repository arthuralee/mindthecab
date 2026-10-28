/** Layer reviewed station artwork onto an existing saved material candidate. Never activates it. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {sha256,pinnedRead,localRead} from '../content/saved-inputs';
import {sharp} from '../f-remaster/surfaces';
import {stationArtwork,stationSurface} from './stationSurfaces';
import {retileStationUv} from './stationUv';
import {withAtlasAlpha} from '../remaster/textureAlpha';
import {matchStationInfill} from './stationMaterials';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const [base,planFile,destination,textureCache]=process.argv.slice(2);assert(base&&planFile&&destination,'Use <saved-base-candidate> <station-plan.json> <fresh-candidate> [saved-texture-cache-candidate]');
const out=path.resolve(destination);assert(!existsSync(out),'Use a fresh candidate');mkdirSync(out,{recursive:true});
const parentBytes=readFileSync(path.join(base,'candidate.json')),parent=JSON.parse(parentBytes.toString()),planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()),prefix=`/content/routes/${parent.targetFamily}/`;
const pins=new Map<string,any>(parent.outputs.map((p:any)=>[p.url,p])),outputs=new Map<string,any>();
const read=(url:string)=>{assert(url.startsWith(prefix),'Source escaped base family');return pinnedRead(path.join(base,'public'),url.slice(1),pins.get(url));};
const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(out,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;};
const asset=(ext:string,b:Buffer)=>put(prefix+'assets/'+sha256(b)+ext,b);
for(const pin of parent.outputs)put(pin.url,read(pin.url));
const sourceManifest=JSON.parse(read(prefix+'manifest.json').toString()),manifest=structuredClone(sourceManifest),imageMap=new Map<string,any>(),mappings:any[]=[];
const cached=textureCache?JSON.parse(readFileSync(path.join(textureCache,'candidate.json'),'utf8')):undefined;
if(cached)assert(cached.stationLayer?.toolVersion==='piccadilly-stations-1'&&cached.stationLayer.parentManifestSha256===parent.manifestSha256,'Texture cache parent conflict');
const cachePins=new Map<string,any>((cached?.outputs??[]).map((p:any)=>[p.url,p]));
const alphaPolicy='Source alpha mapped across complete normalized UV envelope v2';
async function apertures(source:Buffer,art:Buffer,width:number,height:number){
 const input=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true}),rgb=await sharp(art).removeAlpha().raw().toBuffer();assert.equal(input.info.channels,4);
 const alpha=Buffer.alloc(input.info.width*input.info.height);for(let i=0;i<alpha.length;i++)alpha[i]=input.data[i*4+3];
 return sharp(withAtlasAlpha(rgb,width,height,alpha,input.info.width,input.info.height),{raw:{width,height,channels:4}}).png().toBuffer() as Promise<Buffer>;
}
for(const t of plan.textures){
 assert(!imageMap.has(t.sourceUrl),'Duplicate source treatment');const old=read(t.sourceUrl);assert.equal(sha256(old),t.sourceSha256,'Station source changed');
 const art=stationArtwork(t),cachedMap=cached?.stationLayer.mappings.find((m:any)=>m.sourceUrl===t.sourceUrl&&m.sourceSha256===t.sourceSha256&&m.svgSha256===sha256(art.svg));
 if(cachedMap){let b=pinnedRead(path.join(textureCache!,'public'),cachedMap.url.slice(1),cachePins.get(cachedMap.url));const svg=localRead(textureCache!,cachedMap.svgPath);assert.equal(sha256(svg),cachedMap.svgSha256,'Changed cached vector');if(['wall','platform-wall'].includes(t.recipe))b=await apertures(old,b,cachedMap.width,cachedMap.height);const url=asset('.png',b);mkdirSync(path.join(out,'vectors'),{recursive:true});writeFileSync(path.join(out,cachedMap.svgPath),svg);const next={...cachedMap,url,bytes:b.length,sha256:sha256(b),alphaPolicy:['wall','platform-wall'].includes(t.recipe)?alphaPolicy:cachedMap.alphaPolicy,cachedFrom:path.resolve(textureCache!)};imageMap.set(t.sourceUrl,next);mappings.push(next);continue;}
 const surface=await stationSurface(t);let bytes=surface.bytes;
 if(['wall','platform-wall'].includes(t.recipe)){
  bytes=await apertures(old,bytes,surface.width,surface.height);
 }
 const url=asset('.png',bytes),svgPath='vectors/'+sha256(surface.svg)+'.svg';mkdirSync(path.join(out,'vectors'),{recursive:true});writeFileSync(path.join(out,svgPath),surface.svg);
 const record={...t,url,sha256:sha256(bytes),bytes:bytes.length,width:surface.width,height:surface.height,svgPath,svgSha256:sha256(surface.svg),alphaPolicy:['wall','platform-wall'].includes(t.recipe)?alphaPolicy:'New opaque vector artwork'};imageMap.set(t.sourceUrl,record);mappings.push(record);
}
const meshes=new Map<string,any>(),meshMappings:any[]=[],coverage:any[]=[];
for(const [id,v]of Object.entries(sourceManifest.variants)as [string,any][]){
 const original=JSON.parse(read(v.serviceUrl).toString()),service=structuredClone(original);
 for(const a of Object.values(original.assets)as any[]){
  if(a.kind!=='mesh'||meshes.has(a.url))continue;
  const g=JSON.parse(read(a.url).toString()),imageRefs=(g.images??[]).map((i:any)=>path.posix.resolve(path.posix.dirname(a.url),i.uri));
  if(!imageRefs.some((url:string)=>imageMap.has(url)))continue;
  const wall=imageRefs.map((url:string)=>imageMap.get(url)).find((t:any)=>['wall','platform-wall'].includes(t?.recipe)),paintMaterials=wall?.base?matchStationInfill(g,wall.base):[];
  const buffers=g.buffers.map((b:any)=>Buffer.from(read(path.posix.resolve(path.posix.dirname(a.url),b.uri))));let uvPrimitives=0;
  for(const mesh of g.meshes)for(const p of mesh.primitives){
   const t=g.materials[p.material]?.pbrMetallicRoughness?.baseColorTexture;if(!t)continue;const treatment=imageMap.get(imageRefs[g.textures[t.index].source]);if(!treatment?.uvMode)continue;
   if(retileStationUv(g,buffers,p,treatment))uvPrimitives++;
  }
  if(uvPrimitives)for(const [i,b]of g.buffers.entries())b.uri=asset('.bin',buffers[i]);
  for(const [i,image]of (g.images??[]).entries())if(imageMap.has(imageRefs[i]))image.uri=imageMap.get(imageRefs[i]).url;
  const bytes=json(g),url=asset('.gltf',bytes),replacement={url,bytes:bytes.length,sha256:sha256(bytes)};meshes.set(a.url,replacement);meshMappings.push({sourceUrl:a.url,sourceSha256:sha256(read(a.url)),sourcePath:a.sourcePath,...replacement,uvPrimitives,paintMaterials,primitives:g.meshes.reduce((n:number,m:any)=>n+m.primitives.length,0)});
 }
 for(const a of Object.values(service.assets)as any[]){const replacement=meshes.get(a.url)??imageMap.get(a.url);if(replacement){const {url,bytes,sha256,width,height}=replacement;Object.assign(a,{url,bytes,sha256,...(width?{width,height}:{})});}}
 for(const key of Object.keys(original).filter(k=>k!=='assets'))assert.deepEqual(service[key],original[key],'Nonvisual station-layer drift');
 put(v.serviceUrl,json(service));const changedPlacements=original.placements.filter((p:any)=>meshes.has(original.assets[p.assetId].url)).length;
 const stations=original.serviceStops.map((s:any)=>({id:s.id,name:s.name,changedPlacements:original.placements.filter((p:any)=>Math.abs(p.positionMeters-s.positionMeters)<=150&&meshes.has(original.assets[p.assetId].url)).length}));coverage.push({id,changedPlacements,placements:original.placements.length,stations});
 const evidenceUrl=prefix+`variants/${id}/STATIONS.json`;manifest.variants[id].evidence['STATIONS.json']=evidenceUrl;manifest.variants[id].evidence['STATION-MAPPINGS.json']=prefix+'station-evidence/mappings.json';
 put(evidenceUrl,json({schemaVersion:1,provenance:{parentManifestSha256:parent.manifestSha256,planSha256:sha256(planBytes),coverage:coverage.at(-1),mappingsEvidenceName:'STATION-MAPPINGS.json'}}));
 const notesUrl=v.evidence['REMASTER.md'];put(notesUrl,Buffer.concat([Buffer.from(`# ${service.title}: station texture pass\n\nSaved vector-authored ceramic/panel surfaces, exact station lettering and roundels, restrained station palettes, generic decorative posters and calibrated platform paving replace dated atlas artwork at 20 underground stations. The source colour families are retained with simplified decorative tile patterns; these are artistic restorations, not photographic reconstructions. Source wall UV envelopes and alpha apertures, source poses, all operating fields, train/cab and audio are retained. Paving UVs use metre units while retaining the safety-line U coordinates and authored stripe positions. Per-variant STATIONS.json identifies actual station coverage; untargeted artwork remains the original fallback. New station artwork awaits user visual acceptance.\n\n## Previous material pass (historical scope)\n\n`),read(notesUrl)]));
}
const record={schemaVersion:1,toolVersion:'piccadilly-stations-1',alphaPolicy,parentCandidate:path.resolve(base),parentCandidateSha256:sha256(parentBytes),parentManifestSha256:parent.manifestSha256,planSha256:sha256(planBytes),toolHashes:Object.fromEntries(['stations.ts','stationSurfaces.ts','stationUv.ts','stationMaterials.ts','../remaster/textureAlpha.ts'].map(name=>[name,sha256(readFileSync(new URL(name,import.meta.url)))])),sharpVersion:sharp.versions.sharp,mappings,meshes:meshMappings,coverage};
put(prefix+'station-evidence/mappings.json',json({schemaVersion:1,provenance:record}));
put(prefix+'station-evidence/approval.json',json({status:'awaiting-runtime-and-user-review',mappingsSha256:sha256(json(record)),parentAcceptanceTransferred:false}));
for(const v of Object.values(manifest.variants)as any[])v.evidence['station-approval.json']=prefix+'station-evidence/approval.json';
put(prefix+'REMASTER.md',Buffer.from('# Piccadilly station texture pass\n\nAll three remastered service variants retain the saved material/geometry repairs and now include redrawn surfaces, signs and roundels at 20 underground stations, with shared platform paving. Source poses, operations, train and recordings are unchanged. Per-variant STATIONS.json and station-evidence/approval.json record scope and pending user acceptance. Original source art remains in the retained original family and saved parent.\n'));
manifest.files=[...outputs.values()].filter(p=>p.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);
put(prefix+'manifest.json',json(manifest));writeFileSync(path.join(out,'candidate.json'),json({...parent,parentTargetManifestSha256:parent.manifestSha256,stationLayer:record,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]}));
console.log(JSON.stringify({candidate:out,buildId:manifest.buildId,textures:mappings.length,meshes:meshMappings.length,coverage:coverage.map(({stations,...v})=>v)}));
