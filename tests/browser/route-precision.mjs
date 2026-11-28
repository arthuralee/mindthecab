/** Real WebGL near/far comparisons for frozen instanced scenery and local lights. */
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {startContentPreview} from '../../tools/content/preview.ts';
import {launchChromium} from './chromium.mjs';
await mkdir('test-results',{recursive:true});
const out=await mkdtemp(path.resolve('test-results/route-precision-')),moduleFile=path.join(out,'render.ts');
await writeFile(moduleFile,`
import {Engine,Scene,FreeCamera,Vector3,Color3,PBRMaterial,MeshBuilder,TransformNode,SpotLight,Light} from '@babylonjs/core';
import {createRouteEngine} from '/src/client/routeEngine';
import {freezeSceneryPlacement} from '/src/client/sceneryPlacement';
export async function run(fixed:boolean){
 document.querySelector('main')?.remove();const canvas=document.createElement('canvas');canvas.width=480;canvas.height=270;document.body.append(canvas);
 const engine=fixed?createRouteEngine(canvas):new Engine(canvas,true,{preserveDrawingBuffer:true,disableWebGL2Support:false});
 const results=[];
 try{for(const origin of [0,68700,1000000]){
  const scene=new Scene(engine);scene.clearColor.set(0,0,0,1);scene.imageProcessingConfiguration.toneMappingEnabled=false;
  const camera=new FreeCamera('driver',new Vector3(0,1.5,origin),scene);camera.minZ=.08;camera.maxZ=800;camera.fov=Math.PI/3;
  const root=new TransformNode('source placement',scene);root.position.set(0,0,origin);root.rotation.y=.07;
  const materials=[];
  for(let i=0;i<2;i++){
   const m=new PBRMaterial('opaque layer '+i,scene);m.unlit=true;m.albedoColor=i?new Color3(.05,.9,.05):new Color3(.9,.05,.05);m.backFaceCulling=false;materials.push(m);
   const prototype=MeshBuilder.CreatePlane('source '+i,{width:16,height:6},scene);prototype.material=m;prototype.position.set(0,1.5,30+i*.012);prototype.rotation.y=.55;prototype.parent=root;
   const instance=prototype.createInstance('frozen instance '+i);instance.parent=root;instance.position.set(16,1.5,50+i*.012);instance.rotation.y=.55;
  }
  const surface=MeshBuilder.CreateBox('lit surface',{width:2,height:2,depth:.2},scene);surface.position.set(-4,1.5,origin+15);
  const lit=new PBRMaterial('spotlit',scene);lit.albedoColor=Color3.White();lit.roughness=1;lit.metallic=0;surface.material=lit;
  const lamp=new SpotLight('headlight',new Vector3(-4,1.5,origin+10),new Vector3(0,0,1),1,1,scene);lamp.diffuse=new Color3(.8,.7,.6);lamp.intensity=100;lamp.range=20;lamp.falloffType=Light.FALLOFF_GLTF;
  freezeSceneryPlacement(root,new Set());surface.freezeWorldMatrix();
  await scene.whenReadyAsync();
  const frames=[];
  for(const step of [0,.1,1]){
   camera.position.z=origin+step;camera.setTarget(new Vector3(0,1.5,origin+30));
   for(let frame=0;frame<3;frame++){scene.render();await new Promise(requestAnimationFrame);}
   frames.push(await engine.readPixels(0,0,480,270));
  }
  results.push({origin,frames,floatingOrigin:scene.floatingOriginMode,shaderErrors:[...materials,lit].map(m=>m.getEffect()?.getCompilationError()??'')});scene.dispose();
 }
 const near=results[0];
 const comparisons=results.slice(1).map(far=>({origin:far.origin,floatingOrigin:far.floatingOrigin,frames:far.frames.map((pixels,i)=>{
  const reference=near.frames[i];let changed=0,max=0,total=0;
  for(let p=0;p<pixels.length;p+=4){let delta=0;for(let c=0;c<3;c++){const d=Math.abs(pixels[p+c]-reference[p+c]);delta=Math.max(delta,d);total+=d;max=Math.max(max,d);}if(delta>8)changed++;}
  return{changedPixels:changed,totalPixels:480*270,changedFraction:changed/(480*270),meanChannelDifference:total/(480*270*3),maxChannelDifference:max};
 })}));
 return{comparisons,shaderErrors:results.flatMap(r=>r.shaderErrors),renderer:engine.getGlInfo().renderer};
 }finally{engine.dispose();canvas.remove();}
}
`);
let server,browser;const errors=[];
try{
 server=await startContentPreview('fixtures/development',0,{isolated:true});browser=await launchChromium();
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(server.resolvedUrls.local[0]);
 const url='/'+path.relative(process.cwd(),moduleFile).split(path.sep).join('/');
 const runs=[];
 for(const fixed of [false,true]){
  const run=await page.evaluate(async({url,fixed})=>(await import(url)).run(fixed),{url,fixed});
  assert(run.shaderErrors.every(e=>!e),'No shader compilation errors');
  runs.push({fixed,renderer:run.renderer,comparisons:run.comparisons});
 }
 await writeFile(path.join(out,'report.json'),JSON.stringify({runs,errors},null,2));
 for(const sample of runs[1].comparisons)for(const frame of sample.frames)assert(frame.changedFraction<.001&&frame.meanChannelDifference<.1,JSON.stringify({sample,frame}));
 assert(runs[1].comparisons.every(c=>c.floatingOrigin),'Actual route engine uses camera-relative rendering');assert.deepEqual(errors,[]);
 console.log(JSON.stringify({evidence:out,runs,errors}));
}finally{await browser?.close();await server?.close();await unlink(moduleFile);}
