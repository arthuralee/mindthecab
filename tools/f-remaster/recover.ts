/** Repair a saved candidate using supplied F artwork and saved IR poses. Never generates images. */
import {readFileSync,writeFileSync,cpSync,existsSync,constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {decodeLegacy} from '../../src/import/text';
import {createPathResolver} from '../../src/import/files';
import {parseB3dRecovering,type MeshMaterial} from '../../src/import/b3d';
import {toGltf} from '../../src/import/gltf';
import {decodeBmp,encodePng} from '../../src/import/image';
import {decodePng} from '../../src/import/png';
import {sharp} from './surfaces';
import {recoverZeroScale,sourceToneGain,applySourceTone} from './recovery';
const sha=(b:Buffer|string|Uint8Array)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const input=path.resolve(process.argv[2]??'reference-content/remaster/candidates/f-faithful-v2'),out=path.resolve(process.argv[3]??'reference-content/remaster/candidates/f-faithful-v3');
if(existsSync(out))throw Error('Use a fresh saved candidate directory');
const read=(root:string,file:string)=>readFileSync(path.join(root,file));
const approval=JSON.parse(read(input,'approval.json').toString()),mapping=JSON.parse(read(input,'mappings.json').toString());
assert.equal(sha(read(input,'mappings.json')),approval.mappingsSha256);
for(const pin of approval.outputs){const b=read(input,pin.path);assert.equal(sha(b),pin.sha256);assert.equal(b.length,pin.bytes);}
cpSync(input,out,{recursive:true,mode:constants.COPYFILE_FICLONE});
const pins=new Map<string,any>(approval.outputs.map((p:any)=>[p.path,p]));
const put=(ext:string,b:Buffer|Uint8Array)=>{const file='assets/'+sha(b)+ext;writeFileSync(path.join(out,file),b);const bytes=Buffer.from(b);pins.set(file,{path:file,bytes:b.length,sha256:sha(b),...(ext==='.png'?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:{})});return file;};
const imageRecords=new Map<string,any>(mapping.images.map((r:any)=>[r.sourceUrl,r])),restored:any[]=[],calibrated:any[]=[];
for(const r of [...imageRecords.values()]){
 if(!/concrete|timber/.test(r.recipe))continue;
 const original=read('public',r.sourceUrl),replacement=read(input,r.file);
 const a=await sharp(original).stats(),b=await sharp(replacement).stats();
 const sourceMean=a.channels.slice(0,3).map((c:any)=>c.mean),replacementMean=b.channels.slice(0,3).map((c:any)=>c.mean),gain=sourceToneGain(sourceMean,replacementMean);
 if(!gain){restored.push({sourceUrl:r.sourceUrl,sourcePaths:r.sourcePaths,reason:'Preserve brighter/neutral/warm source artwork rather than force an incompatible generated tint'});imageRecords.delete(r.sourceUrl);}
 else {r.linearGain=gain;calibrated.push({sourceUrl:r.sourceUrl,sourceMean,replacementMean,linearGain:gain});}
}
mapping.images=[...imageRecords.values()];
for(const r of mapping.meshes){
 if(r.recipe==='saved-nyc-departure-source-matched')continue;
 const g=JSON.parse(read(input,r.file).toString()),source=JSON.parse(read('public',r.sourceUrl).toString()),gains=new Map<number,number[]>();
 for(const [i,im] of (source.images??[]).entries() as any){const record=imageRecords.get(im.uri),previous=mapping.images.find((r:any)=>r.sourceUrl===im.uri);
  if(record?.linearGain)gains.set(i,record.linearGain);
  if(restored.some(r=>r.sourceUrl===im.uri))g.images[i].uri=path.posix.basename(put(path.extname(im.uri),read('public',im.uri)));
 }
 r.sourceToneCalibration=applySourceTone(g,gains);r.file=put('.gltf',json(g));
}
const objectRoot=path.resolve('reference-content/library/Routes/NYC Subway F Line - v5.0 RC/Object'),library=path.resolve('reference-content/library'),resolve=createPathResolver(objectRoot);
// Deliberate, reviewable source path substitutions; no arbitrary basename search at publication time.
const aliases:Record<string,string>={
 'lisaraye2/elevated curves/el705l3l.csv':'IND Valley Stream1/EL705L3L.csv',
 'lisaraye2/elevated curves/el705l3r.csv':'IND Valley Stream1/El705L3R.csv',
 'lisaraye2/eltiegre4.b3d':'Octavia1/ElTieGre4.b3d',
 'lisaraye2/new ballast3rl.b3d':'IND Valley Stream1/New Ballast3RL.b3d',
 'lisaraye2/new ballast3rr.b3d':'IND Valley Stream1/New Ballast3RR.b3d',
 'lisaraye2/darkballast3rl.b3d':'LefShut1/DarkBallast3RL.b3d',
 'lisaraye2/darkballast3rr.b3d':'LefShut1/DarkBallast3RR.b3d',
 'lisaraye2/darkballast.b3d':'LefShut1/DarkBallast.b3d',
 'lisaraye2/rails/156l3rdkbal.b3d':'Octavia1/156L3RDkBal.B3D',
 'nyctcommon/rails/blueballast3rl.b3d':'Octavia1/SI West/BlueBallast3RL.b3d',
 'nyctcommon/rails/blueballast3rr.b3d':'Octavia1/SI West/BlueBallast3RR.b3d',
 '8thave/10m3rltun.b3d':'V Line1/10M3RLTun.B3D',
 'nyctobj/harry/lex63/staformisland.csv':'NYCTobj/Harry/Lex63/StaFormIsland.csv',
 'nyctobj/harry/lex63/column.csv':'NYCTobj/Harry/Lex63/Column.csv',
};
const assets=new Map<string,any>(),converted=new Map<string,string>(),evidence:any[]=[],textures=new Map<string,string>();
function convert(file:string,derivation=''):string {
 const cacheKey=file+'|'+derivation;if(converted.has(cacheKey))return converted.get(cacheKey)!;
 const bytes=readFileSync(file),relative=path.relative(library,file).split(path.sep).join('/'),raw=decodeLegacy(bytes).text,recovered=recoverZeroScale(raw),notes:string[]=[];
 const meshes=parseB3dRecovering(recovered.text,relative,message=>notes.push(message)),dependencies=new Set<string>();
 if(derivation==='primary-switch-continuity'){
  // A supplied 25 m switch leaves one null-rail block uncovered. Keep source gauge/bed;
  // omit third-rail equipment and sit 1 mm below source switch skins at the joins.
  for(const mesh of meshes){mesh.faces=mesh.faces.filter(face=>face.indices.every(i=>mesh.vertices[i].position[1]<=.005));for(const vertex of mesh.vertices)vertex.position[1]-=.001;}
  notes.push('Authored through-track continuations for uncovered 25 m blocks at 24050, 40525 and 44100 m, derived from supplied same-gauge track bed/running rails; existing switch geometry and source physical alignment retained.');
 }
 const image=(material:MeshMaterial)=>{
  if(!material.texture)return undefined;const textureFile=resolve(path.dirname(file),material.texture);
  if(!textureFile){notes.push('Missing texture '+material.texture+'; neutral source recovery');delete material.texture;material.color=[.65,.65,.65,1];return undefined;}
  const cache=textureFile+'|'+JSON.stringify(material.transparent);let id=textures.get(cache);
  if(!id){const sourceBytes=readFileSync(textureFile),decoded=sourceBytes[0]===137&&sourceBytes[1]===80?decodePng(sourceBytes):decodeBmp(sourceBytes),png=encodePng(decoded,material.transparent),pixels=decodePng(png).pixels;
   const resource=put('.png',png);id='recovered-texture-'+sha(png).slice(0,24);const alpha=pixels.some((v,i)=>i%4===3&&v<255)?pixels.some((v,i)=>i%4===3&&v>0&&v<255)?'BLEND':'MASK':undefined;
   assets.set(id,{id,kind:'texture',sourcePath:path.relative(library,textureFile).split(path.sep).join('/'),sourceSha256:sha(sourceBytes),file:resource,width:decoded.width,height:decoded.height,dependencies:[],...(alpha?{alphaMode:alpha}:{})});textures.set(cache,id);
  }
  const asset=assets.get(id);if(asset.alphaMode)material.alphaMode=asset.alphaMode;dependencies.add(id);return path.posix.basename(asset.file);
 };
 const exported=toGltf(meshes,image),g=exported.json as any;g.buffers[0].uri=path.posix.basename(put('.bin',exported.binary));
 const resource=put('.gltf',json(g)),id='recovered-mesh-'+sha(relative+'|'+sha(bytes)+(derivation?'|'+derivation:'')).slice(0,24);
 assets.set(id,{id,kind:'mesh',sourcePath:relative,sourceSha256:sha(bytes),file:resource,dependencies:[...dependencies]});converted.set(cacheKey,id);
 evidence.push({sourcePath:relative,sourceSha256:sha(bytes),assetId:id,...(derivation?{derivation}:{}),zeroScaleRecovery:recovered.changes,notes});return id;
}
const variants:any[]=[];
for(const v of mapping.variants){
 const irFile=`reference-content/converted/routes/${v.id}/route.json`,b=readFileSync(irFile),ir=JSON.parse(b.toString()),source=JSON.parse(read('public',v.serviceUrl).toString()),ids=new Set(source.placements.map((p:any)=>p.id)),placements:any[]=[],counts:Record<string,number>={};
 // Lock the saved IR to its exact supplied CSV; use its already normalized world poses unchanged.
 assert.equal(sha(readFileSync(path.join(library,ir.sourceFile))),ir.sourceSha256);
 assert.deepEqual(ir.normalized.geometry,source.geometry,'Saved IR track geometry changed');
 for(const p of ir.normalized.placements){
  if(ids.has(p.id)||ir.assetBindings[p.assetId])continue;
  const definition=ir.normalized.objectDefinitions[p.assetId];if(!definition||definition.lateralTransform||definition.mirrorX)continue;
  const throughTracks:Record<number,string>={24050:'023',40525:'0123',44100:'0'},throughRail=/-rail(\d+)-rail-0-offset/.exec(p.id)?.[1];
  if(p.kind==='rail'&&throughRail&&throughTracks[p.positionMeters]?.includes(throughRail)){
   const file=resolve(objectRoot,'LefShut1/DarkBallast3RR.b3d');if(!file)throw Error('Missing source continuity foundation');
   const key=`authored-through-continuity:${p.positionMeters}-${p.positionMeters+25}`;placements.push({...p,assetId:convert(file,'primary-switch-continuity')});counts[key]=(counts[key]??0)+1;continue;
  }
  const key=definition.path.replace(/\\/g,'/').toLowerCase(),target=aliases[key];if(!target)continue;
  const file=resolve(objectRoot,target);if(!file)throw Error('Missing pinned recovery target '+target);
  const id=convert(file);placements.push({...p,assetId:id});counts[key]=(counts[key]??0)+1;
 }
 variants.push({sourceVariantId:v.id,irPath:irFile,irSha256:sha(b),sourceSha256:ir.sourceSha256,placements,counts});
}
mapping.recovery={schemaVersion:1,scope:'Supplied art path and malformed zero-scale recovery plus authored through-track continuity at 24050, 40525 and 44100 m; saved source poses; operating data unchanged',aliases,assets:[...assets.values()],variants,evidence,sourceTone:{restored,calibrated},nativeScaleReference:{path:'reference-content/OpenBVE/source/Plugins/Object.CsvB3d/Plugin.NewParser.cs',sha256:sha(readFileSync('reference-content/OpenBVE/source/Plugins/Object.CsvB3d/Plugin.NewParser.cs')),rule:'Scale / ScaleAll: native parser logs each zero and substitutes 1 for that component.'}};
writeFileSync(path.join(out,'mappings.json'),json(mapping));
approval.mappingsSha256=sha(read(out,'mappings.json'));approval.outputs=[...pins.values()];approval.tools={...approval.tools,recovery:sha(readFileSync('tools/f-remaster/recover.ts')),policy:sha(readFileSync('tools/f-remaster/recovery.ts'))};approval.parentCandidate={path:input,approvalSha256:sha(read(input,'approval.json'))};approval.exportedCandidate={status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false,scope:'Track/platform feedback repairs across all supplied F variants; preserve source baked shading'};approval.recovery={assets:assets.size,placements:variants.reduce((n,v)=>n+v.placements.length,0),sourceTone:{restored:restored.length,calibrated:calibrated.length}};
writeFileSync(path.join(out,'approval.json'),json(approval));console.log(JSON.stringify({out,...approval.recovery,variants:variants.length,evidence}));
