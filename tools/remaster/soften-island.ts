/** Explicit, non-generative image treatment of a saved candidate. Builds only copy saved output. */
import {readFile,writeFile,readdir,cp,rm,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {homedir} from 'node:os';
import {createRequire} from 'node:module';
import {sha256} from './package';
import {shouldSoftenTexture} from './imageTreatment';
const require=createRequire(import.meta.url);
const sharp=require(process.env.REMASTER_SHARP_MODULE??path.join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp'));
const input=process.env.REMASTER_SOURCE_DIRECTORY??'reference-content/remaster/candidates/island-source-v1';
const output=process.env.REMASTER_EXPORT_DIRECTORY??'reference-content/remaster/candidates/island-softened-v1';
if(path.resolve(input)===path.resolve(output))throw Error('Keep the input candidate intact; select a separate output directory');
try {const prior=JSON.parse(await readFile(`${output}/approval.json`,'utf8'));if(prior.exportedCandidate.status==='approved')throw Error('Choose a new candidate directory instead of replacing approved art');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
const inputApproval=JSON.parse(await readFile(`${input}/approval.json`,'utf8'));
for(const file of inputApproval.outputs){const bytes=await readFile(`${input}/${file.path}`);if(bytes.length!==file.bytes||sha256(bytes)!==file.sha256)throw Error(`Changed saved input ${file.path}`);}
const sourceManifest=JSON.parse(await readFile(process.env.REMASTER_SOURCE_MANIFEST??'public/content/routes/island-line/manifest.json','utf8'));
const inputProvenance=JSON.parse(await readFile(`${input}/provenance.json`,'utf8'));
if(sourceManifest.buildId!==inputProvenance.sourceBuildId)throw Error('Source conversion changed; use the saved candidate matching this source manifest rather than rewriting the bulk conversion');
const sourceVariant=sourceManifest.variants?.[inputProvenance.sourceVariantId??'island-line']??sourceManifest;
const serviceBytes=await readFile(`public${sourceVariant.serviceUrl}`);
if(inputProvenance.sourceServiceSha256&&sha256(serviceBytes)!==inputProvenance.sourceServiceSha256)throw Error('Source service changed; review and reauthor');
const service=JSON.parse(serviceBytes.toString());
await rm(output,{recursive:true,force:true});await cp(input,output,{recursive:true});
await rm(`${output}/runtime-review.json`,{force:true});
// Bulk imports may omit image dimensions; inspect saved image bytes before applying the same policy.
const targets=[];
for(const asset of Object.values(service.assets) as any[]){
 if(asset.kind!=='texture')continue;
 const metadata=await sharp(await readFile(`public${asset.url}`)).metadata();
 if(shouldSoftenTexture(asset.sourcePath,metadata.width,metadata.height))targets.push(asset);
}
const recipe={scale:2,sourceEquivalentSigma:.45,outputBlurSigma:.9,kernel:'lanczos3',alpha:'Premultiplied-alpha resampling; passenger materials use alpha blending',purpose:'Reduce visible stair steps; no new or reconstructed image detail',photoMaterialGain:.8};
const cache=process.env.REMASTER_IMAGE_CACHE??'reference-content/remaster/image-cache/soften-v1';await mkdir(cache,{recursive:true});
let cacheHits=0;
const replacements=new Map<string,{bytes:Buffer;name:string;record:any}>();
for(const target of targets){
 const bytes=await readFile(`public${target.url}`),image=sharp(bytes),metadata=await image.metadata();
 const key=sha256(JSON.stringify({source:sha256(bytes),recipe,sharp:sharp.versions.sharp}));
 let softened:Buffer;
 try{const record=JSON.parse(await readFile(`${cache}/${key}.json`,'utf8'));softened=await readFile(`${cache}/${key}.png`);if(sha256(softened)!==record.sha256)throw Error('stale cache');cacheHits++;}
 catch{softened=await image.resize(metadata.width!*recipe.scale,metadata.height!*recipe.scale,{kernel:'lanczos3'}).blur(recipe.outputBlurSigma).png().toBuffer();await writeFile(`${cache}/${key}.png`,softened);await writeFile(`${cache}/${key}.json`,JSON.stringify({sha256:sha256(softened)}));}
 const name=`${sha256(softened)}.png`;
 replacements.set(sha256(bytes),{bytes:softened,name,record:{sourcePath:target.sourcePath,inputSha256:sha256(bytes),outputSha256:sha256(softened),sourceDimensions:[metadata.width,metadata.height],outputDimensions:[metadata.width!*recipe.scale,metadata.height!*recipe.scale]}});
}
const models=(await readdir(output,{recursive:true})).filter(file=>file.endsWith('.gltf')&&!file.startsWith('cab/'));
let changedReferences=0;
for(const model of models){
 const gltfPath=`${output}/${model}`,directory=path.dirname(gltfPath),g=JSON.parse(await readFile(gltfPath,'utf8'));
 const oldNames=new Set<string>();
 for(const image of g.images??[]){
  const bytes=await readFile(`${directory}/${image.uri}`),replacement=replacements.get(sha256(bytes));
  if(replacement){const prior=image.uri;image.uri=replacement.name;await writeFile(`${directory}/${image.uri}`,replacement.bytes);if(prior!==image.uri)oldNames.add(prior);changedReferences++;}
 }
 const usedNames=new Set((g.images??[]).map((image:any)=>image.uri));
 for(const name of oldNames)if(!usedNames.has(name))await rm(`${directory}/${name}`,{force:true});
 for(const material of g.materials??[]){
  if(/\/ ppl_|\/ people\d*\.bmp/i.test(material.name??'')){material.alphaMode='BLEND';delete material.alphaCutoff;}
  if(/\/ adv_|\/ ppl_|\/ people\d*\.bmp/i.test(material.name??'')){const color=material.pbrMetallicRoughness?.baseColorFactor;if(color)for(let i=0;i<3;i++)color[i]*=.8;}
 }
 await writeFile(gltfPath,JSON.stringify(g));
}
const bindings=JSON.parse(await readFile(`${output}/world-bindings.json`,'utf8'));
bindings.imageTreatment={name:'soften-v1',anisotropy:8,fxaa:true};
if(bindings.scenery)bindings.scenery.textureFiltering={anisotropy:8,fxaa:true};
await writeFile(`${output}/world-bindings.json`,JSON.stringify(bindings));
await writeFile(`${output}/softening.json`,JSON.stringify({schemaVersion:1,inputCandidate:input,inputApprovalSha256:sha256(await readFile(`${input}/approval.json`)),recipe,images:[...replacements.values()].map(r=>r.record),tool:{sharp:sharp.versions.sharp,node:process.version,sourceSha256:sha256(await readFile('tools/remaster/soften-island.ts'))}},null,2));
const provenance=JSON.parse(await readFile(`${output}/provenance.json`,'utf8'));
provenance.description='80/20 image softening of the source-faithful Island Line: saved geometry, layouts, cab, operations and audio retained';
provenance['tools/remaster/imageTreatment.ts']=sha256(await readFile('tools/remaster/imageTreatment.ts'));
provenance['tools/remaster/soften-island.ts']=sha256(await readFile('tools/remaster/soften-island.ts'));
await writeFile(`${output}/provenance.json`,JSON.stringify(provenance,null,2));
const outputs=[];
for(const file of (await readdir(output,{recursive:true})).sort())if(/\.(gltf|bin|png|json)$/.test(file)&&!['approval.json','runtime-review.json'].includes(file)){const bytes=await readFile(`${output}/${file}`);outputs.push({path:file,sha256:sha256(bytes),bytes:bytes.length,...(file.endsWith('.png')?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:{})});}
await writeFile(`${output}/approval.json`,JSON.stringify({...inputApproval,exportedCandidate:{status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false,description:provenance.description},tools:{...inputApproval.tools,sharp:sharp.versions.sharp,imageTreatment:'Lanczos resampling and mild Gaussian smoothing; no image generation'},outputs,evidence:{report:inputProvenance.sourceVariantId==='route-1d9108616e2c03da'?'docs/reports/island-full-remaster.md':'docs/reports/island-softening.md',directory:inputProvenance.sourceVariantId==='route-1d9108616e2c03da'?'reference-content/evidence/island-full/':'reference-content/evidence/island-softening/'},limitations:['Softening reduces jaggedness but does not restore missing detail','Station art, advertisements and people retain their source imagery','Passenger alpha blending is an appearance approximation','Original geometry, train/audio and prior compatibility limits retained']},null,2));
console.log(`Saved ${replacements.size} shared image treatments, ${changedReferences} chunk image references (${cacheHits} cache hits); source candidate unchanged`);
