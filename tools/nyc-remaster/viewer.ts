import { Engine, Scene, ArcRotateCamera, Vector3, Color3, Color4, HemisphericLight, DirectionalLight, PointLight, ShadowGenerator, TransformNode, MeshBuilder, PBRMaterial, RawCubeTexture, Texture, SceneLoader, InstancedMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { createDaylightSky } from '../nyc-study/daylightSky';
const canvas=document.querySelector<HTMLCanvasElement>('#scene')!,engine=new Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true});
canvas.style.visibility='hidden';
engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio,1.5));
const scene=new Scene(engine);scene.clearColor=new Color4(.48,.61,.69,1);
scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.exposure=1.15;scene.imageProcessingConfiguration.contrast=1.08;
const camera=new ArcRotateCamera('asset camera',-Math.PI/2,1.25,28,new Vector3(0,3,8),scene);camera.minZ=.03;camera.maxZ=400;camera.lowerRadiusLimit=.5;camera.upperRadiusLimit=110;camera.wheelPrecision=12;camera.panningSensibility=75;camera.attachControl(canvas,true);
const hemi=new HemisphericLight('sky fill',new Vector3(0,1,0),scene);hemi.intensity=.6;hemi.groundColor=new Color3(.2,.21,.21);
const sun=new DirectionalLight('daylight',new Vector3(-.4,-1,.3),scene);sun.position.set(15,35,-15);sun.intensity=2;
const sky=createDaylightSky(scene,sun.direction);sky.setEnabled(true);
// Small analytic studio environment: no third-party HDRI/network dependency.
const faces:Uint8Array[]=[];const size=32;
for(let face=0;face<6;face++){const data=new Uint8Array(size*size*3);for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const u=2*(x+.5)/size-1,v=2*(y+.5)/size-1;
 const direction=[[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]][face];
 const h=direction[1]/Math.hypot(...direction),blend=Math.max(0,Math.min(1,h*.7+.4));
 const color=[.24+.35*blend,.25+.42*blend,.25+.52*blend];data.set(color.map(c=>Math.round(c*255)),3*(y*size+x));
}faces.push(data);}
const environment=new RawCubeTexture(scene,faces,size,Engine.TEXTUREFORMAT_RGB,Engine.TEXTURETYPE_UNSIGNED_BYTE,true,false,Texture.TRILINEAR_SAMPLINGMODE);environment.gammaSpace=true;scene.environmentTexture=environment;scene.environmentIntensity=.85;
const shadow=new ShadowGenerator(2048,sun);shadow.usePercentageCloserFiltering=true;shadow.bias=.001;shadow.normalBias=.025;
const groundMat=new PBRMaterial('neutral staging ground',scene);groundMat.albedoColor=Color3.FromHexString('#5b6263').toLinearSpace();groundMat.roughness=.94;
const ground=MeshBuilder.CreateGround('inspection ground',{width:200,height:200},scene);ground.position.y=-.08;ground.material=groundMat;ground.receiveShadows=true;
const light=new PointLight('interior inspection fill',new Vector3(0,2.9,0),scene);light.intensity=0;light.range=15;
const roots={station:[new TransformNode('station original',scene),new TransformNode('station remastered',scene)],train:[new TransformNode('train original',scene),new TransformNode('train remastered',scene)]};
const doorNodes:{node:TransformNode;z:number;travel:number}[]=[];
let variant=1,view:'station'|'train'|'interior'='station',orbit=false,doorTarget=0,doorFraction=0,ready=false;
const button=(id:string)=>document.querySelector<HTMLButtonElement>('#'+id)!;
function visibility(){for(const [kind,pair] of Object.entries(roots))pair.forEach((root,i)=>root.setEnabled(i===variant&&(kind==='station'?view==='station':view!=='station')));button('remaster').setAttribute('aria-pressed',String(variant===1));button('remaster').textContent=variant?'Remastered':'Original';}
function reset(){orbit=false;button('rotate').setAttribute('aria-pressed','false');
 if(view==='station'){camera.setTarget(new Vector3(-3,3.5,15));camera.setPosition(new Vector3(11,5.5,-16));}
 else if(view==='train'){camera.setTarget(new Vector3(0,1.8,0));camera.setPosition(new Vector3(11,4.8,18));}
 else {camera.setTarget(new Vector3(0,1.85,-4));camera.setPosition(new Vector3(.35,2.05,7));}
}
function setView(next:typeof view){view=next;['station','train','interior'].forEach(id=>button(id).setAttribute('aria-pressed',String(id===view)));button('doors').disabled=view==='station';light.intensity=view==='interior'?15:0;sun.intensity=view==='interior'?.6:2;visibility();reset();}
button('station').onclick=()=>setView('station');button('train').onclick=()=>setView('train');button('interior').onclick=()=>setView('interior');
button('remaster').onclick=()=>{variant=1-variant;visibility();};button('reset').onclick=reset;
button('doors').onclick=()=>{doorTarget=1-doorTarget;button('doors').textContent=doorTarget?'Close doors':'Open doors';button('doors').setAttribute('aria-pressed',String(doorTarget===1));};
button('rotate').onclick=()=>{orbit=!orbit;button('rotate').setAttribute('aria-pressed',String(orbit));};
button('capture').onclick=()=>{orbit=false;button('rotate').setAttribute('aria-pressed','false');scene.render();canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`nyc-source-${view}-${variant?'remastered':'original'}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');};
async function load(){
 const [manifest,bindings]=await Promise.all(['manifest.json','bindings.json'].map(async file=>{const r=await fetch(file);if(!r.ok)throw Error(`${file}: HTTP ${r.status}`);return r.json();}));
 for(const entry of manifest.entries){for(const [i,name] of ['original','remastered'].entries()){
  const container=await SceneLoader.LoadAssetContainerAsync('./',entry[name].url,scene);
  const make=(position:number[],parent:TransformNode)=>{
   const node=new TransformNode(`${entry.id} placement`,scene);node.parent=parent;node.position.set(position[0],position[1],position[2]);
   const instance=container.instantiateModelsToScene(n=>`${entry.id}/${name}/${n}`,false,{doNotInstantiate:false});instance.rootNodes.forEach(root=>root.parent=node);
   for(const mesh of node.getChildMeshes()){(mesh instanceof InstancedMesh?mesh.sourceMesh:mesh).receiveShadows=true;mesh.isPickable=true;shadow.addShadowCaster(mesh);}
   return node;
  };
  if(entry.id==='stillwell-canopy')for(const z of [0,10,20,30,40])make([-41,-4,z],roots.station[i]);
  if(entry.id==='stillwell-platform')for(const [x,y] of [[-39.5,2],[-24.5,2],[-9.5,0],[5.5,0]])for(const z of [0,25])make([x,y,z],roots.station[i]);
  if(entry.id==='stillwell-retaining-wall')for(const z of [0,25])make([0,0,z],roots.station[i]);
  if(entry.id==='r46-body')make([0,0,0],roots.train[i]);
  for(const d of bindings.doors.filter((d:any)=>d.assetId===entry.id)){const node=make(d.position,roots.train[i]);doorNodes.push({node,z:d.position[2],travel:d.travelMeters});}
  if(entry.id==='r46-truck')for(const z of bindings.truckCentersMeters)make([0,0,z],roots.train[i]);
  if(entry.id==='r46-wheel')for(const z of bindings.truckCentersMeters)for(const p of bindings.wheelOffsets)make([p[0],p[1],p[2]+z],roots.train[i]);
 }}
 visibility();reset();await scene.whenReadyAsync();ready=true;canvas.style.visibility='visible';document.querySelector('#status')!.textContent='';
}
visibility();load().catch(error=>{document.querySelector('#status')!.textContent='';document.querySelector('#error')!.textContent=String(error);console.error(error);});
let frames:number[]=[],last=0;
engine.runRenderLoop(()=>{const dt=Math.min(.05,engine.getDeltaTime()/1000);if(orbit)camera.alpha+=dt*.09;
 const step=dt/(doorTarget?1.5:1.8);doorFraction+=Math.sign(doorTarget-doorFraction)*Math.min(step,Math.abs(doorTarget-doorFraction));for(const d of doorNodes)d.node.position.z=d.z+doorFraction*d.travel;
 scene.render();if(ready)frames.push(engine.getDeltaTime());if(frames.length>180)frames.shift();if(performance.now()-last>500){const sorted=[...frames].sort((a,b)=>a-b);document.querySelector('#stats')!.textContent=`${engine.getFps().toFixed(0)} fps · p95 ${(sorted[Math.floor(sorted.length*.95)]??0).toFixed(1)} ms`;last=performance.now();}});
window.addEventListener('resize',()=>engine.resize());document.addEventListener('visibilitychange',()=>{if(document.hidden){orbit=false;button('rotate').setAttribute('aria-pressed','false');}});window.addEventListener('pagehide',()=>{engine.stopRenderLoop();scene.dispose();engine.dispose();},{once:true});
