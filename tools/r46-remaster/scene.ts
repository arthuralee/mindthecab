/** Explicit creative authoring. The publisher consumes the saved glTF, never this scene. */
import { Engine, Scene, FreeCamera, Vector3, Color3, Color4, MeshBuilder, Mesh, PBRMaterial, StandardMaterial, Texture, DynamicTexture, TransformNode, DirectionalLight, PointLight } from '@babylonjs/core';
import { GLTF2Export } from '@babylonjs/serializers/glTF';
import type { SavedCabControl } from '../../src/content/remastered';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
const scene = new Scene(engine); scene.clearColor = new Color4(.40,.53,.61,1);
const camera = new FreeCamera('author-camera', Vector3.Zero(), scene); camera.fov = Math.PI/4; camera.minZ=.03;
const controls: SavedCabControl[]=[];
const staticMeshes: Mesh[]=[];
const root = new TransformNode('R46 dimensional cab',scene);
function mat(name:string,hex:string,rough=.7,metallic=0) {
  const m=new PBRMaterial(name,scene); m.albedoColor=Color3.FromHexString(hex).toLinearSpace();m.roughness=rough;m.metallic=metallic;m.emissiveColor=m.albedoColor.scale(.19);return m;
}
const paint=mat('Warm olive enamel','#85846c',.63),edgePaint=mat('Recessed olive enamel','#61634f',.75);
paint.albedoColor=Color3.White();paint.emissiveColor=Color3.FromHexString('#777864').toLinearSpace().scale(.16);
paint.albedoTexture=new Texture('/@fs/'+decodeURIComponent(new URLSearchParams(location.search).get('material')!),scene,false,false,Texture.TRILINEAR_SAMPLINGMODE);
const desk=mat('Graphite enamel console','#323937',.52,.1),shadow=mat('Contact shadow and rubber seals','#101715',.95),steel=mat('Satin stainless hardware','#b2b7b4',.38,.35),rim=mat('Polished rolled bezel','#919d9b',.27,.45),black=mat('Bakelite knobs','#181e1c',.48),paper=mat('Paper schedule backing','#bbbeae',.95);
function box(name:string,w:number,h:number,d:number,x:number,y:number,z:number,m:PBRMaterial|StandardMaterial,parent:TransformNode=root,moving=false){const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.parent=parent;if(!moving)staticMeshes.push(mesh);return mesh;}
function disc(name:string,r:number,d:number,x:number,y:number,z:number,m:PBRMaterial|StandardMaterial,parent:TransformNode=root,moving=false){const mesh=MeshBuilder.CreateCylinder(name,{diameter:r*2,height:d,tessellation:32},scene);mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);mesh.material=m;mesh.parent=parent;if(!moving)staticMeshes.push(mesh);return mesh;}
function ball(name:string,r:number,x:number,y:number,z:number,m:PBRMaterial|StandardMaterial,parent:TransformNode=root){const mesh=MeshBuilder.CreateSphere(name,{diameter:r*2,segments:12},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.parent=parent;staticMeshes.push(mesh);return mesh;}
function drawing(name:string,w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){const texture=new DynamicTexture(name,{width:w,height:h},scene,false);draw(texture.getContext() as unknown as CanvasRenderingContext2D);texture.update();const material=new StandardMaterial(name,scene);material.diffuseColor=Color3.Black();material.emissiveTexture=texture;material.disableLighting=true;return material;}
function label(name:string,text:string,w:number,h:number,x:number,y:number,z:number,parent:TransformNode=root,size=34){const m=drawing(name,512,128,c=>{c.fillStyle='#252c28';c.fillRect(0,0,512,128);c.fillStyle='#d2d4c9';c.font=`${size}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,64);});return box(name,w,h,.001,x,y,z,m,parent);}
function screw(x:number,y:number,z:number,parent:TransformNode=root){disc('Countersunk screw',.0033,.0015,x,y,z,steel,parent);box('Screw slot',.0037,.00065,.0006,x,y,z-.0011,shadow,parent);}

// Source-inspired window proportions. No opaque glass plane or invented railway imagery.
box('Front wall below windows',2,.35,.07,0,-.49,1.10,paint);
box('Left front pillar',.155,1.38,.11,-.40,.30,1.08,paint);
box('Right front pillar',.255,1.38,.11,.465,.30,1.08,paint);
box('Left outer pillar',.12,1.5,.16,-.98,.25,.99,paint);
box('Right outer pillar',.16,1.5,.16,.99,.25,.98,paint);
box('Top header',2.1,.12,.16,0,.76,1.03,paint);
box('Deep window sill',1.95,.038,.19,0,-.222,1.025,edgePaint);
box('Sill rolled lip',1.95,.012,.025,0,-.202,.934,paint);
for(const [x,w] of [[-.494,.018],[-.312,.017],[.327,.018],[.606,.018],[-.914,.02],[.904,.02]])box('Window rubber seal',w,1.1,.027,x,.35,1.012,shadow);
for(const [x,w] of [[-.699,.41],[.006,.635],[.751,.284]]) {box('Lower gasket',w,.024,.024,x,-.198,1.005,shadow);box('Window inner metal edge',w,.006,.013,x,-.181,.995,steel);}
for(const x of [-.444,-.356,.405,.535])for(const y of [-.14,.10,.35,.59])screw(x,y,1.019);
box('Pillar inset edge',.181,.238,.016,.465,.015,1.011,edgePaint);
box('Cab number plate',.17,.103,.014,.465,-.019,.993,steel);
label('Source cab number','5930',.145,.045,.465,-.008,.983,root,62);
for(const x of [.393,.537])for(const y of [-.06,.02])screw(x,y,.981);
box('Timetable clip recess',.18,.24,.01,.465,.29,1.013,edgePaint);
box('Timetable paper',.157,.214,.004,.465,.29,1.003,paper);
const schedule=drawing('Subtle source-style timetable',256,512,c=>{c.fillStyle='#c7cbbd';c.fillRect(0,0,256,512);c.strokeStyle='#8f988d';c.lineWidth=1;for(let y=34;y<500;y+=16){c.beginPath();c.moveTo(12,y);c.lineTo(244,y);c.stroke();}for(const x of [12,96,142,194,244]){c.beginPath();c.moveTo(x,20);c.lineTo(x,496);c.stroke();}});
box('Timetable ruled sheet',.149,.204,.001,.465,.29,.999,schedule);box('Timetable spring clip',.09,.008,.01,.465,.397,.990,steel);

// Sloping fascia and horizontal desk; hardware is attached in their local frames.
const fascia=new TransformNode('Sloping instrument fascia',scene);fascia.parent=root;fascia.position.set(-.05,-.293,.98);fascia.rotation.x=.30;
box('Instrument panel steel',.89,.183,.036,0,0,0,desk,fascia);
box('Fascia upper rolled lip',.9,.009,.026,0,.095,-.014,black,fascia);
box('Gauge panel surround',.149,.165,.015,.16,0,-.026,edgePaint,fascia);
for(const x of [-.421,.421])for(const y of [-.074,.071])screw(x,y,-.021,fascia);
for(const x of [.093,.227])for(const y of [-.073,.073])screw(x,y,-.036,fascia);
for(let row=0;row<2;row++)for(let col=0;col<5;col++){
 const x=-.345+col*.069,y=.04-row*.064;
 disc('Switch recess',.021,.003,x,y,-.022,shadow,fascia);disc('Switch chrome collar',.017,.008,x,y,-.027,rim,fascia);disc('Switch black face',.0128,.009,x,y,-.032,black,fascia);
 if(row===0&&[2,4].includes(col)){const toggle=box('Rotary switch grip',.005,.023,.012,x,y,-.041,steel,fascia);toggle.rotation.z=-.55;}
}
label('Upper switch legend','LIGHTS    CAB     HEAT    FANS    AUX',.347,.015,-.203,.077,-.022,fascia,24);
const desktop=new TransformNode('Horizontal control desk',scene);desktop.parent=root;desktop.position.set(-.05,-.395,.747);desktop.rotation.x=Math.PI/2;
box('Desk top',.91,.49,.029,0,0,0,desk,desktop);
box('Desk left rolled edge',.012,.49,.035,-.46,0,.003,edgePaint,desktop);
for(const x of [-.423,.423])for(const y of [-.211,.207])screw(x,y,-.017,desktop);
for(let row=0;row<2;row++)for(let col=0;col<4;col++){
 const x=-.35+col*.075,y=-.045+row*.095;
 disc('Desk switch recess',.022,.002,x,y,-.019,shadow,desktop);disc('Desk chrome ring',.017,.006,x,y,-.023,steel,desktop);disc('Desk pushbutton',.012,.009,x,y,-.029,col===2&&row===1?mat('Muted red cap','#54282a',.36):black,desktop);
}
label('Desk switch legend','LIGHTS     CAB     AUX     HORN',.33,.022,-.22,.031,-.017,desktop,26);

// Native dual pressure gauge, with source scale/sweep supplied by the publisher.
disc('Pressure gauge backing shadow',.064,.009,.16,0,-.039,shadow,fascia);
disc('Pressure gauge chrome rim',.059,.012,.16,0,-.046,rim,fascia);
const dial=drawing('Dual air pressure dial',512,512,c=>{
 c.fillStyle='#203d37';c.fillRect(0,0,512,512);c.translate(256,256);c.textAlign='center';c.textBaseline='middle';
 for(let p=0;p<=160;p+=5){const a=(-120+p/160*230)*Math.PI/180;const r=p%20===0?183:195;c.strokeStyle='#c4cdbb';c.lineWidth=p%20===0?4:2;c.beginPath();c.moveTo(Math.sin(a)*r,-Math.cos(a)*r);c.lineTo(Math.sin(a)*215,-Math.cos(a)*215);c.stroke();if(p%20===0){c.font='30px sans-serif';c.fillStyle='#ccd4bd';c.fillText(String(p),Math.sin(a)*154,-Math.cos(a)*154);}}
 c.fillStyle='#c4cdbb';c.font='24px sans-serif';c.fillText('AIR PRESSURE',0,72);c.font='21px sans-serif';c.fillText('PSI',0,104);
});
disc('Pressure scale',.053,.002,.16,0,-.054,dial,fascia).rotation.z=Math.PI;
for(const [name,color,z] of [['straight-air','#111713',-.057],['brake-pipe','#cf3631',-.060]] as const){
 const pivot=new TransformNode(`r46/${name}`,scene);pivot.parent=fascia;pivot.position.set(.16,0,z);
 const m=mat(name+' needle',color,.5);m.emissiveColor=m.albedoColor.scale(.7);
 box(name+' pointer',.0025,.043,.001,0,.017,0,m,pivot,true);disc(name+' counterweight',.0045,.001,0,-.01,0,m,pivot,true);
}
disc('Gauge needle pin',.006,.005,.16,0,-.064,steel,fascia);

// Finely modeled controller; only its handle moves with the actual source notches.
const controller=new TransformNode('Controller base',scene);controller.parent=root;controller.position.set(.205,-.352,.715);controller.rotation.x=.08;
box('Controller base contact shadow',.272,.026,.225,0,-.026,0,shadow,controller);
box('Stainless controller base',.257,.032,.212,0,-.007,0,steel,controller);
const plate=new TransformNode('Controller engraved plate',scene);plate.parent=controller;plate.rotation.x=Math.PI/2;
label('Controller detents','POWER  ·  COAST  ·  BRAKE',.222,.027,0,0,-.014,plate,28);
for(const x of [-.108,.108])for(const y of [-.084,.084])screw(x,y,-.018,plate);
const hub=disc('Controller vertical hub',.038,.043,0,.027,0,black,controller);hub.rotation.x=0;
const handle=new TransformNode('r46/controller',scene);handle.parent=controller;handle.position.set(0,.055,0);
const arm=box('Controller lever',.122,.016,.022,.046,0,0,steel,handle,true);arm.rotation.z=.025;
const knob=MeshBuilder.CreateSphere('Controller polished handle',{diameter:.04,segments:16},scene);knob.scaling.y=.7;knob.position.set(.107,0,0);knob.material=rim;knob.parent=handle;
controls.push({kind:'rotation',node:handle.name,subject:{kind:'controller'},axis:'y',minimum:-6,maximum:3,initialRadians:1.12,finalRadians:-.68});

// Two red seven-segment MPH digits, not an invented km/h analog speedometer.
box('MPH display shadow',.192,.057,.044,-.14,-.174,1.008,shadow);
box('MPH display housing',.181,.049,.035,-.14,-.170,.991,desk);
box('MPH smoked display face',.165,.038,.003,-.14,-.169,.972,black);
const red=mat('Red LED segments','#f33e36',.5);red.emissiveColor=Color3.FromHexString('#ef3d31').scale(.8);
const segments=[[0,.012,.014,.0028],[.008,.006,.0028,.01],[.008,-.006,.0028,.01],[0,-.012,.014,.0028],[-.008,-.006,.0028,.01],[-.008,.006,.0028,.01],[0,0,.014,.0028]];
const patterns=['1111110','0110000','1101101','1111001','0110011','1011011','1011111','1110000','1111111','1111011'];
for(const [digit,x] of [[1,-.174],[0,-.147]])for(let value=0;value<10;value++){
 const node=new TransformNode(`r46/mph-${digit}-${value}`,scene);node.parent=root;node.position.set(x,-.169,.968);
 segments.forEach(([sx,sy,w,h],i)=>{if(patterns[value][i]==='1')box('LED segment',w,h,.0008,sx,sy,0,red,node,true);});
 controls.push({kind:'visibility',node:node.name,subject:{kind:'speed',unit:'mph',digit},equals:value});
}
label('MPH legend','MPH',.04,.014,-.10,-.169,.968,root,40);
const lensOff=mat('Dark glass indicator lens','#163c32',.3),green=mat('Illuminated door lens','#69c595',.3),white=mat('Open-door white lens','#cbdccd',.3),pink=mat('Door closed magenta lens','#da3e8b',.3);
green.emissiveColor=Color3.FromHexString('#4da372').scale(.6);white.emissiveColor=Color3.FromHexString('#b8d9c8').scale(.5);pink.emissiveColor=Color3.FromHexString('#c6316a').scale(.65);
for(const [name,x,y,z,parent,material,subject] of [
 ['left-open',-.295,-.167,.983,root,green,{kind:'doors',state:'left-open'}],['right-open',.031,-.167,.983,root,white,{kind:'doors',state:'right-open'}],['closed',.276,.020,-.038,fascia,pink,{kind:'doors',state:'closed'}],
] as const){
 box('Indicator housing',.052,.054,.031,x,y,z,desk,parent);disc('Indicator chrome bezel',.018,.006,x,y,z-.019,steel,parent);disc('Indicator unlit lens',.0147,.003,x,y,z-.023,lensOff,parent);
 const node=new TransformNode(`r46/door-${name}`,scene);node.parent=parent;node.position.set(x,y,z-.025);
 disc('Indicator active lens',.014,.001,0,0,0,material,node,true);
 controls.push({kind:'visibility',node:node.name,subject,equals:1});
}
disc('Unused source telltale rim',.018,.006,.345,.02,-.054,steel,fascia);disc('Unused source telltale',.014,.005,.345,.02,-.058,mat('Unlit red telltale','#3e2124',.36),fascia);

// Door handle and inset hardware visible at the left edge of the normal view.
box('Side door inset',.28,.32,.014,-.725,-.39,.925,edgePaint);
box('Door latch mounting plate',.065,.08,.011,-.492,-.286,.912,steel);
const lever=box('Cab door latch',.11,.015,.024,-.52,-.304,.894,steel);lever.rotation.z=.11;
for(const y of [-.263,-.309])screw(-.492,y,.903);

const key=new DirectionalLight('Cab daylight key',new Vector3(.25,-.8,1),scene);key.diffuse=Color3.FromHexString('#f5f2dc');key.intensity=2.2;
const fill=new DirectionalLight('Cab cool window fill',new Vector3(-.5,.2,.7),scene);fill.diffuse=Color3.FromHexString('#c8e0e3');fill.intensity=.65;
const bounce=new PointLight('Cab desk bounce',new Vector3(-.2,.25,.2),scene);bounce.intensity=.15;bounce.range=3;

// Batch fixed hardware by material; retain separate moving instrument pivots.
root.position.set(0,.04,.25);
for(const material of new Set(staticMeshes.map(mesh=>mesh.material))) {
 const meshes=staticMeshes.filter(mesh=>mesh.material===material);if(!meshes.length)continue;
 const merged=Mesh.MergeMeshes(meshes,true,true,undefined,false,false);if(merged)merged.name='R46 fixed / '+material?.name;
}
let ready=false;
(window as any).r46Author={
 async export(){
  await scene.whenReadyAsync();
  const data=await GLTF2Export.GLTFAsync(scene,'cab',{shouldExportNode:node=>node!==camera});
  const files:Record<string,string>={};
  for(const [name,value] of Object.entries(data.glTFFiles)){const blob=typeof value==='string'?new Blob([value]):value;const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);files[name]=btoa(binary);}
  return {files,controls,meshes:scene.meshes.length,triangles:scene.meshes.reduce((n,m)=>n+m.getTotalIndices()/3,0),ready};
 }
};
await scene.whenReadyAsync();ready=true;
engine.runRenderLoop(()=>scene.render());window.addEventListener('resize',()=>engine.resize());
