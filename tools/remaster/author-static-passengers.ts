/** Layer saved static crowd geometry into an existing remaster candidate. Never activates. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {SceneDetail} from './sceneDetail';
import {accessor} from './railProfiles';
import {figureAtlas,cardAnchors,appendStaticFigures,type StaticFigure,type CardAnchor} from './staticFigures';
import {resampleSavedLightmaps} from './savedLightmaps';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
type Pin={file:string;sha256:string;bytes:number};
interface Plan {sourceManifestSha256:string;inputRoot:string;figures:Pin;sourcePins:Pin;license:Pin;meshAssetIds:string[];passengerMaterialPattern:string;triangleBudget:number;description:string;lightingAtlasMaxSize?:number;facingX?:1|-1;facingByAsset?:Record<string,1|-1>;anchorOverrides?:Record<string,{sourceSha256:string;reason:string;nodes:Record<string,CardAnchor[]>}>}
export async function authorStaticPassengers(base:string,planFile:string,destination:string){
 base=path.resolve(base);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved candidate');
 const planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()) as Plan,record=JSON.parse(readFileSync(path.join(base,'candidate.json'),'utf8'));
 assert.equal(record.manifestSha256,plan.sourceManifestSha256,'Changed source candidate');
 const prefix=`/content/routes/${record.targetFamily}/`,sourceOutputs=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const sourceRead=(url:string)=>{assert(url.startsWith(prefix),'Input outside selected owner');return pinnedRead(path.join(base,'public'),url.slice(1),sourceOutputs.get(url));};
 assert.equal(sha256(sourceRead(prefix+'manifest.json')),plan.sourceManifestSha256,'Changed source owner');
 const figureBytes=pinnedRead(plan.inputRoot,plan.figures.file,plan.figures),saved=JSON.parse(figureBytes.toString()),sourcePins=pinnedRead(plan.inputRoot,plan.sourcePins.file,plan.sourcePins),license=pinnedRead(plan.inputRoot,plan.license.file,plan.license);
 assert.equal(saved.inputPinsSha256,sha256(sourcePins),'Changed figure provenance');assert.equal(saved.triangleBudget,plan.triangleBudget,'Changed figure budget');
 const figures=saved.figures as StaticFigure[];assert(figures.length===8&&figures.every(f=>f.triangles<=plan.triangleBudget+16),'Review unexpected static figure set');
 const atlas=await figureAtlas(figures,path.dirname(path.resolve(plan.inputRoot,plan.figures.file)));
 cpSync(path.join(base,'public'),path.join(destination,'public'),{recursive:true});
 const outputs=new Map(sourceOutputs),put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix),'Output outside selected owner');const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;},asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const atlasUrl=asset(atlas.png,'.png'),manifest=JSON.parse(sourceRead(prefix+'manifest.json').toString()),serviceUrl=manifest.variants[record.coverage[0].id].serviceUrl,service=JSON.parse(sourceRead(serviceUrl).toString()),pattern=new RegExp(plan.passengerMaterialPattern),mappings:any[]=[];
 for(const id of plan.meshAssetIds){
  const sourceAsset=service.assets[id];assert(sourceAsset?.kind==='mesh','Missing selected scenery mesh');const sourceBytes=sourceRead(sourceAsset.url),g=JSON.parse(sourceBytes.toString()),buffers=g.buffers.map((v:any)=>sourceRead(v.uri)),nodes=structuredClone(g.nodes),d=new SceneDetail(g);
  const reviewed=plan.anchorOverrides?.[id];if(reviewed){assert.equal(sha256(sourceBytes),reviewed.sourceSha256,'Changed reviewed crowd sheet');assert(reviewed.reason.length>0);}
  const image=g.images.length;g.images.push({uri:atlasUrl});const sampler=g.samplers.length;g.samplers.push({minFilter:9987,magFilter:9729,wrapS:33071,wrapT:33071});const texture=g.textures.length;g.textures.push({source:image,sampler});
  const material=g.materials.length;g.materials.push({name:'Saved static passengers / matte photographic atlas',pbrMetallicRoughness:{baseColorTexture:{index:texture},baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1},alphaMode:'MASK',alphaCutoff:.38,doubleSided:true,extensions:{KHR_materials_unlit:{}}});
  const shadowMaterial=g.materials.length;g.materials.push({name:'Saved static passenger contact shade',pbrMetallicRoughness:{baseColorTexture:{index:texture},baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1},alphaMode:'BLEND',doubleSided:false,extensions:{KHR_materials_unlit:{}}});
  g.extensionsUsed=[...new Set([...(g.extensionsUsed??[]),'KHR_materials_unlit'])];
  const lightmaps=plan.lightingAtlasMaxSize?await resampleSavedLightmaps(g,plan.lightingAtlasMaxSize,sourceRead,b=>asset(b,'.png')):[],groups:any[]=[];
  for(let index=0;index<nodes.length;index++){
   const n=g.nodes[index];if(n.mesh===undefined)continue;const mesh=g.meshes[n.mesh];if(!mesh.primitives.some((p:any)=>pattern.test(g.materials[p.material].name??'')))continue;
   assert(mesh.primitives.every((p:any)=>pattern.test(g.materials[p.material].name??'')),'Review mixed passenger scenery mesh');
   const anchors=reviewed?.nodes[String(index)]??mesh.primitives.flatMap((p:any)=>{assert(p.mode===undefined||p.mode===4);const positions=accessor(g,buffers,p.attributes.POSITION),indices=p.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,p.indices).flat();return cardAnchors(indices.map((i:number)=>positions[i]),plan.facingByAsset?.[id]??plan.facingX);});
   assert(anchors.length&&anchors.every((a:any)=>a.foot.length===3&&a.foot.every(Number.isFinite)&&Number.isFinite(a.yaw)&&a.height>1.3&&a.height<2.2),'Invalid reviewed crowd anchor');
   const built=appendStaticFigures(d,anchors,figures,atlas.tiles,atlas.shadowTile,material,shadowMaterial,index);
   n.mesh=g.meshes.length;g.meshes.push({name:mesh.name+'/saved-static-figures',primitives:built.primitives});groups.push({node:index,name:n.name,sourceQuadCount:anchors.length,...built,primitives:undefined});
  }
  assert(groups.length>0,'No saved passenger groups matched selected scene');d.finish(b=>asset(b,'.bin'));
  for(let index=0;index<nodes.length;index++){const{mesh:a,...before}=nodes[index],{mesh:b,...after}=g.nodes[index];assert.deepEqual(after,before,'Passenger authoring changed node pose/hierarchy');if(!groups.some(v=>v.node===index))assert.equal(b,a,'Unselected node changed');}
  const bytes=json(g),url=asset(bytes,'.gltf');sourceAsset.url=url;sourceAsset.bytes=bytes.length;if('sha256'in sourceAsset)sourceAsset.sha256=sha256(bytes);
  mappings.push({assetId:id,sourceSha256:sha256(sourceBytes),outputUrl:url,lightmaps,groups,passengers:groups.reduce((s,g)=>s+g.placements.length,0),triangles:groups.reduce((s,g)=>s+g.triangles,0)});
 }
 put(serviceUrl,json(service));
 const evidence=prefix+'static-passengers/'+sha256(planBytes).slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',description:plan.description,facingX:plan.facingX??-1,facingByAsset:plan.facingByAsset,anchorOverrides:plan.anchorOverrides,sourceCandidateManifestSha256:plan.sourceManifestSha256,planSha256:sha256(planBytes),figureDataSha256:sha256(figureBytes),figurePreparationToolSha256:saved.toolSha256,authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),toolHashes:Object.fromEntries(['staticFigures.ts','savedLightmaps.ts','sceneDetail.ts'].map(file=>[file,sha256(readFileSync(new URL(file,import.meta.url)))])),sharpVersion:atlas.sharpVersion,provenance:JSON.parse(sourcePins.toString()),atlas:{url:atlasUrl,width:atlas.width,height:atlas.height,decodedRgbaBytes:atlas.width*atlas.height*4},mappings,limitations:'Static posed figures with authored approximate matte vertex illumination and contact shade. No runtime skeleton or animation. Other scenery, operations and recordings retained.'};
 put(evidence+'figures.json',json(proof));put(evidence+'ROCKETBOX-LICENSE.md',license);put(evidence+'approval.json',json({status:'awaiting-user-visual-review',figuresSha256:sha256(json(proof)),sourceCandidateManifestSha256:plan.sourceManifestSha256}));
 const notes=Buffer.concat([sourceRead(prefix+'REMASTER.md'),Buffer.from(`\n## Static passenger depth pass\n\n${plan.description}\n\nSource-bound saved poses replace flat passenger cards only in ${plan.meshAssetIds.join(', ')}. Eight posed variants from four Microsoft Rocketbox adult figures, simplified to approximately ${plan.triangleBudget} triangles each. One shared ${atlas.width}×${atlas.height} atlas; photographic source textures, offline matte vertex fill and contact shade. Static figures remain unanimated. ${plan.lightingAtlasMaxSize?'Runtime diffuse-lighting images are resampled to '+plan.lightingAtlasMaxSize+'px from the retained source bake.':'Source diffuse-lighting image dimensions are retained.'} Foot positions and source nodes/hierarchy are retained; track, scenery bindings, service stops, train/cab and recordings are unchanged.\n\nMIT source notice: ${evidence.slice(prefix.length)}ROCKETBOX-LICENSE.md. This new pass awaits user visual acceptance. Saved assets are authoritative.\n`)]);
 put(prefix+'REMASTER.md',notes);
 for(const variant of Object.values(manifest.variants) as any[]){variant.evidence['LIGHTING-APPROVAL.json']??=variant.evidence['approval.json'];variant.evidence['FIGURES-BASE-APPROVAL-'+sha256(planBytes).slice(0,8)+'.json']=variant.evidence['approval.json'];variant.evidence['approval.json']=evidence+'approval.json';if(variant.evidence['STATIC-PASSENGERS.json'])variant.evidence['STATIC-PASSENGERS-BASE-'+sha256(planBytes).slice(0,8)+'.json']=variant.evidence['STATIC-PASSENGERS.json'];variant.evidence['STATIC-PASSENGERS.json']=evidence+'figures.json';variant.evidence['ROCKETBOX-LICENSE.md']=evidence+'ROCKETBOX-LICENSE.md';put(variant.evidence['REMASTER.md'],notes);}
 manifest.files=[...outputs.values()].filter((v:any)=>v.url!==prefix+'manifest.json').sort((a:any,b:any)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prefix+'manifest.json',json(manifest));
 const next={...record,toolVersion:'static-passengers-v1',parentTargetManifestSha256:plan.sourceManifestSha256,manifestSha256:sha256(json(manifest)),staticPassengers:proof,outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(next));
 return{candidate:destination,manifestSha256:next.manifestSha256,atlas:proof.atlas,scenes:mappings.map(({assetId,passengers,triangles})=>({assetId,passengers,triangles}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use <saved-base-candidate> <pinned-plan.json> <fresh-candidate>');console.log(JSON.stringify(await authorStaticPassengers(a,b,c)));}
