import{expect,it}from'vitest';import{NullEngine,Scene,PBRMaterial,PointLight,Vector3,Color3}from'@babylonjs/core';import{createCabMaterialLighting}from'../src/client/cabMaterialLighting';
it('dims unlit cab colours and cab-owned lights without cumulative colour drift or changes to emission/alpha/world resources',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);try{
  const body=new PBRMaterial('body',scene);body.unlit=true;body.albedoColor=new Color3(.8,.6,.4);body.alpha=.45;body.emissiveColor=new Color3(.1,.2,.3);const glass=new PBRMaterial('glass',scene);glass.alpha=.1;
  const cabLight=new PointLight('cab',Vector3.Zero(),scene);cabLight.intensity=2;const worldLight=new PointLight('world',Vector3.Zero(),scene);worldLight.intensity=7;
  const exposure=createCabMaterialLighting([body,glass],[cabLight]);exposure.update(.35);const expected=.35**2.2;expect(body.albedoColor.r).toBeCloseTo(.8*expected);expect(cabLight.intensity).toBeCloseTo(2*expected);expect(worldLight.intensity).toBe(7);expect(body.emissiveColor.asArray()).toEqual([.1,.2,.3]);expect(body.alpha).toBe(.45);expect(glass.alpha).toBe(.1);
  exposure.update(.35);expect(body.albedoColor.r).toBeCloseTo(.8*expected);exposure.update(1);expect(body.albedoColor.asArray()).toEqual([.8,.6,.4]);expect(cabLight.intensity).toBe(2);
 }finally{scene.dispose();engine.dispose();}
});
it('preserves dynamically controlled indicators and additive source glows while dimming other materials',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);try{
  const lamp=new PBRMaterial('lamp',scene);lamp.unlit=true;const glow=new PBRMaterial('glow',scene);glow.unlit=true;glow.metadata={gltf:{extras:{sourceBlendMode:'additive'}}};
  const body=new PBRMaterial('body',scene);body.unlit=true;const exposure=createCabMaterialLighting([lamp,glow,body],[],new Set([lamp]));lamp.albedoColor=Color3.Green();lamp.emissiveColor=Color3.Green();
  exposure.update(.35);expect(lamp.albedoColor.asArray()).toEqual([0,1,0]);expect(lamp.emissiveColor.asArray()).toEqual([0,1,0]);expect(glow.albedoColor.asArray()).toEqual([1,1,1]);expect(body.albedoColor.r).toBeLessThan(.2);expect(exposure.resources().protectedMaterials).toBe(2);
 }finally{scene.dispose();engine.dispose();}
});
