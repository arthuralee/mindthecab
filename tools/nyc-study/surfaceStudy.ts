import { Scene, FreeCamera, PBRMaterial, Texture, TransformNode, Mesh, MeshBuilder, VertexData, Vector3, Color3, SpotLight, ShadowGenerator, SSAO2RenderingPipeline } from '@babylonjs/core';

type Materials={tile:PBRMaterial;slab:PBRMaterial;concrete:PBRMaterial;green:PBRMaterial;blue:PBRMaterial;dark:PBRMaterial;rust:PBRMaterial;rail:PBRMaterial;sleepers:PBRMaterial;steel:PBRMaterial};
/** Local 18 m geometry study; no imported route or simulation bindings. */
export function createSurfaceStudy(scene:Scene,camera:FreeCamera,m:Materials,indoors:TransformNode,outdoors:TransformNode,onError:()=>void){
 const root=new TransformNode('surface study / local hardware',scene);
 const inside=new TransformNode('surface study / indoor column detail',scene);inside.parent=indoors;
 const outside=new TransformNode('surface study / outdoor column detail',scene);outside.parent=outdoors;
 const roots=[root,inside,outside];
 const maps=new Map<string,{normal:Texture;orm:Texture}>();
 for(const name of ['tile','concrete','paint','timber']){
  const load=(kind:string)=>{const t=new Texture(`./surface-v2/${name}-${kind}.png`,scene,false,false,Texture.TRILINEAR_SAMPLINGMODE,undefined,onError);t.gammaSpace=false;t.anisotropicFilteringLevel=8;return t;};
  const normal=load('normal');if(name==='paint')normal.level=.35;
  maps.set(name,{normal,orm:load('orm')});
 }
 const bindings:[[PBRMaterial,string],...Array<[PBRMaterial,string]>]=[[m.tile,'tile'],[m.slab,'concrete'],[m.concrete,'concrete'],[m.green,'paint'],[m.blue,'paint'],[m.sleepers,'timber']];
 const original=bindings.map(([mat])=>({mat,roughness:mat.roughness,metallic:mat.metallic}));
 const roughSteel=new PBRMaterial('surface study / fastener steel',scene);roughSteel.albedoColor=Color3.FromHexString('#696c60').toLinearSpace();roughSteel.metallic=.18;roughSteel.roughness=.65;
 const stoneMat=new PBRMaterial('surface study / ballast stone',scene);stoneMat.albedoColor=Color3.FromHexString('#55554b').toLinearSpace();stoneMat.roughness=.95;
 const detailMeshes:Mesh[]=[];
 function attach(mesh:Mesh,x:number,y:number,z:number,mat:PBRMaterial,parent=root){mesh.position.set(x,y,z);mesh.material=mat;mesh.parent=parent;mesh.receiveShadows=true;mesh.isPickable=false;detailMeshes.push(mesh);return mesh;}
 function box(name:string,w:number,h:number,d:number,x:number,y:number,z:number,mat:PBRMaterial,parent=root){return attach(MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene),x,y,z,mat,parent);}
 // Bevelled rectangular cross-section with front and back chamfers, using
 // distinct face normals so an edge catches light instead of remaining razor-sharp.
 function bevel(name:string,w:number,h:number,d:number,b:number,x:number,y:number,z:number,mat:PBRMaterial,parent=root){
  const pos:number[]=[],idx:number[]=[],uv:number[]=[];
  for(const [rw,rh,zz] of [[w-2*b,h-2*b,-d/2],[w,h,-d/2+b],[w,h,d/2-b],[w-2*b,h-2*b,d/2]]){
   for(const [xx,yy] of [[-rw/2+b,-rh/2],[rw/2-b,-rh/2],[rw/2,-rh/2+b],[rw/2,rh/2-b],[rw/2-b,rh/2],[-rw/2+b,rh/2],[-rw/2,rh/2-b],[-rw/2,-rh/2+b]]){pos.push(xx,yy,zz);uv.push((xx+w/2)/2,(yy+h/2)/2);}
  }
  for(let i=1;i<7;i++)idx.push(0,i+1,i,24,24+i,24+i+1);
  for(let r=0;r<3;r++)for(let i=0;i<8;i++){const a=r*8+i,b=r*8+(i+1)%8;idx.push(a,b,b+8,a,b+8,a+8);}
  for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  const normals:number[]=[];VertexData.ComputeNormals(pos,idx,normals);const data=new VertexData();data.positions=pos;data.indices=idx;data.normals=normals;data.uvs=uv;
  const mesh=new Mesh(name,scene);data.applyToMesh(mesh);mesh.convertToFlatShadedMesh();return attach(mesh,x,y,z,mat,parent);
 }
 const replaced=scene.meshes.filter(mesh=>mesh.name.startsWith('column ')&&mesh.position.z>=0&&mesh.position.z<=18);
 for(const parent of [inside,outside])for(const z of [0,6,12,18]){
  const color=parent===inside?m.green:m.blue,h=parent===inside?3.7:4.2,y=parent===inside?3.22:3.4;
  bevel('bevelled column base',.48,.35,.48,.012,2.9,1.3,z,m.concrete,parent);
  bevel('column steel base plate',.48,.035,.46,.006,2.9,1.49,z,roughSteel,parent);
  bevel('column web',.11,h,.25,.006,2.9,y,z,color,parent);
  for(const offset of [-.17,.17])bevel('column flange',.37,h,.055,.006,2.9,y,z+offset,color,parent);
  bevel('column capital',.57,.16,.55,.01,2.9,parent===inside?5:5.5,z,color,parent);
  for(const xx of [-.15,.15])for(const zz of [-.15,.15])attach(MeshBuilder.CreateCylinder('column anchor bolt',{diameter:.045,height:.035,tessellation:6},scene),2.9+xx,1.525,z+zz,roughSteel,parent);
  for(let yy=1.8;yy<4.8;yy+=.43)for(const xx of [-.115,.115]){const bolt=attach(MeshBuilder.CreateSphere('flange rivet',{diameter:.028,segments:8},scene),2.9+xx,yy,z-.201,roughSteel,parent);bolt.scaling.z=.45;}
 }
 // Individual pavement units: 8 mm open joints and a small edge bevel.
 for(let z=0;z<18;z+=1.2)for(let x=2.56;x<5.3;x+=.8){const slab=bevel('jointed platform slab',.792,1.192,.035,.006,x,1.126,z+.6,m.slab);slab.rotation.x=Math.PI/2;}
 for(let z=0;z<18;z+=1.2)bevel('platform edge coping',.16,.12,1.188,.008,1.65,1.08,z+.6,m.concrete);
 // Raised rail seats now sit above sleepers, with separate base plates and bolts.
 const rails=scene.meshes.filter(mesh=>['rail foot','rail web','rail crown'].includes(mesh.name));
 for(let z=0;z<18;z+=.6)for(const center of [0,-3.9])for(const x of [-.7175,.7175]){
  bevel('rail seat plate',.25,.022,.28,.006,center+x,.071,z,roughSteel);
  for(const offset of [-.095,.095])attach(MeshBuilder.CreateCylinder('rail seat bolt',{diameter:.034,height:.03,tessellation:6},scene),center+x+offset,.094,z,roughSteel);
 }
 let state=271;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const rock=attach(MeshBuilder.CreatePolyhedron('ballast stone master',{type:1,size:1},scene),-1.4,-.025,0,stoneMat);rock.scaling.set(.04,.018,.035);
 for(let i=0;i<2000;i++){const x=-1.5+random()*3,z=random()*18;if(Math.abs(z/.6-Math.round(z/.6))<.2)continue;const instance=rock.createInstance('ballast stone');instance.parent=root;instance.position.set(x,-.035+random()*.008,z);instance.scaling.set(.025+random()*.035,.012+random()*.018,.025+random()*.035);instance.rotation.set(random(),random()*6.28,random());instance.receiveShadows=true;}
 // The bolts/slabs remain individual authoring objects above, but static parts
 // sharing a material and visibility root become a few runtime draw calls.
 const buckets=new Map<string,Mesh[]>();
 for(const mesh of detailMeshes)if(mesh!==rock){const key=`${mesh.parent!.uniqueId}/${mesh.material!.uniqueId}`;const bucket=buckets.get(key)??[];bucket.push(mesh);buckets.set(key,bucket);}
 const merged:Mesh[]=[];
 for(const meshes of buckets.values()){const parent=meshes[0].parent;const result=Mesh.MergeMeshes(meshes,true,true,undefined,false,false);if(result){result.parent=parent;result.receiveShadows=true;result.isPickable=false;merged.push(result);}}
 detailMeshes.splice(0,detailMeshes.length,...merged,rock);
 const key=new SpotLight('surface study / platform practical',new Vector3(4.7,4.7,4),new Vector3(-.45,-.8,.2),1.8,1,scene);key.diffuse=new Color3(.95,.98,.88);key.intensity=75;key.range=14;key.renderPriority=10;
 const shadow=new ShadowGenerator(1024,key);shadow.usePercentageCloserFiltering=true;shadow.bias=.001;shadow.normalBias=.015;
 for(const mesh of [...detailMeshes,...indoors.getChildMeshes()])if(mesh.position.z>=-1&&mesh.position.z<=19)shadow.addShadowCaster(mesh);
 let ao:SSAO2RenderingPipeline|undefined;
 if(SSAO2RenderingPipeline.IsSupported){ao=new SSAO2RenderingPipeline('nyc-local-contact',scene,{ssaoRatio:.5,blurRatio:1},[camera]);ao.radius=.24;ao.totalStrength=1.1;ao.samples=16;ao.textureSamples=2;ao.base=.05;ao.maxZ=40;ao.expensiveBlur=true;}
 let enabled=true,day=false;
 function update(){roots.forEach(r=>r.setEnabled(enabled));replaced.forEach(mesh=>mesh.setEnabled(!enabled));key.setEnabled(enabled&&!day);rails.forEach(mesh=>{const base=mesh.name==='rail foot'?.04:mesh.name==='rail web'?.1:.17;mesh.position.y=base+(enabled?.055:0);});
  bindings.forEach(([mat,name],i)=>{const mapsForMaterial=maps.get(name)!;mat.bumpTexture=enabled?mapsForMaterial.normal:null;mat.metallicTexture=enabled?mapsForMaterial.orm:null;mat.useRoughnessFromMetallicTextureAlpha=false;mat.useRoughnessFromMetallicTextureGreen=true;mat.useMetallnessFromMetallicTextureBlue=true;mat.useAmbientOcclusionFromMetallicTextureRed=true;mat.roughness=enabled?1:original[i].roughness;mat.metallic=enabled?1:original[i].metallic;});
  if(ao){scene.postProcessRenderPipelineManager.detachCamerasFromRenderPipeline(ao.name,camera);if(enabled)scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline(ao.name,camera);}
 }
 update();
 return {setEnabled(value:boolean){enabled=value;update();},setDay(value:boolean){day=value;key.setEnabled(enabled&&!day);},contactShadows:!!ao};
}
