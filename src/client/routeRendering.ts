import {CubeTexture,DefaultRenderingPipeline,ImageProcessingConfiguration,SSAO2RenderingPipeline,type Camera,type PBRMaterial,type Scene} from '@babylonjs/core';
import type {ScenerySettings} from '../content/scenery';
import {contentUrl} from './contentTransport';
export function reflectionWeight(range:{startMeters:number;endMeters:number;fadeMeters:number}|undefined,distance:number){
  if(!range)return 1;
  if(distance<range.startMeters||distance>range.endMeters)return 0;
  return range.fadeMeters===0?1:Math.min(1,(distance-range.startMeters)/range.fadeMeters,(range.endMeters-distance)/range.fadeMeters);
}

/** Optional saved rendering data. No content identities, live probes or runtime asset authoring. */
export function createRouteRendering(scene:Scene,camera:Camera,settings:ScenerySettings['rendering']){
  if(!settings)return null;
  const env=settings.environment;
  const reflection=env?CubeTexture.CreateFromPrefilteredData(contentUrl(env.url),scene):null;
  if(reflection)reflection.rotationY=env?.rotationY??0;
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
  let bakedMaterials=0,weight=reflectionWeight(env?.range,0);const materials=new Set<PBRMaterial>();
  return {
    prepare(material:PBRMaterial){
      if(reflection){material.reflectionTexture=reflection;material.environmentIntensity=env!.intensity*weight;materials.add(material);material.onDisposeObservable.addOnce(()=>materials.delete(material));}
      const extras=material.metadata?.gltf?.extras;
      if(extras?.bakedDiffuse===true||extras?.emissionOnly===true){
        // Saved emissive radiance carries the baked diffuse transport. Keep PBR reflections.
        material.disableLighting=true;if(extras.bakedDiffuse===true)bakedMaterials++;
      }
    },
    render(distance:number){const next=reflectionWeight(env?.range,distance);if(next!==weight){weight=next;for(const material of materials)material.environmentIntensity=env!.intensity*weight;}},
    resources:()=>({environment:!!reflection,environmentReady:reflection?.isReady()??true,exposure:image.exposure,contrast:image.contrast,toneMapping:settings.toneMapping??null,bloom:!!finish?.bloomEnabled,ambientOcclusion:!!ao,bakedMaterials}),
  };
}
