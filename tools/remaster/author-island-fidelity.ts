/** Explicit source-pinned Sheung Wan pilot. Writes saved art; never activates or changes the renderer. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {Matrix} from '@babylonjs/core/Maths/math.vector';
import {authorRouteMaterials,type RouteMaterialPlan} from './author-route-materials';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {sharp} from '../f-remaster/surfaces';
import {accessor} from './railProfiles';
import {SceneDetail,type V} from './sceneDetail';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
interface Input {file:string;sha256:string;bytes:number;}
interface Plan extends RouteMaterialPlan {
 inputRoot?:string;
 inputs:{concrete:Input;normal:Input;orm:Input;tileNormal:Input;tileOrm:Input;people:Input};
 meshes:{assetId:string;sha256:string}[];
 selectors:{rail:string;station:string;tunnel:string;people:string;floor:string};
 catalog:Record<string,unknown>;
}
export async function authorIslandFidelity(root:string,planFile:string,destination:string){
 const p=JSON.parse(readFileSync(planFile,'utf8')) as Plan;
 assert.equal(p.schemaVersion,1);assert.equal(p.textures.length,0,'Use a separate authored texture layer for additional source replacements');
 const inputs=Object.fromEntries(Object.entries(p.inputs).map(([key,pin])=>[key,pinnedRead(p.inputRoot?path.resolve(p.inputRoot):path.dirname(path.resolve(planFile)),pin.file,pin)]));
 await authorRouteMaterials(root,planFile,destination);
 const record=JSON.parse(readFileSync(path.join(destination,'candidate.json'),'utf8')),prefix=`/content/routes/${p.targetFamily}/`;
 const outputs=new Map<string,any>(record.outputs.map((x:any)=>[x.url,x]));
 const read=(url:string)=>pinnedRead(path.join(destination,'public'),url.slice(1),outputs.get(url));
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,sha256:sha256(b),bytes:b.length});return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const concrete=asset(await sharp(inputs.concrete).resize(1024,1024).png().toBuffer(),'.png');
 const textureUrls={concrete,normal:asset(inputs.normal,'.png'),orm:asset(inputs.orm,'.png'),tileNormal:asset(inputs.tileNormal,'.png'),tileOrm:asset(inputs.tileOrm,'.png'),people:asset(await sharp(inputs.people).resize(2048,683).png().toBuffer(),'.png')};
 const manifest=JSON.parse(read(prefix+'manifest.json').toString()),changes:any[]=[];
 const selectors=Object.fromEntries(Object.entries(p.selectors).map(([k,v])=>[k,new RegExp(v,'i')]));
 for(const coverage of record.coverage){
  const variant=manifest.variants[coverage.id],service=JSON.parse(read(variant.serviceUrl).toString());
  for(const selection of p.meshes){
   const a=service.assets[selection.assetId];assert(a?.kind==='mesh','Missing selected mesh');
   const before=read(a.url),sourceService=JSON.parse(readFileSync(path.join(root,`content/routes/${p.sourceFamily}/variants/${coverage.sourceId}/service.json`),'utf8'));
   assert.equal(sha256(readFileSync(path.join(root,sourceService.assets[selection.assetId].url))),selection.sha256,'Changed selected source mesh');
   const g=JSON.parse(before.toString()),buffers=g.buffers.map((b:any)=>read(b.uri)),originalNodes=structuredClone(g.nodes),originalMeshes=structuredClone(g.meshes),d=new SceneDetail(g);
   const stationScene=g.materials.some((m:any)=>selectors.station.test(m.name??''));
   const tex=(url:string)=>{const source=g.images.length;g.images.push({uri:url});const index=g.textures.length;g.textures.push({source,sampler:0});return{index};};
   const maps=Object.fromEntries(Object.entries(textureUrls).map(([k,url])=>[k,tex(url)]));
   const mat=(name:string,color:number[],rough:number,metal=0,emission?:number[])=>{const id=g.materials.length;g.materials.push({name:'Fidelity pilot / '+name,pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:rough,metallicFactor:metal},doubleSided:false,...(emission?{emissiveFactor:emission}:{})});return id;};
   const dark=mat('blackened clips and service brackets',[.10,.09,.075],.8,.25,[.013,.011,.009]);
   const steel=mat('brushed steel fixture edges',[.28,.29,.27],.38,.55,[.025,.023,.018]);
   const lens=mat('warm diffusing light lens',[.82,.78,.63],.45,0,[1,.86,.62]);
   const seam=mat('recessed concrete joints and drain slots',[.016,.018,.016],1,0,[.006,.007,.006]);
   const warm=mat('fixture baked bounce',[.21,.18,.12],1,0,[.10,.078,.04]);
   let changedSurfaces=0,people=0,railSections=0,stationSections=0,tunnelSections=0;
   for(const mesh of g.meshes){
    for(const primitive of mesh.primitives){
     const m=g.materials[primitive.material],name=m?.name??'',position=()=>accessor(g,buffers,primitive.attributes.POSITION);
     if(selectors.people.test(name)){
      const pos=position(),uv=accessor(g,buffers,primitive.attributes.TEXCOORD_0);
      assert(pos.length%6===0&&uv.length===pos.length,'Review non-quad passenger geometry');
      for(let i=0;i<pos.length;i+=6){
       const center=[0,1,2].map(k=>pos.slice(i,i+6).reduce((n,v)=>n+v[k],0)/6),slot=people++%6;
       for(let j=i;j<i+6;j++){for(const axis of [0,2])pos[j][axis]=center[axis]+(pos[j][axis]-center[axis])*.58;uv[j][0]=(slot+.02+uv[j][0]*.96)/6;}
      }
      primitive.attributes.POSITION=d.attribute(pos);primitive.attributes.TEXCOORD_0=d.attribute(uv,'VEC2');
      m.pbrMetallicRoughness.baseColorTexture=maps.people;m.pbrMetallicRoughness.baseColorFactor=[1,1,1,1];m.alphaMode='MASK';m.alphaCutoff=.42;m.doubleSided=true;
     }
     const concreteSurface=/\/ structure$/.test(name)&&(selectors.station.test(name)||selectors.tunnel.test(name));
     const floor=selectors.floor.test(name),sleeper=/concrete sleeper/.test(name);
     if(concreteSurface||floor||sleeper){
      const pos=position(),norm=accessor(g,buffers,primitive.attributes.NORMAL),uv=pos.map((v,i)=>Math.abs(norm[i][1])>.65?[v[0]/2,v[2]/2]:Math.abs(norm[i][0])>.65?[v[2]/2,v[1]/2]:[v[0]/2,v[1]/2]);
      primitive.attributes.TEXCOORD_1=d.attribute(uv,'VEC2');
      m.normalTexture={...(floor?maps.tileNormal:maps.normal),texCoord:1,scale:floor?.5:1};
      m.pbrMetallicRoughness.metallicRoughnessTexture={...(floor?maps.tileOrm:maps.orm),texCoord:1};m.pbrMetallicRoughness.metallicFactor=0;m.pbrMetallicRoughness.roughnessFactor=1;
      if(concreteSurface){
       delete m.extensions?.KHR_materials_unlit;m.pbrMetallicRoughness.baseColorFactor=[.76,.73,.67,1];
       m.pbrMetallicRoughness.baseColorTexture={...maps.concrete,texCoord:1};m.emissiveTexture={...maps.concrete,texCoord:1};
       m.pbrMetallicRoughness.baseColorFactor=[.42,.41,.38,1];
       m.emissiveFactor=selectors.station.test(name)?[.075,.064,.049]:[.018,.021,.020];
       const bounds=g.accessors[primitive.attributes.POSITION];
       if(bounds.min[0]>1.8&&bounds.max[1]<1.01){m.pbrMetallicRoughness.baseColorFactor=[.035,.038,.034,1];m.emissiveFactor=[.006,.007,.006];}
      }
      if(sleeper){m.pbrMetallicRoughness.baseColorTexture={...maps.concrete,texCoord:1};m.pbrMetallicRoughness.baseColorFactor=[.34,.33,.30,1];}
      if(concreteSurface)d.bakeShade(primitive,buffers,(v,n)=>{
       const station=selectors.station.test(name),phase=((v[2]-1.25)%5+5)%5,along=Math.min(phase,5-phase);
       const light=station?Math.exp(-((v[0]-1.73)**2+along**2)/5):.15;
       const edge=Math.min(1,Math.max(.12,(v[1]+.5)*1.4),Math.max(.25,(5-v[1])*1.4));
       return Math.min(1,(.36+.40*light+.18*Math.max(0,n[1]))*edge);
      });
      changedSurfaces++;
     }
     if(/PSD framing/i.test(name)){m.pbrMetallicRoughness.baseColorFactor=[.55,.57,.54,1];m.pbrMetallicRoughness.roughnessFactor=.28;m.pbrMetallicRoughness.metallicFactor=.6;m.emissiveFactor=[.055,.052,.04];}
    }
   }
   // Bake only static additions into world-space batches; moving source leaves are untouched.
   const visit=(index:number,parent:Matrix)=>{
    const n=originalNodes[index];assert(!n.rotation&&!n.scale,'Review source TRS before detailing');
    const local=n.matrix?Matrix.FromArray(n.matrix):Matrix.Translation(...(n.translation??[0,0,0]) as V),world=local.multiply(parent);
    if(n.mesh!==undefined){
     const mesh=g.meshes[n.mesh],names=mesh.primitives.map((v:any)=>g.materials[v.material]?.name??'').join('\n');
     if(selectors.rail.test(names)){
      railSections++;for(let z=.54;z<25;z+=.65)for(const x of [-.75,.75]){
       d.box([x,-.135,z],[.30,.035,.24],dark,world);
       for(const side of [-1,1]){d.box([x+side*.075,-.075,z],[.045,.065,.13],steel,world);d.box([x+side*.12,-.097,z],[.036,.055,.048],dark,world);}
      }
      // Narrow walk strip and slotted surface; below the rail clearance envelope.
      if(stationScene){d.box([-1.85,-.39,12.5],[.34,.035,25],dark,world);
       for(let z=.10;z<25;z+=.18)d.quad([[-1.98,-.368,z-.019],[-1.98,-.368,z+.019],[-1.72,-.368,z+.019],[-1.72,-.368,z-.019]],seam,world);}
     }
     const station=selectors.station.test(names),tunnel=selectors.tunnel.test(names);
     if(station||tunnel){
      if(station)stationSections++;else tunnelSections++;
      // One section per source module; never duplicate left/right tunnel services.
      const sourceSurface=originalMeshes[n.mesh].primitives.find((q:any)=>{const name=g.materials[q.material].name??'';return selectors.station.test(name)||selectors.tunnel.test(name);});
      const profile:V[]=[...new Map<string,V>(accessor(g,buffers,sourceSurface.attributes.POSITION).filter(v=>Math.abs(v[2])<.001&&v[0]<0).map(v=>[v.join(','),v as V])).values()].sort((a,b)=>a[1]-b[1]);
      const negativeWall=profile.some(v=>v[1]<2.6&&v[0]<-2.7);
      const wallX=(y:number)=>{const i=profile.findIndex(v=>v[1]>=y);assert(i>0,'Missing source wall profile');const a=profile[i-1],b=profile[i],t=(y-a[1])/(b[1]-a[1]);return a[0]+(b[0]-a[0])*t;};
      if(station||negativeWall){
       for(const y of [.18,.33,.48,.63])d.pipe(wallX(y)+.065,y,0,25,.029,dark,world);
       for(let z=1;z<25;z+=2.5)d.box([wallX(.40)+.035,.40,z],[.11,.78,.055],steel,world);
       for(const z of [6.25,18.75]){const x=wallX(.95)+.09;d.box([x,.95,z],[.17,.42,.32],dark,world);d.box([x+.097,.95,z],[.022,.34,.25],steel,world);}
      }
      if(station){
       for(const y of [.95,2.05,3.15,4.25])d.box([wallX(y)+.01,y,12.5],[.012,.012,25],seam,world);
       for(let z=0;z<25;z+=5)for(let i=1;i<profile.length;i++){const a=profile[i-1],b=profile[i];d.quad([[a[0]+.009,a[1],z-.007],[b[0]+.009,b[1],z-.007],[b[0]+.009,b[1],z+.007],[a[0]+.009,a[1],z+.007]],seam,world);}
       for(let z=1.25;z<25;z+=2.5)d.box([-.5,4.979,z],[4.96,.018,.022],seam,world);
       for(let z=1.25;z<25;z+=5)for(const x of [1.73,4.1]){
        d.box([x,4.12,z],[.20,.11,2.7],steel,world);d.box([x,4.057,z],[.145,.018,2.5],lens,world);
        d.box([x,4.055,z],[.185,.008,.035],warm,world);
       }
       // Shallow steel beads on fixed PSD sill/header, inside the supplied envelope.
       for(const y of [1.035,3.22,3.45])d.box([1.91,y,12.5],[.028,.035,25],steel,world);
      }
     }
    }
    for(const child of n.children??[])visit(child,world);
   };
   for(const index of g.scenes[g.scene??0].nodes)visit(index,Matrix.Identity());
   const details=d.finish(b=>asset(b,'.bin'));
   assert.deepEqual(g.nodes.slice(0,originalNodes.length),originalNodes,'Source nodes moved');
   const next=json(g),url=asset(next,'.gltf');a.url=url;a.bytes=next.length;if('sha256'in a)a.sha256=sha256(next);
   changes.push({assetId:selection.assetId,sourceSha256:selection.sha256,url,changedSurfaces,people,railSections,stationSections,tunnelSections,...details});
  }
  put(variant.serviceUrl,json(service));
  const notes=`# ${p.title}\n\n${p.description}\n\nSource ${p.sourceFamily}/${coverage.sourceId}; sibling ${p.targetFamily}/${coverage.id}. Full 0–7900 m service retained. Five 150 m chunks contain the Sheung Wan/adjacent tunnel pilot; other chunks, source poses, stops, signals, handling, announcements and A246 train are retained. Original moving screen-door nodes and bindings are exact. Added fixed hardware is an artistic approximation inside the source envelope.\n\nSaved outputs: photographic generated concrete and six generated alpha passenger cutouts, periodic designed normal/roughness maps, offline world-batched track clips, drain, cable supports, wall joints and luminous ceiling fixtures. No runtime changes, shadow maps, reflection passes or extra dynamic lights. Lens cards suggest lighting but do not cast light.\n\n${p.limitations}\n\nStatus: awaiting runtime and user visual review. See FIDELITY.json, input prompts/hashes and approval.json.\n`;
  put(variant.evidence['REMASTER.md'],Buffer.from(notes));variant.evidence['FIDELITY.json']=prefix+'fidelity-evidence/mappings.json';variant.evidence['approval.json']=prefix+'fidelity-evidence/approval.json';
 }
 const provenance={schemaVersion:1,toolVersion:'island-fidelity-v1',authorToolSha256:sha256(readFileSync(new URL(import.meta.url))),detailToolSha256:sha256(readFileSync(new URL('./sceneDetail.ts',import.meta.url))),planSha256:sha256(readFileSync(planFile)),sourceManifestSha256:p.sourceManifestSha256,inputs:p.inputs,selectors:p.selectors,meshes:changes,textureUrls,status:'awaiting-runtime-and-user-review'};
 put(prefix+'fidelity-evidence/mappings.json',json(provenance));put(prefix+'fidelity-evidence/approval.json',json({status:'awaiting-runtime-and-user-review',sourceStudyApproval:'Appearance concept only; user authorized experimental sibling, not final visual acceptance',mappingsSha256:sha256(json(provenance))}));
 put(prefix+'REMASTER.md',Buffer.from(`# ${p.title}\n\n${p.description}\n\n${p.limitations}\n\nExperimental sibling, awaiting user visual acceptance. Accepted source and default retained. Per-variant REMASTER.md and FIDELITY.json identify saved inputs and actual coverage.\n`));
 manifest.title=p.title;manifest.files=[...outputs.values()].filter(x=>!x.url.endsWith('/manifest.json')).sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);
 put(prefix+'manifest.json',json(manifest));writeFileSync(path.join(destination,'candidate.json'),json({...record,toolVersion:'island-fidelity-v1',catalog:p.catalog,detail:provenance,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]}));
 assert.equal(sha256(readFileSync(path.join(root,`content/routes/${p.sourceFamily}/manifest.json`))),p.sourceManifestSha256,'Source changed during authoring');
 return{candidate:destination,changes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[root,plan,out]=process.argv.slice(2);assert(root&&plan&&out,'Use <public-root> <pinned-plan.json> <fresh-candidate>');console.log(JSON.stringify(await authorIslandFidelity(root,plan,out)));}
