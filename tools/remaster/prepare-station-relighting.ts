/** Re-bake a saved station without regenerating its finishes, hardware or figures. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {SceneDetail,type V} from './sceneDetail';
import {addPlatformCoverage,defaultPlatformLighting} from './stationPlatformLights';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export function restoreStaticBakeNodes(g:any,prepared:any,nodes:number[],dynamic:number[]){
 assert(new Set(nodes).size===nodes.length,'Duplicate saved bake node');
 for(const i of nodes){
  assert(!dynamic.includes(i),'Moving node cannot be relit');
  const {mesh:a,...pose}=g.nodes[i],{mesh:b,...sourcePose}=prepared.nodes[i];
  assert.deepEqual(pose,sourcePose,'Changed saved bake node pose');assert(b!==undefined&&a!==undefined,'Missing saved static mesh');
  assert.deepEqual(g.meshes[b],prepared.meshes[b],'Changed retained pre-bake geometry');g.nodes[i].mesh=b;
 }
}
export async function prepareStationRelighting(base:string,planFile:string,work:string){
 base=path.resolve(base);work=path.resolve(work);assert(!existsSync(work),'Use a fresh relighting workspace');
 const planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString()),record=JSON.parse(readFileSync(path.join(base,'candidate.json'),'utf8'));
 assert.equal(record.manifestSha256,p.sourceManifestSha256,'Changed relighting base');assert.equal(record.stationLighting.variantId,p.variantId);assert.equal(record.stationLighting.station.id,p.station.id);
 assert.equal(sha256(readFileSync(p.dependencyPreflight.file)),p.dependencyPreflight.sha256,'Changed dependency review');
 const configBytes=readFileSync(p.savedBake.file);assert.equal(sha256(configBytes),p.savedBake.sha256,'Changed saved bake');assert.equal(p.savedBake.sha256,record.stationLighting.report.sourceConfigSha256,'Unrelated saved lighting');const saved=JSON.parse(configBytes.toString());
 const prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const sourceRead=(url:string)=>{assert(url.startsWith(prefix),'Relighting input escaped owner');return pinnedRead(path.join(base,'public'),url.slice(1),pins.get(url));};
 const manifestBytes=sourceRead(prefix+'manifest.json');assert.equal(sha256(manifestBytes),p.sourceManifestSha256);const manifest=JSON.parse(manifestBytes.toString()),serviceUrl=manifest.variants[p.variantId].serviceUrl,service=JSON.parse(sourceRead(serviceUrl).toString());
 assert(p.meshes.length&&new Set(p.meshes.map((v:any)=>v.id)).size===p.meshes.length,'Duplicate/empty station meshes');
 for(const selected of p.meshes){assert.equal(service.assets[selected.id]?.kind,'mesh');assert.equal(sha256(sourceRead(service.assets[selected.id].url)),selected.sha256,'Changed station mesh');}
 const candidate=path.join(work,'prepared'),bakeDir=path.join(work,'bake-input');mkdirSync(bakeDir,{recursive:true});writeFileSync(path.join(work,'authoring-plan.json'),planBytes);writeFileSync(path.join(work,'previous-bake.json'),configBytes);
 for(const pin of record.outputs){const file=path.join(candidate,'public',pin.url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,sourceRead(pin.url));}
 const outputs=new Map(pins),put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(candidate,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;},asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const priorCoverage=record.stationLighting.coverage,retainedFixtureCount=priorCoverage?record.stationLighting.retainedFixtureCount:saved.fixtures.length;
 assert(Number.isInteger(retainedFixtureCount)&&retainedFixtureCount>0&&retainedFixtureCount<=saved.fixtures.length,'Missing retained fixture boundary');
 if(priorCoverage)for(const key of['spacingX','spacingZ','existingClearance'] as const)assert.equal((p.station.platformLighting??defaultPlatformLighting)[key],(record.stationLighting.station.platformLighting??defaultPlatformLighting)[key],'Changing saved fitting layout requires a new authoring pass');
 const tagged=saved.fixtures.some((f:any)=>f.layer==='platform-coverage-v1'),fixtures=structuredClone(tagged?saved.fixtures.filter((f:any)=>f.layer!=='platform-coverage-v1'):saved.fixtures.slice(0,retainedFixtureCount)),scenes:any[]=[],coverage:any[]=[];
 assert.equal(fixtures.length,retainedFixtureCount,'Changed retained fixture count');
 for(const selected of p.meshes){
  const a=service.assets[selected.id],g=JSON.parse(sourceRead(a.url).toString()),oldScene=saved.scenes.find((s:any)=>s.assetId===selected.id);assert(oldScene,'Missing saved context scene');
  const chunk=service.placements.find((v:any)=>v.assetId===selected.id)?.positionMeters;assert.equal(chunk,oldScene.chunk,'Changed station placement');
  if(selected.bake){
   const mapping=record.stationLighting.mappings.find((m:any)=>m.chunk===chunk);assert(mapping,'Missing saved lighting target');const prepared=JSON.parse(sourceRead(mapping.sourcePreparedUrl).toString());
   restoreStaticBakeNodes(g,prepared,mapping.bakedNodeIds,oldScene.dynamicNodes);
   const buffers=g.buffers.map((v:any)=>sourceRead(v.uri)),d=new SceneDetail(g),lens=g.materials.findIndex((m:any)=>m.name==='Saved station / steady luminous diffuser');assert(lens>=0,'Missing retained light fittings');let modules=0,added=0;
   const visit=(i:number,parent:Matrix)=>{const n=prepared.nodes[i],world=(n.matrix?Matrix.FromArray(n.matrix):Matrix.Translation(...(n.translation??[0,0,0]) as V)).multiply(parent);
    if(n.mesh!==undefined){const mesh=prepared.meshes[n.mesh],names=mesh.primitives.map((q:any)=>prepared.materials[q.material].name??'').join('\n');if(new RegExp(p.modulePattern).test(names)){
     const origin=Vector3.TransformCoordinates(Vector3.Zero(),world),near=service.geometry.reduce((a:any,b:any)=>Math.hypot(a.position.x+origin.x,a.position.z-origin.z)<Math.hypot(b.position.x+origin.x,b.position.z-origin.z)?a:b),result=addPlatformCoverage(prepared,mesh,buffers,d,world,lens,p.station,near.startMeters,fixtures,!priorCoverage);
     coverage.push({chunk,node:i,...result});modules++;added+=result.addedDownlights;
    }}for(const c of n.children??[])visit(c,world);
   };for(const i of prepared.scenes[prepared.scene??0].nodes)visit(i,Matrix.Identity());assert(modules&&added,'No wider covered platform matched');if(!priorCoverage)d.finish(b=>asset(b,'.bin'));
  }
  const bytes=json(g),url=selected.bake?asset(bytes,'.gltf'):a.url;if(selected.bake){a.url=url;a.bytes=bytes.length;if('sha256'in a)a.sha256=sha256(bytes);}
  const bake=structuredClone(g);bake.materials.forEach((m:any,i:number)=>m.name=`s${chunk}-m${i}`);bake.nodes.forEach((n:any,i:number)=>n.name=`s${chunk}-n${i}`);
  for(const resource of[...bake.buffers,...bake.images])if(!resource.uri.startsWith('data:'))resource.uri=path.relative(bakeDir,path.join(candidate,'public',resource.uri));
  const input=path.join(bakeDir,`${chunk}.gltf`),inputBytes=json(bake);writeFileSync(input,inputBytes);scenes.push({...oldScene,url,bake:selected.bake,input,inputSha256:sha256(inputBytes)});
 }
 assert(record.stationLighting.mappings.every((m:any)=>scenes.some(s=>s.bake&&s.chunk===m.chunk)),'Relight all saved station chunks together');
 put(serviceUrl,json(service));writeFileSync(path.join(work,'bake.json'),json({...saved,scenes,fixtures,atlasSize:p.atlasSize,samples:p.samples,output:path.join(work,'baked')}));
 writeFileSync(path.join(work,'preparation.json'),json({relight:true,base,plan:path.join(work,'authoring-plan.json'),originalPlan:path.resolve(planFile),planSha256:sha256(planBytes),record,prefix,candidate,outputs:[...outputs.values()],serviceUrl,scenes,coverage,retainedFixtureCount}));return{work,scenes:scenes.filter(v=>v.bake).map(v=>v.chunk),fixtures:fixtures.length,coverage};
}
