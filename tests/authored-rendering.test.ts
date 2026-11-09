import {it,expect} from 'vitest';
import {NullEngine,Scene,FreeCamera,Vector3,PBRMaterial,MeshBuilder} from '@babylonjs/core';
import {validateScenery,type ScenerySettings} from '../src/content/scenery';
import {createSceneEnvironment} from '../src/client/sceneEnvironment';
import {createRouteRendering,reflectionWeight} from '../src/client/routeRendering';
import {markSavedScenery} from '../src/client/sceneryLighting';
import type {TrackSample} from '../src/core/contracts';
import {RouteReflectionPool} from '../src/client/routeReflections';
function settings():ScenerySettings{return{clearColor:[.02,.02,.02],farClipMeters:100,fog:{density:.01,color:[.02,.02,.02]},lighting:{direction:[0,1,0],diffuse:[1,1,1],ground:[.1,.1,.1],default:{ambient:.1,pointIntensity:1,pointColor:[1,1,1],lateralMeters:0},zones:[],rig:{offsetsMeters:[0],heightMeters:4,rangeMeters:20,startMeters:0,endMeters:100}}};}
it('leaves legacy rendering untouched and applies baked-light metadata only to marked PBR materials',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('camera',Vector3.Zero(),scene);try{
  const exposure=scene.imageProcessingConfiguration.exposure;expect(createRouteRendering(scene,camera,undefined)).toBeNull();expect(scene.imageProcessingConfiguration.exposure).toBe(exposure);
  const r=createRouteRendering(scene,camera,{}),source=new PBRMaterial('source',scene),baked=new PBRMaterial('baked',scene);baked.metadata={gltf:{extras:{bakedDiffuse:true}}};r!.prepare(source);r!.prepare(baked);
  expect(source.disableLighting).toBe(false);expect(baked.disableLighting).toBe(true);expect(r!.resources().bakedMaterials).toBe(1);expect(source.reflectionTexture).toBeNull();
 }finally{engine.dispose();}
});
it('selects saved fixture positions while preserving cab/source light isolation',()=>{
 const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('camera',Vector3.Zero(),scene);try{
  const s=settings();s.lighting.fixtures={maxActive:1,lights:[{distanceMeters:10,position:[2,4,10],color:[1,.8,.6],intensity:35,rangeMeters:12},{distanceMeters:60,position:[-2,4,60],color:[1,1,1],intensity:30,rangeMeters:12}]};validateScenery(s);
  const r=createSceneEnvironment(scene,camera,s,d=>({position:{x:0,y:0,z:d},headingRadians:0,pitchRadians:0}) as TrackSample),source=MeshBuilder.CreateBox('source',{},scene),saved=MeshBuilder.CreateBox('saved',{},scene);markSavedScenery(saved);
  r.render(15);expect(r.resources().fixtures[0].position).toEqual([2,4,10]);r.render(55);expect(r.resources().fixtures[0].position).toEqual([-2,4,60]);
  const light=scene.lights.find(l=>l.name==='saved fixture 0')!;expect(light.canAffectMesh(source)).toBe(false);expect(light.canAffectMesh(saved)).toBe(true);
 }finally{engine.dispose();}
});
it('rejects invalid rendering budgets and nonlocal environment paths before loading',()=>{
 const s=settings();s.rendering={environment:{url:'/content/routes/test/assets/station.env',intensity:.8},toneMapping:'aces',ambientOcclusion:{strength:.7,radius:.7,samples:24,ratio:.5}};expect(()=>validateScenery(s)).not.toThrow();
 for(const change of [{environment:{url:'https://example.com/map.env',intensity:1}},{exposure:NaN},{ambientOcclusion:{strength:1,radius:1,samples:10000,ratio:1}},{bloom:{weight:1,threshold:1,kernel:64,scale:0}}])expect(()=>validateScenery({...s,rendering:change})).toThrow();
 s.lighting.fixtures={maxActive:999,lights:[]};expect(()=>validateScenery(s)).toThrow('Invalid authored light fixtures');
});
it('fades station reflections by authored range so they do not follow the train into the tunnel',()=>{
 const r={startMeters:200,endMeters:480,fadeMeters:40};expect(reflectionWeight(r,150)).toBe(0);expect(reflectionWeight(r,220)).toBe(.5);expect(reflectionWeight(r,317.5)).toBe(1);expect(reflectionWeight(r,460)).toBe(.5);expect(reflectionWeight(r,700)).toBe(0);
});
it('validates bounded, ordered reflection sections and preserves the legacy single probe',()=>{
 const s=settings(),a={url:'/content/routes/test/assets/a.env',intensity:.85,range:{startMeters:200,endMeters:480,fadeMeters:35}},b={...a,url:'/content/routes/test/assets/b.env',range:{startMeters:1200,endMeters:1450,fadeMeters:25}};
 s.rendering={environments:[a,b]};expect(()=>validateScenery(s)).not.toThrow();
 for(const environments of [[],[{...a,range:undefined}],[b,a],[a,{...b,range:{startMeters:450,endMeters:1450,fadeMeters:25}}],[a,{...b,url:'https://example.com/b.env'}]])expect(()=>validateScenery({...s,rendering:{environments}})).toThrow();
 expect(()=>validateScenery({...s,rendering:{environment:a,environments:[b]}})).toThrow('reflection sections');
 expect(()=>validateScenery({...s,rendering:{environment:{url:a.url,intensity:1}}})).not.toThrow();
});
it('prefetches one neighboring saved probe, gates unready radiance and releases distant cubes',()=>{
 const probes=[{url:'a.env',intensity:.8,range:{startMeters:200,endMeters:480,fadeMeters:40}},{url:'b.env',intensity:.9,range:{startMeters:600,endMeters:800,fadeMeters:20}},{url:'c.env',intensity:1,range:{startMeters:2000,endMeters:2200,fadeMeters:25}}];
 const loaded:{url:string;ready:boolean;disposed:boolean;isReady():boolean;dispose():void}[]=[];
 const pool=new RouteReflectionPool(probes,e=>{const c={url:e.url,ready:false,disposed:false,isReady(){return this.ready;},dispose(){this.disposed=true;}};loaded.push(c);return c;});
 let state=pool.update(317.5)!;expect(state.intensity).toBe(0);loaded[0].ready=true;state=pool.update(317.5)!;expect(state.intensity).toBe(.8);expect(pool.resources().residentEnvironmentCount).toBe(1);
 state=pool.update(500)!;expect(state.intensity).toBe(0);expect(pool.resources().residentEnvironmentCount).toBe(2);expect(loaded[1].url).toBe('b.env');loaded[1].ready=true;
 state=pool.update(650)!;expect(state.environment.url).toBe('b.env');expect(state.intensity).toBe(.9);pool.collect();expect(loaded[0].disposed).toBe(true);expect(pool.resources().residentEnvironmentCount).toBe(1);
 state=pool.update(2100)!;expect(state.intensity).toBe(0);pool.collect();expect(loaded[1].disposed).toBe(true);expect(pool.resources().residentEnvironmentCount).toBe(1);
 state=pool.update(317.5)!;expect(state.environment.url).toBe('a.env');expect(state.texture).not.toBe(loaded[0]);pool.collect();expect(pool.resources().residentEnvironmentCount).toBe(1);pool.dispose();expect(loaded.every(c=>c.disposed)).toBe(true);
});
it('switches adjacent zero-fade sections at the shared boundary',()=>{
 const pool=new RouteReflectionPool([{url:'a',intensity:1,range:{startMeters:0,endMeters:10,fadeMeters:0}},{url:'b',intensity:1,range:{startMeters:10,endMeters:20,fadeMeters:0}}],()=>({isReady:()=>true,dispose(){}}));
 expect(pool.update(9.99)?.environment.url).toBe('a');expect(pool.update(10)?.environment.url).toBe('b');pool.dispose();
});
