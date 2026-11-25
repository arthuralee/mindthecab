import {it,expect} from 'vitest';
import {NullEngine,Scene,PBRMaterial,RawTexture,Color3} from '@babylonjs/core';
import {prepareSavedLightingMaterial} from '../src/client/savedLightingMaterial';
it('opts in from explicit metadata, retains original textures/reflectance and prepares idempotently',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);try{
  const m=new PBRMaterial('opaque authored identity',scene),albedo=RawTexture.CreateRGBTexture(new Uint8Array([120,180,210]),1,1,scene),irradiance=RawTexture.CreateRGBTexture(new Uint8Array([180,180,180]),1,1,scene);
  m.albedoTexture=albedo;m.emissiveTexture=irradiance;m.emissiveColor=Color3.White();m.roughness=.45;m.metadata={gltf:{extras:{bakedIrradiance:true}}};const textureCount=scene.textures.length;
  expect(prepareSavedLightingMaterial(m)).toBe('irradiance');const plugin=m.pluginManager!.getPlugin('SavedIrradiance');expect(plugin).toBeTruthy();
  expect(prepareSavedLightingMaterial(m)).toBe('irradiance');expect(m.pluginManager!.getPlugin('SavedIrradiance')).toBe(plugin);expect(m.albedoTexture).toBe(albedo);expect(m.emissiveTexture).toBe(irradiance);expect(m.roughness).toBe(.45);expect(scene.textures).toHaveLength(textureCount);expect(m.disableLighting).toBe(true);
  const legacy=new PBRMaterial('SavedIrradiance is only a name',scene);expect(prepareSavedLightingMaterial(legacy)).toBeNull();expect(legacy.disableLighting).toBe(false);expect(legacy.pluginManager?.getPlugin('SavedIrradiance')).toBeFalsy();
 }finally{engine.dispose();}
});
it('rejects ambiguous or incomplete lighting metadata instead of silently changing materials',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);try{
  for(const extras of [{bakedIrradiance:'yes'},{bakedIrradiance:true},{bakedIrradiance:true,bakedDiffuse:true},{bakedIrradiance:true,emissionOnly:true}]){const m=new PBRMaterial('source',scene);m.metadata={gltf:{extras}};expect(()=>prepareSavedLightingMaterial(m)).toThrow();}
  const m=new PBRMaterial('legacy',scene);m.metadata={gltf:{extras:{bakedDiffuse:true}}};expect(prepareSavedLightingMaterial(m)).toBe('diffuse');expect(m.pluginManager?.getPlugin('SavedIrradiance')).toBeFalsy();
 }finally{engine.dispose();}
});
