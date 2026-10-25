import { Engine, Scene, Color3, Color4, FreeCamera, HemisphericLight, DirectionalLight, PointLight, SpotLight, ShadowGenerator, MeshBuilder, Mesh, PBRMaterial, StandardMaterial, Texture, DynamicTexture, TransformNode, Vector3, Vector4 } from '@babylonjs/core';
import { createSurfaceStudy } from './surfaceStudy';
import { createDaylightSky } from './daylightSky';

// A standalone visual inspection scene. No simulation imports or catalog writes.
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
canvas.style.visibility='hidden';
const engine = new Engine(canvas, true, {preserveDrawingBuffer:true, stencil:true});
// Render at CSS resolution or modest supersampling, never below CSS resolution.
engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 1.5));
const scene = new Scene(engine);
scene.imageProcessingConfiguration.toneMappingEnabled = true;
scene.imageProcessingConfiguration.exposure = 1.15;
scene.imageProcessingConfiguration.contrast = 1.12;
const camera = new FreeCamera('inspection camera',new Vector3(0,2.15,0),scene);
camera.fov=1;camera.minZ=.03;camera.maxZ=180;camera.rotation.x=.015;
const outdoors = new TransformNode('daylight structure',scene);
const indoors = new TransformNode('underground structure',scene);
const cabRoot = new TransformNode('R46 dimensional blockout — static instruments',scene);cabRoot.parent=camera;cabRoot.position.set(0,.07,.35);
const hemi = new HemisphericLight('ambient',new Vector3(0,1,0),scene);
hemi.groundColor=Color3.FromHexString('#373d3b');
const sun = new DirectionalLight('daylight',new Vector3(-.4,-1,.3),scene);sun.intensity=1.8;
const practicals:PointLight[]=[];
const mats:PBRMaterial[]=[];
function material(name:string,hex:string,roughness=.8,metallic=0){const m=new PBRMaterial(name,scene);m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=roughness;m.metallic=metallic;m.maxSimultaneousLights=5;mats.push(m);return m;}
const concrete=material('concrete','#65665e'),slab=material('platform slab','#a5a59a'),dark=material('dark structural steel','#303b39',.7,.1),blue=material('daylight blue steel','#37617a',.55,.1),green=material('underground painted steel','#405c51',.6,.1),white=material('roof steel','#b5b8ae',.6,.1),yellow=material('tactile strip','#d9af48',.8),rail=material('polished railhead','#adb5b4',.3,.3),rust=material('rail web','#5f5140',.9,.1),sleepers=material('sleepers','#35332b',.95),gravel=material('track bed','#44453d'),tile=material('generated ceramic','#ffffff',.56),black=material('rubber','#141a17',.9),paint=material('cab enamel','#8b8968',.6,.05),desk=material('desk enamel','#252a26',.5,.15),steel=material('controller metal','#999d92',.4,.25);
const failTexture=()=>{document.querySelector('#error')!.textContent='A saved material could not load. This preview is incomplete.';};
const tileTexture = new Texture('./ceramic-tile-v1.png',scene,false,false,Texture.TRILINEAR_SAMPLINGMODE,undefined,failTexture);
tileTexture.anisotropicFilteringLevel=8;tile.albedoTexture=tileTexture;
const pavementTexture=new Texture('./platform-concrete-v1.png',scene,false,false,Texture.TRILINEAR_SAMPLINGMODE,undefined,failTexture);pavementTexture.anisotropicFilteringLevel=8;slab.albedoTexture=pavementTexture;concrete.albedoTexture=pavementTexture;
function box(name:string,w:number,h:number,d:number,x:number,y:number,z:number,m:PBRMaterial|StandardMaterial,parent?:TransformNode){const faceUV=[new Vector4(0,0,w/2,h/2),new Vector4(0,0,w/2,h/2),new Vector4(0,0,d/2,h/2),new Vector4(0,0,d/2,h/2),new Vector4(0,0,w/2,d/2),new Vector4(0,0,w/2,d/2)];const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d,faceUV},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.isPickable=false;if(parent)mesh.parent=parent;return mesh;}
function glow(name:string,hex:string){const m=new StandardMaterial(name,scene);m.diffuseColor=Color3.Black();m.emissiveColor=Color3.FromHexString(hex);return m;}
const lightMat=glow('fluorescent diffuser','#dbebdd'),greenLamp=glow('fixed indicator','#63e9be'),redLamp=glow('fixed red lens','#9e302e');
function wall(x:number,z:number,length:number,parent:TransformNode){const p=MeshBuilder.CreatePlane('tiled wall',{width:length,height:4,sideOrientation:Mesh.DOUBLESIDE},scene);p.rotation.y=Math.PI/2;p.position.set(x,2.4,z);p.material=tile;p.parent=parent;const uv=p.getVerticesData('uv')!;for(let i=0;i<uv.length;i+=2){uv[i]*=length/1.2;uv[i+1]*=4/1.2;}p.setVerticesData('uv',uv);box('green tile band',.035,.3,length,x+(x<0?.02:-.02),2.55,z,green,parent);box('wall base',.08,.45,length,x, .55,z,dark,parent);}
// Fixed 1.435 m rail gauge in a conceptual straight two-track test environment.
box('ground',30,.3,180,0,-.35,65,concrete);
for(const center of [0,-3.9]){
 box('ballast bed',3,.12,170,center,-.1,65,gravel);
 for(const x of [-.7175,.7175]) {box('rail foot',.15,.025,170,center+x,.04,65,rust);box('rail web',.06,.10,170,center+x,.10,65,rust);box('rail crown',.075,.035,170,center+x,.17,65,rail);}
 const master=box('sleeper prototype',2.45,.13,.22,center,0,-15,sleepers);
 for(let z=-14.4;z<150;z+=.6){const i=master.createInstance('sleeper');i.position.z=z;}
 box('third rail cover',.22,.1,170,center-1.18,.37,65,dark);
}
box('platform body',3.8,1.05,88,3.55,.52,30,concrete);
box('platform surface',3.8,.08,88,3.55,1.08,30,slab);
box('yellow tactile edge',.48,.025,88,1.89,1.135,30,yellow);
// Regular raised dots use GPU instances, not one draw call each.
const dot=MeshBuilder.CreateCylinder('tactile dot',{diameter:.022,height:.006,tessellation:6},scene);dot.material=yellow;dot.position.set(1.71,1.151,-13.9);
for(let z=-13.9;z<74;z+=.18)for(let x=1.71;x<2.1;x+=.09){const i=dot.createInstance('tactile dot');i.position.set(x,1.151,z);}
wall(-5.6,29,90,indoors);wall(5.55,29,90,indoors);
box('low underground ceiling',12,.22,90,0,5.15,29,dark,indoors);
for(let z=-12;z<74;z+=6){
 for(const root of [indoors,outdoors]){
  const m=root===indoors?green:blue;
  box('column concrete plinth',.48,.35,.48,2.9,1.3,z,concrete,root);
  // I section: web and two flanges visibly separate.
  const height=root===indoors?3.7:4.2,center=root===indoors?3.22:3.4;
  box('column web',.11,height,.25,2.9,center,z,m,root);
  for(const offset of [-.17,.17])box('column flange',.37,height,.055,2.9,center,z+offset,m,root);
  box('column capital',.57,.16,.55,2.9,root===indoors?5:5.5,z,m,root);
 }
 box('ceiling cross beam',11,.28,.2,0,4.93,z,dark,indoors);
 box('fluorescent fixture',.22,.06,2.2,3.6,4.81,z,lightMat,indoors);
 for(const x of [-4.5,5])box('roof column',.22,5.6,.22,x,2.75,z,blue,outdoors);
 box('roof main beam',11,.2,.17,0,5.5,z,white,outdoors);
 for(const x of [-3,0,3]){const brace=box('roof diagonal',3.4,.1,.1,x,5.93,z,white,outdoors);brace.rotation.z=x===0?.28:-.28;}
}
for(const y of [1.65,1.9,3.7]) box('conduit',.035,.035,90,-5.48,y,29,dark,indoors);
for(const x of [-4.5,-2,0,2,5])box('roof purlin',.1,.13,92,x,6.4,29,white,outdoors);
const roof=material('translucent roof','#d2ddda',.85);roof.alpha=.56;
box('roof glazing',11,.04,92,0,6.48,29,roof,outdoors);
// Simple tunnel shell past the bounded station test area.
box('tunnel right',.35,5,82,2.15,2.3,115,dark);
box('tunnel left',.35,5,82,-5.6,2.3,115,dark);
box('tunnel ceiling',8,.25,82,-1.7,4.8,115,dark);
for(let z=78;z<150;z+=9){box('tunnel lamp',.04,.14,.22,1.94,2.6,z,lightMat);box('tunnel rib',7.8,.13,.15,-1.7,4.6,z,dark);}
for(const z of [2,23,44,65]){const l=new PointLight('station practical',new Vector3(2.3,4.2,z),scene);l.diffuse=new Color3(.88,.96,.9);l.intensity=35;l.range=25;practicals.push(l);}
const headlight=new SpotLight('inspection lamp',new Vector3(0,1.4,0),new Vector3(0,-.06,1),.8,2,scene);headlight.intensity=18;headlight.range=38;
// Source-inspired dimensional silhouette, with intentionally static instruments.
box('left mullion',.22,1.8,.1,-.46,.43,1.04,paint,cabRoot);
box('right cab pillar',.24,1.8,.1,.77,.43,1.04,paint,cabRoot);
box('lower front wall',2.6,.55,.1,0,-.58,1.04,paint,cabRoot);
box('window sill',2.5,.045,.22,0,-.22,.98,paint,cabRoot);
for(const x of [-.585,-.335,.635,.905])box('window seal',.023,1.5,.03,x,.53,.975,black,cabRoot);
const fascia=box('sloping console',1.2,.36,.13,.02,-.43,.83,desk,cabRoot);fascia.rotation.x=.28;
box('lower console',1.22,.13,.45,.02,-.66,.66,desk,cabRoot);
function disc(name:string,r:number,depth:number,x:number,y:number,z:number,m:PBRMaterial|StandardMaterial){const d=MeshBuilder.CreateCylinder(name,{diameter:r*2,height:depth,tessellation:24},scene);d.rotation.x=Math.PI/2;d.position.set(x,y,z);d.parent=cabRoot;d.material=m;return d;}
for(const y of [-.36,-.44])for(let i=0;i<5;i++){const x=-.45+i*.075;disc('switch rim',.025,.014,x,y,.73,steel);disc('switch cap',.019,.017,x,y,.718,black);}
for(let i=0;i<4;i++){disc('lower switch rim',.025,.014,-.45+i*.085,-.59,.43,steel);disc('lower switch cap',.018,.017,-.45+i*.085,-.59,.418,black);}
box('pressure frame',.15,.16,.025,.065,-.37,.73,steel,cabRoot);
disc('pressure dial',.061,.02,.065,-.37,.705,black);
for(let i=0;i<12;i++){const a=(-130+i*260/11)*Math.PI/180;const tick=box('dial tick',.003,.009,.002,.065+Math.sin(a)*.049,-.37+Math.cos(a)*.049,.691,white,cabRoot);tick.rotation.z=-a;}
const needle=box('static needle',.002,.043,.002,.054,-.382,.689,white,cabRoot);needle.rotation.z=-.8;
for(const x of [.2,.27]){disc('red lens rim',.022,.014,x,-.35,.72,steel);disc('red fixed lens',.017,.018,x,-.35,.707,redLamp);}
box('controller body',.37,.13,.28,.32,-.52,.57,steel,cabRoot);
disc('controller hub',.057,.08,.32,-.46,.43,black);
box('static controller handle',.025,.16,.025,.32,-.49,.57,steel,cabRoot);
const knob=MeshBuilder.CreateSphere('controller handle end',{diameter:.05,segments:16},scene);knob.parent=cabRoot;knob.position.set(.32,-.57,.57);knob.material=steel;
for(const x of [-.27,.04]){box('indicator housing',.075,.075,.045,x,-.17,.88,desk,cabRoot);disc('fixed indicator lens',.022,.008,x,-.17,.852,greenLamp);}
const display=new DynamicTexture('static zero display',{width:128,height:64},scene,false);const ctx=display.getContext() as unknown as CanvasRenderingContext2D;ctx.fillStyle='#101914';ctx.fillRect(0,0,128,64);ctx.fillStyle='#fa6258';ctx.font='42px monospace';ctx.textAlign='center';ctx.fillText('0',64,47);display.update();const dm=new StandardMaterial('display',scene);dm.diffuseColor=Color3.Black();dm.emissiveTexture=display;
const dp=MeshBuilder.CreatePlane('zero speed display',{width:.13,height:.065},scene);dp.parent=cabRoot;dp.position.set(-.12,-.18,.85);dp.material=dm;
const cabLight=new PointLight('cab bounce',new Vector3(0,.2,-.1),scene);cabLight.parent=camera;cabLight.range=2;cabLight.intensity=.7;cabLight.includedOnlyMeshes=cabRoot.getChildMeshes();
sun.position.set(18,35,-8);
const shadows=new ShadowGenerator(1024,sun);shadows.usePercentageCloserFiltering=true;shadows.bias=.001;shadows.normalBias=.025;
for(const mesh of outdoors.getChildMeshes())if(mesh.material!==roof)shadows.addShadowCaster(mesh);
for(const mesh of scene.meshes)if(!mesh.isDescendantOf(cabRoot))mesh.receiveShadows=true;
const surfaceStudy=createSurfaceStudy(scene,camera,{tile,slab,concrete,green,blue,dark,rust,rail,sleepers,steel},indoors,outdoors,failTexture);
for(const mesh of outdoors.getChildMeshes())if(mesh.material!==roof)shadows.addShadowCaster(mesh);
const daylightSky=createDaylightSky(scene,sun.direction);
let skyDetail=true;
let day=false,cab=false,playing=false,distance=0,closeup=true,surfacePass=true;
cabRoot.setEnabled(false);
const button=(id:string)=>document.querySelector<HTMLButtonElement>('#'+id)!;
const slider=document.querySelector<HTMLInputElement>('#distance')!;
function mode(isDay:boolean){day=isDay;daylightSky.setEnabled(day && skyDetail);button('sky').disabled=!day;outdoors.setEnabled(day);indoors.setEnabled(!day);sun.setEnabled(day);hemi.intensity=day?.85:.2;practicals.forEach(l=>l.setEnabled(!day));headlight.intensity=day?3:18;cabLight.intensity=day?1.2:.65;scene.clearColor=day?new Color4(.51,.62,.67,1):new Color4(.02,.028,.024,1);scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=day?.004:.013;scene.fogColor=day?new Color3(.51,.62,.67):new Color3(.025,.033,.029);button('day').setAttribute('aria-pressed',String(day));button('underground').setAttribute('aria-pressed',String(!day));surfaceStudy.setDay(day);}
function stop(){playing=false;button('motion').textContent='Play camera';button('motion').setAttribute('aria-pressed','false');}
function view(){stop();slider.max=closeup?'16':'90';distance=Math.min(distance,Number(slider.max));slider.value=String(distance);button('closeup').setAttribute('aria-pressed',String(closeup));if(closeup){cab=false;cabRoot.setEnabled(false);button('cab').setAttribute('aria-pressed','false');}}
button('sky').onclick=()=>{skyDetail=!skyDetail;daylightSky.setEnabled(day && skyDetail);button('sky').setAttribute('aria-pressed',String(skyDetail));};
button('day').onclick=()=>mode(true);button('underground').onclick=()=>mode(false);
button('cab').onclick=()=>{cab=!cab;if(cab){closeup=false;view();}cabRoot.setEnabled(cab);button('cab').setAttribute('aria-pressed',String(cab));};
button('closeup').onclick=()=>{closeup=!closeup;view();};
button('surface').onclick=()=>{surfacePass=!surfacePass;surfaceStudy.setEnabled(surfacePass);button('surface').setAttribute('aria-pressed',String(surfacePass));};
button('motion').onclick=()=>{playing=!playing;if(distance>=Number(slider.max))distance=0;button('motion').textContent=playing?'Pause camera':'Play camera';button('motion').setAttribute('aria-pressed',String(playing));};
button('reset').onclick=()=>{stop();distance=0;slider.value='0';};
button('capture').onclick=()=>{stop();scene.render();canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`nyc-study-v2-${surfacePass?'after':'before'}-${day?'daylight':'underground'}-${distance.toFixed(0)}m.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');};
slider.oninput=()=>{stop();distance=Number(slider.value);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
mode(false);
view();
scene.executeWhenReady(()=>{canvas.style.visibility='visible';document.querySelector('#loading')!.textContent='';});
let samples:number[]=[],lastReport=0,lastTime=performance.now();
engine.runRenderLoop(()=>{const now=performance.now(),dt=Math.min((now-lastTime)/1000,.05);lastTime=now;if(playing){distance=Math.min(Number(slider.max),distance+dt*(closeup?1:5));slider.value=String(distance);if(distance===Number(slider.max))stop();}if(closeup){camera.position.set(1.1,2.45,distance+1.5);camera.setTarget(new Vector3(4.5,1.8,distance+8.5));camera.fov=.9;}else{camera.position.set(0,2.15,distance);camera.rotation.set(.015,0,0);camera.fov=1;}headlight.position.set(0,1.4,distance+.8);scene.render();samples.push(engine.getDeltaTime());if(samples.length>300)samples.shift();if(now-lastReport>500){const sorted=[...samples].sort((a,b)=>a-b);document.querySelector('#readout')!.textContent=`${distance.toFixed(1)} m · ${surfacePass?'Surface pass':'Baseline'}\n${engine.getFps().toFixed(0)} fps · frame p95 ${(sorted[Math.floor(sorted.length*.95)]??0).toFixed(1)} ms`;lastReport=now;}});
window.addEventListener('resize',()=>engine.resize());
window.addEventListener('pagehide',()=>{engine.stopRenderLoop();scene.dispose();engine.dispose();},{once:true});
