/** Extend reviewed saved tunnel finishes/hardware through explicitly pinned, unbaked scenes. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Matrix} from '@babylonjs/core/Maths/math.vector';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {SceneDetail,type V} from './sceneDetail';
import {accessor} from './railProfiles';
import {bindStationPlan} from './run-station-batch';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));
function saved(base:string){
 const record=parse(path.join(base,'candidate.json')),prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>{assert(url.startsWith(prefix),'Continuation input escaped owner');return pinnedRead(path.join(base,'public'),url.slice(1),pins.get(url));};
 for(const p of record.outputs)read(p.url);assert.equal(sha256(read(prefix+'manifest.json')),record.manifestSha256);const manifest=JSON.parse(read(prefix+'manifest.json').toString());return{record,prefix,pins,read,manifest};
}
/** Copy owned texture references from the exact accepted material prototype. */
export function copyPrototypeMaterial(prototype:any,from:any,to:any,name:string){
 const m=structuredClone(prototype),cache=new Map<number,number>();m.name=name;
 const texture=(info:any)=>{
  if(!info)return;const old=info.index;if(cache.has(old)){info.index=cache.get(old);return;}
  const source=from.textures[old],image=from.images[source.source];assert(image?.uri?.startsWith('/content/'),'Unowned prototype image');
  const imageId=to.images.length;to.images.push(structuredClone(image));let sampler=source.sampler;
  if(sampler!==undefined){const next=to.samplers.length;to.samplers.push(structuredClone(from.samplers[sampler]));sampler=next;}
  const index=to.textures.length;to.textures.push({...source,source:imageId,...(sampler===undefined?{}:{sampler})});info.index=index;cache.set(old,index);
 };
 texture(m.pbrMetallicRoughness?.baseColorTexture);texture(m.pbrMetallicRoughness?.metallicRoughnessTexture);texture(m.normalTexture);texture(m.emissiveTexture);texture(m.occlusionTexture);return m;
}
export function extendTunnelScene(g:any,buffers:Buffer[],prototype:any,p:any,asset:(b:Buffer,ext:string)=>string){
 assert(Number.isFinite(p.track.firstMeters)&&p.track.firstMeters>=0&&Number.isFinite(p.track.pitchMeters)&&p.track.pitchMeters>0&&p.track.pitchMeters<=25&&p.track.railXs.length===2&&p.track.railXs.every(Number.isFinite),'Invalid saved track fitting profile');
 const before=structuredClone(g),originalNodes=structuredClone(g.nodes),d=new SceneDetail(g),wall=new RegExp(p.selectors.wall),sleeper=new RegExp(p.selectors.sleeper),rail=new RegExp(p.selectors.rail),materialMap=new Map<number,number>(),meshMap=new Map<number,number>();
 const prototypeMaterial=(name:string)=>{const found=prototype.materials.filter((m:any)=>m.name===name);assert.equal(found.length,1,'Ambiguous/missing reviewed material');return found[0];};
 const append=(m:any)=>{const id=g.materials.length;g.materials.push(m);return id;},dark=append(structuredClone(prototypeMaterial(p.prototype.materials.dark))),steel=append(structuredClone(prototypeMaterial(p.prototype.materials.steel)));
 const mapped=(id:number)=>{if(materialMap.has(id))return materialMap.get(id)!;const source=g.materials[id],kind=wall.test(source.name??'')?'wall':'sleeper';assert(!source.extras?.bakedDiffuse,'Cannot replace saved station lighting');const m=copyPrototypeMaterial(prototypeMaterial(p.prototype.materials[kind]),prototype,g,source.name+' / reviewed continuation finish'),next=append(m);materialMap.set(id,next);return next;};
 let surfaces=0,railSections=0,cableSections=0;
 const visit=(index:number,parent:Matrix)=>{
  const n=originalNodes[index];assert(!n.rotation&&!n.scale,'Review source TRS before extending details');const world=(n.matrix?Matrix.FromArray(n.matrix):Matrix.Translation(...(n.translation??[0,0,0]) as V)).multiply(parent);
  if(n.mesh!==undefined){const old=g.meshes[n.mesh],names=old.primitives.map((q:any)=>g.materials[q.material].name??'').join('\n');
   if(!meshMap.has(n.mesh)){
    const next=structuredClone(old);let edited=false;
    for(const q of next.primitives){const m=g.materials[q.material],name=m.name??'';if(m.extras?.bakedDiffuse||(!wall.test(name)&&!sleeper.test(name)))continue;
     const pos=accessor(g,buffers,q.attributes.POSITION),normal=accessor(g,buffers,q.attributes.NORMAL),uv=pos.map((v,i)=>Math.abs(normal[i][1])>.65?[v[0]/2,v[2]/2]:Math.abs(normal[i][0])>.65?[v[2]/2,v[1]/2]:[v[0]/2,v[1]/2]);
     q.attributes.TEXCOORD_1=d.attribute(uv,'VEC2');q.material=mapped(q.material);surfaces++;edited=true;
    }
    if(edited){const id=g.meshes.length;g.meshes.push(next);meshMap.set(n.mesh,id);}else meshMap.set(n.mesh,n.mesh);
   }
   g.nodes[index].mesh=meshMap.get(n.mesh);
   if(rail.test(names)){
    railSections++;for(let z=p.track.firstMeters;z<25;z+=p.track.pitchMeters)for(const x of p.track.railXs){
     d.box([x,-.135,z],[.30,.035,.24],dark,world);
     for(const side of[-1,1]){d.box([x+side*.075,-.075,z],[.045,.065,.13],steel,world);d.box([x+side*.12,-.097,z],[.036,.055,.048],dark,world);}
    }
   }
   const source=old.primitives.find((q:any)=>wall.test(g.materials[q.material].name??'')&&!g.materials[q.material].extras?.bakedDiffuse);
   if(source){
    const profile:V[]=[...new Map<string,V>(accessor(g,buffers,source.attributes.POSITION).filter(v=>Math.abs(v[2])<.001&&v[0]<0).map(v=>[v.join(','),v as V])).values()].sort((a,b)=>a[1]-b[1]);
    if(profile.some(v=>v[1]<2.6&&v[0]<-2.7)){
     const at=(y:number)=>{const i=profile.findIndex(v=>v[1]>=y);assert(i>0,'Reviewed tunnel profile is missing');const a=profile[i-1],b=profile[i];assert(b[1]>a[1]);return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);};cableSections++;
     for(const y of[.18,.33,.48,.63])d.pipe(at(y)+.065,y,0,25,.029,dark,world);
     for(let z=1;z<25;z+=2.5)d.box([at(.40)+.035,.40,z],[.11,.78,.055],steel,world);
     for(const z of[6.25,18.75]){const x=at(.95)+.09;d.box([x,.95,z],[.17,.42,.32],dark,world);d.box([x+.097,.95,z],[.022,.34,.25],steel,world);}
    }
   }
  }for(const child of n.children??[])visit(child,world);
 };for(const i of g.scenes[g.scene??0].nodes)visit(i,Matrix.Identity());assert(railSections&&surfaces,'No reviewed continuation targets');const detail=d.finish(b=>asset(b,'.bin'));
 for(const key of['buffers','bufferViews','accessors','meshes','materials'])assert.deepEqual(g[key].slice(0,before[key].length),before[key],'Changed original continuation storage');
 for(let i=0;i<before.nodes.length;i++){const{mesh:a,...pose}=before.nodes[i],{mesh:b,...next}=g.nodes[i];assert.deepEqual(next,pose,'Changed source pose/hierarchy');if(a!==undefined&&b!==a){const old=before.meshes[a],now=g.meshes[b];assert.equal(now.primitives.length,old.primitives.length);for(let j=0;j<old.primitives.length;j++){for(const key of Object.keys(old.primitives[j].attributes))if(key!=='TEXCOORD_1')assert.equal(now.primitives[j].attributes[key],old.primitives[j].attributes[key],'Changed source coordinates/normals');assert.equal(now.primitives[j].indices,old.primitives[j].indices);}}}
 return{surfaces,railSections,cableSections,sourceGeometryStorageExact:true,sourceCoordinatesNormalsExact:true,sourcePosesExact:true,...detail};
}
export function bindContinuationPlan(base:string,templateFile:string,destination:string){
 assert(!existsSync(destination),'Use a fresh bound continuation plan');const a=saved(base),p=parse(templateFile);assert.equal(a.record.stationBatch.sourceManifestSha256,p.sourceManifestSha256,'Unrelated continuation batch');assert.equal(a.record.parentTargetManifestSha256,p.publicationParentManifestSha256,'Changed publication predecessor');
 const s=JSON.parse(a.read(a.manifest.variants[p.variantId].serviceUrl).toString()),bound=bindStationPlan(p,a.record,s,a.read);writeFileSync(destination,json(bound));return{plan:destination,sourceManifestSha256:bound.sourceManifestSha256};
}
export function authorRouteContinuation(base:string,planFile:string,destination:string){
 base=path.resolve(base);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh continuation candidate');const a=saved(base),planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString());assert(p.schemaVersion===1&&p.meshes.length&&new Set(p.meshes.map((v:any)=>v.id)).size===p.meshes.length,'Invalid continuation selection');assert(!p.presentation?.catalog?.launchIdSuffix,'Retain existing launch identities');assert.equal(a.record.manifestSha256,p.sourceManifestSha256);assert.equal(a.record.parentTargetManifestSha256,p.publicationParentManifestSha256,'Changed continuation publication parent');
 const serviceUrl=a.manifest.variants[p.variantId].serviceUrl,service=JSON.parse(a.read(serviceUrl).toString());bindStationPlan(p,a.record,service,a.read);
 const prototypeBytes=a.read(service.assets[p.prototype.assetId].url);assert.equal(sha256(prototypeBytes),p.prototype.sha256,'Changed accepted continuation prototype');const prototype=JSON.parse(prototypeBytes.toString());
 cpSync(base,destination,{recursive:true});const outputs=new Map(a.pins),put=(url:string,bytes:Buffer)=>{assert(url.startsWith(a.prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.set(url,{url,bytes:bytes.length,sha256:sha256(bytes)});},asset=(b:Buffer,ext:string)=>{const url=a.prefix+'assets/'+sha256(b)+ext;put(url,b);return url;},mappings=[];
 for(const selected of p.meshes){const source=service.assets[selected.id],g=JSON.parse(a.read(source.url).toString()),buffers=g.buffers.map((b:any)=>a.read(b.uri)),details=extendTunnelScene(g,buffers,prototype,p,asset),bytes=json(g);source.url=asset(bytes,'.gltf');source.bytes=bytes.length;if('sha256'in source)source.sha256=sha256(bytes);mappings.push({assetId:selected.id,sourceSha256:selected.sha256,outputUrl:source.url,...details});}
 const before=JSON.parse(a.read(serviceUrl).toString());if(p.presentation){assert(typeof p.presentation.title==='string'&&p.presentation.title.length>0,'Missing continuation display title');service.title=p.presentation.title;}const selected=new Set(p.meshes.map((v:any)=>v.id));for(const[id,v]of Object.entries(before.assets))if(!selected.has(id))assert.deepEqual(service.assets[id],v,'Changed unselected station asset');const{assets:x,title:oldTitle,...fields}=before,{assets:y,title:newTitle,...next}=service;if(!p.presentation)assert.equal(newTitle,oldTitle);assert.deepEqual(next,fields,'Changed continuation service/scenery');put(serviceUrl,json(service));
 const evidence=a.prefix+'route-continuation/'+sha256(planBytes).slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',sourceManifestSha256:p.sourceManifestSha256,publicationParentManifestSha256:p.publicationParentManifestSha256,planSha256:sha256(planBytes),authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),detailToolSha256:sha256(readFileSync(new URL('./sceneDetail.ts',import.meta.url))),prototype:p.prototype,mappings,presentation:p.presentation,allOperatingSceneryAndUnselectedAssetsExact:true};
 put(evidence+'continuation.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',continuationSha256:sha256(json(proof))}));
 const notes=Buffer.concat([a.read(a.prefix+'REMASTER.md'),Buffer.from(`\n## Saved tunnel continuation\n\n${p.description}\n\n${mappings.length} explicitly pinned tunnel chunks reuse the accepted scene material prototypes, owned concrete/normal/roughness images and batched rail clips/cable brackets. No new bitmap inputs, live lights, reflection sections or runtime code. Original geometry storage, position/normal/index accessors and node poses are exact; only additional tiled UVs/material remaps and fixed detail are saved. All nine station meshes, static figures, baked lighting, train, operations and recordings are retained. Hardware and material illumination remain artistic approximations. Visual review pending; see ROUTE-CONTINUATION.json.\n`)]);put(a.prefix+'REMASTER.md',notes);put(evidence+'REMASTER.md',notes);
 const manifest=structuredClone(a.manifest),v=manifest.variants[p.variantId];if(p.presentation){manifest.title=p.presentation.title;v.title=p.presentation.title;}v.evidence={...v.evidence,'REMASTER.md':evidence+'REMASTER.md','ROUTE-CONTINUATION.json':evidence+'continuation.json',['CONTINUATION-BASE-APPROVAL-'+sha256(planBytes).slice(0,8)+'.json']:v.evidence['approval.json'],'approval.json':evidence+'approval.json'};
 manifest.files=[...outputs.values()].filter(v=>v.url!==a.prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(a.prefix+'manifest.json',json(manifest));const record={...a.record,...(p.presentation?.catalog?{catalog:{...a.record.catalog,...p.presentation.catalog,presentation:{...a.record.catalog.presentation,...p.presentation.catalog.presentation}}}:{}),manifestSha256:sha256(json(manifest)),routeContinuation:proof,outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(record));saved(destination);return{candidate:destination,manifestSha256:record.manifestSha256,mappings};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[mode,a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use bind|author <saved-base> <pinned-plan> <fresh-output>');console.log(JSON.stringify(mode==='bind'?bindContinuationPlan(a,b,c):mode==='author'?authorRouteContinuation(a,b,c):assert.fail('Unknown continuation operation')));}
