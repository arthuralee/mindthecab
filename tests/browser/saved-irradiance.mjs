/** Real WebGL pixel checks for saved irradiance, independent UVs and legacy bakes.
 * Uses the isolated development fixture and shared preview/Chromium helpers.
 */
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {startContentPreview} from '../../tools/content/preview.ts';
import {launchChromium} from './chromium.mjs';
await mkdir('test-results',{recursive:true});
const out=await mkdtemp(path.resolve('test-results/saved-irradiance-')),moduleFile=path.join(out,'render.ts');
await writeFile(moduleFile,`
import {Engine,Scene,FreeCamera,Vector3,Color3,PBRMaterial,MeshBuilder,RawTexture,Texture,VertexBuffer} from '@babylonjs/core';
import {prepareSavedLightingMaterial} from '/src/client/savedLightingMaterial';
export async function run(){
 document.querySelector('main')?.remove();
 const canvas=document.createElement('canvas');canvas.width=480;canvas.height=160;document.body.append(canvas);
 const engine=new Engine(canvas,false,{preserveDrawingBuffer:true,stencil:true});
 try{
 const scene=new Scene(engine);scene.clearColor.set(0,0,0,1);scene.imageProcessingConfiguration.toneMappingEnabled=false;scene.imageProcessingConfiguration.exposure=1;scene.imageProcessingConfiguration.contrast=1;
 const camera=new FreeCamera('pixel camera',new Vector3(0,0,-4),scene);camera.setTarget(Vector3.Zero());camera.mode=1;camera.orthoLeft=-3;camera.orthoRight=3;camera.orthoTop=1;camera.orthoBottom=-1;
 const white=RawTexture.CreateRGBTexture(new Uint8Array([255,255,255]),1,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);white.gammaSpace=false;
 const materials=[];
 for(let i=0;i<3;i++){
  const plane=MeshBuilder.CreatePlane('patch '+i,{width:1.8,height:1.8},scene);plane.position.x=i*2-2;
  const m=new PBRMaterial('patch material '+i,scene);m.backFaceCulling=false;m.albedoColor=new Color3(.25,.5,.75);m.emissiveColor=new Color3(.8,.6,.4);m.emissiveTexture=white;m.metallic=0;m.roughness=1;
  m.metadata={gltf:{extras:i===1?{bakedDiffuse:true}:{bakedIrradiance:true}}};
  if(i===2){
   m.albedoColor=Color3.White();m.emissiveColor=Color3.White();
   const checker=RawTexture.CreateRGBTexture(new Uint8Array([255,0,0,0,255,0]),2,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);checker.gammaSpace=true;checker.wrapU=Texture.WRAP_ADDRESSMODE;checker.uScale=4;m.albedoTexture=checker;
   const light=RawTexture.CreateRGBTexture(new Uint8Array([0,0,0,255,255,255]),2,1,scene,false,false,Texture.NEAREST_SAMPLINGMODE);light.gammaSpace=false;light.coordinatesIndex=1;m.emissiveTexture=light;
   plane.setVerticesData(VertexBuffer.UV2Kind,[.75,.5,.75,.5,.75,.5,.75,.5]);
  }
  prepareSavedLightingMaterial(m);plane.material=m;materials.push(m);await m.forceCompilationAsync(plane);
 }
 await scene.whenReadyAsync();for(let i=0;i<3;i++){scene.render();await new Promise(requestAnimationFrame);}const pixels=await engine.readPixels(0,0,480,160);
 const pixel=(x,y=80)=>Array.from(pixels.slice((y*480+x)*4,(y*480+x)*4+3));
 return {separate:pixel(80),legacy:pixel(240),checker:Array.from({length:120},(_,i)=>pixel(330+i)),shaderErrors:materials.map(m=>m.getEffect()?.getCompilationError()??''),renderer:engine.getGlInfo().renderer};
 }finally{engine.dispose();canvas.remove();}
}
`);
let server,browser;
const errors=[];
try{
 server=await startContentPreview('fixtures/development',0,{isolated:true});browser=await launchChromium();
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]);
 const url='/'+path.relative(process.cwd(),moduleFile).split(path.sep).join('/');
 const result=await page.evaluate(async url=>(await import(url)).run(),url);
 await writeFile(path.join(out,'report.json'),JSON.stringify({...result,errors},null,2));
 const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055));
 const close=(actual,expected)=>actual.every((v,i)=>Math.abs(v-expected[i])<=3);
 assert(close(result.separate,[.2,.3,.3].map(srgb)),JSON.stringify({separate:result.separate,legacy:result.legacy}));
 assert(close(result.legacy,[.8,.6,.4].map(srgb)),JSON.stringify({separate:result.separate,legacy:result.legacy}));
 assert(result.checker.filter(p=>p[0]>240&&p[1]<10).length>30,'Original UV checker keeps sharp red pixels');
 assert(result.checker.filter(p=>p[1]>240&&p[0]<10).length>30,'Independent constant lighting UV preserves sharp green pixels');
 assert(result.shaderErrors.every(e=>!e));assert.deepEqual(errors,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({...result,errors},null,2));console.log(JSON.stringify({evidence:out,separate:result.separate,legacy:result.legacy,errors}));
}finally{await browser?.close();await server?.close();await unlink(moduleFile);}
