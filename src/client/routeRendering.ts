import {CubeTexture,DefaultRenderingPipeline,ImageProcessingConfiguration,SSAO2RenderingPipeline,type Camera,type PBRMaterial,type Scene} from '@babylonjs/core';
import type {ScenerySettings} from '../content/scenery';
import {contentUrl} from './contentTransport';
import {RouteReflectionPool} from './routeReflections';
import {prepareSavedLightingMaterial} from './savedLightingMaterial';
export {reflectionWeight} from './routeReflections';

/** Optional saved rendering data. No content identities, live probes or runtime asset authoring. */
export function createRouteRendering(scene:Scene,camera:Camera,settings:ScenerySettings['rendering']){
  if(!settings)return null;
  const environments=settings.environments??(settings.environment?[settings.environment]:[]);
  const reflections=new RouteReflectionPool(environments,e=>CubeTexture.CreateFromPrefilteredData(contentUrl(e.url),scene));
  let reflection=reflections.update(0);reflections.collect();
  scene.onDisposeObservable.addOnce(()=>reflections.dispose());
  const image=scene.imageProcessingConfiguration;
  image.exposure=settings.exposure??1;image.contrast=settings.contrast??1;
  image.toneMappingEnabled=settings.toneMapping==='aces';
  if(image.toneMappingEnabled)image.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;
  // AO precedes the photographic finish; the expensive passes exist only when authored.
  const a=settings.ambientOcclusion;
  const ao=a?new SSAO2RenderingPipeline('saved route occlusion',scene,{ssaoRatio:a.ratio,blurRatio:1},[camera]):null;
  if(ao&&a){ao.totalStrength=a.strength;ao.radius=a.radius;ao.samples=a.samples;ao.maxZ=100;ao.expensiveBlur=true;}
  const b=settings.bloom;
  const finish=b||settings.toneMapping||settings.exposure!==undefined||settings.contrast!==undefined?new DefaultRenderingPipeline('saved route finish',true,scene,[camera]):null;
  if(finish){finish.fxaaEnabled=false;finish.samples=1;finish.bloomEnabled=!!b;if(b){finish.bloomWeight=b.weight;finish.bloomThreshold=b.threshold;finish.bloomKernel=b.kernel;finish.bloomScale=b.scale;}}
  const bakedMaterials=new Set<PBRMaterial>(),irradianceMaterials=new Set<PBRMaterial>(),materials=new Set<PBRMaterial>();
  return {
    prepare(material:PBRMaterial){
      if(reflection){reflection.texture.rotationY=reflection.environment.rotationY??0;material.reflectionTexture=reflection.texture;material.environmentIntensity=reflection.intensity;materials.add(material);material.onDisposeObservable.addOnce(()=>materials.delete(material));}
      const lighting=prepareSavedLightingMaterial(material);
      if(lighting==='diffuse'||lighting==='irradiance') {
        bakedMaterials.add(material);if(lighting==='irradiance')irradianceMaterials.add(material);
        material.onDisposeObservable.addOnce(()=>{bakedMaterials.delete(material);irradianceMaterials.delete(material);});
      }
    },
    render(distance:number){const next=reflections.update(distance);if(next){next.texture.rotationY=next.environment.rotationY??0;if(next.texture!==reflection?.texture||next.intensity!==reflection.intensity)for(const material of materials){material.reflectionTexture=next.texture;material.environmentIntensity=next.intensity;}}reflection=next;reflections.collect();},
    resources:()=>({environment:!!reflection,environmentReady:reflection?.texture.isReady()??true,activeEnvironmentUrl:reflection?.environment.url??null,environmentIntensity:reflection?.intensity??0,...reflections.resources(),exposure:image.exposure,contrast:image.contrast,toneMapping:settings.toneMapping??null,bloom:!!finish?.bloomEnabled,ambientOcclusion:!!ao,bakedMaterials:bakedMaterials.size,irradianceMaterials:irradianceMaterials.size}),
  };
}
